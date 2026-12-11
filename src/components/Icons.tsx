import type { ButtonHTMLAttributes } from 'react';

const lines = {
  play: 'M8 5l11 7-11 7z',
  pause: 'M8 5v14M16 5v14',
  previous: 'M6 5v14M18 5L8 12l10 7z',
  next: 'M18 5v14M6 5l10 7-10 7z',
  shuffle: 'M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 5-5m2-4c2-3 3-3 5-3h3m-3-3 3 3-3 3',
  repeat: 'M4 10V8a3 3 0 0 1 3-3h13l-3-3m3 3-3 3M20 14v2a3 3 0 0 1-3 3H4l3 3m-3-3 3-3',
  playlist: 'M3 5h17M3 11h13M3 17h8m5-3 5 3-5 3z',
  volume: 'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14',
  settings: 'M3 6h8m5 0h5M3 12h3m5 0h10M3 18h12m5 0h1M12 3v6M8 9v6m9 0v6',
  scene: 'M3 4h18v16H3zM4 17l6-7 4 4 3-3 4 5M16 8h.01',
  fullscreen: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  close: 'M6 6l12 12M18 6 6 18',
  heart: 'M12 20S2 14 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 6-10 12-10 12z',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
  print:
    'M3 12C3 1 21 1 21 12M5 16c2-3 0-6 4-9 4-3 10 0 10 5 0 3-1 6-2 8M8 19c3-4 1-7 3-9 2-2 5 0 5 3s-1 7-2 9M11 21c2-4 2-6 2-8',
};
export type IconName = keyof typeof lines;
export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="21"
      height="21"
      fill={name === 'play' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={lines[name]} />
    </svg>
  );
}
export function IconButton({
  name,
  label,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { name: IconName; label: string }) {
  return (
    <button {...props} className={'icon-button ' + (props.className ?? '')} aria-label={label} title={label}>
      <Icon name={name} />
    </button>
  );
}
