import { COLORS, I18N } from './constants';
import { createInitialPieces } from './rules';
import type {
  Color,
  GameMode,
  GameSnapshot,
  Language,
  SaveSlotRecord,
  SaveSlotsState,
  SeatsMap,
  SlotId,
} from '../types/ludo';

const STORAGE_KEY = 'ludo_premium_cache_slots_v1';
const VALID_MODES: ReadonlySet<string> = new Set(['team', 'solo', 'three', 'two']);
const VALID_COLORS: ReadonlySet<string> = new Set(COLORS);
const VALID_PHASES: ReadonlySet<string> = new Set(['ROLL', 'SELECT', 'GAMEOVER']);

export function createFreshSnapshot(
  mode: GameMode,
  seats: SeatsMap,
  lang: Language
): GameSnapshot {
  return {
    version: 1,
    lang,
    mode,
    seats: {
      purple: { isBot: Boolean(seats.purple.isBot) },
      amber: { isBot: Boolean(seats.amber.isBot) },
      emerald: { isBot: Boolean(seats.emerald.isBot) },
      rose: { isBot: Boolean(seats.rose.isBot) },
    },
    pieces: createInitialPieces(),
    turnIdx: 0,
    rollQueue: [],
    selectedRollIdx: 0,
    consecutiveSixes: 0,
    tripleSixSequence: [],
    phase: 'ROLL',
    displayDice: { purple: 6, amber: 6, emerald: 6, rose: 6 },
    winnerColors: [],
    finishOrder: [],
    finishRanks: {},
    stackedOnPairKeys: {},
    announcedTwoHand: { A: false, B: false },
    celebratedColors: {},
    moveCounter: 0,
    arrivalSeq: {},
    singleArrivalsBySquare: {},
    pairStackOrderBySquare: {},
  };
}

export function cloneSnapshot(snap: GameSnapshot): GameSnapshot {
  return JSON.parse(JSON.stringify(snap)) as GameSnapshot;
}

function isValidSnapshot(raw: unknown): raw is GameSnapshot {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Record<string, unknown>;
  if (s.version !== 1) return false;
  if (s.lang !== 'bn' && s.lang !== 'en') return false;
  if (typeof s.mode !== 'string' || !VALID_MODES.has(s.mode)) return false;
  if (typeof s.phase !== 'string' || !VALID_PHASES.has(s.phase)) return false;
  if (typeof s.turnIdx !== 'number' || !Number.isInteger(s.turnIdx) || s.turnIdx < 0 || s.turnIdx > 3) {
    return false;
  }
  if (!Array.isArray(s.pieces) || s.pieces.length !== 16) return false;
  for (const p of s.pieces) {
    if (!p || typeof p !== 'object') return false;
    const piece = p as Record<string, unknown>;
    if (typeof piece.id !== 'number' || !Number.isInteger(piece.id) || piece.id < 0 || piece.id > 15) {
      return false;
    }
    if (typeof piece.color !== 'string' || !VALID_COLORS.has(piece.color)) return false;
    if (typeof piece.step !== 'number' || !Number.isInteger(piece.step) || piece.step < -1 || piece.step > 56) {
      return false;
    }
  }
  if (!Array.isArray(s.rollQueue)) return false;
  for (const r of s.rollQueue) {
    if (typeof r !== 'number' || !Number.isInteger(r) || r < 1 || r > 6) return false;
  }
  if (!s.seats || typeof s.seats !== 'object') return false;
  const seats = s.seats as Record<string, unknown>;
  for (const c of COLORS) {
    const seat = seats[c];
    if (!seat || typeof seat !== 'object' || typeof (seat as Record<string, unknown>).isBot !== 'boolean') {
      return false;
    }
  }
  if (!s.displayDice || typeof s.displayDice !== 'object') return false;
  return true;
}

function isValidSlotRecord(raw: unknown, expectedSlot: SlotId): raw is SaveSlotRecord {
  if (!raw || typeof raw !== 'object') return false;
  const rec = raw as Record<string, unknown>;
  if (rec.slotId !== expectedSlot) return false;
  if (typeof rec.savedAt !== 'number' || !Number.isFinite(rec.savedAt)) return false;
  if (typeof rec.autoSaved !== 'boolean') return false;
  return isValidSnapshot(rec.snapshot);
}

export function loadSaveSlots(): SaveSlotsState {
  const empty: SaveSlotsState = { 1: null, 2: null };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const slot1 = isValidSlotRecord(parsed['1'], 1) ? parsed['1'] : null;
    const slot2 = isValidSlotRecord(parsed['2'], 2) ? parsed['2'] : null;
    const cleaned1 = slot1 && slot1.snapshot.phase !== 'GAMEOVER' ? slot1 : null;
    const cleaned2 = slot2 && slot2.snapshot.phase !== 'GAMEOVER' ? slot2 : null;
    const result: SaveSlotsState = { 1: cleaned1, 2: cleaned2 };
    if (cleaned1 !== slot1 || cleaned2 !== slot2) {
      persistSlots(result);
    }
    return result;
  } catch {
    return empty;
  }
}

function persistSlots(slots: SaveSlotsState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(slots));
    return true;
  } catch {
    return false;
  }
}

export function writeSaveSlot(
  slotId: SlotId,
  snapshot: GameSnapshot,
  autoSaved: boolean
): SaveSlotsState {
  const current = loadSaveSlots();
  const record: SaveSlotRecord = {
    slotId,
    savedAt: Date.now(),
    autoSaved,
    snapshot: cloneSnapshot(snapshot),
  };
  const next: SaveSlotsState = {
    ...current,
    [slotId]: record,
  };
  persistSlots(next);
  return next;
}

export function deleteSaveSlot(slotId: SlotId): SaveSlotsState {
  const current = loadSaveSlots();
  const next: SaveSlotsState = {
    ...current,
    [slotId]: null,
  };
  persistSlots(next);
  return next;
}

export function findEmptySlot(slots: SaveSlotsState): SlotId | null {
  if (!slots[1]) return 1;
  if (!slots[2]) return 2;
  return null;
}

export function countProgressScore(snap: GameSnapshot): string {
  if (snap.mode === 'team') {
    const a = snap.pieces.filter((p) => (p.color === 'purple' || p.color === 'emerald') && p.step === 56).length;
    const b = snap.pieces.filter((p) => (p.color === 'amber' || p.color === 'rose') && p.step === 56).length;
    return `A ${a}/8 · B ${b}/8`;
  }
  const active: Color[] =
    snap.mode === 'two'
      ? ['purple', 'emerald']
      : snap.mode === 'three'
      ? ['purple', 'amber', 'emerald']
      : ['purple', 'amber', 'emerald', 'rose'];
  return active
    .map((c) => `${snap.pieces.filter((p) => p.color === c && p.step === 56).length}/4`)
    .join(' · ');
}

export function formatSavedTime(timestamp: number, lang: Language): string {
  const d = I18N[lang];
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 45) return d.justNow;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return d.minsAgo(mins);
  const hours = Math.floor(mins / 60);
  if (hours < 24) return d.hoursAgo(hours);
  const days = Math.floor(hours / 24);
  return d.daysAgo(days);
}
