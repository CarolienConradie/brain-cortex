import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';
import { DifficultyVector } from './levelSpec';

interface Analogy {
  a: string;
  b: string;
  c: string;
  d: string;
}

const BANK: Record<string, Analogy[]> = {
  beginner: [
    { a: 'hot', b: 'cold', c: 'big', d: 'small' },
    { a: 'day', b: 'night', c: 'light', d: 'dark' },
    { a: 'cat', b: 'kitten', c: 'dog', d: 'puppy' },
    { a: 'hand', b: 'glove', c: 'foot', d: 'shoe' },
    { a: 'bird', b: 'fly', c: 'fish', d: 'swim' },
    { a: 'sun', b: 'day', c: 'moon', d: 'night' },
    { a: 'pen', b: 'write', c: 'knife', d: 'cut' },
    { a: 'eye', b: 'see', c: 'ear', d: 'hear' },
    { a: 'happy', b: 'sad', c: 'fast', d: 'slow' },
    { a: 'up', b: 'down', c: 'left', d: 'right' },
    { a: 'rain', b: 'wet', c: 'fire', d: 'hot' },
    { a: 'key', b: 'lock', c: 'lid', d: 'jar' },
    { a: 'book', b: 'read', c: 'song', d: 'sing' },
    { a: 'cow', b: 'milk', c: 'hen', d: 'egg' },
    { a: 'king', b: 'queen', c: 'boy', d: 'girl' },
    { a: 'nose', b: 'smell', c: 'tongue', d: 'taste' },
    { a: 'car', b: 'road', c: 'boat', d: 'water' },
    { a: 'teacher', b: 'school', c: 'doctor', d: 'hospital' },
    { a: 'bread', b: 'baker', c: 'shoe', d: 'cobbler' },
    { a: 'paw', b: 'dog', c: 'hoof', d: 'horse' },
    { a: 'ice', b: 'cold', c: 'steam', d: 'hot' },
    { a: 'tree', b: 'leaf', c: 'flower', d: 'petal' },
    { a: 'start', b: 'finish', c: 'begin', d: 'end' },
    { a: 'sleep', b: 'bed', c: 'eat', d: 'table' },
    { a: 'rain', b: 'umbrella', c: 'cold', d: 'coat' },
    { a: 'wheel', b: 'car', c: 'wing', d: 'plane' },
    { a: 'page', b: 'book', c: 'brick', d: 'wall' },
    { a: 'pupil', b: 'learn', c: 'athlete', d: 'train' },
    { a: 'lion', b: 'roar', c: 'snake', d: 'hiss' },
    { a: 'mother', b: 'daughter', c: 'father', d: 'son' },
  ],
  easy: [
    { a: 'hammer', b: 'nail', c: 'screwdriver', d: 'screw' },
    { a: 'painter', b: 'brush', c: 'writer', d: 'pen' },
    { a: 'pilot', b: 'plane', c: 'captain', d: 'ship' },
    { a: 'tall', b: 'short', c: 'wide', d: 'narrow' },
    { a: 'chapter', b: 'book', c: 'scene', d: 'play' },
    { a: 'soldier', b: 'army', c: 'player', d: 'team' },
    { a: 'petal', b: 'flower', c: 'scale', d: 'fish' },
    { a: 'calf', b: 'cow', c: 'lamb', d: 'sheep' },
    { a: 'glove', b: 'hand', c: 'hat', d: 'head' },
    { a: 'bark', b: 'tree', c: 'skin', d: 'human' },
    { a: 'needle', b: 'thread', c: 'hook', d: 'line' },
    { a: 'piano', b: 'keys', c: 'guitar', d: 'strings' },
    { a: 'desert', b: 'dry', c: 'jungle', d: 'humid' },
    { a: 'frog', b: 'leap', c: 'snake', d: 'slither' },
    { a: 'breakfast', b: 'morning', c: 'dinner', d: 'evening' },
    { a: 'maple', b: 'tree', c: 'daisy', d: 'flower' },
    { a: 'island', b: 'ocean', c: 'oasis', d: 'desert' },
    { a: 'clay', b: 'potter', c: 'wood', d: 'carpenter' },
    { a: 'library', b: 'books', c: 'gallery', d: 'paintings' },
    { a: 'sheep', b: 'wool', c: 'silkworm', d: 'silk' },
    { a: 'spark', b: 'fire', c: 'seed', d: 'plant' },
    { a: 'menu', b: 'restaurant', c: 'catalogue', d: 'shop' },
    { a: 'lens', b: 'camera', c: 'blade', d: 'fan' },
    { a: 'winter', b: 'cold', c: 'summer', d: 'warm' },
    { a: 'stage', b: 'actor', c: 'court', d: 'judge' },
    { a: 'sugar', b: 'sweet', c: 'lemon', d: 'sour' },
    { a: 'telescope', b: 'stars', c: 'microscope', d: 'cells' },
    { a: 'helmet', b: 'head', c: 'shield', d: 'body' },
    { a: 'cub', b: 'bear', c: 'foal', d: 'horse' },
    { a: 'oven', b: 'bake', c: 'freezer', d: 'freeze' },
  ],
  medium: [
    { a: 'act', b: 'play', c: 'verse', d: 'poem' },
    { a: 'marathon', b: 'race', c: 'lecture', d: 'course' },
    { a: 'canvas', b: 'painter', c: 'stage', d: 'dancer' },
    { a: 'rudder', b: 'steer', c: 'brake', d: 'stop' },
    { a: 'symphony', b: 'composer', c: 'novel', d: 'author' },
    { a: 'cocoon', b: 'butterfly', c: 'tadpole', d: 'frog' },
    { a: 'calm', b: 'storm', c: 'dawn', d: 'dusk' },
    { a: 'vaccine', b: 'disease', c: 'helmet', d: 'injury' },
    { a: 'verdict', b: 'jury', c: 'diagnosis', d: 'doctor' },
    { a: 'chapter', b: 'novel', c: 'stanza', d: 'poem' },
    { a: 'drought', b: 'water', c: 'famine', d: 'food' },
    { a: 'compass', b: 'direction', c: 'clock', d: 'time' },
    { a: 'anchor', b: 'ship', c: 'root', d: 'tree' },
    { a: 'monarchy', b: 'king', c: 'democracy', d: 'president' },
    { a: 'caterpillar', b: 'butterfly', c: 'larva', d: 'beetle' },
    { a: 'prologue', b: 'beginning', c: 'epilogue', d: 'ending' },
    { a: 'sculptor', b: 'chisel', c: 'surgeon', d: 'scalpel' },
    { a: 'archipelago', b: 'islands', c: 'constellation', d: 'stars' },
    { a: 'pupil', b: 'eye', c: 'nostril', d: 'nose' },
    { a: 'marathon', b: 'endurance', c: 'sprint', d: 'speed' },
    { a: 'eraser', b: 'mistake', c: 'medicine', d: 'illness' },
    { a: 'telescope', b: 'distant', c: 'microscope', d: 'tiny' },
    { a: 'fossil', b: 'ancient', c: 'artifact', d: 'historical' },
    { a: 'vaccine', b: 'prevention', c: 'cure', d: 'treatment' },
    { a: 'dormant', b: 'volcano', c: 'hibernating', d: 'bear' },
    { a: 'conductor', b: 'orchestra', c: 'director', d: 'film' },
    { a: 'lens', b: 'focus', c: 'filter', d: 'purify' },
    { a: 'ignite', b: 'flame', c: 'plant', d: 'growth' },
    { a: 'palette', b: 'artist', c: 'keyboard', d: 'programmer' },
    { a: 'thermometer', b: 'temperature', c: 'barometer', d: 'pressure' },
  ],
  hard: [
    { a: 'hubris', b: 'downfall', c: 'diligence', d: 'success' },
    { a: 'panacea', b: 'cure', c: 'utopia', d: 'perfection' },
    { a: 'labyrinth', b: 'maze', c: 'enigma', d: 'puzzle' },
    { a: 'catalyst', b: 'reaction', c: 'spark', d: 'fire' },
    { a: 'paradox', b: 'contradiction', c: 'analogy', d: 'comparison' },
    { a: 'scalpel', b: 'surgeon', c: 'gavel', d: 'judge' },
    { a: 'eclipse', b: 'darkness', c: 'drought', d: 'scarcity' },
    { a: 'sonnet', b: 'poet', c: 'symphony', d: 'composer' },
    { a: 'embargo', b: 'trade', c: 'curfew', d: 'movement' },
    { a: 'mirage', b: 'desert', c: 'hallucination', d: 'mind' },
    { a: 'vaccine', b: 'immunity', c: 'education', d: 'knowledge' },
    { a: 'filibuster', b: 'delay', c: 'boycott', d: 'protest' },
    { a: 'metaphor', b: 'comparison', c: 'hyperbole', d: 'exaggeration' },
    { a: 'nocturnal', b: 'night', c: 'diurnal', d: 'day' },
    { a: 'carnivore', b: 'meat', c: 'herbivore', d: 'plants' },
    { a: 'democracy', b: 'vote', c: 'monarchy', d: 'crown' },
    { a: 'amnesia', b: 'memory', c: 'insomnia', d: 'sleep' },
    { a: 'prelude', b: 'beginning', c: 'coda', d: 'ending' },
    { a: 'anarchy', b: 'chaos', c: 'order', d: 'harmony' },
    { a: 'etymology', b: 'words', c: 'genealogy', d: 'ancestors' },
    { a: 'sedentary', b: 'stillness', c: 'nomadic', d: 'travel' },
    { a: 'antithesis', b: 'opposite', c: 'synonym', d: 'similar' },
    { a: 'soliloquy', b: 'monologue', c: 'duet', d: 'dialogue' },
    { a: 'cartography', b: 'maps', c: 'calligraphy', d: 'writing' },
    { a: 'entropy', b: 'disorder', c: 'symmetry', d: 'balance' },
    { a: 'aqueduct', b: 'water', c: 'pipeline', d: 'oil' },
    { a: 'conundrum', b: 'puzzle', c: 'revelation', d: 'answer' },
    { a: 'stoic', b: 'endure', c: 'hedonist', d: 'indulge' },
    { a: 'accolade', b: 'praise', c: 'rebuke', d: 'criticism' },
    { a: 'mosaic', b: 'tiles', c: 'tapestry', d: 'threads' },
  ],
};

