/** Stylised map used behind panels when a trip has no mappable places yet (and in marketing mockups). */
export function MapBackdrop({ labels = [] }: { labels?: { x: number; y: number; text: string }[] }) {
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="800" height="500" fill="#eef0ec" />
      <g fill="#d5ebc9"><path d="M560 0h240v500H600l-30-120 40-110-60-120Z" /><path d="M0 380 120 340l80 60 40 100H0Z" /><circle cx="330" cy="60" r="70" /></g>
      <g fill="none" stroke="#fff" strokeWidth="7"><path d="M0 120c160-20 300 30 480-10s220-20 320 10" /><path d="M200 0c-20 160 40 280 10 500" /><path d="M0 300c200-40 360 20 520-20" /></g>
      <path d="M690 0c-20 120 30 220 0 320s-10 150 10 180" fill="none" stroke="#f2d27a" strokeWidth="6" />
      <path d="M0 450c180-30 260-80 420-60s240 30 380 10" fill="none" stroke="#b9dcef" strokeWidth="16" />
      <g fill="#7b8a99" fontSize="13" fontFamily="sans-serif">{labels.map((l) => <text key={l.text} x={l.x} y={l.y}>{l.text}</text>)}</g>
      <circle cx="690" cy="160" r="8" fill="#0f5246" /><circle cx="690" cy="160" r="15" fill="#0f5246" opacity=".15" />
    </svg>
  );
}
