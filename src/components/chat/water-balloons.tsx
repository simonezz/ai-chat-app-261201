const BALLOONS = {
  sky: [
    { fill: "#3ec0ff", x: "4%", y: "10%", size: 86, delay: "0s" },
    { fill: "#ff5d7a", x: "88%", y: "16%", size: 64, delay: "0.4s" },
    { fill: "#ffe14a", x: "7%", y: "78%", size: 58, delay: "0.9s" },
    { fill: "#7ee081", x: "90%", y: "74%", size: 72, delay: "1.3s" },
  ],
  pane: [
    { fill: "#3ec0ff", x: "1%", y: "4%", size: 84, delay: "0.2s" },
    { fill: "#ff5d7a", x: "78%", y: "12%", size: 76, delay: "0.8s" },
    { fill: "#ffe14a", x: "2%", y: "58%", size: 68, delay: "1.4s" },
    { fill: "#b388ff", x: "74%", y: "64%", size: 80, delay: "0.5s" },
    { fill: "#7ee081", x: "40%", y: "78%", size: 52, delay: "1.1s" },
  ],
} as const

export function WaterBalloons({ variant }: { variant: keyof typeof BALLOONS }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {BALLOONS[variant].map((balloon) => (
        <span
          key={`${balloon.fill}-${balloon.x}-${balloon.y}`}
          className="arcade-balloon absolute"
          style={{
            left: balloon.x,
            top: balloon.y,
            width: balloon.size,
            animationDelay: balloon.delay,
          }}
        >
          <Balloon fill={balloon.fill} idPrefix={variant} />
        </span>
      ))}
    </div>
  )
}

function Balloon({ fill, idPrefix }: { fill: string; idPrefix: string }) {
  const id = `${idPrefix}-${fill.replace("#", "")}`
  return (
    <svg viewBox="0 0 80 96" className="h-auto w-full">
      <defs>
        <radialGradient id={`water-${id}`} cx="36%" cy="34%" r="68%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="34%" stopColor={fill} />
          <stop offset="100%" stopColor={fill} />
        </radialGradient>
      </defs>
      <path
        d="M33 18c2-8 12-8 14 0 3 2 7 1 8-2-2 8-6 10-8 10-1 4-6 6-7 2-2 0-6-2-7-10z"
        fill={fill}
        stroke="#1d4e89"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <ellipse cx="40" cy="54" rx="30" ry="32" fill={`url(#water-${id})`} stroke="#1d4e89" strokeWidth="3" />
      <path d="M34 28c2 6 10 6 12 0" fill={fill} stroke="#1d4e89" strokeWidth="3" />
      <ellipse cx="28" cy="42" rx="8" ry="5" fill="#fff" opacity="0.8" />
    </svg>
  )
}
