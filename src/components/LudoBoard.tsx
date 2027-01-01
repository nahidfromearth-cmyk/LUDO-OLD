import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  COLOR_META,
  COLORS,
  HOME_LANES,
  MAIN_TRACK,
  SAFE_INDICES,
  YARD_OFFSETS,
} from '../game/constants';
import type { Dictionary } from '../game/constants';
import {
  getActiveColors,
  getEffectiveController,
  getMainIndex,
  getPieceCoord,
  getSameColorTriplePawnsAt,
  isPairMainIndex,
} from '../game/rules';
import type { AnimCoord, Color, GamePhase, GameSnapshot, ValidMove } from '../types/ludo';
import { FireworksCanvas } from './FireworksCanvas';

interface PopoverState {
  pieceId: number;
  moves: ValidMove[];
  boardC: number;
  boardR: number;
}

interface LudoBoardProps {
  snapshot: GameSnapshot;
  phase: GamePhase;
  validMoves: ValidMove[];
  animCoords: Record<number, AnimCoord>;
  popover: PopoverState | null;
  miniBurst: { id: number; colorHex: string } | null;
  dict: Dictionary;
  onPieceClick: (pieceId: number, boardC: number, boardR: number) => void;
  onSelectPopoverMove: (move: ValidMove) => void;
  onClosePopover: () => void;
}

function PawnGlyph({ color, isPair }: { color: Color; isPair: boolean }) {
  const meta = COLOR_META[color];
  return (
    <svg viewBox="0 0 36 36" className="w-full h-full overflow-visible">
      <ellipse cx="18" cy="31.5" rx="11.5" ry="2.6" fill="rgba(0,0,0,0.62)" />
      <circle cx="18" cy="18.2" r="12.2" fill={meta.dark} stroke="#f8fafc" strokeWidth="1.5" />
      <circle
        cx="18"
        cy="17.4"
        r="10.4"
        fill={meta.hex}
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="0.9"
      />
      <circle
        cx="18"
        cy="17.4"
        r="5.2"
        fill={meta.blockEdge}
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="1.1"
      />
      <ellipse
        cx="14.5"
        cy="12.4"
        rx="4.2"
        ry="1.8"
        transform="rotate(-24 14.5 12.4)"
        fill="#ffffff"
        opacity="0.55"
      />
      {isPair && (
        <circle cx="29" cy="8" r="5" fill="#fbbf24" stroke="#0f172a" strokeWidth="1.5" />
      )}
    </svg>
  );
}

const SPREADS_TWO: ReadonlyArray<[number, number]> = [
  [-0.14, -0.14],
  [0.14, 0.14],
];
const SPREADS_MULTI: ReadonlyArray<[number, number]> = [
  [0, 0],
  [-0.18, -0.18],
  [0.18, -0.18],
  [-0.18, 0.18],
  [0.18, 0.18],
];

