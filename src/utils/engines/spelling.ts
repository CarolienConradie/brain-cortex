import { Difficulty, ExerciseQuestion } from '../../types';
import { DifficultyVector } from './levelSpec';
import { ExerciseEngine } from './types';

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
    { correct: 'people', hint: 'human beings', wrong: ['peaple', 'poeple', 'peopel'] },
    { correct: 'country', hint: 'a nation', wrong: ['contry', 'cuntry', 'countrey'] },
    { correct: 'answer', hint: 'a reply', wrong: ['anser', 'awner', 'answar'] },
    { correct: 'enough', hint: 'as much as needed', wrong: ['enugh', 'enought', 'enouf'] },
    { correct: 'together', hint: 'with each other', wrong: ['togather', 'togehter', 'togeter'] },
    { correct: 'always', hint: 'every time', wrong: ['allways', 'alwase', 'allwais'] },
    { correct: 'again', hint: 'one more time', wrong: ['agian', 'agane', 'agen'] },
    { correct: 'thought', hint: 'an idea', wrong: ['thougt', 'thougth', 'thort'] },
    { correct: 'caught', hint: 'grabbed', wrong: ['cought', 'caugt', 'cauhgt'] },
    { correct: 'piece', hint: 'a part of something', wrong: ['peice', 'pease', 'peece'] },
    { correct: 'tongue', hint: 'inside your mouth', wrong: ['tounge', 'tunge', 'tonge'] },
    { correct: 'trouble', hint: 'a problem', wrong: ['truble', 'troble', 'troubl'] },
    { correct: 'special', hint: 'unique or important', wrong: ['spesial', 'specail', 'speshial'] },
    { correct: 'island', hint: 'land surrounded by water', wrong: ['iland', 'ilsand', 'islend'] },
    { correct: 'certain', hint: 'sure about something', wrong: ['sertain', 'certan', 'certian'] },
    { correct: 'colour', hint: 'red, blue, green', wrong: ['colur', 'coulor', 'coler'] },
    { correct: 'minute', hint: 'sixty seconds', wrong: ['minite', 'minuet', 'minnit'] },
    { correct: 'science', hint: 'study of nature', wrong: ['sience', 'sciance', 'sciense'] },
    { correct: 'twelve', hint: 'a dozen', wrong: ['twelv', 'twelf', 'twellve'] },
    { correct: 'receive', hint: 'to get something', wrong: ['recieve', 'receeve', 'receve'] },
    { correct: 'already', hint: 'before now', wrong: ['allready', 'alredy', 'alreadie'] },
    { correct: 'usually', hint: 'most of the time', wrong: ['usally', 'ususally', 'usualley'] },
    { correct: 'kitchen', hint: 'where you cook', wrong: ['kichen', 'kitchin', 'kitchan'] },
    { correct: 'library', hint: 'where books are kept', wrong: ['libary', 'liberry', 'librery'] },
    { correct: 'weather', hint: 'rain or sunshine', wrong: ['wether', 'wheather', 'weathar'] },
    { correct: 'straight', hint: 'not bent', wrong: ['strait', 'straigh', 'straite'] },
    { correct: 'through', hint: 'from one side to the other', wrong: ['thru', 'throught', 'throgh'] },
  ],
  easy: [
    { correct: 'believe', hint: 'to think it is true', wrong: ['beleive', 'belive', 'beleeve'] },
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
    { correct: 'disappear', hint: 'to vanish', wrong: ['dissapear', 'disapear', 'dissappear'] },
    { correct: 'experience', hint: 'something you live through', wrong: ['experiance', 'expirience', 'experence'] },
    { correct: 'government', hint: 'who runs the country', wrong: ['goverment', 'govenment', 'governmant'] },
    { correct: 'knowledge', hint: 'what you know', wrong: ['knowlege', 'knowlede', 'knowladge'] },
    { correct: 'dangerous', hint: 'risky', wrong: ['dangrous', 'dangerious', 'dangeros'] },
    { correct: 'temperature', hint: 'how hot or cold', wrong: ['tempature', 'temperture', 'temprature'] },
    { correct: 'possession', hint: 'something you own', wrong: ['posession', 'possesion', 'possetion'] },
    { correct: 'completely', hint: 'totally', wrong: ['completley', 'completly', 'compleatly'] },
    { correct: 'immediately', hint: 'right now', wrong: ['immediatly', 'imediately', 'immediatley'] },
    { correct: 'particularly', hint: 'especially', wrong: ['particulary', 'particuarly', 'particlarly'] },
    { correct: 'physically', hint: 'relating to the body', wrong: ['physcially', 'phisically', 'physicaly'] },
    { correct: 'equipment', hint: 'tools and gear', wrong: ['equipmant', 'equiptment', 'eqiupment'] },
    { correct: 'occasionally', hint: 'now and then', wrong: ['occassionally', 'ocassionally', 'occasionaly'] },
    { correct: 'cemetery', hint: 'where the dead rest', wrong: ['cemetary', 'cematery', 'cemeterey'] },
    { correct: 'secretary', hint: 'office assistant', wrong: ['secratary', 'secretery', 'secretarey'] },
    { correct: 'vegetable', hint: 'a plant you eat', wrong: ['vegatable', 'vegtable', 'vegetible'] },
    { correct: 'chocolate', hint: 'a sweet treat', wrong: ['choclate', 'chocolat', 'chocalate'] },
    { correct: 'sandwich', hint: 'bread with filling', wrong: ['sandwhich', 'sandwitch', 'sanwich'] },
    { correct: 'scissors', hint: 'for cutting paper', wrong: ['scisors', 'sissors', 'scissers'] },
    { correct: 'daughter', hint: 'a female child', wrong: ['daugther', 'dauter', 'daugher'] },
    { correct: 'neighbour', hint: 'who lives next door', wrong: ['nieghbour', 'nabour', 'neighbur'] },
    { correct: 'schedule', hint: 'a timetable', wrong: ['scedule', 'schedul', 'shedule'] },
    { correct: 'jealous', hint: 'envious', wrong: ['jelous', 'jealos', 'jeleous'] },
    { correct: 'disguise', hint: 'a costume or mask', wrong: ['disquise', 'disgize', 'desguise'] },
    { correct: 'stomach', hint: 'your belly', wrong: ['stomache', 'stomack', 'stumach'] },
    { correct: 'strength', hint: 'power', wrong: ['strenth', 'stength', 'strenght'] },
    { correct: 'shoulder', hint: 'top of your arm', wrong: ['sholder', 'shouldar', 'shouder'] },
    { correct: 'business', hint: 'a company', wrong: ['buisness', 'busness', 'bussiness'] },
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
    { correct: 'independent', hint: 'free from control', wrong: ['independant', 'indepedent', 'independint'] },
    { correct: 'intelligence', hint: 'mental ability', wrong: ['inteligence', 'intellegence', 'intelligense'] },
    { correct: 'opportunity', hint: 'a chance', wrong: ['oportunity', 'oppertunity', 'oppurtunity'] },
    { correct: 'achievement', hint: 'something accomplished', wrong: ['acheivment', 'achievment', 'acheivement'] },
    { correct: 'apparently', hint: 'it seems that', wrong: ['apparantly', 'apparentley', 'aparently'] },
    { correct: 'category', hint: 'a group or class', wrong: ['catagory', 'categorie', 'catigory'] },
    { correct: 'consistent', hint: 'staying the same', wrong: ['consistant', 'consistint', 'consitent'] },
    { correct: 'dilemma', hint: 'a hard choice', wrong: ['dilema', 'dilemna', 'dillema'] },
    { correct: 'exaggerate', hint: 'to overstate', wrong: ['exagerate', 'exagerrate', 'exadgerate'] },
    { correct: 'hygiene', hint: 'cleanliness', wrong: ['hygine', 'hygeine', 'hygeene'] },
    { correct: 'jewellery', hint: 'rings and necklaces', wrong: ['jewelery', 'jewlery', 'jewellary'] },
    { correct: 'mischievous', hint: 'naughtily playful', wrong: ['mischievious', 'mischevous', 'mischivous'] },
    { correct: 'occurrence', hint: 'an event', wrong: ['occurence', 'occurance', 'ocurrence'] },
    { correct: 'psychology', hint: 'study of the mind', wrong: ['psycology', 'psycholgy', 'phsycology'] },
    { correct: 'questionnaire', hint: 'a survey form', wrong: ['questionaire', 'questionniare', 'questonnaire'] },
    { correct: 'acquaintance', hint: 'someone you know slightly', wrong: ['aquaintance', 'acquantance', 'acquaintence'] },
    { correct: 'beneficial', hint: 'helpful', wrong: ['benificial', 'benefitial', 'benefical'] },
    { correct: 'colleague', hint: 'a coworker', wrong: ['collegue', 'colague', 'colleage'] },
    { correct: 'desperate', hint: 'very urgent', wrong: ['desparate', 'desprate', 'desperete'] },
    { correct: 'environment', hint: 'our surroundings', wrong: ['enviroment', 'envirnoment', 'enviornment'] },
    { correct: 'fascinate', hint: 'to captivate', wrong: ['facinate', 'fasinate', 'fascenate'] },
    { correct: 'ridiculous', hint: 'absurd', wrong: ['rediculous', 'ridiculious', 'ridiculus'] },
    { correct: 'vacuum', hint: 'a cleaning machine', wrong: ['vacum', 'vaccum', 'vacuume'] },
    { correct: 'parallel', hint: 'side by side', wrong: ['paralell', 'parrallel', 'paralel'] },
    { correct: 'reference', hint: 'a source cited', wrong: ['refference', 'referance', 'referense'] },
    { correct: 'threshold', hint: 'the entrance point', wrong: ['threshhold', 'thresold', 'threshald'] },
  ],
  hard: [
    { correct: 'bureaucracy', hint: 'rule by officials / red tape', wrong: ['bureacracy', 'bureaucrasy', 'bureaucracey'] },
    { correct: 'conscientious', hint: 'careful and thorough', wrong: ['consciencious', 'conscientous', 'consientious'] },
    { correct: 'millennium', hint: 'a thousand years', wrong: ['millenium', 'milennium', 'millennum'] },
    { correct: 'entrepreneur', hint: 'a business founder', wrong: ['entrepeneur', 'entreprenuer', 'entrepreneer'] },
    { correct: 'liaison', hint: 'a link between groups', wrong: ['liason', 'liaision', 'liasion'] },
    { correct: 'silhouette', hint: 'a dark outline', wrong: ['silouette', 'sillhouette', 'silhoette'] },
    { correct: 'fluorescent', hint: 'glowing light', wrong: ['flourescent', 'fluorescant', 'florescent'] },
    { correct: 'minuscule', hint: 'extremely small', wrong: ['miniscule', 'minuscle', 'minescule'] },
    { correct: 'camaraderie', hint: 'friendship and trust', wrong: ['camraderie', 'camaraderi', 'camaraderrie'] },
    { correct: 'sergeant', hint: 'a military rank', wrong: ['sargeant', 'sergent', 'sergeent'] },
    { correct: 'handkerchief', hint: 'a small cloth', wrong: ['hankerchief', 'handkercheif', 'handkerchif'] },
    { correct: 'pharaoh', hint: 'an ancient Egyptian king', wrong: ['pharoah', 'pharao', 'pharoh'] },
    { correct: 'pronunciation', hint: 'how a word is said', wrong: ['pronounciation', 'pronunciaton', 'prononciation'] },
    { correct: 'acquiesce', hint: 'to accept reluctantly', wrong: ['acquiese', 'aquiesce', 'acquiessce'] },
    { correct: 'belligerent', hint: 'hostile and aggressive', wrong: ['beligerent', 'belligerant', 'beliggerent'] },
    { correct: 'connoisseur', hint: 'an expert judge of taste', wrong: ['connossieur', 'conoisseur', 'connoiseur'] },
    { correct: 'diarrhoea', hint: 'a stomach illness', wrong: ['diarhoea', 'diarhhoea', 'diarrohea'] },
    { correct: 'haemorrhage', hint: 'severe bleeding', wrong: ['hemorrage', 'haemorhage', 'haemorrhige'] },
    { correct: 'idiosyncrasy', hint: 'a personal quirk', wrong: ['idiosyncracy', 'idiosyncrasie', 'idiosyncricy'] },
    { correct: 'manoeuvre', hint: 'a skilful movement', wrong: ['manoeuver', 'manouvre', 'manoevre'] },
    { correct: 'onomatopoeia', hint: 'words that sound like their meaning', wrong: ['onomatopeia', 'onomatopea', 'onomatapoeia'] },
    { correct: 'reconnaissance', hint: 'a military survey', wrong: ['reconaissance', 'reconnaisance', 'reconnaissanse'] },
    { correct: 'sacrilegious', hint: 'violating something sacred', wrong: ['sacreligious', 'sacriligious', 'sacrilegous'] },
    { correct: 'surreptitious', hint: 'done secretly', wrong: ['sureptitious', 'surreptious', 'surreptitiuos'] },
    { correct: 'unequivocal', hint: 'leaving no doubt', wrong: ['unequivical', 'unequivocle', 'unequivacal'] },
    { correct: 'vicissitude', hint: 'a change of fortune', wrong: ['vicisitude', 'vicissatude', 'vicissituede'] },
    { correct: 'serendipity', hint: 'happy accident', wrong: ['serendipety', 'serendipidy', 'serendipty'] },
    { correct: 'aneurysm', hint: 'a bulging blood vessel', wrong: ['aneurism', 'aneurysim', 'anueurysm'] },
    { correct: 'bourgeoisie', hint: 'the middle class', wrong: ['bourgoisie', 'bourgeosie', 'bourgeoisee'] },
    { correct: 'chrysanthemum', hint: 'a garden flower', wrong: ['chrysantemum', 'chrisanthemum', 'chrysanthimum'] },
    { correct: 'desiccated', hint: 'dried out', wrong: ['dessicated', 'desicated', 'dessiccated'] },
    { correct: 'ecclesiastical', hint: 'relating to the church', wrong: ['eclesiastical', 'ecclesiasticle', 'ecclasiastical'] },
    { correct: 'gubernatorial', hint: 'relating to a governor', wrong: ['govenatorial', 'gubernatoral', 'gubenatorial'] },
    { correct: 'hemorrhage', hint: 'heavy bleeding', wrong: ['hemorrage', 'hemorhage', 'hemmorhage'] },
    { correct: 'iridescent', hint: 'showing rainbow colours', wrong: ['irridescent', 'iridesent', 'iridescant'] },
    { correct: 'kaleidoscope', hint: 'a tube with mirrors', wrong: ['kaliedoscope', 'kalaedoscope', 'kaleidascope'] },
    { correct: 'Mediterranean', hint: 'a famous sea', wrong: ['Mediteranean', 'Mediterranian', 'Meditaranean'] },
    { correct: 'paraphernalia', hint: 'miscellaneous stuff', wrong: ['paraphenalia', 'paraphanalia', 'parafernalia'] },
    { correct: 'resuscitate', hint: 'to revive someone', wrong: ['resusitate', 'resuccitate', 'resuscistate'] },
    { correct: 'supercalifragilistic', hint: 'from Mary Poppins', wrong: ['supercalafragilistic', 'supercalifradgilistic', 'supercalifragalistic'] },
  ],
};

