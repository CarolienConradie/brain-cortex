import { getTodayDateStr } from './workoutScheduler';
import {
  REASONING_VARIANTS,
  ReasoningPuzzle,
  ReasoningVariant,
  generateReasoning,
} from './puzzles/reasoning';

export type PuzzleType = 'number-cross' | 'anagram' | 'logic';

/**
 * The specific puzzle shown on a given day. Broader than PuzzleType: the six
 * reasoning variants all render through the same UI but are entirely different
 * kinds of thinking, and the rotation treats them as separate days.
 */
export type PuzzleKind = 'number-cross' | 'anagram' | ReasoningVariant;

export const PUZZLE_KINDS: PuzzleKind[] = ['number-cross', 'anagram', ...REASONING_VARIANTS];

export interface NumberCrossPuzzle {
  type: 'number-cross';
  title: string;
  emoji: string;
  blurb: string;
  grid: (number | null)[][]; // null = blocked cell
  rowTargets: (number | null)[];
  colTargets: (number | null)[];
  solution: number[][];
  size: number;
}

export interface AnagramPuzzle {
  type: 'anagram';
  title: string;
  emoji: string;
  blurb: string;
  rounds: { scrambled: string; answer: string; hint: string }[];
}

export type LogicPuzzle = ReasoningPuzzle;

export type DailyPuzzleData = NumberCrossPuzzle | AnagramPuzzle | LogicPuzzle;

function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function dateSeed(date: string): number {
  let hash = 0;
  for (let i = 0; i < date.length; i++) {
    hash = (hash * 31 + date.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

function seededShuffle<T>(arr: T[], rand: () => number): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/**
 * Which puzzle a date gets.
 *
 * Uses FNV-1a rather than a running sum: consecutive dates differ by a fixed
 * amount under a plain sum, so `% n` marched through the list in lockstep and
 * the "rotation" was really just a repeating cycle you could set your watch by.
 */
export function getPuzzleKind(date: string): PuzzleKind {
  return PUZZLE_KINDS[fnv1a(date) % PUZZLE_KINDS.length];
}

/** The UI family a date's puzzle renders with. */
export function getPuzzleType(date: string): PuzzleType {
  const kind = getPuzzleKind(date);
  return kind === 'number-cross' || kind === 'anagram' ? kind : 'logic';
}

function fnv1a(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function generateNumberCross(rand: () => number): NumberCrossPuzzle {
  const size = 3;
  const solution: number[][] = [];
  for (let r = 0; r < size; r++) {
    const row: number[] = [];
    for (let c = 0; c < size; c++) {
      row.push(Math.floor(rand() * 8) + 1);
    }
    solution.push(row);
  }

  const rowTargets = solution.map((row) => row.reduce((a, b) => a + b, 0));
  const colTargets: number[] = [];
  for (let c = 0; c < size; c++) {
    colTargets.push(solution.reduce((sum, row) => sum + row[c], 0));
  }

  const grid: (number | null)[][] = solution.map((row) => row.map(() => null));
  const totalCells = size * size;
  const revealCount = Math.floor(totalCells * 0.33);
  const positions = Array.from({ length: totalCells }, (_, i) => i);
  const shuffled = seededShuffle(positions, rand);
  for (let i = 0; i < revealCount; i++) {
    const pos = shuffled[i];
    const r = Math.floor(pos / size);
    const c = pos % size;
    grid[r][c] = solution[r][c];
  }

  return {
    type: 'number-cross',
    title: 'Number Grid',
    emoji: '🔢',
    blurb: 'Fill the grid so every row and column hits its target.',
    grid,
    rowTargets,
    colTargets: colTargets.map((v) => v),
    solution,
    size,
  };
}

const ANAGRAM_WORDS: { word: string; hint: string }[] = [
  { word: 'BRAIN', hint: 'organ of thought' },
  { word: 'LOGIC', hint: 'rational thinking' },
  { word: 'PUZZLE', hint: 'a brain teaser' },
  { word: 'MEMORY', hint: 'ability to recall' },
  { word: 'FOCUS', hint: 'paying attention' },
  { word: 'THINK', hint: 'use your mind' },
  { word: 'SOLVE', hint: 'find the answer' },
  { word: 'SHARP', hint: 'mentally quick' },
  { word: 'CLEVER', hint: 'very smart' },
  { word: 'QUICK', hint: 'fast' },
  { word: 'REASON', hint: 'think logically' },
  { word: 'LEARN', hint: 'gain knowledge' },
  { word: 'STUDY', hint: 'read to know more' },
  { word: 'TRAIN', hint: 'practice to improve' },
  { word: 'SPEED', hint: 'how fast you go' },
  { word: 'SCORE', hint: 'points earned' },
  { word: 'LEVEL', hint: 'a stage or tier' },
  { word: 'POWER', hint: 'strength or force' },
  { word: 'QUEST', hint: 'a journey or search' },
  { word: 'MAGIC', hint: 'something unexplained' },
  { word: 'FLAME', hint: 'fire' },
  { word: 'STORM', hint: 'bad weather' },
  { word: 'DREAM', hint: 'happens while sleeping' },
  { word: 'LIGHT', hint: 'opposite of dark' },
  { word: 'WORLD', hint: 'the planet' },
  { word: 'HEART', hint: 'it pumps blood' },
  { word: 'OCEAN', hint: 'a huge body of water' },
  { word: 'MUSIC', hint: 'melodies and rhythm' },
  { word: 'DANCE', hint: 'move to music' },
  { word: 'TOWER', hint: 'a tall structure' },
  { word: 'CRAFT', hint: 'skill or handwork' },
  { word: 'FROST', hint: 'ice crystals' },
  { word: 'BLOOM', hint: 'a flower opens' },
  { word: 'GRAPH', hint: 'a visual chart' },
  { word: 'BLANK', hint: 'empty' },
  { word: 'PRIME', hint: 'first or chief' },
  { word: 'CRYPT', hint: 'underground vault' },
  { word: 'GLYPH', hint: 'carved symbol' },
  { word: 'PLUMB', hint: 'measure depth' },
  { word: 'SWIRL', hint: 'spin in circles' },
];

function scrambleWord(word: string, rand: () => number): string {
  const letters = word.split('');
  let scrambled: string;
  let attempts = 0;
  do {
    scrambled = seededShuffle(letters, rand).join('');
    attempts++;
  } while (scrambled === word && attempts < 20);
  return scrambled;
}

function generateAnagram(rand: () => number): AnagramPuzzle {
  const selected = seededShuffle(ANAGRAM_WORDS, rand).slice(0, 5);
  return {
    type: 'anagram',
    title: 'Anagram Challenge',
    emoji: '🔤',
    blurb: 'Unscramble the letters to find the hidden word.',
    rounds: selected.map((w) => ({
      scrambled: scrambleWord(w.word, rand),
      answer: w.word,
      hint: w.hint,
    })),
  };
}

export function generateDailyPuzzle(date?: string): DailyPuzzleData {
  const d = date ?? getTodayDateStr();
  const kind = getPuzzleKind(d);
  const rand = seededRandom(dateSeed(d));

  if (kind === 'number-cross') return generateNumberCross(rand);
  if (kind === 'anagram') return generateAnagram(rand);
  return generateReasoning(kind, rand);
}

export const PUZZLE_TIME_MS = 180_000; // 3 minutes
export const PUZZLE_XP_REWARD = 50;