export function LudoBoard({
  snapshot,
  phase,
  validMoves,
  animCoords,
  popover,
  miniBurst,
  dict,
  onPieceClick,
  onSelectPopoverMove,
  onClosePopover,
}: LudoBoardProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const [popPos, setPopPos] = useState<{ left: number; top: number }>({ left: 10, top: 10 });

  const activeColors = useMemo(() => getActiveColors(snapshot.mode), [snapshot.mode]);
  const activeSet = useMemo(() => new Set<Color>(activeColors), [activeColors]);

  const diceColor = COLORS[snapshot.turnIdx];
  const ctrlColor = getEffectiveController(snapshot.mode, snapshot.pieces, diceColor);
  const isTopPlayer = COLOR_META[ctrlColor].topSide;

  const selectablePieceIds = useMemo(() => {
    const set = new Set<number>();
    if (phase !== 'SELECT') return set;
    validMoves.forEach((m) => {
      m.pieceIds.forEach((id) => set.add(id));
      if (m.tripleMain !== null && m.tripleMain !== undefined) {
        getSameColorTriplePawnsAt(snapshot.pieces, m.tripleMain, ctrlColor).forEach((tp) =>
          set.add(tp.id)
        );
      }
    });
    return set;
  }, [phase, validMoves, snapshot.pieces, ctrlColor]);

  // Compute positioned pawns and pair connector lines
  const { renderedPawns, pairLines } = useMemo(() => {
    const buckets: Record<
      string,
      Array<{ p: GameSnapshot['pieces'][number]; r: number; c: number }>
    > = {};

    snapshot.pieces
      .filter((p) => activeSet.has(p.color))
      .forEach((p) => {
        const anim = animCoords[p.id];
        const [r, c] = getPieceCoord(p);
        const key = anim ? `anim-${p.id}` : `${r.toFixed(2)},${c.toFixed(2)}`;
        buckets[key] = buckets[key] ?? [];
        buckets[key].push({ p, r, c });
      });

    const pawns: Array<{
      id: number;
      color: Color;
      drawR: number;
      drawC: number;
      lift: number;
      isAnimating: boolean;
      isPair: boolean;
      isSelectable: boolean;
      zIndex: number;
    }> = [];

    const pairPoints: Array<{ color: Color; key: string; x: number; y: number }> = [];

    Object.values(buckets).forEach((group) => {
      // Determine exact paired piece IDs per color on non-safe squares (e.g. 3 pawns = 1 pair + 1 single)
      const pairedIdsInGroup = new Set<number>();
      const byColorInGroup: Partial<Record<Color, typeof group>> = {};
      group.forEach((item) => {
        const pMain = getMainIndex(item.p);
        const isMainPairable = item.p.step >= 0 && item.p.step <= 50 && isPairMainIndex(pMain);
        const isHomePairable = item.p.step >= 51 && item.p.step <= 55;
        if (isMainPairable || isHomePairable) {
          const list = byColorInGroup[item.p.color] ?? [];
          list.push(item);
          byColorInGroup[item.p.color] = list;
        }
      });
      (Object.values(byColorInGroup) as Array<typeof group>).forEach((list) => {
        const sorted = list
          .slice()
          .sort(
            (a, b) =>
              (snapshot.arrivalSeq[a.p.id] ?? 0) - (snapshot.arrivalSeq[b.p.id] ?? 0)
          );
        const pairCount = Math.floor(sorted.length / 2) * 2;
        for (let i = 0; i < pairCount; i++) {
          pairedIdsInGroup.add(sorted[i].p.id);
        }
      });

      const spreadSet = group.length === 2 ? SPREADS_TWO : SPREADS_MULTI;
      group.forEach(({ p, r, c }, idx) => {
        const isInYard = p.step === -1;
        const anim = animCoords[p.id];
        const [sr, sc] =
          !isInYard && !anim && group.length > 1
            ? spreadSet[idx % spreadSet.length]
            : [0, 0];
        const meta = COLOR_META[p.color];
        const rawR = (anim ? anim.r : r) + sr;
        const rawC = (anim ? anim.c : c) + sc;
        const drawR =
          isInYard && !anim
            ? Math.min(meta.yard[0] + 5.15, Math.max(meta.yard[0] + 0.85, rawR))
            : rawR;
        const drawC =
          isInYard && !anim
            ? Math.min(meta.yard[1] + 5.15, Math.max(meta.yard[1] + 0.85, rawC))
            : rawC;
        const lift = anim ? anim.lift : 0;
        const pMain = getMainIndex(p);
        const isPair = pairedIdsInGroup.has(p.id);
        const isSelectable = selectablePieceIds.has(p.id);
        const zIndex = anim ? 66 : isSelectable ? 45 : p.step === 56 ? 32 : 25 + idx;

        pawns.push({
          id: p.id,
          color: p.color,
          drawR,
          drawC,
          lift,
          isAnimating: Boolean(anim),
          isPair,
          isSelectable,
          zIndex,
        });

        if (isPair) {
          pairPoints.push({
            color: p.color,
            key: `${p.color}-${p.step}-${pMain}`,
            x: drawC,
            y: drawR,
          });
        }
      });
    });

    const grouped: Record<string, typeof pairPoints> = {};
    pairPoints.forEach((pt) => {
      grouped[pt.key] = grouped[pt.key] ?? [];
      grouped[pt.key].push(pt);
    });

    const lines = Object.values(grouped)
      .filter((pts) => pts.length >= 2)
      .map((pts, i) => ({
        key: `${pts[0].key}-${i}`,
        x1: pts[0].x,
        y1: pts[0].y,
        x2: pts[1].x,
        y2: pts[1].y,
        stroke: COLOR_META[pts[0].color].hex,
      }));

    return { renderedPawns: pawns, pairLines: lines };
  }, [snapshot.pieces, snapshot.arrivalSeq, activeSet, animCoords, selectablePieceIds]);

  const crownColors = useMemo(() => {
    const showPodium = snapshot.mode === 'three' || snapshot.mode === 'solo';
    if (showPodium) {
      return (Object.keys(snapshot.finishRanks) as Color[]).filter(
        (c) => activeSet.has(c) && (snapshot.finishRanks[c] ?? 9) <= 3
      );
    }
    return snapshot.winnerColors.filter((c) => activeSet.has(c));
  }, [snapshot.mode, snapshot.finishRanks, snapshot.winnerColors, activeSet]);

  useEffect(() => {
    if (!popover || !frameRef.current || !popRef.current) return;
    const frameRect = frameRef.current.getBoundingClientRect();
    const popRect = popRef.current.getBoundingClientRect();
    const popW = Math.min(frameRect.width - 20, popRect.width || 160);
    const popH = Math.min(frameRect.height - 20, popRect.height || 44);
    const pad = 10;
    const anchorX = (popover.boardC / 15) * frameRect.width;
    const anchorY = (popover.boardR / 15) * frameRect.height;

    let leftPx = anchorX - popW / 2;
    let topPx = isTopPlayer ? anchorY + 26 : anchorY - popH - 24;
    if (topPx < pad) topPx = anchorY + 26;
    if (topPx + popH > frameRect.height - pad) topPx = anchorY - popH - 24;
    leftPx = Math.min(Math.max(pad, frameRect.width - popW - pad), Math.max(pad, leftPx));
    topPx = Math.min(Math.max(pad, frameRect.height - popH - pad), Math.max(pad, topPx));
    setPopPos({ left: leftPx, top: topPx });
  }, [popover, isTopPlayer]);

  return (
    <div
      ref={frameRef}
      className="board-frame"
      onClick={() => {
        if (popover) onClosePopover();
      }}
    >
      {/* Main SVG Board */}
      <svg viewBox="0 0 15 15" className="w-full h-full rounded-[18px] block">
        <defs>
          <linearGradient id="goldRimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#d97706" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#78350f" stopOpacity="0.92" />
          </linearGradient>
          <radialGradient id="glassAmberDisc" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.52" />
            <stop offset="58%" stopColor="#d97706" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#78350f" stopOpacity="0.74" />
          </radialGradient>
          <radialGradient id="glassEmeraldDisc" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#a7f3d0" stopOpacity="0.52" />
            <stop offset="58%" stopColor="#059669" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#064e3b" stopOpacity="0.74" />
          </radialGradient>
          <radialGradient id="glassRoseDisc" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#fecdd3" stopOpacity="0.52" />
            <stop offset="58%" stopColor="#dc2626" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#7f1d1d" stopOpacity="0.74" />
          </radialGradient>
          <radialGradient id="glassPurpleDisc" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#bfdbfe" stopOpacity="0.52" />
            <stop offset="58%" stopColor="#2563eb" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0.74" />
          </radialGradient>
        </defs>

        <rect x={0} y={0} width={15} height={15} fill="#0f172a" />

        {/* Main track cells */}
        {MAIN_TRACK.map(([r, c], i) => {
          let fill = '#162033';
          if (i === COLOR_META.purple.startIdx && activeSet.has('purple')) fill = '#2563EB38';
          if (i === COLOR_META.amber.startIdx && activeSet.has('amber')) fill = '#D9770638';
          if (i === COLOR_META.emerald.startIdx && activeSet.has('emerald')) fill = '#05966938';
          if (i === COLOR_META.rose.startIdx && activeSet.has('rose')) fill = '#DC262638';
          return (
            <rect
              key={i}
              x={c}
              y={r}
              width={1}
              height={1}
              fill={fill}
              stroke="rgba(248,250,252,0.52)"
              strokeWidth={0.07}
            />
          );
        })}

        {/* Home lanes */}
        {COLORS.map((color) => {
          const meta = COLOR_META[color];
          const active = activeSet.has(color);
          const isActiveLane =
            active && (color === diceColor || color === ctrlColor) && phase !== 'GAMEOVER';
          return (
            <g key={color}>
              {HOME_LANES[color].map(([r, c], idx) => (
                <rect
                  key={idx}
                  x={c + 0.04}
                  y={r + 0.04}
                  width={0.92}
                  height={0.92}
                  rx={0.1}
                  fill={!active ? '#0f172a' : isActiveLane ? meta.block : meta.dark}
                  opacity={active ? 1 : 0.35}
                  stroke={isActiveLane ? '#fbbf24' : 'rgba(248,250,252,0.48)'}
                  strokeWidth={isActiveLane ? 0.07 : 0.055}
                />
              ))}
            </g>
          );
        })}

        {/* Corner yards */}
        {([
          { color: 'purple', x: 0, y: 0, disc: 'url(#glassPurpleDisc)' },
          { color: 'amber', x: 9, y: 0, disc: 'url(#glassAmberDisc)' },
          { color: 'emerald', x: 9, y: 9, disc: 'url(#glassEmeraldDisc)' },
          { color: 'rose', x: 0, y: 9, disc: 'url(#glassRoseDisc)' },
        ] as const).map((y) => {
          const meta = COLOR_META[y.color];
          const active = activeSet.has(y.color);
          return (
            <g key={y.color} opacity={active ? 1 : 0.28}>
              <rect
                x={y.x + 0.25}
                y={y.y + 0.25}
                width={5.5}
                height={5.5}
                rx={0.8}
                fill="#0b1222"
                stroke={meta.hex}
                strokeWidth={0.14}
              />
              {YARD_OFFSETS.map(([or, oc], idx) => (
                <circle
                  key={idx}
                  cx={y.x + oc}
                  cy={y.y + or}
                  r={0.72}
                  fill={y.disc}
                  stroke="rgba(248,250,252,0.52)"
                  strokeWidth={0.055}
                />
              ))}
            </g>
          );
        })}

        {/* Center finish triangles + gold crown */}
        <g>
          <polygon
            points="6,6 9,6 7.5,7.5"
            fill={activeSet.has('amber') ? COLOR_META.amber.block : '#1e293b'}
            stroke="#020617"
            strokeWidth={0.08}
          />
          <polygon
            points="9,6 9,9 7.5,7.5"
            fill={activeSet.has('emerald') ? COLOR_META.emerald.block : '#1e293b'}
            stroke="#020617"
            strokeWidth={0.08}
          />
          <polygon
            points="9,9 6,9 7.5,7.5"
            fill={activeSet.has('rose') ? COLOR_META.rose.block : '#1e293b'}
            stroke="#020617"
            strokeWidth={0.08}
          />
          <polygon
            points="6,9 6,6 7.5,7.5"
            fill={activeSet.has('purple') ? COLOR_META.purple.block : '#1e293b'}
            stroke="#020617"
            strokeWidth={0.08}
          />
          <g transform="translate(7.5 7.5)">
            <circle
              cx={0}
              cy={0}
              r={0.94}
              fill="#090d16"
              stroke="url(#goldRimGrad)"
              strokeWidth={0.11}
            />
            <path
              d="M-0.56,0.34 L-0.66,-0.24 L-0.36,-0.02 L-0.22,-0.46 L0,-0.12 L0.22,-0.46 L0.36,-0.02 L0.66,-0.24 L0.56,0.34 Z"
              fill="url(#goldRimGrad)"
              stroke="#fef9c3"
              strokeWidth={0.05}
            />
          </g>
        </g>
      </svg>

      {/* Safe Star Icons */}
      <svg
        viewBox="0 0 15 15"
        className="absolute inset-0 w-full h-full pointer-events-none z-10"
        aria-hidden="true"
      >
        {MAIN_TRACK.map(([r, c], i) =>
          SAFE_INDICES.has(i) ? (
            <g key={i} transform={`translate(${c + 0.5} ${r + 0.5})`} opacity="0.96">
              <polygon
                points="0,-0.33 0.095,-0.105 0.34,-0.095 0.145,0.065 0.215,0.31 0,0.17 -0.215,0.31 -0.145,0.065 -0.34,-0.095 -0.095,-0.105"
                fill="#ffffff"
                stroke="#e2e8f0"
                strokeWidth={0.04}
                strokeLinejoin="round"
              />
            </g>
          ) : null
        )}
      </svg>

      {/* Active Yard Glow Overlays */}
      <div className="absolute inset-0 pointer-events-none">
        {COLORS.map((color) => {
          const meta = COLOR_META[color];
          const [r, c] = meta.yard;
          const active = activeSet.has(color);
          const isActive =
            active && (color === diceColor || color === ctrlColor) && phase !== 'GAMEOVER';
          return (
            <div
              key={color}
              className={`absolute rounded-[10.5%] transition-shadow duration-200 ${
                isActive ? `yard-glow-${color}` : ''
              } ${active ? '' : 'opacity-25'}`}
              style={{
                left: `${((c + 0.25) / 15) * 100}%`,
                top: `${((r + 0.25) / 15) * 100}%`,
                width: `${(5.5 / 15) * 100}%`,
                height: `${(5.5 / 15) * 100}%`,
                border: `2px solid ${meta.hex}`,
              }}
            />
          );
        })}
      </div>

      {/* Pair connector lines */}
      <svg
        viewBox="0 0 15 15"
        className="absolute inset-0 w-full h-full pointer-events-none z-20"
        aria-hidden="true"
      >
        {pairLines.map((line) => (
          <line
            key={line.key}
            x1={line.x1}
            y1={line.y1}
            x2={line.x2}
            y2={line.y2}
            stroke={line.stroke}
            strokeWidth={0.18}
            strokeLinecap="round"
          />
        ))}
      </svg>

      {/* Pawns layer */}
      <div className="absolute inset-0 z-30">
        {renderedPawns.map((pawn) => (
          <button
            key={pawn.id}
            type="button"
            disabled={!pawn.isSelectable}
            onClick={(e) => {
              e.stopPropagation();
              if (pawn.isSelectable) {
                onPieceClick(pawn.id, pawn.drawC, pawn.drawR);
              }
            }}
            aria-label={`${dict.colors[pawn.color]} pawn`}
            className={`pawn-token absolute w-[6.8%] h-[6.8%] flex items-center justify-center focus-visible:outline-none ${
              pawn.isSelectable ? 'selectable' : 'pointer-events-none'
            } ${pawn.isAnimating ? 'moving-glow' : ''}`}
            style={{
              left: `${(pawn.drawC / 15) * 100}%`,
              top: `${(pawn.drawR / 15) * 100}%`,
              zIndex: pawn.zIndex,
              transform: pawn.isAnimating
                ? `translate(-50%, ${-50 - pawn.lift * 22}%) scale(${(
                    1.12 +
                    pawn.lift * 0.25
                  ).toFixed(3)})`
                : undefined,
            }}
          >
            <PawnGlyph color={pawn.color} isPair={pawn.isPair} />
          </button>
        ))}
      </div>

      {/* Winner crowns overlay */}
      <div className="absolute inset-0 pointer-events-none z-40">
        {crownColors.map((color) => {
          const [yr, yc] = COLOR_META[color].yard;
          const rank = snapshot.finishRanks[color];
          const showRank = (snapshot.mode === 'three' || snapshot.mode === 'solo') && rank;
          return (
            <div
              key={color}
              className="winner-crown-badge w-[18%] h-[18%] flex flex-col items-center justify-center"
              style={{
                left: `${((yc + 3) / 15) * 100}%`,
                top: `${((yr + 3) / 15) * 100}%`,
              }}
            >
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <circle
                  cx="32"
                  cy="32"
                  r="25"
                  fill="rgba(9,13,22,0.88)"
                  stroke="#fbbf24"
                  strokeWidth="3"
                />
                <path
                  d="M14 40 L11 21 L23 30 L32 14 L41 30 L53 21 L50 40 Z"
                  fill="#fbbf24"
                />
                {showRank ? (
                  <text
                    x="32"
                    y="52"
                    textAnchor="middle"
                    fill="#fef08a"
                    fontSize="11"
                    fontWeight="700"
                  >
                    {dict.rankOrdinal(rank)}
                  </text>
                ) : null}
              </svg>
            </div>
          );
        })}
      </div>

      {/* Board mini fireworks */}
      <FireworksCanvas active={false} fullScreen={false} burstKey={miniBurst} />

      {/* Tabletop Move Selection Popover */}
      {popover && (
        <div
          ref={popRef}
          className={`move-popover ${isTopPlayer ? 'flipped-player' : ''}`}
          style={{ left: `${popPos.left}px`, top: `${popPos.top}px` }}
          onClick={(e) => e.stopPropagation()}
        >
          {popover.moves
            .slice()
            .sort((a, b) => {
              if (Boolean(a.isCombo) !== Boolean(b.isCombo)) {
                return a.isCombo ? 1 : -1;
              }
              return a.type !== b.type
                ? a.type === 'pair'
                  ? -1
                  : 1
                : b.roll - a.roll || a.rollIdx - b.rollIdx;
            })
            .map((m, idx) => {
              const hasPairAndSingle =
                popover.moves.some((x) => !x.isCombo && x.type === 'pair') &&
                popover.moves.some((x) => !x.isCombo && x.type === 'single');
              const label = m.isCombo
                ? `${m.roll}`
                : m.type === 'pair'
                ? `${dict.pair} ${m.roll}`
                : hasPairAndSingle
                ? `${dict.single} ${m.roll}`
                : `${m.roll}`;
              const btnClass = m.isCombo
                ? 'px-2.5 py-1.5 rounded-lg text-xs font-extrabold bg-red-600 hover:bg-red-500 text-white border border-red-300/85 shadow-sm transition whitespace-nowrap cursor-pointer tabular-nums'
                : m.type === 'pair'
                ? 'px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/25 hover:bg-amber-400 text-amber-100 hover:text-slate-950 border border-amber-400/75 transition whitespace-nowrap cursor-pointer tabular-nums'
                : 'px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-700/80 hover:bg-white text-white hover:text-slate-950 border border-slate-500/80 transition whitespace-nowrap cursor-pointer tabular-nums';
              return (
                <button
                  key={`${m.isCombo ? 'combo' : m.type}-${m.roll}-${idx}`}
                  type="button"
                  onClick={() => onSelectPopoverMove(m)}
                  className={btnClass}
                >
                  {label}
                </button>
              );
            })}
          <button
            type="button"
            onClick={onClosePopover}
            aria-label={dict.close}
            className="p-1 rounded-lg text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
