// Painted objects share a 32-unit grid. Keep the ink independent of the
// surrounding text so the details inside each object survive theme changes.
const ink = '#16382f';
const paper = '#fff9e8';
const butter = '#ffdc74';
const amber = '#f2a337';
const coral = '#ff866a';
const mint = '#95e1bf';
const teal = '#35aa96';
const iris = '#bca6f7';
const sky = '#94d5f9';

const illustrations = {
  profile: <>
    <path fill={mint} d="M4.5 28.3c.1-5.8 4.8-9.3 11.5-9.3s11.3 3.5 11.5 9.3c-6.2 1.5-16.8 1.5-23 0Z" />
    <path fill={teal} stroke="none" d="M6.1 27.5c.9-4.4 4.4-6.3 7-6.9-1.5 1.5-2.6 4.3-2.7 7.5Z" />
    <path fill="#ffbe8e" d="M12.5 18v2.8c1.5 3.4 5.7 3.4 7 0V18" />
    <path fill="#ffd29e" d="M8.3 11.6C7 4 23 2 23.8 11.2c3.3-.5 3.2 4.7-.2 4.8-1.9 6.5-12.7 6.5-14.8.1-3.8.3-4-5.2-.5-4.5Z" />
    <path fill="#754633" d="M8.6 13.1c-4.7-3.6-1.4-10 3.1-9.1 2.1-3.4 7.9-2.6 9 .1 4.3-.6 6.1 5.9 2.8 8.2l-2.1-4.1C17.8 11.6 13 10 11 9Z" />
    <path d="M13 13.2v.6m6-.6v.6M14.2 16.6q1.8 1.7 3.7-.1" strokeWidth="1.65" />
  </>,
  appearance: <>
    <path fill="#ffe0a1" d="M27.2 17.1c1.2-3.6.2-7.8-2.3-10.4C20.4 2.1 11.8 2.6 6.5 8c-6 6.1-5.6 14.3.1 18.4 4 2.9 10.6 3.5 12.4-.3 1.3-2.9-3.8-4.3-1.1-6.8 2.1-2 7.5 2.3 9.3-2.2Z" />
    <g strokeWidth="1.25">
      <circle cx="9" cy="20.2" r="2.8" fill={teal} />
      <circle cx="9.8" cy="12.5" r="2.8" fill={coral} />
      <circle cx="17.3" cy="8.9" r="2.65" fill={iris} />
    </g>
    <path fill={coral} d="M22.9 20.1c-4.9-1-5 4.9-8.2 6.2 6.8 2.2 11.4-1 10-4.8Z" />
    <path fill={mint} d="m21.5 20.3 2.9 2.1c3.1-4.8 7.3-14.3 5.5-15.1-1.6-.7-6.4 8-8.4 13Z" />
    <path d="m23 17 2.8 1.9" strokeWidth="1.5" />
  </>,
  headphones: <>
    <path d="M3.3 20v-4.1a12.7 12.7 0 0 1 25.4 0V20" />
    <path stroke={teal} strokeWidth="2.6" d="M6.5 13a9.9 9.9 0 0 1 19 0" />
    <path fill={butter} d="M9 16.3H7a5.8 5.8 0 0 0 0 11.6h2Zm14 0h2a5.8 5.8 0 0 1 0 11.6h-2Z" />
    <rect x="7.5" y="14.8" width="5.3" height="14.5" rx="2.6" fill={mint} />
    <rect x="19.2" y="14.8" width="5.3" height="14.5" rx="2.6" fill={mint} />
  </>,
  stopwatch: <g transform="rotate(8 16 16)">
    <rect x="12.8" y="1.5" width="6.4" height="5" rx="1.2" fill={coral} />
    <path d="m23.7 9 2.4-2.8m-1.6-1.4 3.2 2.8" />
    <circle cx="16" cy="18" r="12" fill={butter} />
    <circle cx="16" cy="18" r="8.6" fill={paper} strokeWidth="1.5" />
    <path d="m16 18 4.1-4.7" />
    <circle cx="16" cy="18" r="1.3" fill={ink} />
  </g>,
  sounds: <>
    <path fill={butter} d="M5 10.7h4l7.3-6.2q2-1.6 2 1.4v20.2q0 3-2 1.4L9 21.3H5q-2 0-2-2v-6.6q0-2 2-2Z" />
    <rect fill={coral} x="2.5" y="10.5" width="7.4" height="11" rx="2" />
    <path stroke="currentColor" strokeWidth="2.5" d="M22 11.5q4 4.5 0 9M26 7.5q7 8.5 0 17" />
  </>,
  bubble: <>
    <circle cx="12.5" cy="19" r="9.3" fill={sky} />
    <circle cx="23.4" cy="8" r="5" fill={mint} />
    <circle cx="26" cy="22.8" r="3.1" fill={iris} />
    <path d="M7 18q.5-3.5 4-4.2M21.7 7l.9-.8" stroke="white" strokeWidth="2.5" />
  </>,
  paper: <g transform="rotate(10 16 16)">
    <rect x="4" y="7" width="19" height="22" rx="3" fill={coral} />
    <path d="M8 5q0-2 2-2h10l7 7v14q0 2-2 2H10q-2 0-2-2Z" fill={paper} />
    <path d="M20 3v5q0 2 2 2h5" fill={butter} />
    <path d="M13 14h9m-9 5h6" stroke={teal} />
  </g>,
  pebble: <>
    <path d="M3 23c1.5-5 7-6 13-5s14 1 13 6-8 4-14 4-13-1-12-5Z" fill={mint} />
    <path d="M7 15c2-4 4-5 11-5s11 6 7 8-21 2-18-3Z" fill={iris} />
    <path d="M9 9C9 6 14 3 17 3s6 4 4 6-12 3-12 0Z" fill={butter} />
    <path d="m9 23 3-.6m1-8.3 2-.4" stroke={paper} />
  </>,
  puff: <>
    <path d="M10 25C0 26 0 14 7 13c-.4-10 15-12 16-1 9-1 10 13 0 13Z" fill={sky} />
    <path d="M11 12q.3-2.8 3.6-3.2" stroke="white" />
    <path d="M11 17v.8m10-.8v.8M14.2 19q1.8 2 3.6 0" />
  </>,
  spring: <g transform="rotate(-18 16 16)">
    <path d="M10 27c28-4 6-14-2-8-6 5 12 5 16 0s-11-11-16-6 13 5 16 0-11-11-16-6 10 5 14-3" strokeWidth="5.2" />
    <path d="M10 27c28-4 6-14-2-8-6 5 12 5 16 0s-11-11-16-6 13 5 16 0-11-11-16-6 10 5 14-3" stroke={coral} strokeWidth="2.4" />
  </g>,
  click: <>
    <path d="M10 10 28 17l-8 2 6 7-4 3-6-7-4 6Z" fill={butter} />
    <path d="M6 6 3 3m8 3V2M6 11H2m13-4 3-3M7 15l-3 3" stroke={coral} strokeWidth="2.6" />
  </>,
  switch: <>
    <rect x="3" y="9" width="26" height="16" rx="8" fill={teal} />
    <rect x="3" y="7" width="26" height="16" rx="8" fill={mint} />
    <circle cx="20.5" cy="15" r="5.3" fill={paper} />
    <path d="M8.5 14v2" />
  </>,
  snap: <>
    <path d="M2 12 9 4h14l7 8-14 17Z" fill={sky} />
    <path d="M10 12 16 4l6 8-6 17Z" fill={paper} strokeWidth="1.5" />
    <path d="M2 12h28" />
  </>,
  slide: <>
    <path d="M6 11h10a4 4 0 1 0-4-4M3 16h21a4 4 0 1 0-4-4M8 21h11a4 4 0 1 1-4 4" stroke={teal} strokeWidth="3.2" />
    <path d="M3 25q6-4 8 1-5 5-8-1Z" fill={butter} strokeWidth="1.4" />
  </>,
  pixel: <>
    <path d="M4 8h5V4h5v4h4V4h5v4h5v5h2v7h-4v4h-5v4H11v-4H6v-4H2v-7h2Z" fill={iris} />
    <path d="M9 13h3v4H9zm11 0h3v4h-3z" fill={ink} stroke="none" />
    <path d="M14 21h4" />
  </>,
  voice: <>
    <path d="M16 22v5m-5.2 1.4q5.2-1.7 10.4 0M6.8 13.2v1.6a9.2 9.2 0 0 0 18.4 0v-1.6" stroke="currentColor" strokeWidth="2.5" />
    <rect x="10" y="2.7" width="12" height="17.7" rx="6" fill={coral} />
    <path d="M10 13.4h12v1a6 6 0 0 1-12 0Z" fill={butter} />
    <path d="M10.7 7.8h3m-3.4 2.9h3.4m4.7-2.9h2.9m-2.9 2.9h3.1" strokeWidth="1.6" />
    <path stroke={amber} strokeWidth="2.4" d="M5.5 7.6 3.2 5.3M26.5 7.6l2.3-2.3" />
  </>,
  learning: <>
    <path fill="#9579d7" d="m7 14-.2 8.5c3.6.3 7 1.5 9.4 3.6 2.8-2.3 5.9-3.3 9-3.8l-.5-9.2Z" />
    <path fill={iris} d="M1.6 12.3 16 5.4l14.3 6.7-14.2 7.1Z" />
    <path d="m16 12.3 8.8 4 .1 5.2" />
    <ellipse cx="16" cy="12.1" rx="2.4" ry="1.6" fill={butter} strokeWidth="1.5" />
    <path fill={butter} d="M24.9 20.5c-1.8 0-2.3 2.9-2.5 6.1 1.7.6 3.4.6 5.2-.2-.4-3.1-1-5.9-2.7-5.9Z" />
  </>,
  credits: <>
    <path fill={teal} d="M10.2 16.5 5.7 28.8l5.1-1.5 2.4 2.8 3.1-10.6 3.3 10.4 2.2-3 5.6 1.5-5.1-12.2Z" />
    <path fill={butter} d="M13.3 3.8a3.7 3.7 0 0 1 5.7 0c3.8-.7 6.3 1.6 6.1 5.2 3 2.7 2.3 6.2-.5 8.1-.7 3.6-3.4 5.2-6.4 4.6-2.6 2.1-5.3 1-6.8-.5-3.5.1-5.4-2.4-5.5-5.1-2.7-2.5-2-6.1.9-8 0-3.1 3.2-5.2 6.5-4.3Z" />
    <path fill={amber} strokeWidth="1.5" d="m16 6.9 1.8 3.8 4.1.4-3 3 .8 4-3.8-1.9-3.6 2 .6-4.1-3-2.9 4.1-.5Z" />
  </>,
  signOut: <>
    <path fill={paper} d="M4 26V5.6Q4 4 6 4h13v22Z" />
    <path fill={coral} d="m4.3 5.1 10.4-2.5V29L4.3 26Z" />
    <path d="M11.3 15.1v1.7" strokeWidth="2.5" />
    <path d="M19 15.6h10m-4.4-4.8 4.7 4.8-4.7 4.9" stroke="currentColor" strokeWidth="2.5" />
  </>,
  progress: <>
    <rect x="3" y="17" width="6.1" height="10.4" rx="1.7" fill={iris} />
    <rect x="12.9" y="12" width="6.1" height="15.4" rx="1.7" fill={butter} />
    <rect x="22.7" y="6.2" width="6.1" height="21.2" rx="1.7" fill={mint} />
    <path d="M3.7 11.5q7.4-1.9 12.8-8.2m-5.7.5 6.1-.9-.2 5.4" stroke="currentColor" strokeWidth="2.25" />
  </>,
  reference: <>
    <path fill={teal} d="M2 8q8-1 14 2 6-3 14-2l-.3 19c-4.3-.9-10-.8-13.7.7-4.4-1.5-9-1.7-13.7-.7Z" />
    <path fill={paper} d="M4.5 4.5Q11 4 16 7.1q5-3.1 11.5-2.6v18.4Q21 22.3 16 26q-5-3.7-11.5-3.1Z" />
    <path d="M16 7.1V26" />
    <path d="M8 11.2q2.3.1 4.5 1.1M8 15.9q2.3.1 4.5 1" strokeWidth="1.5" />
    <path fill={coral} d="M20 5.4v10l2.3-2 2.2 1.5V4.4Q22 4.5 20 5.4Z" strokeWidth="1.5" />
  </>,
  dictionary: <g transform="rotate(-7 16 16)">
    <path fill={mint} d="M8.5 3H26v25H8.5Q5 28 5 24.4V6.7Q5 3 8.5 3Z" />
    <path fill={paper} d="M26 21.5H8.7c-5 0-5 6.6 0 6.6H26q-2.2-3.3 0-6.6Z" />
    <path d="M9 3v18" strokeWidth="1.7" />
    <path d="m13.5 17 3.3-9.4h1.5l3.2 9.4m-6.7-3.1h5.4" />
    <path d="M17.2 24.7v5l2.2-1.4 2.1 1.4v-5" fill={coral} strokeWidth="1.5" />
  </g>,
  camera: <>
    <path fill={mint} d="M5.8 8h3.3l2.1-3.5h9.2l2 3.5h3.8Q30 8 30 12v11q0 4-4 4H6q-4 0-4-4V12q0-4 3.8-4Z" />
    <path d="M2 14h28" strokeWidth="1.7" />
    <circle cx="16" cy="17.6" r="6.8" fill={paper} />
    <circle cx="16" cy="17.6" r="3.6" fill={sky} />
    <circle cx="25" cy="11.3" r="1.6" stroke="none" fill={ink} />
  </>,
  shuffle: <g transform="rotate(-13 16 16)">
    <rect x="5.4" y="6.3" width="22.5" height="21.9" rx="5" fill={amber} />
    <rect x="4.1" y="3.6" width="21.9" height="21.1" rx="4.8" fill={butter} />
    <g fill={ink} stroke="none">
      <circle cx="9.7" cy="9" r="2.1" /><circle cx="20.5" cy="9" r="2.1" />
      <circle cx="15.1" cy="14.1" r="2.1" />
      <circle cx="9.7" cy="19.4" r="2.1" /><circle cx="20.5" cy="19.4" r="2.1" />
    </g>
  </g>,
  pencil: <>
    <path fill={butter} d="M3.2 28.9 5 20.4 21.7 3.8q2.5-2.4 5.1.2l1.3 1.4q2.4 2.5-.1 5L11.5 27Z" />
    <path fill={coral} d="m18.5 6.9 3.2-3.1q2.5-2.4 5.1.2l1.3 1.4q2.4 2.5-.1 5l-3.1 3.1Z" />
    <path fill={paper} d="m5 20.4 6.5 6.6-8.3 1.9Z" />
    <path d="m4.3 25-1.1 3.9 4.2-1Zm12-15.8 6.5 6.4" />
  </>,
  info: <>
    <circle cx="16" cy="16" r="13.2" fill={sky} />
    <path d="M13.8 14.7h2.6v8.5m-2.8 0h5.6" strokeWidth="3.1" />
    <circle cx="16" cy="9.2" r="2" fill={ink} stroke="none" />
  </>,
  help: <>
    <path fill={butter} d="M16 2.6c7.6 0 13.6 5.1 13.6 12 0 7.6-6.2 12.2-14.6 12.2L7.4 30l.6-5.8a11.5 11.5 0 0 1-5.6-9.6c0-7 5.9-12 13.6-12Z" />
    <path d="M12.2 11.1c.5-4.3 7.7-4.6 7.7.1 0 3-4 2.8-4 5.4" strokeWidth="2.9" />
    <circle cx="15.9" cy="21" r="1.85" fill={ink} stroke="none" />
  </>,
  phone: <>
    <path fill={mint} d="M8.3 3.6c1.4-.6 2.2.1 2.8 1.2l2.3 5.1c.9 1.9-.2 2.6-2.2 4.3a17 17 0 0 0 6.6 6.6c1.7-2 2.4-3.1 4.3-2.2l5.1 2.3q2 1 1.3 3.1l-1.4 3.2c-1 2-3.4 2.4-6.1 1.6A27.9 27.9 0 0 1 3.2 11c-.8-2.7-.4-5.1 1.6-6.1Z" />
    <path d="M19 8.9q3 .6 3.9 4M20 3.4q7.2 1 8.4 8.6" stroke="currentColor" strokeWidth="2.35" />
  </>,
  hangUp: <path fill={coral} d="M1.9 17.5c0-6.4 8-9.1 14.1-9.1s14.1 2.8 14.1 9.1l-.6 3.7q-.3 2-2.5 1.6l-5.4-1c-1.6-.3-1.9-1.6-1.7-4.8a14.7 14.7 0 0 0-7.8 0c.2 3.2-.1 4.5-1.7 4.8l-5.4 1q-2.2.4-2.5-1.6Z" />,
  settings: <>
    <path d="M2.8 9h26.4M2.8 23h26.4" stroke="currentColor" strokeWidth="2.6" />
    <circle cx="10" cy="9" r="4.8" fill={butter} /><circle cx="22" cy="23" r="4.8" fill={mint} />
  </>,
};

