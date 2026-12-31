import { useId } from 'react';

const trail = 'M3 83c43 18 86-37 59-40-24-2-1 64 34 9';

export function PaperPlane() {
  const mask = useId();
  return <svg aria-hidden="true" viewBox="0 0 156 96" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
    <path stroke="var(--primary)" strokeDasharray="5 7" d={trail} mask={`url(#${mask})`} />
    <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="156" height="96">
      <path d={trail} stroke="white" strokeWidth="5" pathLength="1" strokeDasharray="1" />
    </mask>
    <g className="paper-plane" stroke="#142f29">
      <path fill="#ffdb77" d="m80 32 57-20-21 50-17-15-3 16-3-22z"/>
      <path fill="#f3a936" d="m93 41 44-29-38 35-3 16z"/>
      <path fill="#fff1be" d="m99 47 38-35-21 50z"/>
      <path fill="#d89127" d="m96 63 3-16 6 5z"/>
    </g>
    <g className="plane-stars" stroke="currentColor" strokeWidth="1.7">
      <path d="M81 8q0 6-5 7 5 1 5 7 0-6 5-7-5-1-5-7Z" />
      <path d="M145 30q0 8-6 9 6 1 6 9 0-8 6-9-6-1-6-9Z" />
    </g>
  </svg>;
}
