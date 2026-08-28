/**
 * Generated reasoning puzzles for the Puzzle of the Day.
 *
 * Each variant exercises a genuinely different mode of problem solving, which
 * is the point: rotating three formats meant the daily puzzle was really only
 * three kinds of thinking, and the deductive ones came from fourteen
 * hand-written templates that came round again every fortnight.
 *
 *   deduction  — constraint elimination (who owns what)
 *   knights    — propositional logic under unreliable testimony
 *   syllogism  — formal categorical logic; what actually follows
 *   balance    — proportional reasoning across chained ratios
 *   sequence   — inductive rule discovery
 *   weighing   — search strategy and information theory
 *
 * Everything here is generated from a seeded RNG and verified by brute force
 * where correctness isn't guaranteed by construction, so no puzzle ships with
 * two valid answers or none.
 */

export type ReasoningVariant =
  | 'deduction'
  | 'knights'
  | 'syllogism'
  | 'balance'
  | 'sequence'
  | 'weighing';

export interface ReasoningPuzzle {
  type: 'logic';
  variant: ReasoningVariant;
  /** Player-facing name for this kind of thinking. */
  title: string;
  emoji: string;
  blurb: string;
  scenario: string;
  clues: string[];
  question: string;
  choices: string[];
  answer: string;
}

type Rand = () => number;

const ri = (rand: Rand, min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const pick = <T,>(rand: Rand, arr: T[]): T => arr[Math.floor(rand() * arr.length)];

function shuffle<T>(arr: T[], rand: Rand): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/** All permutations of [0..n-1]. n is always 3 or 4 here. */
function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  permutations(n - 1).forEach((rest) => {
    for (let i = 0; i <= rest.length; i++) {
      out.push([...rest.slice(0, i), n - 1, ...rest.slice(i)]);
    }
  });
  return out;
}

// ─── Surface vocabulary ─────────────────────────────────────────────────────
// Swapping the nouns is what stops the same underlying puzzle from feeling
// like a repeat. The structure is generated; these just dress it.

const NAMES = [
  'Ana', 'Ben', 'Cara', 'Dev', 'Elle', 'Finn', 'Gia', 'Hugo',
  'Iris', 'Jonah', 'Kira', 'Leo', 'Mira', 'Noor', 'Omar', 'Priya',
  'Quinn', 'Rosa', 'Sam', 'Tess', 'Uma', 'Vik', 'Wren', 'Zane',
];

const ATTRIBUTE_SETS: { noun: string; verb: string; items: string[] }[] = [
  { noun: 'pet', verb: 'owns', items: ['a cat', 'a dog', 'a parrot', 'a rabbit', 'a tortoise', 'a hamster'] },
  { noun: 'instrument', verb: 'plays', items: ['the piano', 'the violin', 'the drums', 'the flute', 'the cello', 'the guitar'] },
  { noun: 'drink', verb: 'ordered', items: ['tea', 'coffee', 'cocoa', 'lemonade', 'juice', 'water'] },
  { noun: 'sport', verb: 'plays', items: ['tennis', 'hockey', 'rowing', 'climbing', 'fencing', 'judo'] },
  { noun: 'subject', verb: 'studies', items: ['history', 'physics', 'geology', 'design', 'law', 'music'] },
  { noun: 'destination', verb: 'is travelling to', items: ['Lisbon', 'Oslo', 'Cairo', 'Kyoto', 'Lima', 'Perth'] },
  { noun: 'job', verb: 'works as', items: ['a baker', 'a pilot', 'a vet', 'an archivist', 'a welder', 'a nurse'] },
  { noun: 'colour', verb: 'chose', items: ['red', 'blue', 'green', 'amber', 'violet', 'teal'] },
];

// ─── Deduction: who has what ────────────────────────────────────────────────

/**
 * A classic assignment puzzle. Clues are generated at random and then checked
 * against every permutation: we keep adding clues only until exactly one
 * assignment survives, so the puzzle is always solvable and never ambiguous.
 */
