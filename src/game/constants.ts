import type { Color, ColorMeta, GameMode, Language } from '../types/ludo';

export const COLORS: readonly Color[] = ['purple', 'amber', 'emerald', 'rose'];

export const MODE_ACTIVE_COLORS: Record<GameMode, readonly Color[]> = {
  team: ['purple', 'amber', 'emerald', 'rose'],
  solo: ['purple', 'amber', 'emerald', 'rose'],
  three: ['purple', 'amber', 'emerald'],
  two: ['purple', 'emerald'],
};

export const COLOR_META: Record<Color, ColorMeta> = {
  purple: {
    hex: '#2563EB',
    dark: '#1e3a8a',
    block: '#1d4ed8',
    blockEdge: '#0f172a',
    team: 'A',
    partner: 'emerald',
    yard: [0, 0],
    startIdx: 0,
    topSide: true,
  },
  amber: {
    hex: '#D97706',
    dark: '#78350f',
    block: '#b45309',
    blockEdge: '#451a03',
    team: 'B',
    partner: 'rose',
    yard: [0, 9],
    startIdx: 13,
    topSide: true,
  },
  emerald: {
    hex: '#059669',
    dark: '#064e3b',
    block: '#047857',
    blockEdge: '#022c22',
    team: 'A',
    partner: 'purple',
    yard: [9, 9],
    startIdx: 26,
    topSide: false,
  },
  rose: {
    hex: '#DC2626',
    dark: '#7f1d1d',
    block: '#b91c1c',
    blockEdge: '#450a0a',
    team: 'B',
    partner: 'amber',
    yard: [9, 0],
    startIdx: 39,
    topSide: false,
  },
};

export const MAIN_TRACK: ReadonlyArray<[number, number]> = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9], [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8], [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], [7, 0], [6, 0],
];

export const HOME_LANES: Record<Color, ReadonlyArray<[number, number]>> = {
  purple: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  amber: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  emerald: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  rose: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
};

export const HOME_FINISH_OFFSETS: Record<Color, ReadonlyArray<[number, number]>> = {
  purple: [[7.25, 6.45], [7.75, 6.45], [7.25, 6.95], [7.75, 6.95]],
  amber: [[6.45, 7.25], [6.45, 7.75], [6.95, 7.25], [6.95, 7.75]],
  emerald: [[7.25, 8.05], [7.75, 8.05], [7.25, 8.55], [7.75, 8.55]],
  rose: [[8.05, 7.25], [8.05, 7.75], [8.55, 7.25], [8.55, 7.75]],
};

export const YARD_OFFSETS: ReadonlyArray<[number, number]> = [
  [1.95, 1.95],
  [1.95, 4.05],
  [4.05, 1.95],
  [4.05, 4.05],
];

export const SAFE_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);

export const DICE_DOTS: Record<number, readonly number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export interface Dictionary {
  title: string;
  setupSubtitle: string;
  newGameHeading: string;
  modeTeam: string;
  modeSolo: string;
  modeThree: string;
  modeTwo: string;
  teamPrefix: string;
  soloLabel: string;
  inactiveLabel: string;
  bot: string;
  human: string;
  start: string;
  modeBtn: string;
  savesBtn: string;
  rollQueue: string;
  allRolls: string;
  pair: string;
  single: string;
  starBreak: string;
  pairCaptureHome: string;
  pairCapture: string;
  captureHome: string;
  capture: string;
  singleOffTriple: string;
  twoStepPairCapture: string;
  lastPairCaptured: string;
  pairPenaltyCapture: string;
  pairBreakSelfCapture: string;
  pairNoCapture: string;
  homeBonus: string;
  allHome: (name: string, rankText: string) => string;
  rankOrdinal: (r: number) => string;
  twoHand: (a: string, b: string) => string;
  nextInvalidCancel: string;
  crownWinner: (label: string) => string;
  foulSix: string;
  sixNoMoveCancel: string;
  sixBonus: string;
  oddPairInvalid: string;
  noMove: string;
  exitTitle: string;
  exitSub: string;
  yes: string;
  no: string;
  musicOn: string;
  musicOff: string;
  soundOn: string;
  soundOff: string;
  playAgain: string;
  backToLobby: string;
  savedGamesTitle: string;
  savedGamesSub: string;
  slotLabel: (n: 1 | 2) => string;
  emptySlot: string;
  emptySlotHint: string;
  resume: string;
  saveHere: string;
  overwriteSave: string;
  deleteSlot: string;
  confirmDelete: string;
  confirmOverwrite: string;
  overwriteStartTitle: string;
  overwriteStartDesc: string;
  activeSlotLabel: (n: 1 | 2) => string;
  savedToSlot: (n: 1 | 2) => string;
  loadedFromSlot: (n: 1 | 2) => string;
  clearedSlot: (n: 1 | 2) => string;
  autoSaved: string;
  manualSaved: string;
  ongoingStatus: string;
  finishedStatus: string;
  movesCount: (n: number) => string;
  turnLabel: string;
  justNow: string;
  minsAgo: (m: number) => string;
  hoursAgo: (h: number) => string;
  daysAgo: (d: number) => string;
  close: string;
  cancel: string;
  replace: string;
  saveIntoSlot: string;
  startInSlot: (n: 1 | 2) => string;
  selectSlotForNew: string;
  victoryTitle: string;
  colors: Record<Color, string>;
}

