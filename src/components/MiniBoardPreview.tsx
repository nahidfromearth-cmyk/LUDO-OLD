import { COLOR_META, COLORS, HOME_LANES, MAIN_TRACK, YARD_OFFSETS } from '../game/constants';
import { getActiveColors, getPieceCoord } from '../game/rules';
import type { GameSnapshot } from '../types/ludo';

interface MiniBoardPreviewProps {
  snapshot: GameSnapshot;
  size?: number;
}

export function MiniBoardPreview({ snapshot, size = 84 }: MiniBoardPreviewProps) {
  const activeSet = new Set(getActiveColors(snapshot.mode));

  return (
    <svg
      viewBox="0 0 15 15"
      width={size}
      height={size}
      className="rounded-lg bg-[#0b1120] border border-slate-700/80 shrink-0 block"
      aria-hidden="true"
    >
      <rect x={0} y={0} width={15} height={15} fill="#0f172a" />

      {MAIN_TRACK.map(([r, c], idx) => (
        <rect
          key={idx}
          x={c}
          y={r}
          width={1}
          height={1}
          fill="#1b263d"
          stroke="rgba(226,232,240,0.22)"
          strokeWidth={0.08}
        />
      ))}

      {COLORS.map((color) => {
        const meta = COLOR_META[color];
        const active = activeSet.has(color);
        return (
          <g key={color} opacity={active ? 1 : 0.3}>
            <rect
              x={meta.yard[1] + 0.25}
              y={meta.yard[0] + 0.25}
              width={5.5}
              height={5.5}
              rx={0.75}
              fill="#0b1222"
              stroke={meta.hex}
              strokeWidth={0.22}
            />
            {YARD_OFFSETS.map(([or, oc], i) => (
              <circle
                key={i}
                cx={meta.yard[1] + oc}
                cy={meta.yard[0] + or}
                r={0.55}
                fill={meta.dark}
                opacity={0.7}
              />
            ))}
            {HOME_LANES[color].map(([r, c], i) => (
              <rect
                key={i}
                x={c + 0.08}
                y={r + 0.08}
                width={0.84}
                height={0.84}
                fill={meta.dark}
                opacity={active ? 0.9 : 0.25}
              />
            ))}
          </g>
        );
      })}

      <polygon points="6,6 9,6 7.5,7.5" fill={COLOR_META.amber.block} opacity={activeSet.has('amber') ? 1 : 0.25} />
      <polygon points="9,6 9,9 7.5,7.5" fill={COLOR_META.emerald.block} opacity={activeSet.has('emerald') ? 1 : 0.25} />
      <polygon points="9,9 6,9 7.5,7.5" fill={COLOR_META.rose.block} opacity={activeSet.has('rose') ? 1 : 0.25} />
      <polygon points="6,9 6,6 7.5,7.5" fill={COLOR_META.purple.block} opacity={activeSet.has('purple') ? 1 : 0.25} />

      {snapshot.pieces
        .filter((p) => activeSet.has(p.color))
        .map((p) => {
          const [r, c] = getPieceCoord(p);
          return (
            <circle
              key={p.id}
              cx={c}
              cy={r}
              r={0.46}
              fill={COLOR_META[p.color].hex}
              stroke="#ffffff"
              strokeWidth={0.14}
            />
          );
        })}
    </svg>
  );
}
