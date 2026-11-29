import type { ReactNode } from 'react';
import { useOutletContext } from 'react-router-dom';

export function PageBackButton({ children = '← 이전 화면', className = 'text-link page-back-link' }: {
  children?: ReactNode;
  className?: string;
}) {
  const goBack = useOutletContext<() => void>();
  return <button type="button" className={className} onClick={goBack}>{children}</button>;
}
