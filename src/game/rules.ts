import {
  COLOR_META,
  COLORS,
  HOME_FINISH_OFFSETS,
  HOME_LANES,
  MAIN_TRACK,
  MODE_ACTIVE_COLORS,
  SAFE_INDICES,
  YARD_OFFSETS,
} from './constants';
import type {
  ArrivalRecord,
  Color,
  GameMode,
  GameSnapshot,
  PairStackRecord,
  Piece,
  ValidMove,
} from '../types/ludo';

export function createInitialPieces(): Piece[] {
  const pieces: Piece[] = [];
  COLORS.forEach((color, cIdx) => {
    for (let i = 0; i < 4; i++) {
      pieces.push({ id: cIdx * 4 + i, color, step: -1 });
    }
  });
  return pieces;
}

export function getActiveColors(mode: GameMode): readonly Color[] {
  return MODE_ACTIVE_COLORS[mode] ?? COLORS;
}

export function isColorActive(mode: GameMode, color: Color): boolean {
  return getActiveColors(mode).includes(color);
}

export function isSoloMode(mode: GameMode): boolean {
  return mode !== 'team';
}

export function teamOf(mode: GameMode, color: Color): string {
  return isSoloMode(mode) ? color : COLOR_META[color].team;
}

export function areSameTeam(mode: GameMode, c1: Color, c2: Color): boolean {
  return c1 === c2 || (!isSoloMode(mode) && COLOR_META[c1].team === COLOR_META[c2].team);
}

export function isColorFinished(pieces: Piece[], color: Color): boolean {
  const pcs = pieces.filter((p) => p.color === color);
  return pcs.length === 4 && pcs.every((p) => p.step === 56);
}

export function getPartnerColor(color: Color): Color {
  return COLOR_META[color].partner;
}

export function getEffectiveController(
  mode: GameMode,
  pieces: Piece[],
  diceColor: Color
): Color {
  if (mode !== 'team') return diceColor;
  const partner = getPartnerColor(diceColor);
  return isColorFinished(pieces, diceColor) && !isColorFinished(pieces, partner)
    ? partner
    : diceColor;
}

export function getMainIndex(piece: Piece): number | null {
  if (piece.step < 0 || piece.step > 50) return null;
  return (COLOR_META[piece.color].startIdx + piece.step) % 52;
}

export function getPiecesAtMainIdx(pieces: Piece[], mainIdx: number): Piece[] {
  return pieces.filter((p) => getMainIndex(p) === mainIdx);
}

export function isPairMainIndex(mainIdx: number | null | undefined): mainIdx is number {
  return mainIdx !== null && mainIdx !== undefined && !SAFE_INDICES.has(mainIdx);
}

export function getPieceCoord(piece: Piece): [number, number] {
  const meta = COLOR_META[piece.color];
  if (piece.step === -1) {
    const [yr, yc] = meta.yard;
    const [or, oc] = YARD_OFFSETS[piece.id % 4];
    return [yr + or, yc + oc];
  }
  if (piece.step >= 56) {
    const slots = HOME_FINISH_OFFSETS[piece.color];
    return slots[piece.id % slots.length];
  }
  if (piece.step >= 51) {
    const laneIdx = Math.min(piece.step - 51, 4);
    const [r, c] = HOME_LANES[piece.color][laneIdx];
    return [r + 0.5, c + 0.5];
  }
  const [r, c] = MAIN_TRACK[(meta.startIdx + piece.step) % 52];
  return [r + 0.5, c + 0.5];
}

export function fairDiceRoll(): number {
  try {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const arr = new Uint32Array(1);
      const limit = Math.floor(0x100000000 / 6) * 6;
      let v = 0;
      do {
        window.crypto.getRandomValues(arr);
        v = arr[0];
      } while (v >= limit);
      return (v % 6) + 1;
    }
  } catch {
    // Fallback to Math.random below
  }
  return Math.floor(Math.random() * 6) + 1;
}

export function shouldBoostSix(pieces: Piece[], color: Color): boolean {
  return pieces.filter((p) => p.color === color && p.step === -1).length >= 3;
}

