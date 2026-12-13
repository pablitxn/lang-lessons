import { PaperPlane } from './PaperPlane';
import './loading-status.css';

export function LoadingStatus({ children, variant = 'inline' }: {
  children: string; variant?: 'page' | 'lesson' | 'inline' | 'saving';
}) {
  const large = variant === 'page' || variant === 'lesson';
  return <div role="status" className={`loading-status loading-${variant}`}>
    {large && <PaperPlane />}
    <span>{children}</span>
    <span className="loading-track" aria-hidden="true" />
  </div>;
}
