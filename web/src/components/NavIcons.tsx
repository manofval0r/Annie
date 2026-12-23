/** The mockup's footer icons. Each has its own small arrival when its page opens (.annie-go in index.css). */
const line = { fill: "none", stroke: "currentColor", strokeWidth: 2.1, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const ChatIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...line}>
    <path d="M5 4h14a2 2 0 012 2v9a2 2 0 01-2 2h-8l-5 4v-4H5a2 2 0 01-2-2V6a2 2 0 012-2z" />
    <path className="go-eyes" d="M9 9v3M15 9v3" />
  </svg>
);
export const AutopilotIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...line}>
    <g className="go-round"><path d="M20.5 12a8.5 8.5 0 11-2.6-6.1" /><path d="M20.8 2.6v4.4h-4.4" /></g>
    <path className="go-tick" pathLength={1} d="M8.2 12.2l2.7 2.7 4.9-5.4" />
  </svg>
);
export const GridIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...line}>
    {[[3.5, 3.5, -5, -5], [13.5, 3.5, 5, -5], [3.5, 13.5, -5, 5], [13.5, 13.5, 7, 7]].map(([x, y, dx, dy]) => <rect key={`${x}${y}`} className="go-fly" x={x} y={y} width="7" height="7" rx="1.6" style={{ "--d": `${dx}px, ${dy}px` } as React.CSSProperties} />)}
  </svg>
);
