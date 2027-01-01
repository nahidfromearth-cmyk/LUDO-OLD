import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crown,
  HardDrive,
  Home,
  Music,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DiceControl } from './components/DiceControl';
import { FireworksCanvas } from './components/FireworksCanvas';
import { LudoBoard } from './components/LudoBoard';
import { SaveSlotsModal } from './components/SaveSlotsModal';
import { SetupLobby } from './components/SetupLobby';
import { AudioFX } from './game/audio';
import { COLOR_META, COLORS, I18N, SAFE_INDICES } from './game/constants';
import {
  analyzeSquareGroups,
  areSameTeam,
  buildComboMoveForPiece,
  cleanupSquareTrackingMutable,
  computeValidMoves,
  fairDiceRoll,
  findBrokenTeamPairUnderOpponentSingle,
  getActiveColors,
  getEffectiveController,
  getMainIndex,
  getOpponentPairSignatureAt,
  getPartnerColor,
  getPieceCoord,
  getPiecesAtMainIdx,
  getSameColorHomeLaneTriple,
  getSameColorTriplePawnsAt,
  hasOnlyPairedPawns,
  hasSingleUnambiguousMove,
  isColorActive,
  isColorFinished,
  isPairMainIndex,
  isSoloMode,
  pickBotMove,
  recordArrivalMutable,
  shouldBoostSix,
  teamOf,
  weightedDiceRoll,
} from './game/rules';
import {
  cloneSnapshot,
  createFreshSnapshot,
  deleteSaveSlot,
  loadSaveSlots,
  writeSaveSlot,
} from './game/storage';
import type {
  AnimCoord,
  Color,
  GameMode,
  GamePhase,
  GameSnapshot,
  Language,
  SaveSlotsState,
  SeatsMap,
  SlotId,
  ValidMove,
} from './types/ludo';

type Screen = 'LOBBY' | 'GAME';

interface PopoverState {
  pieceId: number;
  moves: ValidMove[];
  boardC: number;
  boardR: number;
}

const DEFAULT_SEATS: SeatsMap = {
  purple: { isBot: false },
  amber: { isBot: false },
  emerald: { isBot: false },
  rose: { isBot: false },
};