function generateDeduction(rand: Rand): ReasoningPuzzle {
  const size = rand() < 0.45 ? 4 : 3;
  const people = shuffle(NAMES, rand).slice(0, size);
  const set = pick(rand, ATTRIBUTE_SETS);
  const items = shuffle(set.items, rand).slice(0, size);

  // solution[i] = index of the item person i has.
  const solution = shuffle(Array.from({ length: size }, (_, i) => i), rand);
  const perms = permutations(size);

  type Clue = { text: string; test: (p: number[]) => boolean };
  const candidates: Clue[] = [];

  for (let p = 0; p < size; p++) {
    for (let it = 0; it < size; it++) {
      if (solution[p] === it) {
        candidates.push({
          text: `${people[p]} ${set.verb} ${items[it]}.`,
          test: (perm) => perm[p] === it,
        });
      } else {
        candidates.push({
          text: `${people[p]} does not ${negate(set.verb)} ${items[it]}.`,
          test: (perm) => perm[p] !== it,
        });
      }
    }
  }

  // Prefer negative clues: an all-positive clue set gives the answer away.
  const pool = shuffle(candidates, rand).sort((a, b) => {
    const aNeg = a.text.includes('does not') ? 0 : 1;
    const bNeg = b.text.includes('does not') ? 0 : 1;
    return aNeg - bNeg;
  });

  const chosen: Clue[] = [];
  let surviving = perms;
  for (const clue of pool) {
    if (surviving.length === 1) break;
    const next = surviving.filter(clue.test);
    // Skip clues that tell us nothing new.
    if (next.length === surviving.length) continue;
    chosen.push(clue);
    surviving = next;
  }

  // Ask about a person the clues don't state outright, when there is one.
  const statedOutright = new Set(
    chosen
      .filter((c) => !c.text.includes('does not'))
      .map((c) => people.findIndex((n) => c.text.startsWith(`${n} `))),
  );
  const askable = people.map((_, i) => i).filter((i) => !statedOutright.has(i));
  const subject = askable.length > 0 ? pick(rand, askable) : ri(rand, 0, size - 1);

  return {
    type: 'logic',
    variant: 'deduction',
    title: 'Who Has What',
    emoji: '🔍',
    blurb: 'Rule out the impossible until one answer is left.',
    scenario: `${listNames(people)} each have a different ${set.noun}: ${listPlain(items)}.`,
    clues: shuffle(chosen.map((c) => c.text), rand),
    question: `Which ${set.noun} does ${people[subject]} have?`,
    choices: shuffle(items, rand),
    answer: items[solution[subject]],
  };
}

/** "owns" → "own", "plays" → "play", for the negative form. */
function negate(verb: string): string {
  if (verb === 'is travelling to') return 'travel to';
  if (verb === 'works as') return 'work as';
  return verb.replace(/s$/, '');
}