const PAR_TIMES: Record<Difficulty, number> = { beginner: 12_000, easy: 11_000, medium: 10_000, hard: 9_000 };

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

function pickFresh(list: SpellEntry[]): SpellEntry {
  const fresh = list.filter((e) => !recentlyShown.includes(e.correct));
  const pick = fresh.length > 0 ? fresh : list;
  const entry = pick[Math.floor(Math.random() * pick.length)];
  recentlyShown.push(entry.correct);
  if (recentlyShown.length > RECENT_WINDOW) recentlyShown.shift();
  return entry;
}

/**
 * Resolve a hint level (0/1/2) from a vector, defaulting to 2 — the legacy
 * "hint is the question" behaviour.
 *   - 2: hint shown inline as displayText (original UX)
 *   - 1: hint hidden behind an on-demand "💡 Hint" button (counts toward
 *        hintsUsed when tapped)
 *   - 0: no hint surfaced at all
 */
function resolveHintLevel(vector: DifficultyVector | undefined): 0 | 1 | 2 {
  const v = vector?.hintLevel;
  return v === 0 || v === 1 || v === 2 ? v : 2;
}

function makeSpelling(difficulty: Difficulty, vector?: DifficultyVector): ExerciseQuestion {
  const entry = pickFresh(BANK[difficulty]);
  const hintLevel = resolveHintLevel(vector);
  // displayText is what the player reads above the choices. At hintLevel 2
  // that's the meaning hint (original UX). At lower levels we fall back to a
  // generic ask so the player has to recognise the correct spelling without
  // semantic help.
  const displayText = hintLevel >= 2 ? entry.hint : 'Find the correctly spelled word';
  return {
    id: `spell_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    prompt: 'Pick the correct spelling',
    displayText,
    choices: shuffle([entry.correct, ...entry.wrong]),
    // payload.hint + payload.hintLevel let the game screen render the
    // on-demand hint button (level 1) or hide hints entirely (level 0)
    // without needing engine-specific knowledge.
    payload: { answer: entry.correct, hint: entry.hint, hintLevel },
  };
}

export const spellingEngine: ExerciseEngine = {
  meta: {
    type: 'spelling',
    title: 'Spelling',
    description: 'Spot the correctly spelled word among the lookalikes.',
    icon: '🐝',
    domain: 'language',
    category: 'learning',
    interaction: 'multiple-choice',
    // Retired in favour of Analogies as the single language anchor.
    hidden: true,
  },
  generate: (d, count, vector) => Array.from({ length: count }, () => makeSpelling(d, vector)),
  generateOne: (d, vector) => makeSpelling(d, vector),
  parTimeMs: (d, vector) => vector?.parTimeMs ?? PAR_TIMES[d],
  isCorrect: (q, raw) => raw === String(q.payload?.answer ?? ''),
  correctAnswerLabel: (q) => String(q.payload?.answer ?? ''),
  formatUserAnswer: (raw) => raw,
};
