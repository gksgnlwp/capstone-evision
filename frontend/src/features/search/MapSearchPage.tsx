import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LocateFixed, Search, SlidersHorizontal, X } from 'lucide-react';
import { Button, EmptyState, ErrorState, LoadingState } from '../../components/ui';
import { useAsync } from '../../hooks/useAsync';
import { useLocationAccess } from './LocationContext';
import { SearchFilters, type AccessFilter } from './SearchFilters';
import { searchService } from './searchService';
import { StationCard } from './StationCard';
import { StationMap, type MapViewport } from './StationMap';
import { collectionTime, isCollectionDelayed, sortStations } from './searchUtils';
import type { Bounds, Coordinates } from './contracts';
import { config } from '../../config/env';

const defaultCenter: Coordinates = { lat: 37.25, lng: 127.09 };
interface MapView {
  center: Coordinates;
  bounds: Bounds | null;
  viewport: MapViewport | null;
  accessType: AccessFilter;
  chargerType: string;
  selectedId: number | null;
  visibleCount: number;
}
// 브라우저 기록의 목록을 복원하되 지도 위치는 앱 메모리에만 보관합니다.
const mapViews = new Map<string, MapView>();
function nearbyBounds({ lat, lng }: Coordinates): Bounds {
  return { minLat: lat - 0.35, minLng: lng - 0.45, maxLat: lat + 0.35, maxLng: lng + 0.45 };
}
function sameBounds(a: Bounds | null, b: Bounds | null) {
  return a && b && Object.keys(a).every(key => Math.abs(a[key as keyof Bounds] - b[key as keyof Bounds]) < 0.00001);
}