export function weightedDiceRoll(boostSix = false, sixWeight = 0.28): number {
  if (!boostSix) return fairDiceRoll();
  return Math.random() < sixWeight ? 6 : Math.floor(Math.random() * 5) + 1;
}

export interface SquareGroupAnalysis {
  sameColorPairs: Array<{
    type: 'pair';
    color: Color;
    team: string;
    pieces: [Piece, Piece];
    seq: number;
  }>;
  teamPairs: Array<{
    type: 'dual-pair';
    team: string;
    colors: Color[];
    pieces: [Piece, Piece];
    seq: number;
  }>;
  leftoverSingles: Piece[];
  byColor: Partial<Record<Color, Piece[]>>;
}

export function analyzeSquareGroups(
  mode: GameMode,
  arrivalSeq: Record<number, number>,
  pawns: Piece[]
): SquareGroupAnalysis {
  const sameColorPairs: SquareGroupAnalysis['sameColorPairs'] = [];
  const byColor: Partial<Record<Color, Piece[]>> = {};

  pawns.forEach((p) => {
    const arr = byColor[p.color] ?? [];
    arr.push(p);
    byColor[p.color] = arr;
  });

  const leftoverSingles: Piece[] = [];
  (Object.entries(byColor) as Array<[Color, Piece[]]>).forEach(([color, list]) => {
    const sorted = list
      .slice()
      .sort((a, b) => (arrivalSeq[a.id] ?? 0) - (arrivalSeq[b.id] ?? 0));
    while (sorted.length >= 2) {
      const p1 = sorted.shift()!;
      const p2 = sorted.shift()!;
      sameColorPairs.push({
        type: 'pair',
        color,
        team: teamOf(mode, color),
        pieces: [p1, p2],
        seq: Math.max(arrivalSeq[p1.id] ?? 0, arrivalSeq[p2.id] ?? 0),
      });
    }
    if (sorted.length === 1) {
      leftoverSingles.push(sorted[0]);
    }
  });

  const teamPairs: SquareGroupAnalysis['teamPairs'] = [];
  if (!isSoloMode(mode)) {
    const byTeamSingles: Record<string, Piece[]> = {};
    leftoverSingles.forEach((p) => {
      const tm = teamOf(mode, p.color);
      byTeamSingles[tm] = byTeamSingles[tm] ?? [];
      byTeamSingles[tm].push(p);
    });
    Object.entries(byTeamSingles).forEach(([tm, list]) => {
      const distinctColors = Array.from(new Set(list.map((p) => p.color)));
      if (list.length >= 2 && distinctColors.length >= 2) {
        teamPairs.push({
          type: 'dual-pair',
          team: tm,
          colors: distinctColors,
          pieces: [list[0], list[1]],
          seq: Math.max(arrivalSeq[list[0].id] ?? 0, arrivalSeq[list[1].id] ?? 0),
        });
      }
    });
  }

  return { sameColorPairs, teamPairs, leftoverSingles, byColor };
}

export function getOpponentPairSignatureAt(
  snap: Pick<GameSnapshot, 'mode' | 'pieces' | 'arrivalSeq'>,
  mainIdx: number | null,
  actorColor: Color
): string | null {
  if (mainIdx === null || SAFE_INDICES.has(mainIdx)) return null;
  const opps = getPiecesAtMainIdx(snap.pieces, mainIdx).filter(
    (p) => !areSameTeam(snap.mode, p.color, actorColor)
  );
  const info = analyzeSquareGroups(snap.mode, snap.arrivalSeq, opps);
  if (!info.sameColorPairs.length && !info.teamPairs.length) return null;
  const ids = opps
    .map((p) => p.id)
    .sort((a, b) => a - b)
    .join(',');
  return `${mainIdx}:${ids}`;
}

export function hasStackedOnOpponentPair(
  stackedOnPairKeys: Record<number, string>,
  pieceId: number,
  sig: string | null
): boolean {
  return Boolean(sig) && stackedOnPairKeys[pieceId] === sig;
}

