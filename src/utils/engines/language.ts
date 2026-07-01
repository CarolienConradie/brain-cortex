import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';

const BANK: Record<Difficulty, { word: string; match: string }[]> = {
  beginner: [
    { word: 'BIG', match: 'large' },
    { word: 'HOT', match: 'warm' },
    { word: 'SAD', match: 'unhappy' },
    { word: 'FAST', match: 'quick' },
    { word: 'SMALL', match: 'tiny' },
    { word: 'HAPPY', match: 'glad' },
    { word: 'COLD', match: 'chilly' },
    { word: 'LOUD', match: 'noisy' },
    { word: 'NICE', match: 'kind' },
    { word: 'SCARED', match: 'afraid' },
    { word: 'CLEAN', match: 'tidy' },
    { word: 'RICH', match: 'wealthy' },
    { word: 'DARK', match: 'dim' },
    { word: 'THIN', match: 'slim' },
    { word: 'TALL', match: 'high' },
    { word: 'SICK', match: 'ill' },
    { word: 'GLAD', match: 'pleased' },
    { word: 'MEAN', match: 'cruel' },
    { word: 'DULL', match: 'boring' },
    { word: 'WET', match: 'damp' },
    { word: 'WIDE', match: 'broad' },
    { word: 'SHUT', match: 'closed' },
    { word: 'ODD', match: 'strange' },
    { word: 'SOFT', match: 'gentle' },
    { word: 'LAZY', match: 'idle' },
    { word: 'HURT', match: 'injured' },
    { word: 'LOST', match: 'missing' },
    { word: 'FULL', match: 'packed' },
    { word: 'CALM', match: 'peaceful' },
    { word: 'HUGE', match: 'enormous' },
    { word: 'MANY', match: 'numerous' },
    { word: 'RUDE', match: 'impolite' },
    { word: 'UGLY', match: 'hideous' },
    { word: 'FLAT', match: 'level' },
    { word: 'REAL', match: 'genuine' },
    { word: 'SAME', match: 'identical' },
    { word: 'WEAK', match: 'feeble' },
    { word: 'WILD', match: 'untamed' },
    { word: 'GREY', match: 'drab' },
    { word: 'NEAT', match: 'orderly' },
  ],
  easy: [
    { word: 'SMART', match: 'clever' },
    { word: 'ANGRY', match: 'furious' },
    { word: 'TIRED', match: 'exhausted' },
    { word: 'STRONG', match: 'powerful' },
    { word: 'QUIET', match: 'silent' },
    { word: 'FUNNY', match: 'amusing' },
    { word: 'EASY', match: 'simple' },
    { word: 'HARD', match: 'difficult' },
    { word: 'OLD', match: 'ancient' },
    { word: 'BRIGHT', match: 'shiny' },
    { word: 'CLOSE', match: 'near' },
    { word: 'WHOLE', match: 'entire' },
    { word: 'BEGIN', match: 'start' },
    { word: 'END', match: 'finish' },
    { word: 'AFRAID', match: 'fearful' },
    { word: 'BRAVE', match: 'courageous' },
    { word: 'CHEAT', match: 'deceive' },
    { word: 'DAMAGE', match: 'harm' },
    { word: 'EMPTY', match: 'vacant' },
    { word: 'FOGGY', match: 'misty' },
    { word: 'GIANT', match: 'massive' },
    { word: 'HONEST', match: 'truthful' },
    { word: 'INSECT', match: 'bug' },
    { word: 'JOYFUL', match: 'cheerful' },
    { word: 'KEEP', match: 'retain' },
    { word: 'LOYAL', match: 'faithful' },
    { word: 'MEND', match: 'repair' },
    { word: 'NARROW', match: 'thin' },
    { word: 'OCCUR', match: 'happen' },
    { word: 'PLAIN', match: 'ordinary' },
    { word: 'RAPID', match: 'swift' },
    { word: 'SILLY', match: 'foolish' },
    { word: 'TOUGH', match: 'sturdy' },
    { word: 'UNITE', match: 'join' },
    { word: 'VANISH', match: 'disappear' },
    { word: 'WANDER', match: 'roam' },
    { word: 'YEARLY', match: 'annual' },
    { word: 'ZENITH', match: 'peak' },
    { word: 'BLEND', match: 'mix' },
    { word: 'CRAFT', match: 'skill' },
  ],
  medium: [
    { word: 'CALM', match: 'serene' },
    { word: 'STRANGE', match: 'peculiar' },
    { word: 'EAGER', match: 'keen' },
    { word: 'FRAGILE', match: 'delicate' },
    { word: 'GENEROUS', match: 'giving' },
    { word: 'WEARY', match: 'fatigued' },
    { word: 'VACANT', match: 'empty' },
    { word: 'STERN', match: 'strict' },
    { word: 'TIMID', match: 'shy' },
    { word: 'GLOOMY', match: 'dreary' },
    { word: 'PRECISE', match: 'exact' },
    { word: 'CONCEAL', match: 'hide' },
    { word: 'DESPISE', match: 'loathe' },
    { word: 'ENDURE', match: 'withstand' },
    { word: 'FEEBLE', match: 'frail' },
    { word: 'GRACIOUS', match: 'courteous' },
    { word: 'HASTEN', match: 'hurry' },
    { word: 'IMMENSE', match: 'vast' },
    { word: 'JUBILANT', match: 'elated' },
    { word: 'LENIENT', match: 'tolerant' },
    { word: 'MUNDANE', match: 'ordinary' },
    { word: 'NOTABLE', match: 'remarkable' },
    { word: 'OBSCURE', match: 'unclear' },
    { word: 'PECULIAR', match: 'unusual' },
    { word: 'QUAINT', match: 'charming' },
    { word: 'RUTHLESS', match: 'merciless' },
    { word: 'SERENE', match: 'tranquil' },
    { word: 'TEDIOUS', match: 'dull' },
    { word: 'URGENT', match: 'pressing' },
    { word: 'VINDICTIVE', match: 'spiteful' },
    { word: 'WHIMSICAL', match: 'fanciful' },
    { word: 'ABSURD', match: 'ridiculous' },
    { word: 'BENIGN', match: 'harmless' },
    { word: 'CHRONIC', match: 'persistent' },
    { word: 'DILIGENT', match: 'hardworking' },
    { word: 'ELUSIVE', match: 'evasive' },
    { word: 'FUTILE', match: 'pointless' },
    { word: 'HOSTILE', match: 'unfriendly' },
    { word: 'INTRICATE', match: 'complex' },
    { word: 'JOVIAL', match: 'merry' },
  ],
  hard: [
    { word: 'CANDID', match: 'frank' },
    { word: 'LUCID', match: 'clear' },
    { word: 'METICULOUS', match: 'careful' },
    { word: 'AMPLE', match: 'plentiful' },
    { word: 'NIMBLE', match: 'agile' },
    { word: 'SCARCE', match: 'rare' },
    { word: 'STUBBORN', match: 'obstinate' },
    { word: 'VIVID', match: 'bright' },
    { word: 'ELOQUENT', match: 'articulate' },
    { word: 'FRUGAL', match: 'thrifty' },
    { word: 'RESILIENT', match: 'tough' },
    { word: 'TRANQUIL', match: 'peaceful' },
    { word: 'ZEALOUS', match: 'devoted' },
    { word: 'PRUDENT', match: 'sensible' },
    { word: 'VERBOSE', match: 'wordy' },
    { word: 'AMBIGUOUS', match: 'vague' },
    { word: 'BENEVOLENT', match: 'generous' },
    { word: 'CLANDESTINE', match: 'secret' },
    { word: 'DEFUNCT', match: 'extinct' },
    { word: 'EPHEMERAL', match: 'fleeting' },
    { word: 'FASTIDIOUS', match: 'fussy' },
    { word: 'GREGARIOUS', match: 'sociable' },
    { word: 'HAPLESS', match: 'unfortunate' },
    { word: 'IMPETUOUS', match: 'impulsive' },
    { word: 'JUDICIOUS', match: 'wise' },
    { word: 'KOWTOW', match: 'grovel' },
    { word: 'LETHARGIC', match: 'sluggish' },
    { word: 'MAGNANIMOUS', match: 'forgiving' },
    { word: 'NEFARIOUS', match: 'wicked' },
    { word: 'OBSEQUIOUS', match: 'fawning' },
    { word: 'PERFUNCTORY', match: 'cursory' },
    { word: 'QUIXOTIC', match: 'idealistic' },
    { word: 'RETICENT', match: 'reserved' },
    { word: 'SYCOPHANT', match: 'flatterer' },
    { word: 'TACITURN', match: 'quiet' },
    { word: 'UBIQUITOUS', match: 'everywhere' },
    { word: 'VORACIOUS', match: 'insatiable' },
    { word: 'WISTFUL', match: 'yearning' },
    { word: 'ACRIMONIOUS', match: 'bitter' },
    { word: 'DUPLICITOUS', match: 'deceitful' },
  ],
};

