export interface RadarPoint {
  label: string;
  value: number; // 1..5
}

export function RadarChart({
  title,
  points,
  color = "#1d4ed8",
  size = 210,
}: {
  title: string;
  points: RadarPoint[];
  color?: string;
  size?: number;
}) {
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.34;
  const n = points.length;

  function polarToXY(index: number, ratio: number) {
    const angle = (Math.PI * 2 * index) / n - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    };
  }

  const levels = [1, 2, 3, 4, 5];
  const dataPolygon = points
    .map((p, i) => {
      const clamped = Math.max(0, Math.min(5, p.value));
      const { x, y } = polarToXY(i, clamped / 5);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="flex flex-col items-center">
      <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-700">
        {title}
      </p>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={title}
        className="overflow-visible"
      >
        {levels.map((lvl) => {
          const ring = points
            .map((_, i) => {
              const { x, y } = polarToXY(i, lvl / 5);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(" ");
          return (
            <polygon
              key={lvl}
              points={ring}
              fill="none"
              stroke="#cbd5e1"
              strokeWidth={lvl === 5 ? 1.2 : 0.7}
            />
          );
        })}

        {points.map((_, i) => {
          const { x, y } = polarToXY(i, 1);
          return (
            <line
              key={i}
              x1={cx}
              y1={cy}
              x2={x}
              y2={y}
              stroke="#cbd5e1"
              strokeWidth={0.7}
            />
          );
        })}

        <polygon
          points={dataPolygon}
          fill={color}
          fillOpacity={0.22}
          stroke={color}
          strokeWidth={2}
        />

        {points.map((p, i) => {
          const dot = polarToXY(i, Math.max(0, Math.min(5, p.value)) / 5);
          const lbl = polarToXY(i, 1.24);
          return (
            <g key={p.label}>
              <circle cx={dot.x} cy={dot.y} r={3} fill={color} />
              <text
                x={lbl.x}
                y={lbl.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="9.5"
                fontWeight="700"
                fill="#334155"
              >
                {p.label} ({p.value})
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
