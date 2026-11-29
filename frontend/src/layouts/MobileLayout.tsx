import { useLayoutEffect, useRef } from 'react';
import { Home, Map as MapIcon, Star, Settings, Zap, ArrowLeft } from 'lucide-react';
import { Link, Outlet, matchPath, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { EnvironmentBadge } from '../components/EnvironmentBadge';

/**
 * 홈에서 목적지를 정하면 바로 추천으로 이어지므로 추천은 따로 메뉴를 두지 않고 홈에 묶습니다.
 * active: 이 메뉴가 선택된 것으로 볼 화면 경로
 */
const navigation = [
  { path: '/', label: '홈', icon: Home, active: ['/', '/recommendations/*', '/compare'] },
  { path: '/map', label: '지도', icon: MapIcon, active: ['/map/*'] },
  { path: '/favorites', label: '즐겨찾기', icon: Star, active: ['/favorites/*'] },
  { path: '/settings', label: '설정', icon: Settings, active: ['/settings/*'] },
];

function backFallback(pathname: string, search: string) {
  const station = matchPath('/stations/:stationId/*', pathname);
  if (station) return station.params['*'] ? `/stations/${station.params.stationId}` : '/map';
  if (pathname === '/compare' || pathname === '/recommendations/arrival') {
    const params = new URLSearchParams(search);
    params.delete('ids');
    const query = params.toString();
    return query ? `/recommendations?${query}` : '/recommendations';
  }
  if (pathname === '/settings/operators') return '/settings';
  if (pathname === '/location' && new URLSearchParams(search).get('returnTo') !== 'home') return '/map';
  return '/';
}

function historyIndex(): number {
  // BrowserRouter의 idx는 이 앱의 첫 페이지를 0으로 기록합니다.
  const index: unknown = window.history.state?.idx;
  return typeof index === 'number' && Number.isSafeInteger(index) ? index : 0;
}

export function MobileLayout() {
  const { pathname, search, key } = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();
  const visited = useRef(new Map<number, string>());

  useLayoutEffect(() => {
    const index = historyIndex();
    if (navigationType === 'PUSH') {
      for (const entry of visited.current.keys()) if (entry > index) visited.current.delete(entry);
    }
    visited.current.set(index, pathname);
  }, [key, navigationType, pathname]);

  function goBack() {
    const index = historyIndex();
    let previous = index - 1;
    // 설정 적용 후 같은 화면의 항목이 연달아 있으면 앞 화면으로 건너뜁니다.
    while (previous >= 0 && visited.current.get(previous) === pathname) previous--;
    if (previous >= 0) navigate(previous - index);
    else navigate(backFallback(pathname, search), { replace: true });
  }

  return <div className="mobile-shell">
    <header className="app-header">
      <div className="row">
        {pathname !== '/' && <button type="button" className="icon-button back-button" aria-label="뒤로 가기" onClick={goBack}><ArrowLeft size={20} aria-hidden="true" /></button>}
        <Link to="/" className="brand" aria-label="EVision 홈"><span className="brand__name"><Zap size={21} fill="currentColor" aria-hidden="true" /> EVision</span><span className="brand__subtitle">고속도로 장거리 충전 계획</span></Link>
      </div>
      <EnvironmentBadge />
    </header>
    <main id="main-content" tabIndex={-1} className="mobile-content">
      <Outlet context={goBack} />
    </main>
    <nav className="bottom-nav" aria-label="주요 메뉴">
      {navigation.map(({ path, label, icon: Icon, active }) => {
        const isActive = active.some(pattern => matchPath(pattern, pathname));
        return <Link key={path} to={path} aria-current={isActive ? 'page' : undefined} className={`bottom-nav__item ${isActive ? 'is-active' : ''}`}><Icon size={21} strokeWidth={1.8} aria-hidden="true" /><span>{label}</span></Link>;
      })}
    </nav>
  </div>;
}