function listNames(names: string[]): string {
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function listPlain(items: string[]): string {
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

// ─── Knights and knaves ─────────────────────────────────────────────────────

/**
 * Islanders who either always tell the truth or always lie. Statements are
 * generated, then every possible assignment of knight/knave is tested; we keep
 * only puzzles with exactly one consistent world.
 */
function generateKnights(rand: Rand): ReasoningPuzzle {
  const size = rand() < 0.5 ? 2 : 3;
  const people = shuffle(NAMES, rand).slice(0, size);

  for (let attempt = 0; attempt < 200; attempt++) {
    type Stmt = { text: string; holds: (w: boolean[]) => boolean };
    const statements: Stmt[] = [];

    for (let i = 0; i < size; i++) {
      const target = (i + 1 + Math.floor(rand() * (size - 1))) % size;
      const kind = ri(rand, 0, 2);
      if (kind === 0) {
        statements.push({
          text: `${people[i]} says: "${people[target]} is a knave."`,
          holds: (w) => !w[target],
        });
      } else if (kind === 1) {
        statements.push({
          text: `${people[i]} says: "${people[target]} is a knight."`,
          holds: (w) => w[target],
        });
      } else {
        statements.push({
          text: `${people[i]} says: "${people[i]} and ${people[target]} are the same kind."`,
          holds: (w) => w[i] === w[target],
        });
      }
    }

    // A world is consistent when every knight's statement is true and every
    // knave's is false.
    const worlds: boolean[][] = [];
    for (let mask = 0; mask < 1 << size; mask++) {
      const w = Array.from({ length: size }, (_, i) => Boolean(mask & (1 << i)));
      const ok = statements.every((s, i) => (w[i] ? s.holds(w) : !s.holds(w)));
      if (ok) worlds.push(w);
    }

    if (worlds.length !== 1) continue;
    const world = worlds[0];
    // A puzzle where everyone is the same kind is a weak puzzle.
    if (new Set(world).size === 1 && size > 2) continue;

    const subject = ri(rand, 0, size - 1);
    return {
      type: 'logic',
      variant: 'knights',
      title: 'Knights and Knaves',
      emoji: '🎭',
      blurb: 'Knights always tell the truth. Knaves always lie. Work out who is which.',
      scenario:
        `On this island every person is either a knight, who always tells the truth, ` +
        `or a knave, who always lies. You meet ${listNames(people)}.`,
      clues: statements.map((s) => s.text),
      question: `What is ${people[subject]}?`,
      choices: ['Knight', 'Knave'],
      answer: world[subject] ? 'Knight' : 'Knave',
    };
  }

  // Fallback: the classic two-person case, which is always well-formed.
  return {
    type: 'logic',
    variant: 'knights',
    title: 'Knights and Knaves',
    emoji: '🎭',
    blurb: 'Knights always tell the truth. Knaves always lie. Work out who is which.',
    scenario:
      'On this island every person is either a knight, who always tells the truth, ' +
      'or a knave, who always lies. You meet Ana and Ben.',
    clues: ['Ana says: "Ben is a knave."', 'Ben says: "Ana and Ben are the same kind."'],
    question: 'What is Ben?',
    choices: ['Knight', 'Knave'],
    answer: 'Knave',
  };
}

// ─── Syllogisms ─────────────────────────────────────────────────────────────

const CATEGORIES = [
  ['sparrows', 'birds', 'animals'],
  ['oaks', 'trees', 'plants'],
  ['novels', 'books', 'printed things'],
  ['cellists', 'musicians', 'performers'],
  ['spaniels', 'dogs', 'mammals'],
  ['tulips', 'flowers', 'plants'],
  ['freighters', 'ships', 'vehicles'],
  ['sonnets', 'poems', 'writing'],
];

/**
 * Categorical logic. The interesting part is not whether the conclusion is
 * true in the world, but whether it *follows* — so the distractors are
 * plausible-sounding statements that don't.
 */
function generateSyllogism(rand: Rand): ReasoningPuzzle {
  const [a, b, c] = pick(rand, CATEGORIES);
  const form = ri(rand, 0, 2);

  if (form === 0) {
    // Barbara: All A are B, all B are C ⟹ all A are C.
    return {
      type: 'logic',
      variant: 'syllogism',
      title: 'What Follows?',
      emoji: '⚖️',
      blurb: 'Take the premises as given. Only one conclusion actually follows.',
      scenario: 'Assume both statements are true, whether or not they match the real world.',
      clues: [`All ${a} are ${b}.`, `All ${b} are ${c}.`],
      question: 'Which conclusion must be true?',
      choices: shuffle([
        `All ${a} are ${c}.`,
        `All ${c} are ${a}.`,
        `Some ${c} are not ${b}.`,
        `No ${a} are ${c}.`,
      ], rand),
      answer: `All ${a} are ${c}.`,
    };
  }

  if (form === 1) {
    // Celarent: No B are C, all A are B ⟹ no A are C.
    return {
      type: 'logic',
      variant: 'syllogism',
      title: 'What Follows?',
      emoji: '⚖️',
      blurb: 'Take the premises as given. Only one conclusion actually follows.',
      scenario: 'Assume both statements are true, whether or not they match the real world.',
      clues: [`No ${b} are ${c}.`, `All ${a} are ${b}.`],
      question: 'Which conclusion must be true?',
      choices: shuffle([
        `No ${a} are ${c}.`,
        `All ${a} are ${c}.`,
        `Some ${a} are ${c}.`,
        `No ${c} are ${b}.`,
      ], rand),
      answer: `No ${a} are ${c}.`,
    };
  }

  // Darii: All B are C, some A are B ⟹ some A are C.
  return {
    type: 'logic',
    variant: 'syllogism',
    title: 'What Follows?',
    emoji: '⚖️',
    blurb: 'Take the premises as given. Only one conclusion actually follows.',
    scenario: 'Assume both statements are true, whether or not they match the real world.',
    clues: [`All ${b} are ${c}.`, `Some ${a} are ${b}.`],
    question: 'Which conclusion must be true?',
    choices: shuffle([
      `Some ${a} are ${c}.`,
      `All ${a} are ${c}.`,
      `Some ${c} are ${a} and some are not.`,
      `No ${a} are ${c}.`,
    ], rand),
    answer: `Some ${a} are ${c}.`,
  };
}

// ─── Balance: chained ratios ────────────────────────────────────────────────

const BALANCE_ITEMS = [
  ['apple', 'apples'], ['pear', 'pears'], ['plum', 'plums'],
  ['fig', 'figs'], ['lime', 'limes'], ['date', 'dates'],
  ['acorn', 'acorns'], ['walnut', 'walnuts'],
];

/** Proportional reasoning: chain two ratios and scale the result. */
function generateBalance(rand: Rand): ReasoningPuzzle {
  const [x, y, z] = shuffle(BALANCE_ITEMS, rand).slice(0, 3);
  const a = ri(rand, 2, 4); // 1 x = a y
  const b = ri(rand, 2, 4); // 1 y = b z
  const count = ri(rand, 2, 4);
  const answer = count * a * b;

  const distractors = new Set<number>();
  [count * a + b, a * b, count + a * b, count * a * b + count, count * (a + b)]
    .filter((n) => n > 0 && n !== answer)
    .forEach((n) => distractors.add(n));
  const options = [answer, ...shuffle([...distractors], rand).slice(0, 3)];

  return {
    type: 'logic',
    variant: 'balance',
    title: 'Balance the Scales',
    emoji: '⚗️',
    blurb: 'Chain the ratios together and scale the result.',
    scenario: 'Every item of the same kind weighs the same. The scales balance exactly.',
    clues: [
      `1 ${x[0]} balances ${a} ${y[1]}.`,
      `1 ${y[0]} balances ${b} ${z[1]}.`,
    ],
    question: `How many ${z[1]} balance ${count} ${count === 1 ? x[0] : x[1]}?`,
    choices: shuffle(options.map(String), rand),
    answer: String(answer),
  };
}

// ─── Sequences: rule induction ──────────────────────────────────────────────

/**
 * Inductive reasoning — the rule has to be inferred, not applied. Kept
 * distinct from the Pattern Finder exercise by favouring rules that need two
 * interleaved streams or a changing operation rather than a constant step.
 */
function generateSequence(rand: Rand): ReasoningPuzzle {
  const kind = ri(rand, 0, 3);
  let terms: number[];
  let rule: string;

  if (kind === 0) {
    // Two interleaved arithmetic series.
    const a0 = ri(rand, 2, 12);
    const b0 = ri(rand, 3, 15);
    const da = ri(rand, 2, 6);
    const db = ri(rand, 2, 7);
    terms = [a0, b0, a0 + da, b0 + db, a0 + 2 * da, b0 + 2 * db, a0 + 3 * da];
    rule = 'two sequences taking turns';
  } else if (kind === 1) {
    // Multiply then add.
    const m = ri(rand, 2, 3);
    const c = ri(rand, 1, 7);
    const start = ri(rand, 1, 6);
    terms = [start];
    for (let i = 0; i < 5; i++) terms.push(terms[terms.length - 1] * m + c);
    rule = 'each term times a number, plus another';
  } else if (kind === 2) {
    // Differences follow their own pattern.
    const start = ri(rand, 1, 9);
    const d0 = ri(rand, 2, 5);
    const accel = ri(rand, 1, 4);
    terms = [start];
    for (let i = 0; i < 5; i++) terms.push(terms[terms.length - 1] + d0 + i * accel);
    rule = 'the gaps themselves grow';
  } else {
    // Sum of the previous two.
    const a = ri(rand, 1, 9);
    const b = ri(rand, 2, 11);
    terms = [a, b];
    for (let i = 0; i < 4; i++) terms.push(terms[terms.length - 1] + terms[terms.length - 2]);
    rule = 'add the two before it';
  }

  const answer = terms[terms.length - 1];
  const shown = terms.slice(0, -1);
  const unit = Math.max(1, Math.round(Math.abs(answer) * 0.08));
  const distractors = new Set<number>();
  [answer + unit, answer - unit, answer + 2 * unit, answer - 2 * unit, answer + 3 * unit]
    .filter((n) => n > 0 && n !== answer)
    .forEach((n) => distractors.add(n));

  return {
    type: 'logic',
    variant: 'sequence',
    title: 'Find the Rule',
    emoji: '🧮',
    blurb: 'Work out what governs the sequence, then apply it once more.',
    scenario: 'One rule generates every term in this sequence.',
    clues: [shown.join(',  ') + ',  ?', `Hint: it involves ${rule}.`],
    question: 'What comes next?',
    choices: shuffle(
      [answer, ...shuffle([...distractors], rand).slice(0, 3)].map(String),
      rand,
    ),
    answer: String(answer),
  };
}

// ─── Weighing: search strategy ──────────────────────────────────────────────

/**
 * Information-theoretic search. With a three-outcome balance, each weighing
 * splits the candidates into three, so the minimum number of weighings needed
 * to isolate one odd item out of n is ceil(log3 n).
 */
function generateWeighing(rand: Rand): ReasoningPuzzle {
  const n = pick(rand, [8, 9, 12, 15, 18, 24, 27, 30]);
  const heavier = rand() < 0.5;
  const answer = Math.ceil(Math.log(n) / Math.log(3) - 1e-9);
  const options = new Set<number>([answer, answer + 1, Math.max(1, answer - 1), answer + 2]);

  return {
    type: 'logic',
    variant: 'weighing',
    title: 'Fewest Weighings',
    emoji: '⚱️',
    blurb: 'Each weighing has three possible outcomes. Use all of them.',
    scenario:
      `You have ${n} coins that look identical. Exactly one is ${heavier ? 'heavier' : 'lighter'} ` +
      'than the rest. You have a balance scale with two pans and no weights.',
    clues: [
      'Each weighing tells you one of three things: left is heavier, right is heavier, or they balance.',
      'You may split the coins into any groups you like before each weighing.',
    ],
    question: 'What is the fewest weighings that always finds the odd coin?',
    choices: shuffle([...options].map(String), rand),
    answer: String(answer),
  };
}

// ─── Dispatch ───────────────────────────────────────────────────────────────

const GENERATORS: Record<ReasoningVariant, (rand: Rand) => ReasoningPuzzle> = {
  deduction: generateDeduction,
  knights: generateKnights,
  syllogism: generateSyllogism,
  balance: generateBalance,
  sequence: generateSequence,
  weighing: generateWeighing,
};

export const REASONING_VARIANTS = Object.keys(GENERATORS) as ReasoningVariant[];

export function generateReasoning(variant: ReasoningVariant, rand: Rand): ReasoningPuzzle {
  return GENERATORS[variant](rand);
}
