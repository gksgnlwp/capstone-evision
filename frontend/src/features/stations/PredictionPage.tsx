import { useCallback, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Badge, EmptyState, ErrorState, LoadingState } from '../../components/ui';
import { PageBackButton } from '../../components/PageBackButton';
import { config } from '../../config/env';
import { useAsync } from '../../hooks/useAsync';
import { ApiError } from '../../services/api';
import { sampleStations } from '../search/searchFixtures';
import { collectionTime } from '../search/searchUtils';
import type { StationPrediction } from './contracts';
import { stationService } from './stationService';
import './prediction.css';

const demo = config.environment === 'DEV';
const arrivalOptions = [0, 15, 30, 60, 120];

function percent(rate: number | null) {
  return rate === null ? '정보 없음' : `${Math.round(rate * 100)}%`;
}

function basisText(point: StationPrediction['arrival']) {
  if (point.forecast) return 'AI 예측 기반';
  if (point.basis === 'PRIOR') return '집계 정보 없음';
  return `과거 이용 통계 기반 · 표본 ${point.basisSampleCount}구간`;
}

export function PredictionPage() {
  const { stationId } = useParams();
  const [params] = useSearchParams();
  const id = Number(stationId);
  const valid = Number.isSafeInteger(id) && id > 0 && (!demo || sampleStations.some(station => station.stationId === id));
  const arrivalAt = params.get('arrivalAt');
  return <div className="stack prediction-page">
    <div>{valid && <PageBackButton />}<h1>도착 시점 예측</h1></div>
    {valid ? <PredictionResults key={`${id}:${arrivalAt}`} stationId={id} arrivalAt={arrivalAt} />
      : <EmptyState title="충전소를 다시 선택해 주세요" />}
  </div>;
}

function PredictionResults({ stationId, arrivalAt }: { stationId: number; arrivalAt: string | null }) {
  const [minutesLater, setMinutesLater] = useState<number | null>(null);
  const loader = useCallback((signal: AbortSignal) => {
    const query = minutesLater !== null ? { minutesLater } : arrivalAt !== null ? { arrivalAt } : {};
    return stationService.prediction(stationId, query, signal);
  }, [stationId, arrivalAt, minutesLater]);
  const result = useAsync(loader);
  return <>
    {demo && <p className="prediction-demo-note">아래 수치는 시연 데이터입니다. 실제 예측 결과가 아닙니다.</p>}
    <div className="select-field">
      <label htmlFor="prediction-arrival">도착 예정 시점</label>
      <select id="prediction-arrival" value={minutesLater ?? (arrivalAt !== null ? 'eta' : 30)}
        onChange={event => setMinutesLater(event.target.value === 'eta' ? null : Number(event.target.value))}>
        {arrivalAt !== null && <option value="eta">추천 화면의 도착 시각</option>}
        {arrivalOptions.map(minutes => <option key={minutes} value={minutes}>{minutes === 0 ? '지금 도착' : `지금부터 ${minutes}분 후`}</option>)}
      </select>
    </div>
    {result.status === 'loading' && <LoadingState label="도착 시점 예측을 불러오고 있습니다." />}
    {result.status === 'error' && (result.error instanceof ApiError && result.error.status === 404
      ? <EmptyState title="충전소를 찾을 수 없어요" description="운영이 종료됐거나 삭제된 충전소일 수 있어요." />
      : <ErrorState message={result.error instanceof ApiError && result.error.status === 400
        ? '요청한 도착 시각에 예측을 조회할 수 없어요. 도착 예정 시점을 다시 선택해 주세요.'
        : result.error.message} onRetry={result.retry} />)}
    {result.status === 'success' && <PredictionSummary prediction={result.data} />}
  </>;
}

function PredictionSummary({ prediction }: { prediction: StationPrediction }) {
  const { stationId, stationName, arrival, current, comfortThreshold, timeline } = prediction;
  const comfort = comfortThreshold.toLocaleString('ko-KR', { style: 'percent', maximumFractionDigits: 2 });
  return <>
    <section className="card stack">
      <div className="row between wrap"><h2>{stationName}</h2>{demo && <Badge tone="neutral">시연 데이터</Badge>}</div>
      <p className="small muted">예상 도착 {collectionTime(arrival.arrivalAt)} (한국 시간)</p>
      {arrival.basis === 'PRIOR'
        ? <EmptyState title="이 도착 시각의 예측 정보가 없어요" description="이용 패턴을 판단할 과거 집계가 부족해요." />
        : <>
          <div className="prediction-highlight">
            <strong>이용 가능 확률 {percent(arrival.probability)}</strong>
            <span>도착 시 급속충전기 사용률이 {comfort} 미만일 확률</span>
          </div>
          <div className="prediction-basis">
            <strong>{basisText(arrival)}</strong>
            {arrival.forecast && <span>모델 {arrival.forecast.modelVersion} · {collectionTime(arrival.forecast.generatedAt)} 산출</span>}
          </div>
          <p className="small">AI 예상 사용률 <strong>{percent(arrival.forecast?.predictedOccupancyRate ?? null)}</strong></p>
        </>}
    </section>
    <section className="card stack">
      <h2>도착 시각별 이용 가능 확률</h2>
      <ul className="prediction-timeline">
        {timeline.map(point => <li key={point.arrivalAt}>
          <span>{collectionTime(point.arrivalAt)}<small>{basisText(point)}</small></span>
          <strong>{percent(point.basis === 'PRIOR' ? null : point.probability)}</strong>
        </li>)}
      </ul>
    </section>
    <section className="card stack">
      <h2>현재 급속충전기 상태</h2>
      {current.fastChargerCount > 0
        ? <p className="small">총 {current.fastChargerCount}대 · 이용 가능 {current.available}대 · 충전 중 {current.charging}대 · 이용 불가 {current.unavailable}대 · 미확인 {current.unknown}대</p>
        : <p className="small muted">급속충전기 상태 정보가 없어요.</p>}
      {current.lastUpdatedAt && <p className="small muted">최근 상태 갱신 {collectionTime(current.lastUpdatedAt)}</p>}
      <Link className="text-link" to={arrival.basis === 'PRIOR' ? `/stations/${stationId}/prediction-unavailable` : `/stations/${stationId}`}>현재 충전기 상태 보기</Link>
    </section>
  </>;
}