export const I18N: Record<Language, Dictionary> = {
  bn: {
    title: 'LUDO PREMIUM',
    setupSubtitle: 'মোড ও খেলোয়াড় নির্বাচন করুন',
    newGameHeading: 'নতুন গেম',
    modeTeam: '২ vs ২ টিম',
    modeSolo: '১ vs ১ vs ১ vs ১',
    modeThree: '১ vs ১ vs ১',
    modeTwo: '১ vs ১',
    teamPrefix: 'টিম',
    soloLabel: 'একক',
    inactiveLabel: 'নিষ্ক্রিয়',
    bot: 'বট',
    human: 'মানুষ',
    start: 'গেম শুরু করুন',
    modeBtn: 'লবি',
    savesBtn: 'সেভ',
    rollQueue: 'দান',
    allRolls: 'সব',
    pair: 'জোড়া',
    single: 'একক',
    starBreak: 'স্টারে গিয়ে জোড়া ভেঙে গেছে!',
    pairCaptureHome: 'জোড়া কেটে দিয়েছে ও হোমে পৌঁছেছে! বোনাস দান',
    pairCapture: 'জোড়া কেটে দিয়েছে! বোনাস দান',
    captureHome: 'হোমে পৌঁছেছে ও কাটা পড়েছে! বোনাস দান',
    capture: 'কাটা পড়েছে! বোনাস দান',
    singleOffTriple: 'একক গুটি কাটা পড়েছে, জোড়া অক্ষত! বোনাস দান',
    twoStepPairCapture: '২ ধাপের একক গুটিতে জোড়া কাটা পড়েছে! বোনাস দান',
    lastPairCaptured: 'শেষে আসা জোড়া কাটা পড়েছে! বোনাস দান',
    pairPenaltyCapture: 'জোড় দান না পাওয়ায় নিজের জোড়া কাটা পড়েছে! (বোনাস নেই)',
    pairBreakSelfCapture: 'জোড়া ভেঙে গেছে! বিপক্ষের একক গুটি সেফ, পেছনের গুটিটি কাটা পড়েছে!',
    pairNoCapture: 'জোড়া গুটি সিঙ্গেল গুটির ওপর বসেছে (কাটা যাবে না)',
    homeBonus: 'হোমে পৌঁছেছে! বোনাস দান',
    allHome: (name, rankText) =>
      rankText
        ? `${name} ${rankText} স্থান অধিকার করেছে!`
        : `${name}-এর ৪টি গুটিই হোমে পৌঁছেছে!`,
    rankOrdinal: (r) => (r === 1 ? '১ম' : r === 2 ? '২য়' : r === 3 ? '৩য়' : '৪র্থ'),
    twoHand: (a, b) => `দুই হাত! ${a}-এর ডাইস এখন ${b}-এর`,
    nextInvalidCancel: 'পরের চাল কাজে লাগানো যাচ্ছে না — দান বাতিল!',
    crownWinner: (label) => `${label} বিজয়ী হয়েছে!`,
    foulSix: 'টানা ৩টি ৬ বাতিল! আবার দান দিন',
    sixNoMoveCancel: '৬-এর পর কোনো চাল নেই — ৬ বাতিল!',
    sixBonus: '৬! আরেকটি দান',
    oddPairInvalid: 'শুধু জোড়া আছে — বেজোড় চাল অবৈধ',
    noMove: 'কোনো চাল নেই',
    exitTitle: 'লবিতে ফিরে যেতে চান?',
    exitSub: 'আপনার চলমান গেমটি অটো-সেভ করা থাকবে।',
    yes: 'হ্যাঁ, ফিরে যান',
    no: 'না, খেলতে থাকুন',
    musicOn: 'ব্যাকগ্রাউন্ড মিউজিক চালু',
    musicOff: 'ব্যাকগ্রাউন্ড মিউজিক বন্ধ',
    soundOn: 'সাউন্ড চালু',
    soundOff: 'সাউন্ড বন্ধ',
    playAgain: 'আবার খেলুন',
    backToLobby: 'লবিতে যান',
    savedGamesTitle: 'ক্যাশ মেমরি (২টি সেভ স্লট)',
    savedGamesSub: 'সর্বোচ্চ ২টি চলমান গেম স্বয়ংক্রিয়ভাবে সংরক্ষিত থাকে',
    slotLabel: (n) => `স্লট ${n === 1 ? '১' : '২'}`,
    emptySlot: 'খালি স্লট',
    emptySlotHint: 'নতুন গেম শুরু করলে এখানে সেভ হবে',
    resume: 'চালু করুন',
    saveHere: 'এখানে সেভ করুন',
    overwriteSave: 'ওভাররাইট করুন',
    deleteSlot: 'মুছুন',
    confirmDelete: 'নিশ্চিত মুছুন',
    confirmOverwrite: 'রিপ্লেস করুন',
    overwriteStartTitle: 'দুটি স্লটই ব্যবহৃত হচ্ছে',
    overwriteStartDesc: 'নতুন গেম শুরু করতে কোন সেভ স্লটটি রিপ্লেস করতে চান?',
    activeSlotLabel: () => 'সক্রিয়',
    savedToSlot: (n) => `গেম স্লট ${n === 1 ? '১' : '২'}-এ সেভ হয়েছে`,
    loadedFromSlot: (n) => `স্লট ${n === 1 ? '১' : '২'} থেকে গেম লোড হয়েছে`,
    clearedSlot: (n) => `স্লট ${n === 1 ? '১' : '২'} খালি করা হয়েছে`,
    autoSaved: 'অটো-সেভ',
    manualSaved: 'ম্যানুয়াল সেভ',
    ongoingStatus: 'চলমান',
    finishedStatus: 'সমাপ্ত',
    movesCount: (n) => `${n}টি চাল`,
    turnLabel: 'দান',
    justNow: 'এইমাত্র',
    minsAgo: (m) => `${m} মি. আগে`,
    hoursAgo: (h) => `${h} ঘ. আগে`,
    daysAgo: (d) => `${d} দিন আগে`,
    close: 'বন্ধ করুন',
    cancel: 'বাতিল',
    replace: 'রিপ্লেস',
    saveIntoSlot: 'সেভ স্লট নির্বাচন করুন',
    startInSlot: (n) => `স্লট ${n === 1 ? '১' : '২'}-এ শুরু`,
    selectSlotForNew: 'সংরক্ষণের স্লট',
    victoryTitle: 'খেলা সমাপ্ত',
    colors: {
      purple: 'গাঢ় নীল',
      amber: 'গাঢ় হলুদ',
      emerald: 'গাঢ় সবুজ',
      rose: 'গাঢ় লাল',
    },
  },
  en: {
    title: 'LUDO PREMIUM',
    setupSubtitle: 'Choose a mode and configure players',
    newGameHeading: 'New Game',
    modeTeam: '2 vs 2 Team',
    modeSolo: '1 vs 1 vs 1 vs 1',
    modeThree: '1 vs 1 vs 1',
    modeTwo: '1 vs 1',
    teamPrefix: 'Team',
    soloLabel: 'Solo',
    inactiveLabel: 'Inactive',
    bot: 'Bot',
    human: 'Human',
    start: 'Start Game',
    modeBtn: 'Lobby',
    savesBtn: 'Saves',
    rollQueue: 'Rolls',
    allRolls: 'All',
    pair: 'Pair',
    single: 'Single',
    starBreak: 'Pair split on star square!',
    pairCaptureHome: 'Pair captured & reached home! Bonus roll',
    pairCapture: 'Pair captured! Bonus roll',
    captureHome: 'Reached home & captured! Bonus roll',
    capture: 'Captured! Bonus roll',
    singleOffTriple: 'Single pawn captured, pair intact! Bonus roll',
    twoStepPairCapture: 'Pair captured by 2-step singles! Bonus roll',
    lastPairCaptured: 'Latest pair captured! Bonus roll',
    pairPenaltyCapture: 'No even roll — your pair captured! (No bonus)',
    pairBreakSelfCapture: 'Pair broken! Opponent single stays safe — remaining pawn captured!',
    pairNoCapture: 'Pair landed on single pawn (no capture)',
    homeBonus: 'Reached home! Bonus roll',
    allHome: (name, rankText) =>
      rankText
        ? `${name} finished ${rankText}!`
        : `All 4 ${name} pawns reached home!`,
    rankOrdinal: (r) => (r === 1 ? '1st' : r === 2 ? '2nd' : r === 3 ? '3rd' : '4th'),
    twoHand: (a, b) => `Two-hand! ${a}'s dice now plays ${b}`,
    nextInvalidCancel: 'Next roll unusable — rolls cancelled!',
    crownWinner: (label) => `${label} claimed the crown!`,
    foulSix: 'Three 6s cancelled! Roll again',
    sixNoMoveCancel: 'No move after 6 — 6 cancelled!',
    sixBonus: '6! Bonus roll',
    oddPairInvalid: 'Only pairs remain — odd roll invalid',
    noMove: 'No valid moves',
    exitTitle: 'Return to lobby?',
    exitSub: 'Your ongoing game stays auto-saved in cache memory.',
    yes: 'Return to Lobby',
    no: 'Keep Playing',
    musicOn: 'Background music ON',
    musicOff: 'Background music OFF',
    soundOn: 'Sound effects ON',
    soundOff: 'Sound effects OFF',
    playAgain: 'Play Again',
    backToLobby: 'Back to Lobby',
    savedGamesTitle: 'Cache Memory (2 Save Slots)',
    savedGamesSub: 'Up to 2 ongoing games auto-save locally in your browser',
    slotLabel: (n) => `Slot ${n}`,
    emptySlot: 'Empty slot',
    emptySlotHint: 'Start a game or save one here',
    resume: 'Resume',
    saveHere: 'Save Here',
    overwriteSave: 'Overwrite',
    deleteSlot: 'Delete',
    confirmDelete: 'Confirm Delete',
    confirmOverwrite: 'Replace Save',
    overwriteStartTitle: 'Both cache slots are full',
    overwriteStartDesc: 'Choose which saved game to replace with your new match.',
    activeSlotLabel: () => 'Active',
    savedToSlot: (n) => `Game saved to Slot ${n}`,
    loadedFromSlot: (n) => `Resumed game from Slot ${n}`,
    clearedSlot: (n) => `Slot ${n} cleared`,
    autoSaved: 'Auto-saved',
    manualSaved: 'Saved',
    ongoingStatus: 'Ongoing',
    finishedStatus: 'Finished',
    movesCount: (n) => `${n} moves`,
    turnLabel: 'Turn',
    justNow: 'Just now',
    minsAgo: (m) => `${m}m ago`,
    hoursAgo: (h) => `${h}h ago`,
    daysAgo: (d) => `${d}d ago`,
    close: 'Close',
    cancel: 'Cancel',
    replace: 'Replace',
    saveIntoSlot: 'Select a cache slot',
    startInSlot: (n) => `Start in Slot ${n}`,
    selectSlotForNew: 'Save target',
    victoryTitle: 'Match Complete',
    colors: {
      purple: 'Deep Blue',
      amber: 'Deep Yellow',
      emerald: 'Deep Green',
      rose: 'Deep Red',
    },
  },
};
