import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';

/**
 * "Spot the correct spelling" — for each commonly-misspelled word we keep the
 * correct spelling plus three plausible misspellings (real-world error
 * patterns). The player picks the right one. Big bank + four lookalike options
 * makes it varied and genuinely tricky.
 */
interface SpellEntry {
  correct: string;
  hint: string;
  wrong: [string, string, string];
}

export const BANK: Record<Difficulty, SpellEntry[]> = {
  beginner: [
    { correct: 'friend', hint: 'someone you like', wrong: ['freind', 'frend', 'friende'] },
    { correct: 'because', hint: 'for the reason that', wrong: ['becuase', 'becouse', 'becasue'] },
    { correct: 'beautiful', hint: 'very pretty', wrong: ['beutiful', 'beatiful', 'beautifull'] },
    { correct: 'tomorrow', hint: 'the day after today', wrong: ['tomorow', 'tommorow', 'tomorro'] },
    { correct: 'different', hint: 'not the same', wrong: ['diffrent', 'diferent', 'differant'] },
    { correct: 'favorite', hint: 'the one you like best', wrong: ['favrite', 'faverite', 'favorate'] },
    { correct: 'finally', hint: 'at last', wrong: ['finaly', 'finnally', 'fianlly'] },
    { correct: 'little', hint: 'small', wrong: ['littel', 'litle', 'litel'] },
    { correct: 'family', hint: 'your relatives', wrong: ['familey', 'famly', 'famaly'] },
    { correct: 'animal', hint: 'a living creature', wrong: ['aniaml', 'anmal', 'animel'] },
    { correct: 'morning', hint: 'start of the day', wrong: ['mornning', 'moarning', 'mornin'] },
    { correct: 'happened', hint: 'took place', wrong: ['happend', 'hapened', 'happenned'] },
    { correct: 'pretty', hint: 'nice to look at', wrong: ['pritty', 'prety', 'prettey'] },
  ],
  easy: [
    { correct: 'believe', hint: 'to think it is true', wrong: ['beleive', 'belive', 'beleeve'] },
    { correct: 'receive', hint: 'to get something', wrong: ['recieve', 'receeve', 'receve'] },
    { correct: 'weird', hint: 'strange', wrong: ['wierd', 'weild', 'waird'] },
    { correct: 'separate', hint: 'to split apart', wrong: ['seperate', 'seperete', 'sepparate'] },
    { correct: 'definitely', hint: 'for certain', wrong: ['definately', 'definatly', 'defenitely'] },
    { correct: 'necessary', hint: 'needed', wrong: ['neccessary', 'necesary', 'neccesary'] },
    { correct: 'surprise', hint: 'an unexpected event', wrong: ['suprise', 'surprize', 'suprize'] },
    { correct: 'address', hint: 'where you live', wrong: ['adress', 'addres', 'adddress'] },
    { correct: 'calendar', hint: 'shows the months', wrong: ['calender', 'calandar', 'calenddar'] },
    { correct: 'restaurant', hint: 'where you eat out', wrong: ['restaraunt', 'restarant', 'resturant'] },
    { correct: 'february', hint: 'the second month', wrong: ['febuary', 'febraury', 'feburary'] },
    { correct: 'beginning', hint: 'the start', wrong: ['begining', 'beggining', 'beginnning'] },
    { correct: 'wednesday', hint: 'a day of the week', wrong: ['wendsday', 'wednsday', 'wednessday'] },
  ],
  medium: [
    { correct: 'embarrass', hint: 'to make ashamed', wrong: ['embarass', 'embaras', 'embarras'] },
    { correct: 'occurred', hint: 'happened', wrong: ['occured', 'ocurred', 'occurrd'] },
    { correct: 'recommend', hint: 'to suggest', wrong: ['recomend', 'reccommend', 'recommmend'] },
    { correct: 'accommodate', hint: 'to make room for', wrong: ['accomodate', 'acommodate', 'accommadate'] },
    { correct: 'privilege', hint: 'a special right', wrong: ['priviledge', 'privelege', 'privilage'] },
    { correct: 'conscience', hint: 'sense of right and wrong', wrong: ['concience', 'conscence', 'consience'] },
    { correct: 'maintenance', hint: 'upkeep', wrong: ['maintainance', 'maintenence', 'maintnance'] },
    { correct: 'existence', hint: 'the state of being', wrong: ['existance', 'exsistence', 'existense'] },
    { correct: 'rhythm', hint: 'a musical beat', wrong: ['rythm', 'rhythym', 'rhytm'] },
    { correct: 'guarantee', hint: 'a firm promise', wrong: ['garantee', 'guarentee', 'guaruntee'] },
    { correct: 'grammar', hint: 'rules of language', wrong: ['grammer', 'gramar', 'grammor'] },
    { correct: 'noticeable', hint: 'easy to see', wrong: ['noticable', 'noticeble', 'noticibale'] },
    { correct: 'argument', hint: 'a disagreement', wrong: ['arguement', 'arguemnt', 'argumant'] },
  ],
  // Hard tier: every misspelling is a near-miss (one swapped/added/dropped
  // letter, or a single transposition) so the four options look almost identical.
  hard: [
    { correct: 'bureaucracy', hint: 'rule by officials / red tape', wrong: ['bureacracy', 'bureaucrasy', 'bureaucracey'] },
    { correct: 'conscientious', hint: 'careful and thorough', wrong: ['consciencious', 'conscientous', 'consientious'] },
    { correct: 'millennium', hint: 'a thousand years', wrong: ['millenium', 'milennium', 'millennum'] },
    { correct: 'entrepreneur', hint: 'a business founder', wrong: ['entrepeneur', 'entreprenuer', 'entrepreneer'] },
    { correct: 'liaison', hint: 'a link between groups', wrong: ['liason', 'liaision', 'liasion'] },
    { correct: 'questionnaire', hint: 'a set of survey questions', wrong: ['questionaire', 'questionniare', 'questonnaire'] },
    { correct: 'silhouette', hint: 'a dark outline', wrong: ['silouette', 'sillhouette', 'silhoette'] },
    { correct: 'fluorescent', hint: 'glowing light', wrong: ['flourescent', 'fluorescant', 'florescent'] },
    { correct: 'minuscule', hint: 'extremely small', wrong: ['miniscule', 'minuscle', 'minescule'] },
    { correct: 'camaraderie', hint: 'friendship and trust', wrong: ['camraderie', 'camaraderi', 'camaraderrie'] },
    { correct: 'sergeant', hint: 'a military rank', wrong: ['sargeant', 'sergent', 'sergeent'] },
    { correct: 'handkerchief', hint: 'a small cloth', wrong: ['hankerchief', 'handkercheif', 'handkerchif'] },
    { correct: 'pharaoh', hint: 'an ancient Egyptian king', wrong: ['pharoah', 'pharao', 'pharoh'] },
    { correct: 'pronunciation', hint: 'how a word is said', wrong: ['pronounciation', 'pronunciaton', 'prononciation'] },
  ],
};