const GENERIC_DISTRACTORS = [
  'chair', 'river', 'metal', 'cloud', 'stone', 'paper', 'green', 'dance',
  'music', 'sleep', 'bread', 'glass', 'wheel', 'floor', 'light', 'storm',
  'bridge', 'crown', 'flame', 'frost', 'grain', 'marsh', 'pearl', 'shade',
  'tower', 'vapor', 'bloom', 'coral', 'drift', 'ember', 'forge', 'haven',
  'ivory', 'jewel', 'kneel', 'lodge', 'orbit', 'prism', 'quill', 'ridge',
  'spine', 'torch', 'unity', 'vault', 'wrath', 'yield', 'cargo', 'mirth',
];

const CLOSE_DISTRACTORS: Record<string, string[]> = {
  beginner: ['warm', 'cool', 'tiny', 'large', 'tall', 'short', 'long', 'wide', 'wet', 'dry', 'deep', 'young', 'old'],
  easy: ['tool', 'craft', 'build', 'shape', 'work', 'grow', 'pull', 'bend', 'lift', 'turn', 'soft', 'firm'],
  medium: ['guide', 'lead', 'form', 'plan', 'cause', 'shift', 'phase', 'trait', 'scope', 'rank', 'mode', 'core'],
  hard: ['resolve', 'insight', 'tension', 'balance', 'theory', 'method', 'concept', 'symbol', 'notion', 'virtue', 'aspect'],
};

