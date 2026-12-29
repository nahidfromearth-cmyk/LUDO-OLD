import { COLOR_META, DICE_DOTS } from '../game/constants';
import type { Color } from '../types/ludo';

interface DiceControlProps {
  color: Color;
  active: boolean;
  isTurn: boolean;
  canRoll: boolean;
  isRolling: boolean;
  isTwoHand: boolean;
  isBot: boolean;
  value: number;
  label: string;
  botLabel: string;
  humanLabel: string;
  onRoll: (color: Color) => void;
}

export function DiceControl({
  color,
  active,
  isTurn,
  canRoll,
  isRolling,
  isTwoHand,
  isBot,
  value,
  label,
  botLabel,
  humanLabel,
  onRoll,
}: DiceControlProps) {
  const meta = COLOR_META[color];
  const isRightSide = color === 'amber' || color === 'emerald';

  if (!active) {
    return (
      <div className="flex items-center gap-2 opacity-25 pointer-events-none select-none">
        <div
          className="dice-btn"
          style={{ background: '#0f172a', borderColor: '#334155' }}
        />
      </div>
    );
  }

  const dots = new Set(DICE_DOTS[value] ?? DICE_DOTS[6]);

  return (
    <div
      className={`flex items-center gap-2.5 ${
        isRightSide ? 'flex-row-reverse text-right' : 'flex-row text-left'
      }`}
    >
      <button
        type="button"
        disabled={!canRoll}
        onClick={() => onRoll(color)}
        aria-label={`${label} — ${value}`}
        className={`dice-btn shrink-0 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
          isTurn ? 'active-dice' : 'opacity-60'
        } ${isRolling ? 'rolling' : ''}`}
        style={{
          background: `linear-gradient(145deg, ${meta.hex}, ${meta.dark})`,
        }}
      >
        {Array.from({ length: 9 }, (_, i) =>
          dots.has(i) ? (
            <span key={i} className="dice-dot" />
          ) : (
            <span key={i} />
          )
        )}
        {isTurn && isTwoHand && (
          <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-400 text-slate-950 border border-slate-900 leading-none">
            2×
          </span>
        )}
      </button>

      <div className="hidden sm:flex flex-col leading-tight min-w-0">
        <span className="text-xs font-semibold text-slate-100 truncate">
          {label}
        </span>
        <span className="text-[11px] text-slate-400">
          {isBot ? botLabel : humanLabel}
        </span>
      </div>
    </div>
  );
}
