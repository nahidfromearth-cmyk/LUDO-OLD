import { useState } from 'react';
import { HardDrive, Play, Save, Trash2, X } from 'lucide-react';
import { COLOR_META, COLORS } from '../game/constants';
import type { Dictionary } from '../game/constants';
import { countProgressScore, formatSavedTime } from '../game/storage';
import type { GameMode, Language, SaveSlotsState, SlotId } from '../types/ludo';
import { MiniBoardPreview } from './MiniBoardPreview';

interface SaveSlotsModalProps {
  open: boolean;
  slots: SaveSlotsState;
  activeSlotId: SlotId | null;
  lang: Language;
  dict: Dictionary;
  canSaveCurrent: boolean;
  onClose: () => void;
  onSaveToSlot: (slotId: SlotId) => void;
  onLoadSlot: (slotId: SlotId) => void;
  onDeleteSlot: (slotId: SlotId) => void;
}

function modeLabel(mode: GameMode, dict: Dictionary): string {
  if (mode === 'team') return dict.modeTeam;
  if (mode === 'solo') return dict.modeSolo;
  if (mode === 'three') return dict.modeThree;
  return dict.modeTwo;
}

export function SaveSlotsModal({
  open,
  slots,
  activeSlotId,
  lang,
  dict,
  canSaveCurrent,
  onClose,
  onSaveToSlot,
  onLoadSlot,
  onDeleteSlot,
}: SaveSlotsModalProps) {
  const [confirmDelete, setConfirmDelete] = useState<SlotId | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState<SlotId | null>(null);

  if (!open) return null;

  const slotIds: SlotId[] = [1, 2];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => {
        setConfirmDelete(null);
        setConfirmOverwrite(null);
        onClose();
      }}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[#10192b] border border-slate-700/80 p-5 sm:p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-amber-400" />
              <span>{dict.savedGamesTitle}</span>
            </h2>
            <p className="text-xs text-slate-400">{dict.savedGamesSub}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={dict.close}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {slotIds.map((slotId) => {
            const record = slots[slotId];
            const isBound = activeSlotId === slotId;
            const turnColor = record ? COLORS[record.snapshot.turnIdx] : null;
            const isFinished = record?.snapshot.phase === 'GAMEOVER';

            return (
              <div
                key={slotId}
                className={`rounded-xl p-4 bg-[#0b1222] border transition ${
                  isBound ? 'border-amber-400/70' : 'border-slate-800'
                }`}
              >
                <div className="flex items-center gap-4">
                  {record ? (
                    <MiniBoardPreview snapshot={record.snapshot} size={74} />
                  ) : (
                    <div className="w-[74px] h-[74px] rounded-lg border border-dashed border-slate-700 bg-slate-900/50 flex items-center justify-center text-slate-600 shrink-0">
                      <HardDrive className="w-5 h-5" />
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">
                        {dict.slotLabel(slotId)}
                        {isBound && (
                          <span className="ml-2 text-xs font-medium text-amber-300">
                            · {dict.activeSlotLabel(slotId)}
                          </span>
                        )}
                      </span>
                      {record && (
                        <span className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums">
                          {formatSavedTime(record.savedAt, lang)}
                        </span>
                      )}
                    </div>

                    {record ? (
                      <>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300 tabular-nums">
                          <span>{modeLabel(record.snapshot.mode, dict)}</span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span>{countProgressScore(record.snapshot)}</span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className={isFinished ? 'text-amber-300' : 'text-emerald-300'}>
                            {isFinished ? dict.finishedStatus : dict.ongoingStatus}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 tabular-nums">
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
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span>
                            {record.autoSaved ? dict.autoSaved : dict.manualSaved}
                          </span>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">{dict.emptySlotHint}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {canSaveCurrent && (
                        confirmOverwrite === slotId ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmOverwrite(null);
                                onSaveToSlot(slotId);
                              }}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer whitespace-nowrap"
                            >
                              {dict.confirmOverwrite}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmOverwrite(null)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition cursor-pointer whitespace-nowrap"
                            >
                              {dict.cancel}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (record && !isBound) {
                                setConfirmOverwrite(slotId);
                                setConfirmDelete(null);
                              } else {
                                onSaveToSlot(slotId);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/20 hover:bg-amber-500 text-amber-200 hover:text-slate-950 border border-amber-400/50 transition cursor-pointer whitespace-nowrap"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>
                              {record && !isBound ? dict.overwriteSave : dict.saveHere}
                            </span>
                          </button>
                        )
                      )}

                      {record && !isBound && (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDelete(null);
                            setConfirmOverwrite(null);
                            onLoadSlot(slotId);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition cursor-pointer whitespace-nowrap shadow-sm"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>{dict.resume}</span>
                        </button>
                      )}

                      {record && (
                        confirmDelete === slotId ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDelete(null);
                                onDeleteSlot(slotId);
                              }}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white transition cursor-pointer whitespace-nowrap"
                            >
                              {dict.confirmDelete}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(null)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition cursor-pointer whitespace-nowrap"
                            >
                              {dict.cancel}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDelete(slotId);
                              setConfirmOverwrite(null);
                            }}
                            aria-label={dict.deleteSlot}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-red-300 hover:bg-red-950/40 transition cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{dict.deleteSlot}</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