const recentlyShown: string[] = [];
const RECENT_WINDOW = 25;

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function resolveParams(difficulty: Difficulty, vector?: DifficultyVector) {
  const custom = vector?.custom ?? {};
  const pool: string = (custom.pool as string) ?? difficulty;
  const distractorCount: number = vector?.distractorCount ?? 3;
  const useClose: boolean = (custom.closeDistractors as boolean) ?? false;
  const hintLevel: number = vector?.hintLevel ?? 0;
  return { pool, distractorCount, useClose, hintLevel };
}

function makeAnalogyQuestion(difficulty: Difficulty, vector?: DifficultyVector): ExerciseQuestion {
  const { pool, distractorCount, useClose, hintLevel } = resolveParams(difficulty, vector);
  const list = BANK[pool] ?? BANK.beginner;
  const fresh = list.filter((e) => !recentlyShown.includes(e.a));
  const candidates = fresh.length > 0 ? fresh : list;
  const entry = candidates[Math.floor(Math.random() * candidates.length)];
  recentlyShown.push(entry.a);
  if (recentlyShown.length > RECENT_WINDOW) recentlyShown.shift();

  const distractorSource = useClose
    ? shuffle(
        (CLOSE_DISTRACTORS[pool] ?? CLOSE_DISTRACTORS.beginner).filter((w) => w !== entry.d)
      )
    : shuffle(GENERIC_DISTRACTORS.filter((w) => w !== entry.d));
  const distractors = distractorSource.slice(0, distractorCount);

  const displayText = hintLevel >= 2
    ? `${entry.a} is to ${entry.b} as ${entry.c} is to …`
    : `${entry.a} is to ${entry.b} as ${entry.c} is to …`;

  const hint = hintLevel === 1
    ? `The relationship is: ${entry.a} → ${entry.b}`
    : undefined;

  return {
    id: `analogy_${Date.now()}_${Math.floor(Math.random() * candidates.length)}`,
    prompt: `${entry.a} → ${entry.b},  ${entry.c} → ?`,
    displayText,
    choices: shuffle([entry.d, ...distractors]),
    payload: { answer: entry.d, hintLevel, hint },
  };
}

const PAR_TIMES: Record<Difficulty, number> = { beginner: 15_000, easy: 12_000, medium: 10_000, hard: 8_000 };

export const analogiesEngine: ExerciseEngine = {
  meta: {
    type: 'analogies',
    title: 'Analogies',
    description: 'Complete the analogy: A is to B as C is to …?',
    icon: '🔗',
    domain: 'language',
    category: 'learning',
    interaction: 'multiple-choice',
  },
  generate: (d, count, vector) => Array.from({ length: count }, () => makeAnalogyQuestion(d, vector)),
  generateOne: (d, vector) => makeAnalogyQuestion(d, vector),
  parTimeMs: (d, vector) => vector?.parTimeMs ?? PAR_TIMES[d],
  isCorrect: (q, raw) => raw === String(q.payload?.answer ?? ''),
  correctAnswerLabel: (q) => String(q.payload?.answer ?? ''),
  formatUserAnswer: (raw) => raw,
};