export function checkSingleStepRule(
  snap: Pick<GameSnapshot, 'mode' | 'pieces' | 'arrivalSeq' | 'stackedOnPairKeys'>,
  piece: Piece,
  steps: number,
  color: Color,
  isPairMove = false
): boolean {
  const startStep = piece.step;
  const targetStep = startStep + steps;
  if (targetStep > 56) return false;
  const meta = COLOR_META[color];
  if (startStep === -1) {
    return getOpponentPairSignatureAt(snap, meta.startIdx, color) === null;
  }
  if (isPairMove) return true;
  const currentMain = getMainIndex(piece);
  const maxMainStep = Math.min(targetStep - 1, 50);
  for (let s = startStep + 1; s <= maxMainStep; s++) {
    if (s < 0) continue;
    const m = (meta.startIdx + s) % 52;
    if (currentMain !== null && m === currentMain) continue;
    const sig = getOpponentPairSignatureAt(snap, m, color);
    if (sig && !hasStackedOnOpponentPair(snap.stackedOnPairKeys, piece.id, sig)) {
      return false;
    }
  }
  return true;
}

export function hasOnlyPairedPawns(pieces: Piece[], color: Color): boolean {
  const active = pieces.filter((p) => p.color === color && p.step < 56);
  if (active.length < 2 || active.some((p) => p.step < 0 || p.step > 50)) return false;
  const buckets: Record<string, number> = {};
  for (const p of active) {
    const m = getMainIndex(p);
    if (!isPairMainIndex(m)) return false;
    const key = `${p.step}-${m}`;
    buckets[key] = (buckets[key] ?? 0) + 1;
  }
  return Object.values(buckets).every((cnt) => cnt >= 2);
}

export function getSameColorTriplePawnsAt(
  pieces: Piece[],
  mainIdx: number | null | undefined,
  color: Color
): Piece[] {
  if (mainIdx === null || mainIdx === undefined) return [];
  const list = pieces.filter(
    (p) => p.color === color && p.step >= 0 && p.step <= 50 && getMainIndex(p) === mainIdx
  );
  if (list.length < 3) return [];
  const byStep: Record<number, Piece[]> = {};
  list.forEach((p) => {
    byStep[p.step] = byStep[p.step] ?? [];
    byStep[p.step].push(p);
  });
  const matched = Object.values(byStep).find((grp) => grp.length >= 3);
  return matched ?? list;
}

