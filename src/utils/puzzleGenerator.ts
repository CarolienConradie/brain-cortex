import { getTodayDateStr } from './workoutScheduler';

export type PuzzleType = 'number-cross' | 'anagram' | 'logic';

export interface NumberCrossPuzzle {
  type: 'number-cross';
  grid: (number | null)[][]; // null = blocked cell
  rowTargets: (number | null)[];
  colTargets: (number | null)[];
  solution: number[][];
  size: number;
}

export interface AnagramPuzzle {
  type: 'anagram';
  rounds: { scrambled: string; answer: string; hint: string }[];
}

export interface LogicPuzzle {
  type: 'logic';
  scenario: string;
  clues: string[];
  question: string;
  choices: string[];
  answer: string;
}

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

export function getPuzzleType(date: string): PuzzleType {
  const types: PuzzleType[] = ['number-cross', 'anagram', 'logic'];
  const seed = dateSeed(date);
  return types[seed % 3];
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
    rounds: selected.map((w) => ({
      scrambled: scrambleWord(w.word, rand),
      answer: w.word,
      hint: w.hint,
    })),
  };
}

interface LogicTemplate {
  scenario: string;
  clues: string[];
  question: string;
  choices: string[];
  answer: string;
}

const LOGIC_TEMPLATES: LogicTemplate[] = [
  {
    scenario: 'Three friends — Alex, Blake, and Casey — each have a different pet: a cat, a dog, and a fish.',
    clues: [
      'Alex does not have the dog.',
      'Blake does not have the cat.',
      'Casey has the fish.',
    ],
    question: 'Who has the dog?',
    choices: ['Alex', 'Blake', 'Casey'],
    answer: 'Blake',
  },
  {
    scenario: 'Three houses in a row are painted red, blue, and yellow. Three people — Dana, Eli, and Fran — each live in one.',
    clues: [
      'Dana lives in the middle house.',
      'The red house is on the left end.',
      'Fran does not live in the yellow house.',
    ],
    question: 'What colour is Eli\'s house?',
    choices: ['Red', 'Blue', 'Yellow'],
    answer: 'Red',
  },
  {
    scenario: 'Three students each scored differently on a test: 70, 85, and 100. The students are Gina, Hugo, and Ivy.',
    clues: [
      'Hugo scored higher than Gina.',
      'Ivy did not get the highest score.',
      'Gina did not score 85.',
    ],
    question: 'What did Ivy score?',
    choices: ['70', '85', '100'],
    answer: '85',
  },
  {
    scenario: 'Three people — Jo, Kim, and Leo — each drank a different beverage: coffee, tea, and juice.',
    clues: [
      'Jo does not drink coffee or juice.',
      'Kim does not drink tea.',
      'The juice drinker sits next to Jo.',
    ],
    question: 'What does Kim drink?',
    choices: ['Coffee', 'Tea', 'Juice'],
    answer: 'Coffee',
  },
  {
    scenario: 'Three athletes — Mia, Noah, and Olive — compete in swimming, running, and cycling.',
    clues: [
      'Mia does not run or cycle.',
      'Noah does not swim.',
      'Olive is not the runner.',
    ],
    question: 'What sport does Noah do?',
    choices: ['Swimming', 'Running', 'Cycling'],
    answer: 'Cycling',
  },
  {
    scenario: 'Three coworkers — Pat, Quinn, and Rosa — each took a different day off: Monday, Wednesday, and Friday.',
    clues: [
      'Pat took a day off later in the week than Quinn.',
      'Rosa did not take Friday off.',
      'Quinn did not take Wednesday off.',
    ],
    question: 'When did Rosa take off?',
    choices: ['Monday', 'Wednesday', 'Friday'],
    answer: 'Wednesday',
  },
  {
    scenario: 'Three chefs — Sam, Tara, and Uma — each made a different dish: pasta, soup, and salad.',
    clues: [
      'Sam did not make pasta or salad.',
      'Tara did not make soup.',
      'The pasta chef finished first.',
    ],
    question: 'What did Tara make?',
    choices: ['Pasta', 'Soup', 'Salad'],
    answer: 'Salad',
  },
  {
    scenario: 'Three books on a shelf are by authors Green, Hill, and Jones. The genres are mystery, romance, and sci-fi.',
    clues: [
      'Green\'s book is not a mystery.',
      'Hill\'s book is sci-fi.',
      'The romance novel is on the left.',
    ],
    question: 'What genre is Green\'s book?',
    choices: ['Mystery', 'Romance', 'Sci-fi'],
    answer: 'Romance',
  },
  {
    scenario: 'Three musicians — Val, Will, and Xena — play piano, guitar, and drums.',
    clues: [
      'Val does not play guitar or drums.',
      'Will does not play piano.',
      'Xena is not the guitarist.',
    ],
    question: 'What does Will play?',
    choices: ['Piano', 'Guitar', 'Drums'],
    answer: 'Guitar',
  },
  {
    scenario: 'Three hikers — Yuki, Zara, and Ava — each carried a different snack: trail mix, an apple, and a granola bar.',
    clues: [
      'Yuki does not have trail mix.',
      'Zara has the apple.',
      'Ava did not bring a granola bar.',
    ],
    question: 'What did Yuki carry?',
    choices: ['Trail mix', 'Apple', 'Granola bar'],
    answer: 'Granola bar',
  },
  {
    scenario: 'Three siblings — Ben, Cora, and Drew — are aged 8, 12, and 16.',
    clues: [
      'Ben is older than Cora.',
      'Drew is not the youngest.',
      'Cora is not 12.',
    ],
    question: 'How old is Drew?',
    choices: ['8', '12', '16'],
    answer: '12',
  },
  {
    scenario: 'Three friends — Eve, Finn, and Grace — each chose a different ice cream flavour: vanilla, chocolate, and strawberry.',
    clues: [
      'Eve did not pick chocolate.',
      'Finn chose strawberry.',
      'Grace does not like vanilla.',
    ],
    question: 'What did Eve choose?',
    choices: ['Vanilla', 'Chocolate', 'Strawberry'],
    answer: 'Vanilla',
  },
];

function generateLogic(rand: () => number): LogicPuzzle {
  const idx = Math.floor(rand() * LOGIC_TEMPLATES.length);
  const t = LOGIC_TEMPLATES[idx];
  return {
    type: 'logic',
    scenario: t.scenario,
    clues: t.clues,
    question: t.question,
    choices: seededShuffle(t.choices, rand),
    answer: t.answer,
  };
}

export function generateDailyPuzzle(date?: string): DailyPuzzleData {
  const d = date ?? getTodayDateStr();
  const puzzleType = getPuzzleType(d);
  const rand = seededRandom(dateSeed(d));

  switch (puzzleType) {
    case 'number-cross': return generateNumberCross(rand);
    case 'anagram': return generateAnagram(rand);
    case 'logic': return generateLogic(rand);
  }
}

export const PUZZLE_TIME_MS = 180_000; // 3 minutes
export const PUZZLE_XP_REWARD = 50;
