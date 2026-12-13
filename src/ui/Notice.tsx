import type { ReactNode } from 'react';
import { Icon } from './Icon';
import './notice.css';

type Tone = 'info' | 'success' | 'warning' | 'error';

/** Keep recovery controls next to the message, including at narrow widths. */
export function Notice({ tone = 'info', title, children, actions, className = '', id,
  role = tone === 'error' ? 'alert' : 'status' }: {
  tone?: Tone;
  title?: string;
  children: ReactNode;
  actions?: ReactNode;
  role?: 'alert' | 'status' | 'group';
  className?: string;
  id?: string;
}) {
  return <div id={id} className={`ll-notice ${className}`.trim()} data-tone={tone} role={role}>
    <span className="ll-notice-symbol" aria-hidden="true">
      <Icon name={tone === 'success' ? 'check' : tone === 'info' ? 'info' : 'alert'} size={tone === 'info' ? 23 : 16} />
    </span>
    <div className="ll-notice-body">
      {title && <strong className="ll-notice-title">{title}</strong>}
      {children}
    </div>
    {actions && <div className="ll-notice-actions">{actions}</div>}
  </div>;
}