export function computeValidMoves(snap: GameSnapshot, pairLabel: string): ValidMove[] {
  const diceColor = COLORS[snap.turnIdx];
  const color = getEffectiveController(snap.mode, snap.pieces, diceColor);
  const moves: ValidMove[] = [];
  if (snap.rollQueue.length === 0) return moves;

  const meta = COLOR_META[color];
  const myPieces = snap.pieces.filter((p) => p.color === color && p.step < 56);
  const onlyPairs = hasOnlyPairedPawns(snap.pieces, color);
  const isDoubleSixExit = snap.rollQueue.filter((r) => r === 6).length >= 2;

  snap.rollQueue.forEach((roll, rollIdx) => {
    const isOddRoll = roll % 2 !== 0;

    // Single pawn moves
    if (!(onlyPairs && isOddRoll)) {
      myPieces.forEach((p) => {
        if (p.step === -1) {
          if (roll === 6 && checkSingleStepRule(snap, p, 6, color)) {
            moves.push({
              type: 'single',
              pieceIds: [p.id],
              rollIdx,
              roll,
              targetStep: 0,
              targetMain: meta.startIdx,
              yardExit: true,
              doubleSixExit: isDoubleSixExit,
            });
          }
          return;
        }
        const nextStep = p.step + roll;
        if (nextStep > 56 || !checkSingleStepRule(snap, p, roll, color)) return;
        const targetMain = nextStep <= 50 ? (meta.startIdx + nextStep) % 52 : null;
        const pMain = getMainIndex(p);
        const sameCellCount =
          pMain !== null
            ? myPieces.filter(
                (x) => x.step >= 0 && x.step <= 50 && getMainIndex(x) === pMain
              ).length
            : 0;
        const onStar = pMain !== null && SAFE_INDICES.has(pMain);

        if (sameCellCount >= 4) return;
        const hasOpponentDualPairHere =
          pMain !== null && !onStar && getOpponentPairSignatureAt(snap, pMain, color) !== null;
        if (sameCellCount === 2 && !onStar && !hasOpponentDualPairHere) return;

        moves.push({
          type: 'single',
          pieceIds: [p.id],
          rollIdx,
          roll,
          targetStep: nextStep,
          targetMain,
          isFromTriple: sameCellCount === 3,
          tripleMain: sameCellCount === 3 ? pMain : null,
        });
      });
    }

    // Pair moves (even rolls move pair half distance)
    if (!isOddRoll) {
      const hopCount = roll / 2;
      const groups: Record<number, Piece[]> = {};
      myPieces
        .filter((p) => p.step >= 0 && p.step <= 50)
        .forEach((p) => {
          const m = getMainIndex(p);
          if (m !== null) {
            groups[m] = groups[m] ?? [];
            groups[m].push(p);
          }
        });

      Object.entries(groups).forEach(([mKey, grp]) => {
        const mNum = Number(mKey);
        const isFromStar = SAFE_INDICES.has(mNum);
        const sorted = grp
          .slice()
          .sort((a, b) => (snap.arrivalSeq[a.id] ?? 0) - (snap.arrivalSeq[b.id] ?? 0));
        const seenPairRoll = new Set<string>();

        for (let i = 0; i < sorted.length; i++) {
          for (let j = i + 1; j < sorted.length; j++) {
            const p1 = sorted[i];
            const p2 = sorted[j];
            if (p1.color !== p2.color) continue;
            const dedupKey = `${mNum}:${p1.color}:${roll}`;
            if (seenPairRoll.has(dedupKey)) continue;

            const n1 = p1.step + hopCount;
            const n2 = p2.step + hopCount;
            if (
              n1 > 56 ||
              n2 > 56 ||
              !checkSingleStepRule(snap, p1, hopCount, color, true) ||
              !checkSingleStepRule(snap, p2, hopCount, color, true)
            ) {
              continue;
            }
            seenPairRoll.add(dedupKey);
            const m1 = n1 <= 50 ? (meta.startIdx + n1) % 52 : null;
            const m2 = n2 <= 50 ? (meta.startIdx + n2) % 52 : null;
            moves.push({
              type: 'pair',
              pairLabel,
              fromStar: isFromStar,
              pieceIds: [p1.id, p2.id],
              rollIdx,
              roll,
              hopCount,
              targetSteps: [n1, n2],
              targetStep: Math.max(n1, n2),
              targetMain: m1 !== null && m1 === m2 ? m1 : null,
              tripleMain: grp.length >= 3 ? mNum : null,
            });
          }
        }
      });
    }
  });

  return moves;
}

export function hasSingleUnambiguousMove(validMoves: ValidMove[]): boolean {
  if (!validMoves.length) return false;
  const hasTripleEvenChoice = validMoves.some(
    (m) => m.tripleMain !== null && m.tripleMain !== undefined && m.roll % 2 === 0
  );
  if (hasTripleEvenChoice) return false;
  if (validMoves.length === 1) return true;
  const first = validMoves[0];
  const firstKey = `${first.type}:${first.pieceIds.slice().sort().join(',')}:${first.targetStep}`;
  return validMoves.every(
    (m) => `${m.type}:${m.pieceIds.slice().sort().join(',')}:${m.targetStep}` === firstKey
  );
}