const DISTRACTORS = [
  'heavy', 'silent', 'bitter', 'round', 'frozen', 'hollow', 'gentle', 'narrow',
  'steep', 'plain', 'sour', 'dim', 'rough', 'stale', 'crisp', 'blunt', 'damp',
  'loud', 'empty', 'sharp', 'wide', 'tame', 'humble', 'distant', 'rigid', 'murky',
  'brittle', 'jagged', 'fertile', 'modest', 'hostile', 'fluent', 'idle', 'vague',
  'bold', 'dense', 'eager', 'faint', 'grave', 'harsh', 'jolly', 'keen', 'lush',
  'meek', 'noble', 'pale', 'rash', 'tense', 'vivid', 'wary', 'brisk', 'crude',
  'dreary', 'earnest', 'fickle', 'grim', 'lavish', 'morbid', 'placid', 'serene',
  'somber', 'subtle', 'vulgar', 'witty', 'absurd', 'candid', 'docile', 'fervent',
];

const recentlyShown: string[] = [];
const RECENT_WINDOW = 30;

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function makeWordQuestion(difficulty: Difficulty): ExerciseQuestion {
  const list = BANK[difficulty];
  const fresh = list.filter((e) => !recentlyShown.includes(e.word));
  const pool = fresh.length > 0 ? fresh : list;
  const entry = pool[Math.floor(Math.random() * pool.length)];
  recentlyShown.push(entry.word);
  if (recentlyShown.length > RECENT_WINDOW) recentlyShown.shift();

  const distractors = shuffle(DISTRACTORS.filter((w) => w !== entry.match)).slice(0, 3);
  return {
    id: `word_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    prompt: 'Closest in meaning to',
    displayText: entry.word,
    choices: shuffle([entry.match, ...distractors]),
    payload: { answer: entry.match },
  };
}

export const languageEngine: ExerciseEngine = {
  meta: {
    type: 'word-match',
    title: 'Word Match',
    description: 'Choose the word closest in meaning to the one shown.',
    icon: '🔤',
    domain: 'language',
    category: 'learning',
    interaction: 'multiple-choice',
    // Retired in favour of Analogies as the single language anchor (verbal
    // reasoning subsumes the synonym-matching this game tested).
    hidden: true,
  },

  generate(difficulty, count) {
    return Array.from({ length: count }, () => makeWordQuestion(difficulty));
  },

  generateOne(difficulty) {
    return makeWordQuestion(difficulty);
  },

  parTimeMs() {
    return 12_000;
  },

  isCorrect(question, rawAnswer) {
    return rawAnswer === String(question.payload?.answer);
  },

  correctAnswerLabel(question) {
    return String(question.payload?.answer ?? '');
  },

  formatUserAnswer(rawAnswer) {
    return rawAnswer;
  },
};
