import { useState } from 'react';
import { Bot, HardDrive, Play, Trash2, User } from 'lucide-react';
import { COLOR_META, COLORS } from '../game/constants';
import type { Dictionary } from '../game/constants';
import { getActiveColors } from '../game/rules';
import { countProgressScore, formatSavedTime } from '../game/storage';
import type { GameMode, Language, SaveSlotsState, SeatsMap, SlotId } from '../types/ludo';
import { MiniBoardPreview } from './MiniBoardPreview';

interface SetupLobbyProps {
  mode: GameMode;
  seats: SeatsMap;
  slots: SaveSlotsState;
  lang: Language;
  dict: Dictionary;
  onSelectMode: (mode: GameMode) => void;
  onToggleSeat: (color: (typeof COLORS)[number]) => void;
  onStartNew: (targetSlot: SlotId) => void;
  onResumeSlot: (slotId: SlotId) => void;
  onDeleteSlot: (slotId: SlotId) => void;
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
  lang,
  dict,
  onSelectMode,
  onToggleSeat,
  onStartNew,
  onResumeSlot,
  onDeleteSlot,
}: SetupLobbyProps) {
  const [confirmDelete, setConfirmDelete] = useState<SlotId | null>(null);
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
    <main className="flex-1 w-full max-w-5xl mx-auto flex flex-col justify-center px-4 py-6 sm:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: New Match Setup */}
        <section className="lg:col-span-7 rounded-2xl bg-[#0e1626]/92 border border-amber-400/20 p-5 sm:p-7 flex flex-col justify-between gap-6">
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
                    <div className="text-sm font-bold text-white">{m.label}</div>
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

        {/* Right: 2-Slot Cache Memory */}
        <section className="lg:col-span-5 rounded-2xl bg-[#0e1626]/92 border border-slate-800 p-5 sm:p-6 flex flex-col gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{dict.savedGamesTitle}</span>
            </h2>
            <p className="text-xs text-slate-400">{dict.savedGamesSub}</p>
          </div>

          <div className="flex-1 flex flex-col gap-3">
            {([1, 2] as SlotId[]).map((slotId) => {
              const record = slots[slotId];
              const turnColor = record ? COLORS[record.snapshot.turnIdx] : null;
              const isFinished = record?.snapshot.phase === 'GAMEOVER';

              return (
                <div
                  key={slotId}
                  className="flex-1 rounded-xl p-4 bg-[#0b1222] border border-slate-800 flex items-center gap-3.5"
                >
                  {record ? (
                    <MiniBoardPreview snapshot={record.snapshot} size={76} />
                  ) : (
                    <div className="w-[76px] h-[76px] rounded-lg border border-dashed border-slate-700/80 bg-slate-900/40 flex items-center justify-center text-slate-600 shrink-0">
                      <HardDrive className="w-5 h-5" />
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">
                        {dict.slotLabel(slotId)}
                      </span>
                      {record && (
                        <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                          {formatSavedTime(record.savedAt, lang)}
                        </span>
                      )}
                    </div>

                    {record ? (
                      <>
                        <div className="text-xs text-slate-300 tabular-nums flex flex-wrap items-center gap-x-1.5">
                          <span>{getModeTitle(record.snapshot.mode, dict)}</span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span>{countProgressScore(record.snapshot)}</span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className={isFinished ? 'text-amber-300' : 'text-emerald-300'}>
                            {isFinished ? dict.finishedStatus : dict.ongoingStatus}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums flex flex-wrap items-center gap-x-1.5">
                          {turnColor && !isFinished && (
                            <>
                              <span>
                                {dict.turnLabel}:{' '}
                                <strong style={{ color: COLOR_META[turnColor].hex }}>
                                  {dict.colors[turnColor]}
                                </strong>
                              </span>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                            </>
                          )}
                          <span>{dict.movesCount(record.snapshot.moveCounter)}</span>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onResumeSlot(slotId)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer whitespace-nowrap"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>{dict.resume}</span>
                          </button>

                          {confirmDelete === slotId ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDelete(null);
                                  onDeleteSlot(slotId);
                                }}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white transition cursor-pointer whitespace-nowrap"
                              >
                                {dict.confirmDelete}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(null)}
                                className="px-2 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-800 transition cursor-pointer whitespace-nowrap"
                              >
                                {dict.cancel}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(slotId)}
                              aria-label={dict.deleteSlot}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-300 hover:bg-red-950/40 transition cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="space-y-1">
                        <div className="text-xs font-medium text-slate-400">{dict.emptySlot}</div>
                        <p className="text-[11px] text-slate-500">{dict.emptySlotHint}</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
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