// Direction and feedback marks inherit the contrast of their button or status.
const marks = {
  plus: 'M5 16h22M16 5v22',
  arrowRight: 'M4 16h23m-9-9 9.5 9-9.5 9',
  arrowLeft: 'M28 16H5m9-9-9.5 9 9.5 9',
  chevronDown: 'm7.5 12 8.5 8.5 8.5-8.5',
  close: 'm7.5 7.5 17 17m0-17-17 17',
  cross: 'M29 16a13 13 0 1 1-26 0 13 13 0 1 1 26 0ZM11.5 11.5l9 9m0-9-9 9',
  check: 'm5 16 7.3 7.2L27 8',
  expand: 'M18.5 4.5h9v9m-.3-8.7-9.1 9.1M13.5 27.5h-9v-9m.3 8.7 9.1-9.1',
  alert: 'M16 5.5v13M16 25v.2',
  pending: 'M26.5 16a10.5 10.5 0 1 1-21 0 10.5 10.5 0 1 1 21 0Z',
};

export type IconName = keyof typeof illustrations | keyof typeof marks;

function isMark(name: IconName): name is keyof typeof marks {
  return Object.hasOwn(marks, name);
}

/** The surrounding control owns its accessible name and interaction state. */
export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  const mark = isMark(name);
  return <svg aria-hidden="true" focusable="false" data-icon={name}
    className={className ? `ll-icon ${className}` : 'll-icon'} width={size} height={size} viewBox="0 0 32 32"
    fill="none" stroke={mark ? 'currentColor' : ink} strokeWidth={mark ? 3.1 : 1.95}
    strokeLinecap="round" strokeLinejoin="round">
    {mark ? <path d={marks[name]} /> : illustrations[name]}
  </svg>;
}
