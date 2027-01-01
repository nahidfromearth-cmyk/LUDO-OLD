import { useState } from 'react';
import { Bot, User } from 'lucide-react';
import { COLOR_META, COLORS } from '../game/constants';
import type { Dictionary } from '../game/constants';
import { getActiveColors } from '../game/rules';
import { countProgressScore } from '../game/storage';
import type { GameMode, SaveSlotsState, SeatsMap, SlotId } from '../types/ludo';

interface SetupLobbyProps {
  mode: GameMode;
  seats: SeatsMap;
  slots: SaveSlotsState;
  dict: Dictionary;
  onSelectMode: (mode: GameMode) => void;
  onToggleSeat: (color: (typeof COLORS)[number]) => void;
  onStartNew: (targetSlot: SlotId) => void;
}

function getModeTitle(mode: GameMode, dict: Dictionary): string {
  if (mode === 'team') return dict.modeTeam;
  if (mode === 'solo') return dict.modeSolo;
  if (mode === 'three') return dict.modeThree;
  return dict.modeTwo;
}

export function SetupLobby({
  mode,
  seats,
  slots,
  dict,
  onSelectMode,
  onToggleSeat,
  onStartNew,
}: SetupLobbyProps) {
  const [overwritePromptOpen, setOverwritePromptOpen] = useState(false);

  const activeSet = new Set(getActiveColors(mode));
  const bothOccupied = Boolean(slots[1] && slots[2]);

  const handleStartClick = () => {
    if (!slots[1]) {
      onStartNew(1);
    } else if (!slots[2]) {
      onStartNew(2);
    } else {
      setOverwritePromptOpen(true);
    }
  };

  const modes: Array<{ id: GameMode; label: string; dots: string[]; vsAfter?: number }> = [
    {
      id: 'team',
      label: dict.modeTeam,
      dots: ['#2563EB', '#059669', '#D97706', '#DC2626'],
      vsAfter: 1,
    },
    {
      id: 'solo',
      label: dict.modeSolo,
      dots: ['#2563EB', '#D97706', '#059669', '#DC2626'],
    },
    {
      id: 'three',
      label: dict.modeThree,
      dots: ['#2563EB', '#D97706', '#059669'],
    },
    {
      id: 'two',
      label: dict.modeTwo,
      dots: ['#2563EB', '#059669'],
      vsAfter: 0,
    },
  ];

  return (
    <main className="safe-bottom flex-1 w-full max-w-2xl mx-auto flex flex-col justify-center px-3 sm:px-4 py-4 sm:py-8">
      <div className="w-full">
        {/* New Match Setup */}
        <section className="w-full rounded-2xl bg-[#0e1626]/92 border border-amber-400/20 p-5 sm:p-7 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="space-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {dict.newGameHeading}
              </h1>
              <p className="text-sm text-slate-400">{dict.setupSubtitle}</p>
            </div>

            {/* Mode Grid */}
            <div className="grid grid-cols-2 gap-3">
              {modes.map((m) => {
                const selected = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMode(m.id)}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      selected
                        ? 'border-amber-400/80 bg-amber-500/10'
                        : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-[13px] sm:text-sm font-bold text-white leading-snug">{m.label}</div>
                    <div className="flex items-center gap-1.5 mt-2">
                      {m.dots.map((hex, i) => (
                        <span key={i} className="inline-flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ background: hex }}
                          />
                          {m.vsAfter === i && (
                            <span className="text-[11px] text-slate-500">vs</span>
                          )}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Seats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {COLORS.map((color) => {
                const meta = COLOR_META[color];
                const active = activeSet.has(color);
                const isBot = seats[color].isBot;
                return (
                  <div
                    key={color}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/75 border border-slate-800/90 ${
                      active ? '' : 'opacity-40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ background: meta.hex }}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {dict.colors[color]}
                        </div>
                        <div className="text-xs text-slate-400">
                          {!active
                            ? dict.inactiveLabel
                            : mode === 'team'
                            ? `${dict.teamPrefix} ${meta.team}`
                            : dict.soloLabel}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!active}
                      onClick={() => onToggleSeat(color)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer disabled:cursor-default whitespace-nowrap shrink-0 ${
                        isBot
                          ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                          : 'bg-amber-500/20 border-amber-400/70 text-amber-200 hover:bg-amber-500/30'
                      }`}
                    >
                      {isBot ? <Bot className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                      <span>{isBot ? dict.bot : dict.human}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartClick}
            className="w-full py-3.5 px-6 rounded-xl font-display font-bold text-base text-slate-950 bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500 hover:brightness-105 active:scale-[0.99] transition cursor-pointer shadow-lg shadow-amber-950/40"
          >
            {dict.start}
          </button>
        </section>
      </div>

      {/* Overwrite prompt when both cache slots are full */}
      {bothOccupied && overwritePromptOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setOverwritePromptOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#10192b] border border-slate-700 p-5 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-white">
                {dict.overwriteStartTitle}
              </h3>
              <p className="text-sm text-slate-400">{dict.overwriteStartDesc}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {([1, 2] as SlotId[]).map((slotId) => {
                const record = slots[slotId];
                return (
                  <button
                    key={slotId}
                    type="button"
                    onClick={() => {
                      setOverwritePromptOpen(false);
                      onStartNew(slotId);
                    }}
                    className="p-3 rounded-xl bg-[#0b1222] hover:bg-amber-500/15 border border-slate-700 hover:border-amber-400/70 transition text-left space-y-1 cursor-pointer"
                  >
                    <div className="text-sm font-bold text-white">
                      {dict.startInSlot(slotId)}
                    </div>
                    {record && (
                      <div className="text-xs text-slate-400 tabular-nums">
                        {getModeTitle(record.snapshot.mode, dict)} ·{' '}
                        {countProgressScore(record.snapshot)}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setOverwritePromptOpen(false)}
              className="w-full py-2.5 rounded-xl text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
            >
              {dict.cancel}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