const PAR_TIMES: Record<Difficulty, number> = { beginner: 12_000, easy: 11_000, medium: 10_000, hard: 9_000 };

function shuffle<T>(arr: T[]): T[] {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function makeSpelling(difficulty: Difficulty): ExerciseQuestion {
  const list = BANK[difficulty];
  const entry = list[Math.floor(Math.random() * list.length)];
  return {
    id: `spell_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    prompt: 'Pick the correct spelling',
    displayText: entry.hint,
    choices: shuffle([entry.correct, ...entry.wrong]),
    payload: { answer: entry.correct },
  };
}

/**
 * Spelling — language: spot the correctly spelled word among three plausible
 * misspellings. A recognition task (multiple-choice), so the game screen shows
 * the four lookalike options directly.
 */
export const spellingEngine: ExerciseEngine = {
  meta: {
    type: 'spelling',
    title: 'Spelling',
    description: 'Spot the correctly spelled word among the lookalikes.',
    icon: '🐝',
    domain: 'language',
    category: 'learning',
    interaction: 'multiple-choice',
  },
  generate: (d, count) => Array.from({ length: count }, () => makeSpelling(d)),
  generateOne: (d) => makeSpelling(d),
  parTimeMs: (d) => PAR_TIMES[d],
  isCorrect: (q, raw) => raw === String(q.payload?.answer ?? ''),
  correctAnswerLabel: (q) => String(q.payload?.answer ?? ''),
  formatUserAnswer: (raw) => raw,
};
