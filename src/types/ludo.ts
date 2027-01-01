export type Color = 'purple' | 'amber' | 'emerald' | 'rose';
export type GameMode = 'team' | 'solo' | 'three' | 'two';
export type Language = 'bn' | 'en';
export type GamePhase = 'ROLL' | 'SELECT' | 'ANIMATING' | 'GAMEOVER';
export type TeamId = 'A' | 'B';
export type SlotId = 1 | 2;

export interface SeatConfig {
  isBot: boolean;
}

export type SeatsMap = Record<Color, SeatConfig>;

export interface Piece {
  id: number;
  color: Color;
  step: number; // -1 = yard, 0..50 = main track, 51..55 = home lane, 56 = finished home
}

export interface ArrivalRecord {
  pieceId: number;
  color: Color;
  team: string;
  seq: number;
}

export interface PairStackRecord {
  key: string;
  color: Color;
  team: string;
  pieceIds: number[];
  seq: number;
}

export interface ValidMove {
  type: 'single' | 'pair';
  pieceIds: number[];
  rollIdx: number;
  roll: number;
  targetStep: number;
  targetSteps?: [number, number];
  hopCount?: number;
  targetMain: number | null;
  yardExit?: boolean;
  doubleSixExit?: boolean;
  fromStar?: boolean;
  isFromTriple?: boolean;
  tripleMain?: number | null;
  pairLabel?: string;
  isCombo?: boolean;
  comboRollIndices?: number[];
  comboYardExit?: boolean;
  comboAfterExit?: number;
}

export interface AnimCoord {
  r: number;
  c: number;
  lift: number;
}

export interface GameSnapshot {
  version: 1;
  lang: Language;
  mode: GameMode;
  seats: SeatsMap;
  pieces: Piece[];
  turnIdx: number;
  rollQueue: number[];
  selectedRollIdx: number;
  consecutiveSixes: number;
  tripleSixSequence: number[];
  phase: Exclude<GamePhase, 'ANIMATING'>;
  displayDice: Record<Color, number>;
  winnerColors: Color[];
  finishOrder: Color[];
  finishRanks: Partial<Record<Color, number>>;
  stackedOnPairKeys: Record<number, string>;
  announcedTwoHand: Record<TeamId, boolean>;
  celebratedColors: Partial<Record<Color, boolean>>;
  moveCounter: number;
  arrivalSeq: Record<number, number>;
  singleArrivalsBySquare: Record<number, ArrivalRecord[]>;
  pairStackOrderBySquare: Record<number, PairStackRecord[]>;
}

export interface SaveSlotRecord {
  slotId: SlotId;
  savedAt: number;
  autoSaved: boolean;
  snapshot: GameSnapshot;
}

export type SaveSlotsState = {
  1: SaveSlotRecord | null;
  2: SaveSlotRecord | null;
};

export interface ColorMeta {
  hex: string;
  dark: string;
  block: string;
  blockEdge: string;
  team: TeamId;
  partner: Color;
  yard: [number, number];
  startIdx: number;
  topSide: boolean;
}
