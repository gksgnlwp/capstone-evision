import { Home, Map, Star, Settings, Zap, ArrowLeft } from 'lucide-react';
import { Link, Outlet, matchPath, useLocation } from 'react-router-dom';
import { EnvironmentBadge } from '../components/EnvironmentBadge';

/**
 * 홈에서 목적지를 정하면 바로 추천으로 이어지므로 추천은 따로 메뉴를 두지 않고 홈에 묶습니다.
 * active: 이 메뉴가 선택된 것으로 볼 화면 경로
 */
const navigation = [
  { path: '/', label: '홈', icon: Home, active: ['/', '/recommendations/*', '/compare'] },
  { path: '/map', label: '지도', icon: Map, active: ['/map/*'] },
  { path: '/favorites', label: '즐겨찾기', icon: Star, active: ['/favorites/*'] },
  { path: '/settings', label: '설정', icon: Settings, active: ['/settings/*'] },
];

export function MobileLayout() {
  const { pathname } = useLocation();
  return <div className="mobile-shell">
    <header className="app-header">
      <div className="row">
        {pathname !== '/' && <Link to="/" className="icon-button back-button" aria-label="홈으로 돌아가기"><ArrowLeft size={20} /></Link>}
        <Link to="/" className="brand" aria-label="EVision 홈"><span className="brand__name"><Zap size={21} fill="currentColor" aria-hidden="true" /> EVision</span><span className="brand__subtitle">고속도로 장거리 충전 계획</span></Link>
      </div>
      <EnvironmentBadge />
    </header>
    <main id="main-content" tabIndex={-1} className="mobile-content">
      <Outlet />
    </main>
    <nav className="bottom-nav" aria-label="주요 메뉴">
      {navigation.map(({ path, label, icon: Icon, active }) => {
        const isActive = active.some(pattern => matchPath(pattern, pathname));
        return <Link key={path} to={path} aria-current={isActive ? 'page' : undefined} className={`bottom-nav__item ${isActive ? 'is-active' : ''}`}><Icon size={21} strokeWidth={1.8} aria-hidden="true" /><span>{label}</span></Link>;
      })}
    </nav>
  </div>;
}