export function MapSearchPage() {
  const location = useLocationAccess();
  const { key } = useLocation();
  const [saved] = useState(() => mapViews.get(key));
  const [center, setCenter] = useState(() => saved?.viewport?.center || saved?.center || location.position || defaultCenter);
  const [bounds, setBounds] = useState<Bounds | null>(() => saved?.bounds ?? (config.environment === 'DEV'
    ? { minLat: 33, minLng: 124, maxLat: 39, maxLng: 132 } : nearbyBounds(center)));
  const [mapAvailable, setMapAvailable] = useState(false);
  const [viewport, setViewport] = useState<MapViewport | null>(saved?.viewport ?? null);
  const [accessType, setAccessType] = useState<AccessFilter>(saved?.accessType ?? '');
  const [chargerType, setChargerType] = useState(saved?.chargerType ?? '');
  const [selectedId, setSelectedId] = useState<number | null>(saved?.selectedId ?? null);
  const [visibleCount, setVisibleCount] = useState(saved?.visibleCount ?? 10);
  useEffect(() => {
    mapViews.set(key, { center, bounds, viewport, accessType, chargerType, selectedId, visibleCount });
  }, [key, center, bounds, viewport, accessType, chargerType, selectedId, visibleCount]);
  const loader = useCallback(async (signal: AbortSignal) => bounds ? searchService.search({ bounds, accessType: accessType || undefined, chargerType: chargerType || undefined, limit: 500 }, signal) : null, [bounds, accessType, chargerType]);
  const result = useAsync(loader);
  const stations = result.data?.stations || [];
  const selected = stations.find(s => s.stationId === selectedId);
  const changed = !sameBounds(bounds, viewport?.bounds ?? null);
  const onViewportChange = useCallback((next: MapViewport) => {
    setViewport(next);
    setBounds(current => current || next.bounds);
  }, []);
  const onAvailabilityChange = useCallback((available: boolean) => {
    setMapAvailable(available);
    if (available && !saved?.bounds) setBounds(null);
  }, [saved]);
  async function locate() {
    const position = await location.request();
    if (position) {
      setCenter(position); setSelectedId(null);
      if (!mapAvailable) setBounds(nearbyBounds(position));
    }
  }
  function resetSelection() {
    setVisibleCount(10);
    setSelectedId(null);
  }

  return <div className="map-search-page">
    <div className="map-search-header"><div><h1>충전소 지도</h1><p>가는 길 또는 주변에서 충전소 찾기</p></div><Button variant="ghost" className="compact-button" onClick={locate} loading={location.status === 'loading'} aria-label="현재 위치 확인"><LocateFixed size={20} /></Button></div>
    {location.message && <p role="alert" className="small field__error map-search-message">{location.message}</p>}
    <div className="map-frame map-search-canvas" role="region" aria-label="충전소 지도">
      <StationMap stations={stations} center={center} position={location.position} selectedId={selectedId} initialLevel={saved?.viewport?.level ?? 8} onSelect={setSelectedId} onViewportChange={onViewportChange} onAvailabilityChange={onAvailabilityChange} />
      <div className="map-controls">
        <Link to="/recommendations" className="map-route-search"><Search size={18} aria-hidden="true" /><span>목적지로 충전소 추천받기</span></Link>
        <div className="map-filter-bar"><SlidersHorizontal size={17} aria-hidden="true" /><SearchFilters accessType={accessType} chargerType={chargerType} onAccessChange={value => { setAccessType(value); resetSelection(); }} onChargerChange={value => { setChargerType(value); resetSelection(); }} /></div>
      </div>
      {mapAvailable && <Button variant="secondary" className="map-search-button" disabled={!viewport || !changed} onClick={() => { if (viewport) setBounds(viewport.bounds); resetSelection(); }}><Search size={16} />이 영역 검색</Button>}
      {selected && result.data && <div className="map-selected-sheet"><button className="map-selected-sheet__close" type="button" aria-label="선택한 충전소 닫기" onClick={() => setSelectedId(null)}><X size={18} /></button><StationCard station={selected} origin={location.position} receivedAt={result.data.receivedAt} statusCollectedAt={result.data.statusCollectedAt} selected /></div>}
    </div>
    <section className="map-results" aria-label="검색 결과">
    {mapAvailable && <p className="map-legend"><span className="legend-dot legend-dot--success" />이용 가능 <span className="legend-dot legend-dot--warning" />상태 확인 필요 <span className="legend-dot legend-dot--danger" />이용 가능 0대 <span className="legend-dot legend-dot--neutral" />미확인 <span className="legend-dot legend-dot--cluster" />충전소 묶음</p>}
    {result.status === 'loading' && <LoadingState />}
    {result.status === 'error' && <ErrorState message={result.error.message} onRetry={result.retry} />}
    {result.status === 'success' && result.data && <>
      <h2>{mapAvailable ? '이 영역의 충전소' : '충전소 목록'} <span className="result-count">{stations.length}</span></h2>
      <p className="small muted">충전 상태 마지막 수집 {collectionTime(result.data.statusCollectedAt)}{isCollectionDelayed(result.data.statusCollectedAt, result.data.receivedAt) && ' · 수집 지연'}</p>
      {stations.length === 0 ? <EmptyState title="이 영역에 충전소가 없어요" description="지도를 이동하거나 필터를 바꿔 보세요." /> : <div className="station-list">{sortStations(stations, location.position).slice(0, visibleCount).map(station => <StationCard key={station.stationId} station={station} origin={location.position} receivedAt={result.data!.receivedAt} statusCollectedAt={result.data!.statusCollectedAt} />)}</div>}
      {stations.length > visibleCount && <Button variant="secondary" onClick={() => setVisibleCount(value => value + 10)}>충전소 더 보기</Button>}
      {result.data.truncated && <p className="small muted">최대 500곳까지만 표시합니다. 지도를 확대하거나 필터로 범위를 좁혀 주세요.</p>}
    </>}
    <p className="search-footnote">{mapAvailable ? '개별 숫자는 정상으로 확인된 급속충전기의 이용 가능 대수입니다. 묶음 마커는 충전소 수이며, 누르면 확대됩니다.' : '카카오맵 연결 전에는 목록에서 충전소 화면 구성을 확인할 수 있습니다.'}</p>
    </section>
  </div>;
}