function sleep(ms: number): Promise<void> {
  return new Promise((res) => window.setTimeout(res, ms));
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('LOBBY');
  const [lang, setLang] = useState<Language>('en');
  const [lobbyMode, setLobbyMode] = useState<GameMode>('team');
  const [lobbySeats, setLobbySeats] = useState<SeatsMap>(DEFAULT_SEATS);
  const [slots, setSlots] = useState<SaveSlotsState>(() => loadSaveSlots());
  const [activeSlotId, setActiveSlotId] = useState<SlotId | null>(null);

  const [snapshot, setSnapshot] = useState<GameSnapshot>(() =>
    createFreshSnapshot('team', DEFAULT_SEATS, 'en')
  );
  const [phase, setPhase] = useState<GamePhase>('ROLL');
  const [rollingColor, setRollingColor] = useState<Color | null>(null);
  const [animCoords, setAnimCoords] = useState<Record<number, AnimCoord>>({});
  const [validMoves, setValidMoves] = useState<ValidMove[]>([]);
  const [rollFilterIdx, setRollFilterIdx] = useState<number | null>(null);
  const [popover, setPopover] = useState<PopoverState | null>(null);
  const [miniBurst, setMiniBurst] = useState<{ id: number; colorHex: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [soundOn, setSoundOn] = useState(true);
  const [musicOn, setMusicOn] = useState(true);
  const [savesModalOpen, setSavesModalOpen] = useState(false);
  const [lobbyConfirmOpen, setLobbyConfirmOpen] = useState(false);

  // Authoritative refs for async animations, timers & cancellation
  const snapRef = useRef<GameSnapshot>(snapshot);
  const phaseRef = useRef<GamePhase>(phase);
  const langRef = useRef<Language>(lang);
  const activeSlotRef = useRef<SlotId | null>(activeSlotId);
  const sessionRef = useRef<number>(0);
  const botTimerRef = useRef<number | null>(null);
  const watchdogRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const burstIdRef = useRef<number>(0);

  const dict = I18N[lang];

  useEffect(() => {
    langRef.current = lang;
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    activeSlotRef.current = activeSlotId;
  }, [activeSlotId]);

  const clearTimers = useCallback(() => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    if (watchdogRef.current !== null) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }, []);

  useEffect(() => {
    AudioFX.setLobbyMusic(true);
    return () => {
      sessionRef.current += 1;
      clearTimers();
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      AudioFX.cleanup();
    };
  }, [clearTimers]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const commitSnapshot = useCallback((nextSnap: GameSnapshot, nextPhase?: GamePhase) => {
    const cloned = cloneSnapshot(nextSnap);
    snapRef.current = cloned;
    setSnapshot(cloned);
    if (nextPhase !== undefined) {
      phaseRef.current = nextPhase;
      setPhase(nextPhase);
    }
  }, []);

  const autoSaveCurrent = useCallback((snap: GameSnapshot) => {
    const bound = activeSlotRef.current;
    if (!bound) return;
    const updated = writeSaveSlot(bound, { ...snap, lang: langRef.current }, true);
    setSlots(updated);
  }, []);

  // Helper: animate hop(s) smoothly via requestAnimationFrame
  const animateHop = useCallback(
    (
      piecesToAnim: GameSnapshot['pieces'],
      fromSteps: number[],
      toSteps: number[],
      session: number,
      duration = 155
    ): Promise<boolean> => {
      return new Promise((resolve) => {
        const startCoords = piecesToAnim.map((p, i) =>
          getPieceCoord({ ...p, step: fromSteps[i] })
        );
        const endCoords = piecesToAnim.map((p, i) =>
          getPieceCoord({ ...p, step: toSteps[i] })
        );
        const t0 = performance.now();

        const frame = (now: number) => {
          if (session !== sessionRef.current) {
            setAnimCoords({});
            resolve(false);
            return;
          }
          const tNorm = Math.min(1, (now - t0) / duration);
          const ease = 1 - Math.pow(1 - tNorm, 3);
          const arc = Math.sin(tNorm * Math.PI);
          const nextCoords: Record<number, AnimCoord> = {};
          piecesToAnim.forEach((p, i) => {
            nextCoords[p.id] = {
              r: startCoords[i][0] + (endCoords[i][0] - startCoords[i][0]) * ease,
              c: startCoords[i][1] + (endCoords[i][1] - startCoords[i][1]) * ease,
              lift: arc,
            };
          });
          setAnimCoords(nextCoords);

          if (tNorm < 1) {
            requestAnimationFrame(frame);
          } else {
            setAnimCoords({});
            resolve(true);
          }
        };
        requestAnimationFrame(frame);
      });
    },
    []
  );

  // Helper: animate captured pawn gliding smoothly back to yard
  const animateCaptureReturn = useCallback(
    async (
      snap: GameSnapshot,
      opponents: GameSnapshot['pieces'],
      session: number
    ): Promise<boolean> => {
      if (!opponents.length) return true;
      AudioFX.captureGlide();
      const startCoords = opponents.map((p) => getPieceCoord(p));
      const endCoords = opponents.map((p) => getPieceCoord({ ...p, step: -1 }));

      const ok = await new Promise<boolean>((resolve) => {
        const t0 = performance.now();
        const duration = 520;
        const frame = (now: number) => {
          if (session !== sessionRef.current) {
            setAnimCoords({});
            resolve(false);
            return;
          }
          const tNorm = Math.min(1, (now - t0) / duration);
          const ease =
            tNorm < 0.5
              ? 4 * tNorm * tNorm * tNorm
              : 1 - Math.pow(-2 * tNorm + 2, 3) / 2;
          const lift = Math.sin(tNorm * Math.PI) * 1.1;
          const nextCoords: Record<number, AnimCoord> = {};
          opponents.forEach((p, i) => {
            nextCoords[p.id] = {
              r: startCoords[i][0] + (endCoords[i][0] - startCoords[i][0]) * ease,
              c: startCoords[i][1] + (endCoords[i][1] - startCoords[i][1]) * ease,
              lift,
            };
          });
          setAnimCoords(nextCoords);

          if (tNorm < 1) {
            requestAnimationFrame(frame);
          } else {
            setAnimCoords({});
            resolve(true);
          }
        };
        requestAnimationFrame(frame);
      });

      if (!ok) return false;
      AudioFX.capturePlop();
      opponents.forEach((p) => {
        const target = snap.pieces.find((x) => x.id === p.id);
        if (target) target.step = -1;
        delete snap.stackedOnPairKeys[p.id];
        delete snap.arrivalSeq[p.id];
      });
      commitSnapshot(snap);
      return true;
    },
    [commitSnapshot]
  );

  // Forward refs so mutual turn/bot/move/roll functions never suffer stale closures
  const triggerRollRef = useRef<(color: Color) => Promise<void>>(async () => {});
  const executeMoveRef = useRef<(move: ValidMove) => Promise<void>>(async () => {});
  const advanceTurnRef = useRef<(snap: GameSnapshot) => void>(() => {});

  const modalOpenRef = useRef<boolean>(false);
  const appHiddenRef = useRef<boolean>(typeof document !== 'undefined' ? document.hidden : false);
  const resumeBotAfterModalRef = useRef<() => void>(() => {});

  useEffect(() => {
    const isOpen = savesModalOpen || lobbyConfirmOpen;
    modalOpenRef.current = isOpen;
    if (isOpen) {
      clearTimers();
    } else if (
      !appHiddenRef.current &&
      screen === 'GAME' &&
      phaseRef.current !== 'GAMEOVER' &&
      phaseRef.current !== 'ANIMATING'
    ) {
      resumeBotAfterModalRef.current();
    }
  }, [savesModalOpen, lobbyConfirmOpen, screen, clearTimers]);

  useEffect(() => {
    const handleVisibility = () => {
      const hidden = document.hidden;
      appHiddenRef.current = hidden;
      if (hidden) {
        clearTimers();
        AudioFX.pause();
      } else {
        AudioFX.resume();
        if (
          !modalOpenRef.current &&
          screen === 'GAME' &&
          phaseRef.current !== 'GAMEOVER' &&
          phaseRef.current !== 'ANIMATING'
        ) {
          resumeBotAfterModalRef.current();
        }
      }
    };
    const handlePageHide = () => {
      appHiddenRef.current = true;
      clearTimers();
      AudioFX.pause();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [clearTimers, screen]);

  const scheduleBotIfNeeded = useCallback(
    (snap: GameSnapshot, currentPhase: GamePhase) => {
      clearTimers();
      if (
        currentPhase === 'GAMEOVER' ||
        currentPhase === 'ANIMATING' ||
        modalOpenRef.current ||
        appHiddenRef.current
      ) {
        return;
      }
      const session = sessionRef.current;
      const diceColor = COLORS[snap.turnIdx];
      const ctrlColor = getEffectiveController(snap.mode, snap.pieces, diceColor);
      const isBot = snap.seats[ctrlColor].isBot;

      const runStep = () => {
        if (session !== sessionRef.current || modalOpenRef.current || appHiddenRef.current) return;
        const curSnap = snapRef.current;
        const curPhase = phaseRef.current;
        if (curPhase === 'GAMEOVER' || curPhase === 'ANIMATING') return;

        const curDice = COLORS[curSnap.turnIdx];
        const curCtrl = getEffectiveController(curSnap.mode, curSnap.pieces, curDice);
        const curDict = I18N[langRef.current];

        if (curPhase === 'SELECT') {
          const moves = computeValidMoves(curSnap, curDict.pair);
          if (!moves.length) {
            curSnap.rollQueue = [];
            setValidMoves([]);
            advanceTurnRef.current(curSnap);
            return;
          }
          if (hasSingleUnambiguousMove(moves)) {
            void executeMoveRef.current(moves[0]);
            return;
          }
          if (curSnap.seats[curCtrl].isBot) {
            const best = pickBotMove(curSnap, moves);
            void executeMoveRef.current(best);
          }
          return;
        }

        if (curPhase === 'ROLL' && curSnap.seats[curCtrl].isBot) {
          void triggerRollRef.current(curDice);
        }
      };

      if (isBot) {
        botTimerRef.current = window.setTimeout(runStep, 480);
      }

      watchdogRef.current = window.setTimeout(() => {
        if (session !== sessionRef.current || modalOpenRef.current || appHiddenRef.current) return;
        const curPhase = phaseRef.current;
        if (curPhase === 'GAMEOVER' || curPhase === 'ANIMATING') return;
        const curSnap = snapRef.current;
        const curDice = COLORS[curSnap.turnIdx];
        const curCtrl = getEffectiveController(curSnap.mode, curSnap.pieces, curDice);
        if (curPhase === 'SELECT') {
          const moves = computeValidMoves(curSnap, I18N[langRef.current].pair);
          if (!moves.length || hasSingleUnambiguousMove(moves) || curSnap.seats[curCtrl].isBot) {
            runStep();
          }
        } else if (curPhase === 'ROLL' && curSnap.seats[curCtrl].isBot) {
          runStep();
        }
      }, 2800);
    },
    [clearTimers]
  );

  resumeBotAfterModalRef.current = () => {
    scheduleBotIfNeeded(snapRef.current, phaseRef.current);
  };

  const recordFinishIfNeeded = useCallback((snap: GameSnapshot, color: Color) => {
    if (
      isColorActive(snap.mode, color) &&
      isColorFinished(snap.pieces, color) &&
      !snap.finishRanks[color]
    ) {
      const rank = snap.finishOrder.length + 1;
      snap.finishOrder.push(color);
      snap.finishRanks[color] = rank;
    }
  }, []);

  const finishGame = useCallback(
    (snap: GameSnapshot, winnerColors: Color[], label: string) => {
      setPopover(null);
      clearTimers();
      snap.winnerColors = winnerColors;
      snap.phase = 'GAMEOVER';
      setValidMoves([]);
      setRollFilterIdx(null);
      commitSnapshot(snap, 'GAMEOVER');
      // Auto-remove completed match from the 2-slot cache memory
      const bound = activeSlotRef.current;
      if (bound) {
        const updated = deleteSaveSlot(bound);
        setSlots(updated);
        activeSlotRef.current = null;
        setActiveSlotId(null);
      }
      AudioFX.win();
      showToast(I18N[langRef.current].crownWinner(label));
    },
    [clearTimers, commitSnapshot, showToast]
  );

  const checkWinner = useCallback(
    (snap: GameSnapshot): boolean => {
      const d = I18N[langRef.current];
      if (snap.mode === 'team') {
        const teamA = snap.pieces.filter(
          (p) => COLOR_META[p.color].team === 'A' && p.step === 56
        ).length;
        const teamB = snap.pieces.filter(
          (p) => COLOR_META[p.color].team === 'B' && p.step === 56
        ).length;
        if (teamA >= 8) {
          finishGame(snap, ['purple', 'emerald'], `${d.teamPrefix} A`);
          return true;
        }
        if (teamB >= 8) {
          finishGame(snap, ['amber', 'rose'], `${d.teamPrefix} B`);
          return true;
        }
      } else {
        const active = getActiveColors(snap.mode);
        active.forEach((c) => recordFinishIfNeeded(snap, c));
        const unfinished = active.filter((c) => !isColorFinished(snap.pieces, c));
        if (unfinished.length === 1 && !snap.finishRanks[unfinished[0]]) {
          snap.finishOrder.push(unfinished[0]);
          snap.finishRanks[unfinished[0]] = snap.finishOrder.length;
        }
        const finishedCount = active.filter((c) => isColorFinished(snap.pieces, c)).length;
        if (active.length - finishedCount <= 1 && snap.finishOrder.length >= 1) {
          const first = snap.finishOrder[0];
          finishGame(snap, [first], `${d.colors[first]} (${d.rankOrdinal(1)})`);
          return true;
        }
      }
      return false;
    },
    [finishGame, recordFinishIfNeeded]
  );

  const advanceTurn = useCallback(
    (snap: GameSnapshot) => {
      setPopover(null);
      clearTimers();
      let attempts = 0;
      do {
        snap.turnIdx = (snap.turnIdx + 1) % 4;
        attempts += 1;
      } while (
        attempts < 4 &&
        (!isColorActive(snap.mode, COLORS[snap.turnIdx]) ||
          (snap.mode !== 'team' && isColorFinished(snap.pieces, COLORS[snap.turnIdx])))
      );
      snap.rollQueue = [];
      snap.selectedRollIdx = 0;
      snap.consecutiveSixes = 0;
      snap.tripleSixSequence = [];
      snap.phase = 'ROLL';
      setValidMoves([]);
      setRollFilterIdx(null);
      commitSnapshot(snap, 'ROLL');
      autoSaveCurrent(snap);
      scheduleBotIfNeeded(snap, 'ROLL');
    },
    [autoSaveCurrent, clearTimers, commitSnapshot, scheduleBotIfNeeded]
  );

  const checkPairPenaltyOnTurnStart = useCallback(
    async (
      snap: GameSnapshot,
      actorColor: Color,
      session: number
    ): Promise<boolean> => {
      const actorTeam = teamOf(snap.mode, actorColor);
      if (snap.rollQueue.some((r) => r % 2 === 0)) return false;

      for (let m = 0; m < 52; m++) {
        if (SAFE_INDICES.has(m)) continue;
        const atSq = getPiecesAtMainIdx(snap.pieces, m).filter(
          (p) => p.step >= 0 && p.step <= 50
        );
        const actorInfo = analyzeSquareGroups(
          snap.mode,
          snap.arrivalSeq,
          atSq.filter((p) => teamOf(snap.mode, p.color) === actorTeam)
        );
        const oppInfo = analyzeSquareGroups(
          snap.mode,
          snap.arrivalSeq,
          atSq.filter((p) => teamOf(snap.mode, p.color) !== actorTeam)
        );

        if (
          (actorInfo.sameColorPairs.length > 0 || actorInfo.teamPairs.length > 0) &&
          (oppInfo.sameColorPairs.length > 0 || oppInfo.teamPairs.length > 0)
        ) {
          const toCapture = actorInfo.sameColorPairs.length
            ? actorInfo.sameColorPairs[0].pieces
            : actorInfo.teamPairs[0].pieces;
          AudioFX.capture();
          showToast(I18N[langRef.current].pairPenaltyCapture);
          const ok = await animateCaptureReturn(snap, toCapture, session);
          if (!ok) return true;
          cleanupSquareTrackingMutable(snap, m);
          commitSnapshot(snap);
          return true;
        }
      }
      return false;
    },
    [animateCaptureReturn, commitSnapshot, showToast]
  );

  const executeMove = useCallback(
    async (move: ValidMove) => {
      setPopover(null);
      setRollFilterIdx(null);
      const d = I18N[langRef.current];
      const session = sessionRef.current;
      clearTimers();

      const snap = cloneSnapshot(snapRef.current);
      phaseRef.current = 'ANIMATING';
      setPhase('ANIMATING');
      setValidMoves([]);

      const diceColor = COLORS[snap.turnIdx];
      const actorColor = getEffectiveController(snap.mode, snap.pieces, diceColor);
      const piecesToMove = move.pieceIds
        .map((id) => snap.pieces.find((p) => p.id === id))
        .filter((p): p is GameSnapshot['pieces'][number] => Boolean(p));

      if (!piecesToMove.length) {
        advanceTurn(snap);
        return;
      }

      const prevMains = new Set(
        piecesToMove
          .map((p) => getMainIndex(p))
          .filter((m): m is number => m !== null)
      );

      // Detect if a single move breaks a 2-color team pair while an opponent single pawn sits on top
      const brokenPairInfo = findBrokenTeamPairUnderOpponentSingle(snap, move);
      const brokenTeamPairCaptures = brokenPairInfo ? [brokenPairInfo] : [];

      if (move.isCombo && move.comboRollIndices && move.comboRollIndices.length > 0) {
        const sortedIndices = move.comboRollIndices.slice().sort((a, b) => b - a);
        sortedIndices.forEach((idx) => {
          if (idx >= 0 && idx < snap.rollQueue.length) {
            snap.rollQueue.splice(idx, 1);
          }
        });
      } else if (move.rollIdx >= 0 && move.rollIdx < snap.rollQueue.length) {
        snap.rollQueue.splice(move.rollIdx, 1);
      }
      snap.selectedRollIdx = 0;
      commitSnapshot(snap);

      let bonusRoll = false;
      let reachedHome = false;

      if (piecesToMove[0].step === -1) {
        const fromSteps = piecesToMove.map((p) => p.step);
        piecesToMove.forEach((p) => {
          p.step = 0;
          delete snap.stackedOnPairKeys[p.id];
        });
        AudioFX.exit();
        const ok = await animateHop(
          piecesToMove,
          fromSteps,
          piecesToMove.map((p) => p.step),
          session,
          210
        );
        if (!ok) return;
        commitSnapshot(snap);

        // If this is a yard-exit combo move (e.g. 6+6+1), continue hopping the remaining steps
        if (move.isCombo && move.comboYardExit && (move.comboAfterExit ?? 0) > 0) {
          const extraSteps = move.comboAfterExit ?? 0;
          for (let s = 0; s < extraSteps; s++) {
            const fSteps = piecesToMove.map((p) => p.step);
            const tSteps = piecesToMove.map((p) => Math.min(56, p.step + 1));
            piecesToMove.forEach((p) => {
              p.step = tSteps[0];
              delete snap.stackedOnPairKeys[p.id];
            });
            AudioFX.hop();
            const hopOk = await animateHop(piecesToMove, fSteps, tSteps, session, 125);
            if (!hopOk) return;
            commitSnapshot(snap);
          }
        }
      } else if (move.type === 'pair' && Array.isArray(move.targetSteps)) {
        const hopCount = move.hopCount ?? Math.floor(move.roll / 2);
        for (let h = 0; h < hopCount; h++) {
          const fromSteps = piecesToMove.map((p) => p.step);
          const toSteps = piecesToMove.map((p, idx) =>
            Math.min(56, Math.min(p.step + 1, move.targetSteps![idx]))
          );
          if (fromSteps.every((v, idx) => v === toSteps[idx])) break;
          piecesToMove.forEach((p, idx) => {
            p.step = toSteps[idx];
            delete snap.stackedOnPairKeys[p.id];
          });
          AudioFX.hop();
          const ok = await animateHop(piecesToMove, fromSteps, toSteps, session, 150);
          if (!ok) return;
          commitSnapshot(snap);
          if (piecesToMove.some((p) => p.step === 56)) break;
        }
        const finalMains = piecesToMove.map((p) => getMainIndex(p));
        if (finalMains.some((m) => m !== null && SAFE_INDICES.has(m))) {
          showToast(d.starBreak);
        }
      } else {
        const stepsToWalk = Math.max(0, move.targetStep - piecesToMove[0].step);
        for (let s = 0; s < stepsToWalk; s++) {
          const fromSteps = piecesToMove.map((p) => p.step);
          const toSteps = piecesToMove.map((p) => Math.min(56, p.step + 1));
          piecesToMove.forEach((p) => {
            p.step = toSteps[0];
            delete snap.stackedOnPairKeys[p.id];
          });
          AudioFX.hop();
          const ok = await animateHop(piecesToMove, fromSteps, toSteps, session, 150);
          if (!ok) return;
          commitSnapshot(snap);
        }
      }

      if (piecesToMove.some((p) => p.step === 56)) {
        reachedHome = true;
        bonusRoll = true;
        piecesToMove
          .filter((p) => p.step === 56)
          .forEach((p) => {
            delete snap.stackedOnPairKeys[p.id];
          });
        AudioFX.home();
      }

      prevMains.forEach((m) => cleanupSquareTrackingMutable(snap, m));

      // Resolve broken 2-color team pair penalty: opponent single stays safe, remaining pair pawn is captured
      for (const entry of brokenTeamPairCaptures) {
        const remainingPawn = snap.pieces.find(
          (p) => p.id === entry.remainingTeamId && p.step >= 0 && p.step <= 50
        );
        if (remainingPawn) {
          AudioFX.capture();
          showToast(d.pairBreakSelfCapture);
          const ok = await animateCaptureReturn(snap, [remainingPawn], session);
          if (!ok) return;
          entry.oppStackedIds.forEach((oppId) => {
            delete snap.stackedOnPairKeys[oppId];
          });
          cleanupSquareTrackingMutable(snap, entry.mainIdx);
          commitSnapshot(snap);
        }
      }
      const captureMain =
        move.targetMain !== null ? move.targetMain : getMainIndex(piecesToMove[0]);
      if (captureMain !== null && !SAFE_INDICES.has(captureMain)) {
        recordArrivalMutable(
          snap,
          piecesToMove.filter((p) => p.step >= 0 && p.step <= 50),
          captureMain
        );
      }

      // Check newly finished colors
      getActiveColors(snap.mode).forEach((c) => {
        if (!snap.celebratedColors[c] && isColorFinished(snap.pieces, c)) {
          snap.celebratedColors[c] = true;
          recordFinishIfNeeded(snap, c);
          burstIdRef.current += 1;
          setMiniBurst({ id: burstIdRef.current, colorHex: COLOR_META[c].hex });
          AudioFX.home();
          const rank = snap.finishRanks[c];
          const rankText =
            (snap.mode === 'three' || snap.mode === 'solo') && rank
              ? d.rankOrdinal(rank)
              : '';
          showToast(d.allHome(d.colors[c], rankText));
        }
      });

      // Capture resolution
      let capturedAny = false;
      const movedIds = new Set(piecesToMove.map((p) => p.id));
      if (captureMain !== null && !SAFE_INDICES.has(captureMain)) {
        const atTarget = getPiecesAtMainIdx(snap.pieces, captureMain).filter(
          (p) => p.step >= 0 && p.step <= 50
        );
        const opponents = atTarget.filter(
          (p) => !movedIds.has(p.id) && !areSameTeam(snap.mode, p.color, actorColor)
        );

        if (opponents.length > 0) {
          const oppInfo = analyzeSquareGroups(snap.mode, snap.arrivalSeq, opponents);
          const oppHasPair =
            oppInfo.sameColorPairs.length > 0 || oppInfo.teamPairs.length > 0;

          if (
            opponents.length === 3 &&
            oppInfo.leftoverSingles.length === 1 &&
            oppInfo.sameColorPairs.length === 1 &&
            move.type !== 'pair'
          ) {
            capturedAny = true;
            bonusRoll = true;
            AudioFX.capture();
            showToast(d.singleOffTriple);
            const ok = await animateCaptureReturn(
              snap,
              [oppInfo.leftoverSingles[0]],
              session
            );
            if (!ok) return;
          } else if (oppHasPair) {
            const stackArr = snap.pairStackOrderBySquare[captureMain] ?? [];
            const oppStacks = stackArr
              .filter((s) => s.pieceIds.every((id) => opponents.some((o) => o.id === id)))
              .sort((a, b) => b.seq - a.seq);
            const targetPairPieces = oppStacks.length
              ? opponents.filter((o) => oppStacks[0].pieceIds.includes(o.id))
              : oppInfo.sameColorPairs[0]?.pieces ??
                oppInfo.teamPairs[0]?.pieces ??
                [];
            const arrivals = (snap.singleArrivalsBySquare[captureMain] ?? []).filter(
              (a) => teamOf(snap.mode, a.color) === teamOf(snap.mode, actorColor)
            );
            const twoStepSingleCapture =
              atTarget.filter((p) => areSameTeam(snap.mode, p.color, actorColor)).length >= 2 &&
              new Set(arrivals.map((a) => a.seq)).size >= 2;

            if (move.type === 'pair' || twoStepSingleCapture) {
              capturedAny = true;
              bonusRoll = true;
              AudioFX.capture();
              showToast(
                twoStepSingleCapture && move.type !== 'pair'
                  ? d.twoStepPairCapture
                  : oppStacks.length > 1
                  ? d.lastPairCaptured
                  : reachedHome
                  ? d.pairCaptureHome
                  : d.pairCapture
              );
              const ok = await animateCaptureReturn(snap, targetPairPieces, session);
              if (!ok) return;
            } else {
              const sig = getOpponentPairSignatureAt(snap, captureMain, actorColor);
              if (sig) {
                piecesToMove.forEach((p) => {
                  snap.stackedOnPairKeys[p.id] = sig;
                });
              }
            }
          } else if (move.type !== 'pair') {
            capturedAny = true;
            bonusRoll = true;
            AudioFX.capture();
            showToast(reachedHome ? d.captureHome : d.capture);
            const ok = await animateCaptureReturn(snap, opponents, session);
            if (!ok) return;
          } else {
            showToast(d.pairNoCapture);
          }
        }
      }

      if (reachedHome && !capturedAny) {
        showToast(d.homeBonus);
      }

      commitSnapshot(snap);
      if (checkWinner(snap)) return;

      // Two-hand transition in 2x2 team mode
      const justFinishedTwoHand =
        snap.mode === 'team' &&
        isColorFinished(snap.pieces, diceColor) &&
        !isColorFinished(snap.pieces, getPartnerColor(diceColor));

      if (justFinishedTwoHand) {
        const team = COLOR_META[diceColor].team;
        const partner = getPartnerColor(diceColor);
        if (!snap.announcedTwoHand[team]) {
          snap.announcedTwoHand[team] = true;
          showToast(d.twoHand(d.colors[diceColor], d.colors[partner]));
        }
        if (bonusRoll || capturedAny) {
          snap.phase = 'ROLL';
          commitSnapshot(snap, 'ROLL');
          autoSaveCurrent(snap);
          scheduleBotIfNeeded(snap, 'ROLL');
          return;
        }
        const remainingMoves = computeValidMoves(snap, d.pair);
        if (snap.rollQueue.length > 0 && remainingMoves.length > 0) {
          snap.phase = 'SELECT';
          setValidMoves(remainingMoves);
          commitSnapshot(snap, 'SELECT');
          autoSaveCurrent(snap);
          scheduleBotIfNeeded(snap, 'SELECT');
          return;
        }
        snap.rollQueue = [];
        advanceTurn(snap);
        return;
      }

      if (bonusRoll) {
        snap.phase = 'ROLL';
        commitSnapshot(snap, 'ROLL');
        autoSaveCurrent(snap);
        scheduleBotIfNeeded(snap, 'ROLL');
        return;
      }

      if (snap.rollQueue.length > 0) {
        const nextMoves = computeValidMoves(snap, d.pair);
        if (!nextMoves.length) {
          snap.rollQueue = [];
          commitSnapshot(snap);
          showToast(d.nextInvalidCancel);
          await sleep(420);
          if (session !== sessionRef.current) return;
          advanceTurn(snap);
          return;
        }
        if (hasSingleUnambiguousMove(nextMoves)) {
          setValidMoves(nextMoves);
          commitSnapshot(snap, 'SELECT');
          await sleep(220);
          if (session !== sessionRef.current) return;
          await executeMoveRef.current(nextMoves[0]);
          return;
        }
        snap.phase = 'SELECT';
        setValidMoves(nextMoves);
        commitSnapshot(snap, 'SELECT');
        autoSaveCurrent(snap);
        scheduleBotIfNeeded(snap, 'SELECT');
        return;
      }

      advanceTurn(snap);
    },
    [
      advanceTurn,
      animateCaptureReturn,
      animateHop,
      autoSaveCurrent,
      checkWinner,
      clearTimers,
      commitSnapshot,
      recordFinishIfNeeded,
      scheduleBotIfNeeded,
      showToast,
    ]
  );

  const triggerRoll = useCallback(
    async (diceColor: Color) => {
      setPopover(null);
      setRollFilterIdx(null);
      const d = I18N[langRef.current];
      const snap = cloneSnapshot(snapRef.current);
      const turnColor = COLORS[snap.turnIdx];
      if (
        phaseRef.current !== 'ROLL' ||
        turnColor !== diceColor ||
        !isColorActive(snap.mode, diceColor)
      ) {
        return;
      }

      const ctrlColor = getEffectiveController(snap.mode, snap.pieces, diceColor);
      const session = sessionRef.current;
      clearTimers();

      phaseRef.current = 'ANIMATING';
      setPhase('ANIMATING');
      setRollingColor(diceColor);
      AudioFX.dice();

      const boostSix = shouldBoostSix(snap.pieces, ctrlColor);
      for (let i = 0; i < 6; i++) {
        snap.displayDice[diceColor] = fairDiceRoll();
        commitSnapshot(snap);
        await sleep(52);
        if (session !== sessionRef.current) return;
      }

      const val = weightedDiceRoll(boostSix, 0.28);
      snap.displayDice[diceColor] = val;
      setRollingColor(null);
      snap.tripleSixSequence.push(val);
      if (snap.tripleSixSequence.length > 3) snap.tripleSixSequence.shift();
      snap.consecutiveSixes = val === 6 ? snap.consecutiveSixes + 1 : 0;

      if (snap.consecutiveSixes >= 3) {
        // Cancel the 3 consecutive sixes (zero value), but let the same player roll again
        let removed = 0;
        for (let i = snap.rollQueue.length - 1; i >= 0 && removed < 2; i--) {
          if (snap.rollQueue[i] === 6) {
            snap.rollQueue.splice(i, 1);
            removed += 1;
          }
        }
        snap.consecutiveSixes = 0;
        snap.tripleSixSequence = [];
        snap.phase = 'ROLL';
        commitSnapshot(snap, 'ROLL');
        autoSaveCurrent(snap);
        AudioFX.foul();
        showToast(d.foulSix);
        await sleep(560);
        if (session !== sessionRef.current) return;
        scheduleBotIfNeeded(snap, 'ROLL');
        return;
      }

      snap.rollQueue.push(val);
      commitSnapshot(snap);

      if (val % 2 !== 0) {
        const penalized = await checkPairPenaltyOnTurnStart(snap, ctrlColor, session);
        if (session !== sessionRef.current) return;
        if (penalized) {
          snap.rollQueue = [];
          commitSnapshot(snap);
          await sleep(420);
          if (session !== sessionRef.current) return;
          advanceTurn(snap);
          return;
        }
      }

      const moves = computeValidMoves(snap, d.pair);

      if (val === 6) {
        if (!moves.length) {
          snap.rollQueue = [];
          commitSnapshot(snap);
          showToast(d.sixNoMoveCancel);
          await sleep(520);
          if (session !== sessionRef.current) return;
          advanceTurn(snap);
          return;
        }
        snap.phase = 'ROLL';
        setValidMoves([]);
        commitSnapshot(snap, 'ROLL');
        autoSaveCurrent(snap);
        showToast(d.sixBonus);
        scheduleBotIfNeeded(snap, 'ROLL');
        return;
      }

      if (!moves.length) {
        snap.rollQueue = [];
        commitSnapshot(snap);
        showToast(
          hasOnlyPairedPawns(snap.pieces, ctrlColor) && val % 2 !== 0
            ? d.oddPairInvalid
            : d.noMove
        );
        await sleep(440);
        if (session !== sessionRef.current) return;
        advanceTurn(snap);
        return;
      }

      if (hasSingleUnambiguousMove(moves)) {
        setValidMoves(moves);
        commitSnapshot(snap, 'SELECT');
        await sleep(220);
        if (session !== sessionRef.current) return;
        await executeMoveRef.current(moves[0]);
        return;
      }

      snap.phase = 'SELECT';
      setValidMoves(moves);
      commitSnapshot(snap, 'SELECT');
      autoSaveCurrent(snap);
      scheduleBotIfNeeded(snap, 'SELECT');
    },
    [
      advanceTurn,
      autoSaveCurrent,
      checkPairPenaltyOnTurnStart,
      clearTimers,
      commitSnapshot,
      scheduleBotIfNeeded,
      showToast,
    ]
  );

  triggerRollRef.current = triggerRoll;
  executeMoveRef.current = executeMove;
  advanceTurnRef.current = advanceTurn;

  // Displayed valid moves respecting optional roll chip filter
  const displayedValidMoves = useMemo(() => {
    if (rollFilterIdx === null) return validMoves;
    const filtered = validMoves.filter((m) => m.rollIdx === rollFilterIdx);
    return filtered.length > 0 ? filtered : validMoves;
  }, [validMoves, rollFilterIdx]);

  const handlePieceClick = useCallback(
    (pieceId: number, boardC: number, boardR: number) => {
      if (phaseRef.current !== 'SELECT') return;
      const snap = snapRef.current;
      const clickedPiece = snap.pieces.find((p) => p.id === pieceId);
      const pMain = clickedPiece ? getMainIndex(clickedPiece) : null;
      const pool = displayedValidMoves;

      let matching = pool.filter((m) => m.pieceIds.includes(pieceId));

      // Same-color 3+ pawn stack (counts as 1 pair + 1 single on main track AND home lane)
      if (clickedPiece && clickedPiece.step >= 51 && clickedPiece.step <= 55) {
        const laneTriple = getSameColorHomeLaneTriple(
          snap.pieces,
          clickedPiece.step,
          clickedPiece.color
        );
        if (laneTriple.length >= 3) {
          const tripleIds = new Set(laneTriple.map((tp) => tp.id));
          const tripleMoves = pool.filter((m) => m.pieceIds.some((id) => tripleIds.has(id)));
          if (tripleMoves.length > 0) {
            const orderedByArrival = laneTriple
              .slice()
              .sort((a, b) => (snap.arrivalSeq[a.id] ?? 0) - (snap.arrivalSeq[b.id] ?? 0));
            const leftoverSingleId = orderedByArrival[orderedByArrival.length - 1]?.id;
            matching = tripleMoves.slice().sort((a, b) => {
              if (a.type !== b.type) return a.type === 'pair' ? -1 : 1;
              if (a.type === 'single') {
                const aIsLeftover = a.pieceIds[0] === leftoverSingleId ? 0 : 1;
                const bIsLeftover = b.pieceIds[0] === leftoverSingleId ? 0 : 1;
                if (aIsLeftover !== bIsLeftover) return aIsLeftover - bIsLeftover;
              }
              return b.roll - a.roll || a.rollIdx - b.rollIdx;
            });
          }
        }
      } else if (clickedPiece && pMain !== null) {
        const triplePawns = getSameColorTriplePawnsAt(snap.pieces, pMain, clickedPiece.color);
        if (triplePawns.length >= 3) {
          const tripleIds = new Set(triplePawns.map((tp) => tp.id));
          const tripleMoves = pool.filter(
            (m) => m.tripleMain === pMain || m.pieceIds.some((id) => tripleIds.has(id))
          );
          if (tripleMoves.length > 0) {
            // Sort so single moves prefer the leftover single pawn (highest arrivalSeq), keeping the pair intact
            const orderedByArrival = triplePawns
              .slice()
              .sort((a, b) => (snap.arrivalSeq[a.id] ?? 0) - (snap.arrivalSeq[b.id] ?? 0));
            const leftoverSingleId = orderedByArrival[orderedByArrival.length - 1]?.id;
            matching = tripleMoves.slice().sort((a, b) => {
              if (a.type !== b.type) return a.type === 'pair' ? -1 : 1;
              if (a.type === 'single') {
                const aIsLeftover = a.pieceIds[0] === leftoverSingleId ? 0 : 1;
                const bIsLeftover = b.pieceIds[0] === leftoverSingleId ? 0 : 1;
                if (aIsLeftover !== bIsLeftover) return aIsLeftover - bIsLeftover;
              }
              return b.roll - a.roll || a.rollIdx - b.rollIdx;
            });
          }
        } else if (isPairMainIndex(pMain) && !isSoloMode(snap.mode)) {
          // Mixed 3-pawn team stack (different teammate colors): prefer clicked pawn's own single moves
          const teamPawnsHere = getPiecesAtMainIdx(snap.pieces, pMain).filter(
            (p) =>
              p.step >= 0 &&
              p.step <= 50 &&
              areSameTeam(snap.mode, p.color, clickedPiece.color)
          );
          const distinctColors = new Set(teamPawnsHere.map((p) => p.color));
          if (teamPawnsHere.length === 3 && distinctColors.size >= 2) {
            const ownMoves = pool.filter(
              (m) => m.type === 'single' && m.pieceIds.length === 1 && m.pieceIds[0] === pieceId
            );
            if (ownMoves.length > 0) {
              matching = ownMoves;
            }
          }
        }
      }

      if (!matching.length) return;

      const distinctOptions: ValidMove[] = [];
      const seen = new Set<string>();
      matching.forEach((m) => {
        const key = `${m.type}:${m.roll}:${m.yardExit ? '1' : '0'}`;
        if (!seen.has(key)) {
          seen.add(key);
          distinctOptions.push(m);
        }
      });

      // Add bold red total-sum combo button when 2+ rolls are queued (and no roll chip filter is active)
      if (rollFilterIdx === null && snap.rollQueue.length >= 2) {
        const comboMove = buildComboMoveForPiece(
          snap,
          pieceId,
          matching,
          I18N[langRef.current].pair
        );
        if (comboMove) {
          distinctOptions.push(comboMove);
        }
      }

      if (distinctOptions.length > 1) {
        if (popover && popover.pieceId === pieceId) {
          setPopover(null);
          return;
        }
        setPopover({ pieceId, moves: distinctOptions, boardC, boardR });
        return;
      }

      setPopover(null);
      void executeMove(distinctOptions[0]);
    },
    [displayedValidMoves, executeMove, popover, rollFilterIdx]
  );

  // Start a new match in the specified cache slot
  const startNewGameInSlot = useCallback(
    (targetSlot: SlotId, customMode?: GameMode, customSeats?: SeatsMap) => {
      sessionRef.current += 1;
      clearTimers();
      setPopover(null);
      setAnimCoords({});
      setRollingColor(null);
      setRollFilterIdx(null);
      setValidMoves([]);
      setSavesModalOpen(false);
      setLobbyConfirmOpen(false);
      modalOpenRef.current = false;

      const useMode = customMode ?? lobbyMode;
      const useSeats = customSeats ?? lobbySeats;
      const fresh = createFreshSnapshot(useMode, useSeats, langRef.current);

      activeSlotRef.current = targetSlot;
      setActiveSlotId(targetSlot);
      commitSnapshot(fresh, 'ROLL');
      const updatedSlots = writeSaveSlot(targetSlot, fresh, true);
      setSlots(updatedSlots);

      AudioFX.setLobbyMusic(false);
      setScreen('GAME');
      showToast(I18N[langRef.current].savedToSlot(targetSlot));
      scheduleBotIfNeeded(fresh, 'ROLL');
    },
    [clearTimers, commitSnapshot, lobbyMode, lobbySeats, scheduleBotIfNeeded, showToast]
  );

  // Load/Resume an ongoing game from Cache Slot 1 or 2
  const resumeFromSlot = useCallback(
    (slotId: SlotId) => {
      const latestSlots = loadSaveSlots();
      const record = latestSlots[slotId];
      if (!record) return;

      sessionRef.current += 1;
      clearTimers();
      setPopover(null);
      setAnimCoords({});
      setRollingColor(null);
      setRollFilterIdx(null);
      setSavesModalOpen(false);
      setLobbyConfirmOpen(false);
      modalOpenRef.current = false;

      const loaded = cloneSnapshot(record.snapshot);
      loaded.lang = langRef.current;

      activeSlotRef.current = slotId;
      setActiveSlotId(slotId);
      setSlots(latestSlots);
      setLobbyMode(loaded.mode);
      setLobbySeats(loaded.seats);

      const nextPhase = loaded.phase;
      const moves =
        nextPhase === 'SELECT'
          ? computeValidMoves(loaded, I18N[langRef.current].pair)
          : [];
      setValidMoves(moves);
      commitSnapshot(loaded, nextPhase);

      AudioFX.setLobbyMusic(false);
      setScreen('GAME');
      showToast(I18N[langRef.current].loadedFromSlot(slotId));
      scheduleBotIfNeeded(loaded, nextPhase);
    },
    [clearTimers, commitSnapshot, scheduleBotIfNeeded, showToast]
  );

  const handleManualSaveToSlot = useCallback(
    (slotId: SlotId) => {
      if (phaseRef.current === 'ANIMATING') return;
      const current = cloneSnapshot(snapRef.current);
      current.lang = langRef.current;
      const updated = writeSaveSlot(slotId, current, false);
      setSlots(updated);
      activeSlotRef.current = slotId;
      setActiveSlotId(slotId);
      showToast(I18N[langRef.current].savedToSlot(slotId));
    },
    [showToast]
  );

  const handleDeleteSlot = useCallback(
    (slotId: SlotId) => {
      const updated = deleteSaveSlot(slotId);
      setSlots(updated);
      if (activeSlotRef.current === slotId) {
        activeSlotRef.current = null;
        setActiveSlotId(null);
      }
      showToast(I18N[langRef.current].clearedSlot(slotId));
    },
    [showToast]
  );

  const returnToLobby = useCallback(() => {
    sessionRef.current += 1;
    clearTimers();
    setPopover(null);
    setAnimCoords({});
    setRollingColor(null);
    setRollFilterIdx(null);
    setSavesModalOpen(false);
    setLobbyConfirmOpen(false);
    // Keep latest slot list synced from cache and detach active slot
    activeSlotRef.current = null;
    setActiveSlotId(null);
    setSlots(loadSaveSlots());
    setScreen('LOBBY');
    AudioFX.setLobbyMusic(true);
  }, [clearTimers]);

  const activeColors = useMemo(() => getActiveColors(snapshot.mode), [snapshot.mode]);
  const activeSet = useMemo(() => new Set<Color>(activeColors), [activeColors]);
  const diceColor = COLORS[snapshot.turnIdx];
  const ctrlColor = getEffectiveController(snapshot.mode, snapshot.pieces, diceColor);

  const modeBadgeText =
    snapshot.mode === 'team'
      ? dict.modeTeam
      : snapshot.mode === 'solo'
      ? dict.modeSolo
      : snapshot.mode === 'three'
      ? dict.modeThree
      : dict.modeTwo;

  const scoreSummary = useMemo(() => {
    if (snapshot.mode === 'team') {
      const a = snapshot.pieces.filter(
        (p) => COLOR_META[p.color].team === 'A' && p.step === 56
      ).length;
      const b = snapshot.pieces.filter(
        (p) => COLOR_META[p.color].team === 'B' && p.step === 56
      ).length;
      return {
        isTeam: true as const,
        a,
        b,
      };
    }
    return {
      isTeam: false as const,
      items: activeColors.map((c) => ({
        color: c,
        count: snapshot.pieces.filter((p) => p.color === c && p.step === 56).length,
      })),
    };
  }, [snapshot.mode, snapshot.pieces, activeColors]);

  const winnerSummaryText = useMemo(() => {
    if (phase !== 'GAMEOVER') return '';
    if (snapshot.mode === 'team') {
      const aWon = snapshot.winnerColors.includes('purple');
      return `${dict.teamPrefix} ${aWon ? 'A' : 'B'}`;
    }
    const first = snapshot.finishOrder[0] ?? snapshot.winnerColors[0];
    return first ? dict.colors[first] : '';
  }, [phase, snapshot.mode, snapshot.winnerColors, snapshot.finishOrder, dict]);

  return (
    <div
      className="min-h-[100dvh] w-full overflow-x-clip flex flex-col justify-between"
      onClick={() => AudioFX.unlockMusic()}
    >
      <FireworksCanvas active={screen === 'GAME' && phase === 'GAMEOVER'} fullScreen />

      {/* Top Header Bar */}
      <header className="safe-header w-full max-w-5xl mx-auto flex items-center justify-between gap-2 sm:gap-4 pb-2.5 sm:pb-3 z-30">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-300 via-amber-500 to-amber-700 p-[1.5px] shrink-0">
            <div className="w-full h-full rounded-[6px] bg-[#090d16] flex items-center justify-center text-amber-300">
              <Crown className="w-4 h-4" />
            </div>
          </div>
          <span
            className={`font-display font-bold tracking-wide text-sm sm:text-lg text-white whitespace-nowrap ${
              screen === 'GAME' ? 'hidden sm:inline' : 'hidden min-[400px]:inline'
            }`}
          >
            {dict.title}
          </span>
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSlots(loadSaveSlots());
              setSavesModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 h-8 sm:h-9 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-xs font-semibold text-amber-300 transition cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>
              {dict.savesBtn}
              {screen === 'GAME'
                ? activeSlotId
                  ? ` · ${activeSlotId}`
                  : ''
                : (() => {
                    const count = (slots[1] ? 1 : 0) + (slots[2] ? 1 : 0);
                    return count > 0 ? ` · ${count}` : '';
                  })()}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const on = AudioFX.toggleMusic();
              setMusicOn(on);
              showToast(on ? dict.musicOn : dict.musicOff);
            }}
            aria-label={musicOn ? dict.musicOff : dict.musicOn}
            title={musicOn ? dict.musicOff : dict.musicOn}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg border flex items-center justify-center transition cursor-pointer shrink-0 ${
              musicOn
                ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                : 'bg-slate-900/90 border-slate-700/80 text-slate-400 hover:text-white'
            }`}
          >
            <Music className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              const on = AudioFX.toggleSound();
              setSoundOn(on);
              showToast(on ? dict.soundOn : dict.soundOff);
            }}
            aria-label={soundOn ? dict.soundOff : dict.soundOn}
            title={soundOn ? dict.soundOff : dict.soundOn}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 flex items-center justify-center text-slate-200 transition cursor-pointer shrink-0"
          >
            {soundOn ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'en' ? 'bn' : 'en'))}
            className="px-2 sm:px-2.5 h-8 sm:h-9 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-xs font-semibold text-amber-200 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            {lang === 'en' ? 'বাংলা' : 'EN'}
          </button>

          {screen === 'GAME' && (
            <button
              type="button"
              onClick={() =>
                phase === 'GAMEOVER' ? returnToLobby() : setLobbyConfirmOpen(true)
              }
              aria-label={dict.modeBtn}
              title={dict.modeBtn}
              className="inline-flex items-center justify-center gap-1.5 w-8 sm:w-auto px-0 sm:px-3 h-8 sm:h-9 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-xs font-semibold text-slate-200 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Home className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{dict.modeBtn}</span>
            </button>
          )}
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="safe-toast pointer-events-none fixed left-1/2 -translate-x-1/2 z-50 max-w-[92vw]">
          <div className="toast-pop px-4 py-2 rounded-xl bg-[#0e1626]/95 border border-amber-400/55 text-xs sm:text-sm font-semibold text-white shadow-2xl backdrop-blur-md text-center">
            {toast}
          </div>
        </div>
      )}

      {/* Main Content */}
      {screen === 'LOBBY' ? (
        <SetupLobby
          mode={lobbyMode}
          seats={lobbySeats}
          slots={slots}
          dict={dict}
          onSelectMode={setLobbyMode}
          onToggleSeat={(color) =>
            setLobbySeats((prev) => ({
              ...prev,
              [color]: { isBot: !prev[color].isBot },
            }))
          }
          onStartNew={(slotId) => startNewGameInSlot(slotId)}
        />
      ) : (
        <main className="safe-bottom flex-1 w-full max-w-4xl mx-auto flex flex-col items-center justify-center gap-2.5 pt-1 z-10">
          {/* Top Dice Row + Score Readout */}
          <div className="w-full max-w-[660px] flex items-center justify-between gap-2">
            <DiceControl
              color="purple"
              active={activeSet.has('purple')}
              isTurn={diceColor === 'purple' && phase !== 'GAMEOVER'}
              canRoll={
                diceColor === 'purple' &&
                phase === 'ROLL' &&
                !snapshot.seats[ctrlColor].isBot
              }
              isRolling={rollingColor === 'purple'}
              isTwoHand={diceColor === 'purple' && diceColor !== ctrlColor}
              isBot={snapshot.seats.purple.isBot}
              value={snapshot.displayDice.purple}
              label={dict.colors.purple}
              botLabel={dict.bot}
              humanLabel={dict.human}
              onRoll={triggerRoll}
            />

            <div className="flex flex-col items-center gap-0.5 text-center min-w-0">
              <div className="text-[11px] text-slate-400 whitespace-nowrap">
                {modeBadgeText}
                {activeSlotId ? ` · ${dict.slotLabel(activeSlotId)}` : ''}
              </div>
              <div className="text-xs sm:text-sm font-bold text-slate-100 tabular-nums flex items-center gap-2 whitespace-nowrap">
                {scoreSummary.isTeam ? (
                  <>
                    <span className="text-blue-400">
                      {dict.teamPrefix} A {scoreSummary.a}/8
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="text-amber-400">
                      {dict.teamPrefix} B {scoreSummary.b}/8
                    </span>
                  </>
                ) : (
                  scoreSummary.items.map((item, idx) => (
                    <span key={item.color} className="inline-flex items-center gap-2">
                      {idx > 0 && <span className="text-slate-600">·</span>}
                      <span style={{ color: COLOR_META[item.color].hex }}>
                        {item.count}/4
                      </span>
                    </span>
                  ))
                )}
              </div>
            </div>

            <DiceControl
              color="amber"
              active={activeSet.has('amber')}
              isTurn={diceColor === 'amber' && phase !== 'GAMEOVER'}
              canRoll={
                diceColor === 'amber' &&
                phase === 'ROLL' &&
                !snapshot.seats[ctrlColor].isBot
              }
              isRolling={rollingColor === 'amber'}
              isTwoHand={diceColor === 'amber' && diceColor !== ctrlColor}
              isBot={snapshot.seats.amber.isBot}
              value={snapshot.displayDice.amber}
              label={dict.colors.amber}
              botLabel={dict.bot}
              humanLabel={dict.human}
              onRoll={triggerRoll}
            />
          </div>

          {/* 15x15 Interactive Board */}
          <LudoBoard
            snapshot={snapshot}
            phase={phase}
            validMoves={displayedValidMoves}
            animCoords={animCoords}
            popover={popover}
            miniBurst={miniBurst}
            dict={dict}
            onPieceClick={handlePieceClick}
            onSelectPopoverMove={(move) => {
              setPopover(null);
              void executeMove(move);
            }}
            onClosePopover={() => setPopover(null)}
          />

          {/* Bottom Dice Row + Turn & Roll Queue */}
          <div className="w-full max-w-[660px] flex items-center justify-between gap-2">
            <DiceControl
              color="rose"
              active={activeSet.has('rose')}
              isTurn={diceColor === 'rose' && phase !== 'GAMEOVER'}
              canRoll={
                diceColor === 'rose' &&
                phase === 'ROLL' &&
                !snapshot.seats[ctrlColor].isBot
              }
              isRolling={rollingColor === 'rose'}
              isTwoHand={diceColor === 'rose' && diceColor !== ctrlColor}
              isBot={snapshot.seats.rose.isBot}
              value={snapshot.displayDice.rose}
              label={dict.colors.rose}
              botLabel={dict.bot}
              humanLabel={dict.human}
              onRoll={triggerRoll}
            />

            <div className="flex flex-col items-center gap-1.5 min-w-0">
              {phase === 'GAMEOVER' ? (
                <div className="flex flex-col sm:flex-row items-center gap-2">
                  <span className="text-sm font-bold text-amber-300 whitespace-nowrap">
                    {winnerSummaryText}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        startNewGameInSlot(
                          activeSlotId ?? 1,
                          snapshot.mode,
                          snapshot.seats
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 transition cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{dict.playAgain}</span>
                    </button>
                    <button
                      type="button"
                      onClick={returnToLobby}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{dict.backToLobby}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-white whitespace-nowrap">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: COLOR_META[ctrlColor].hex }}
                    />
                    <span>
                      {dict.colors[ctrlColor]}
                      {diceColor !== ctrlColor ? (
                        <span className="ml-1 text-xs text-amber-300">
                          ({dict.colors[diceColor]} 2×)
                        </span>
                      ) : null}
                    </span>
                  </div>

                  {snapshot.rollQueue.length > 0 && (
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-slate-400 mr-1">
                        {dict.rollQueue}:
                      </span>
                      {snapshot.rollQueue.map((r, i) => {
                        const selected = rollFilterIdx === i;
                        return (
                          <button
                            key={i}
                            type="button"
                            disabled={phase !== 'SELECT'}
                            onClick={() => {
                              setPopover(null);
                              setRollFilterIdx((prev) => (prev === i ? null : i));
                            }}
                            className={`px-2 py-0.5 rounded-md text-xs font-bold border transition cursor-pointer disabled:cursor-default tabular-nums ${
                              selected
                                ? 'text-white border-white'
                                : 'text-slate-200 border-slate-700 bg-slate-900/90 hover:border-slate-500'
                            }`}
                            style={
                              selected
                                ? { background: COLOR_META[ctrlColor].hex }
                                : undefined
                            }
                          >
                            {r}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            <DiceControl
              color="emerald"
              active={activeSet.has('emerald')}
              isTurn={diceColor === 'emerald' && phase !== 'GAMEOVER'}
              canRoll={
                diceColor === 'emerald' &&
                phase === 'ROLL' &&
                !snapshot.seats[ctrlColor].isBot
              }
              isRolling={rollingColor === 'emerald'}
              isTwoHand={diceColor === 'emerald' && diceColor !== ctrlColor}
              isBot={snapshot.seats.emerald.isBot}
              value={snapshot.displayDice.emerald}
              label={dict.colors.emerald}
              botLabel={dict.bot}
              humanLabel={dict.human}
              onRoll={triggerRoll}
            />
          </div>
        </main>
      )}

      {/* Save Slots Modal (In-Game Cache Memory) */}
      <SaveSlotsModal
        open={savesModalOpen}
        slots={slots}
        activeSlotId={screen === 'GAME' ? activeSlotId : null}
        lang={lang}
        dict={dict}
        canSaveCurrent={screen === 'GAME' && phase !== 'ANIMATING'}
        onClose={() => setSavesModalOpen(false)}
        onSaveToSlot={handleManualSaveToSlot}
        onLoadSlot={resumeFromSlot}
        onDeleteSlot={handleDeleteSlot}
      />

      {/* Return to Lobby Confirm Modal */}
      {lobbyConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLobbyConfirmOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#10192b] border border-slate-700 p-5 sm:p-6 text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-white">
                {dict.exitTitle}
              </h3>
              <p className="text-xs sm:text-sm text-slate-400">{dict.exitSub}</p>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={returnToLobby}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer"
              >
                {dict.yes}
              </button>
              <button
                type="button"
                onClick={() => setLobbyConfirmOpen(false)}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
              >
                {dict.no}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