export function recordArrivalMutable(
  snap: GameSnapshot,
  movedPieces: Piece[],
  mainIdx: number | null
): void {
  if (mainIdx === null || SAFE_INDICES.has(mainIdx)) return;
  snap.moveCounter += 1;
  const seq = snap.moveCounter;
  movedPieces.forEach((p) => {
    snap.arrivalSeq[p.id] = seq;
  });
  const list: ArrivalRecord[] = snap.singleArrivalsBySquare[mainIdx] ?? [];
  movedPieces.forEach((p) => {
    if (!list.some((x) => x.pieceId === p.id)) {
      list.push({
        pieceId: p.id,
        color: p.color,
        team: teamOf(snap.mode, p.color),
        seq,
      });
    }
  });
  snap.singleArrivalsBySquare[mainIdx] = list;

  const atSq = getPiecesAtMainIdx(snap.pieces, mainIdx).filter(
    (p) => p.step >= 0 && p.step <= 50
  );
  const info = analyzeSquareGroups(snap.mode, snap.arrivalSeq, atSq);
  const stackArr: PairStackRecord[] = snap.pairStackOrderBySquare[mainIdx] ?? [];
  info.sameColorPairs.forEach((pair) => {
    const key = pair.pieces
      .map((x) => x.id)
      .sort((a, b) => a - b)
      .join('-');
    const existing = stackArr.find((x) => x.key === key);
    if (existing) {
      existing.seq = Math.max(existing.seq, pair.seq);
    } else {
      stackArr.push({
        key,
        color: pair.color,
        team: pair.team,
        pieceIds: pair.pieces.map((x) => x.id),
        seq: pair.seq,
      });
    }
  });
  snap.pairStackOrderBySquare[mainIdx] = stackArr;
}

export function cleanupSquareTrackingMutable(
  snap: GameSnapshot,
  mainIdx: number | null
): void {
  if (mainIdx === null) return;
  const alive = getPiecesAtMainIdx(snap.pieces, mainIdx).filter(
    (p) => p.step >= 0 && p.step <= 50
  );
  const aliveIds = new Set(alive.map((p) => p.id));
  snap.singleArrivalsBySquare[mainIdx] = (
    snap.singleArrivalsBySquare[mainIdx] ?? []
  ).filter((x) => aliveIds.has(x.pieceId));

  const byColor: Partial<Record<Color, number>> = {};
  alive.forEach((p) => {
    byColor[p.color] = (byColor[p.color] ?? 0) + 1;
  });

  snap.pairStackOrderBySquare[mainIdx] = (
    snap.pairStackOrderBySquare[mainIdx] ?? []
  ).filter(
    (item) =>
      item.pieceIds.every((id) => aliveIds.has(id)) && (byColor[item.color] ?? 0) >= 2
  );
}

export function pickBotMove(snap: GameSnapshot, validMoves: ValidMove[]): ValidMove {
  const diceColor = COLORS[snap.turnIdx];
  const actorColor = getEffectiveController(snap.mode, snap.pieces, diceColor);

  const scored = validMoves
    .map((m) => {
      let score = m.roll;
      if (m.yardExit) score += 22;
      if (m.targetStep === 56) score += 45;
      if (m.targetStep >= 51 && m.targetStep < 56) score += 12;

      if (m.targetMain !== null && SAFE_INDICES.has(m.targetMain)) {
        score += 10;
      }

      if (m.targetMain !== null && !SAFE_INDICES.has(m.targetMain)) {
        const opps = getPiecesAtMainIdx(snap.pieces, m.targetMain).filter(
          (p) => p.step >= 0 && p.step <= 50 && !areSameTeam(snap.mode, p.color, actorColor)
        );
        if (opps.length > 0) {
          const oppInfo = analyzeSquareGroups(snap.mode, snap.arrivalSeq, opps);
          const oppHasPair = oppInfo.sameColorPairs.length > 0 || oppInfo.teamPairs.length > 0;
          if (m.type === 'pair' && oppHasPair) score += 48;
          else if (m.type !== 'pair' && !oppHasPair) score += 34;
          else if (m.type !== 'pair' && opps.length === 3 && oppInfo.leftoverSingles.length === 1) {
            score += 30;
          }
        }
      }

      if (m.type === 'pair') {
        score -= 10;
      }

      // Slight preference to advance leading pieces safely
      const lead = m.targetStep / 10;
      score += lead;

      return { m, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0].m;
}
