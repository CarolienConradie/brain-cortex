import { Difficulty, ExerciseQuestion } from '../../types';
import { ExerciseEngine } from './types';

interface SentenceEntry {
  wrong: string;
  correct: string;
  rule: string;
}

const BANK: Record<Difficulty, SentenceEntry[]> = {
  beginner: [
    { wrong: 'Him went to the store.', correct: 'He went to the store.', rule: 'subject pronoun' },
    { wrong: 'She dont like pizza.', correct: "She doesn't like pizza.", rule: 'subject-verb agreement' },
    { wrong: 'Me and Tom are friends.', correct: 'Tom and I are friends.', rule: 'pronoun order' },
    { wrong: 'Their going to the park.', correct: "They're going to the park.", rule: "their vs they're" },
    { wrong: 'The dogs is barking.', correct: 'The dogs are barking.', rule: 'subject-verb agreement' },
    { wrong: 'I seen the movie yesterday.', correct: 'I saw the movie yesterday.', rule: 'past tense' },
    { wrong: 'She run very fast.', correct: 'She runs very fast.', rule: 'third-person s' },
    { wrong: 'He goed home early.', correct: 'He went home early.', rule: 'irregular past tense' },
    { wrong: 'We was late for class.', correct: 'We were late for class.', rule: 'were with plural' },
    { wrong: 'Its a sunny day.', correct: "It's a sunny day.", rule: "its vs it's" },
    { wrong: 'The childs are playing.', correct: 'The children are playing.', rule: 'irregular plural' },
    { wrong: 'I have ate breakfast.', correct: 'I have eaten breakfast.', rule: 'past participle' },
    { wrong: 'Her sing very well.', correct: 'She sings very well.', rule: 'subject pronoun' },
    { wrong: 'There house is big.', correct: 'Their house is big.', rule: 'their vs there' },
    { wrong: 'He dont know the answer.', correct: "He doesn't know the answer.", rule: 'do/does agreement' },
    { wrong: 'The cat chase a mouse.', correct: 'The cat chased a mouse.', rule: 'past tense needed' },
    { wrong: 'I can to swim.', correct: 'I can swim.', rule: 'modal verb + bare infinitive' },
    { wrong: 'She is more taller than me.', correct: 'She is taller than me.', rule: 'double comparative' },
    { wrong: 'We goed to the beach.', correct: 'We went to the beach.', rule: 'irregular past tense' },
    { wrong: 'The mans are working.', correct: 'The men are working.', rule: 'irregular plural' },
    { wrong: 'I readed that book.', correct: 'I read that book.', rule: 'irregular past tense' },
    { wrong: 'She have a new car.', correct: 'She has a new car.', rule: 'has with third person' },
    { wrong: 'Them went to school.', correct: 'They went to school.', rule: 'subject pronoun' },
    { wrong: 'The mouses ran away.', correct: 'The mice ran away.', rule: 'irregular plural' },
    { wrong: 'He runned a mile.', correct: 'He ran a mile.', rule: 'irregular past tense' },
    { wrong: 'She is gooder than him.', correct: 'She is better than him.', rule: 'irregular comparative' },
    { wrong: 'I does my homework.', correct: 'I do my homework.', rule: 'do/does agreement' },
    { wrong: 'The baby cryed all night.', correct: 'The baby cried all night.', rule: 'y to ied spelling' },
    { wrong: 'We has two cats.', correct: 'We have two cats.', rule: 'have with plural' },
    { wrong: 'Him is my brother.', correct: 'He is my brother.', rule: 'subject pronoun' },
  ],
  easy: [
    { wrong: 'I could of gone.', correct: 'I could have gone.', rule: "of vs have" },
    { wrong: 'She did good on the test.', correct: 'She did well on the test.', rule: 'good vs well' },
    { wrong: 'Between you and I, it was easy.', correct: 'Between you and me, it was easy.', rule: 'objective pronoun' },
    { wrong: 'Everybody brought their lunch.', correct: 'Everybody brought his or her lunch.', rule: 'pronoun-antecedent' },
    { wrong: 'The team are winning.', correct: 'The team is winning.', rule: 'collective noun' },
    { wrong: 'He did it quick.', correct: 'He did it quickly.', rule: 'adjective vs adverb' },
    { wrong: 'Less people came today.', correct: 'Fewer people came today.', rule: 'less vs fewer' },
    { wrong: 'I feel badly about that.', correct: 'I feel bad about that.', rule: 'linking verb + adjective' },
    { wrong: 'Your the best player.', correct: "You're the best player.", rule: "your vs you're" },
    { wrong: 'Who did you give it to?', correct: 'To whom did you give it?', rule: 'who vs whom' },
    { wrong: 'The data shows improvement.', correct: 'The data show improvement.', rule: 'data is plural' },
    { wrong: 'I literally died laughing.', correct: 'I practically died laughing.', rule: 'literally misuse' },
    { wrong: 'She did it on accident.', correct: 'She did it by accident.', rule: 'by accident' },
    { wrong: 'Me and her went shopping.', correct: 'She and I went shopping.', rule: 'pronoun case and order' },
    { wrong: 'This is the most unique design.', correct: 'This is a unique design.', rule: 'unique is absolute' },
    { wrong: 'He plays good under pressure.', correct: 'He plays well under pressure.', rule: 'good vs well' },
    { wrong: 'The reason is because it rained.', correct: 'The reason is that it rained.', rule: 'reason is that' },
    { wrong: 'Neither of them were there.', correct: 'Neither of them was there.', rule: 'neither is singular' },
    { wrong: 'She gave it to my friend and I.', correct: 'She gave it to my friend and me.', rule: 'object pronoun' },
    { wrong: 'Each of the students have a book.', correct: 'Each of the students has a book.', rule: 'each is singular' },
    { wrong: 'Alot of people came.', correct: 'A lot of people came.', rule: 'a lot is two words' },
    { wrong: 'I should of known better.', correct: 'I should have known better.', rule: 'of vs have' },
    { wrong: 'The affect was immediate.', correct: 'The effect was immediate.', rule: 'affect vs effect' },
    { wrong: 'He laid down on the sofa.', correct: 'He lay down on the sofa.', rule: 'lay vs lie' },
    { wrong: 'She could care less.', correct: "She couldn't care less.", rule: "couldn't care less" },
    { wrong: 'Irregardless of the cost.', correct: 'Regardless of the cost.', rule: 'irregardless is nonstandard' },
    { wrong: 'I would of helped.', correct: 'I would have helped.', rule: 'of vs have' },
    { wrong: 'He did it more faster.', correct: 'He did it faster.', rule: 'double comparative' },
    { wrong: 'She excepted the award.', correct: 'She accepted the award.', rule: 'accept vs except' },
    { wrong: 'There going to the party.', correct: "They're going to the party.", rule: "there vs they're" },
  ],
  medium: [
    { wrong: 'If I was you, I would go.', correct: 'If I were you, I would go.', rule: 'subjunctive mood' },
    { wrong: 'The box that is red is mine.', correct: 'The red box is mine.', rule: 'wordiness' },
    { wrong: 'Running down the street, the tree fell.', correct: 'Running down the street, I saw the tree fall.', rule: 'dangling modifier' },
    { wrong: 'She not only sings but also is dancing.', correct: 'She not only sings but also dances.', rule: 'parallel structure' },
    { wrong: 'The criteria is strict.', correct: 'The criteria are strict.', rule: 'criteria is plural' },
    { wrong: 'Laying in bed, she read a book.', correct: 'Lying in bed, she read a book.', rule: 'lay vs lie' },
    { wrong: 'He is one of those who believes.', correct: 'He is one of those who believe.', rule: 'relative clause agreement' },
    { wrong: 'She insisted on me going.', correct: 'She insisted on my going.', rule: 'possessive with gerund' },
    { wrong: 'The alumni has gathered.', correct: 'The alumni have gathered.', rule: 'alumni is plural' },
    { wrong: 'This phenomena is rare.', correct: 'This phenomenon is rare.', rule: 'phenomenon singular' },
    { wrong: 'He gave the report to John and I.', correct: 'He gave the report to John and me.', rule: 'objective case' },
    { wrong: 'The media is biased.', correct: 'The media are biased.', rule: 'media is plural' },
    { wrong: 'She lives further from school.', correct: 'She lives farther from school.', rule: 'farther vs further' },
    { wrong: 'That is a mute point.', correct: 'That is a moot point.', rule: 'moot vs mute' },
    { wrong: 'Having went to the store, I cooked.', correct: 'Having gone to the store, I cooked.', rule: 'past participle' },
    { wrong: 'I would have went if asked.', correct: 'I would have gone if asked.', rule: 'past participle' },
    { wrong: 'She inferred that it was late.', correct: 'She implied that it was late.', rule: 'imply vs infer' },
    { wrong: 'He could care less about it.', correct: "He couldn't care less about it.", rule: "couldn't care less" },
    { wrong: 'The suspect alluded police.', correct: 'The suspect eluded police.', rule: 'elude vs allude' },
    { wrong: 'She complimented his outfit.', correct: 'She complemented his outfit.', rule: 'complement vs compliment' },
    { wrong: 'I want to lay down.', correct: 'I want to lie down.', rule: 'lay vs lie' },
    { wrong: 'He dove deep into the topic.', correct: 'He delved deep into the topic.', rule: 'dove is for swimming' },
    { wrong: 'Due to the rain, they canceled it.', correct: 'Because of the rain, they canceled it.', rule: 'due to vs because of' },
    { wrong: 'She is nauseous from the ride.', correct: 'She is nauseated from the ride.', rule: 'nauseated vs nauseous' },
    { wrong: 'I could care less about that.', correct: "I couldn't care less about that.", rule: "couldn't care less" },
    { wrong: 'She is taller then me.', correct: 'She is taller than me.', rule: 'than vs then' },
    { wrong: 'The principle spoke to us.', correct: 'The principal spoke to us.', rule: 'principal vs principle' },
    { wrong: "Who's book is this?", correct: 'Whose book is this?', rule: "whose vs who's" },
    { wrong: 'I am doing alright.', correct: 'I am doing all right.', rule: 'all right vs alright' },
    { wrong: 'Suppose to go tomorrow.', correct: 'Supposed to go tomorrow.', rule: 'supposed to (past participle)' },
  ],
  hard: [
    { wrong: 'He insisted that she goes.', correct: 'He insisted that she go.', rule: 'subjunctive after insist' },
    { wrong: 'She graduated college in May.', correct: 'She graduated from college in May.', rule: 'graduate from' },
    { wrong: 'They gave free reign to staff.', correct: 'They gave free rein to staff.', rule: 'rein vs reign' },
    { wrong: 'For all intensive purposes.', correct: 'For all intents and purposes.', rule: 'intents and purposes' },
    { wrong: 'She peaked my interest.', correct: 'She piqued my interest.', rule: 'pique vs peak' },
    { wrong: 'The data is irrefutable.', correct: 'The data are irrefutable.', rule: 'data is plural' },
    { wrong: 'He honed in on the issue.', correct: 'He homed in on the issue.', rule: 'home in vs hone' },
    { wrong: 'I would have liked to have gone.', correct: 'I would have liked to go.', rule: 'double perfect' },
    { wrong: 'The less friends I have the better.', correct: 'The fewer friends I have the better.', rule: 'less vs fewer (countable)' },
    { wrong: 'Begging the question means raising it.', correct: 'Begging the question means assuming the conclusion.', rule: 'beg the question' },
    { wrong: 'She did a complete 360.', correct: 'She did a complete 180.', rule: '360 vs 180 (reversal)' },
    { wrong: 'He is a shoe-in for the role.', correct: 'He is a shoo-in for the role.', rule: 'shoo-in' },
    { wrong: 'Bated breath or baited breath?', correct: 'With bated breath.', rule: 'bated vs baited' },
    { wrong: 'She could care fewer about it.', correct: "She couldn't care less about it.", rule: "couldn't care less" },
    { wrong: 'Its neither here nor their.', correct: "It's neither here nor there.", rule: 'multiple homophones' },
    { wrong: 'Whom is calling at this hour?', correct: 'Who is calling at this hour?', rule: 'who as subject' },
    { wrong: 'I would have ran faster.', correct: 'I would have run faster.', rule: 'past participle' },
    { wrong: 'She flaunted the rules.', correct: 'She flouted the rules.', rule: 'flaunt vs flout' },
    { wrong: 'It was a blessing in the skies.', correct: 'It was a blessing in disguise.', rule: 'eggcorn' },
    { wrong: 'He took it for granite.', correct: 'He took it for granted.', rule: 'eggcorn' },
    { wrong: 'I need to flush out the details.', correct: 'I need to flesh out the details.', rule: 'flesh out vs flush out' },
    { wrong: 'She did a 360 and walked away.', correct: 'She did a 180 and walked away.', rule: '180 degree turn' },
    { wrong: 'The statute of limitations expired.', correct: 'The statute of limitations has expired.', rule: 'present perfect with relevance' },
    { wrong: 'He championed the reigns of power.', correct: 'He championed the reins of power.', rule: 'reins vs reigns' },
    { wrong: 'She made a mute point.', correct: 'She made a moot point.', rule: 'moot vs mute' },
    { wrong: 'Sneak peak of the new show.', correct: 'Sneak peek of the new show.', rule: 'peek vs peak' },
    { wrong: 'He was weary of strangers.', correct: 'He was wary of strangers.', rule: 'wary vs weary' },
    { wrong: 'I could of seen that coming.', correct: 'I could have seen that coming.', rule: 'of vs have' },
    { wrong: 'She towed the line perfectly.', correct: 'She toed the line perfectly.', rule: 'toed the line' },
    { wrong: 'The team was chomping at the bit.', correct: 'The team was champing at the bit.', rule: 'champing at the bit' },
  ],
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

function makeSentenceFixQuestion(difficulty: Difficulty): ExerciseQuestion {
  const list = BANK[difficulty];
  const fresh = list.filter((e) => !recentlyShown.includes(e.wrong));
  const pool = fresh.length > 0 ? fresh : list;
  const entry = pool[Math.floor(Math.random() * pool.length)];
  recentlyShown.push(entry.wrong);
  if (recentlyShown.length > RECENT_WINDOW) recentlyShown.shift();

  const otherCorrects = list
    .filter((e) => e !== entry)
    .map((e) => e.correct);
  const distractors = shuffle(otherCorrects).slice(0, 3);

  while (distractors.length < 3) {
    distractors.push(entry.wrong);
  }

  return {
    id: `sfix_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    prompt: 'Pick the correct version',
    displayText: entry.wrong,
    choices: shuffle([entry.correct, ...distractors]),
    payload: { answer: entry.correct, rule: entry.rule },
  };
}

const PAR_TIMES: Record<Difficulty, number> = { beginner: 15_000, easy: 13_000, medium: 12_000, hard: 10_000 };

export const sentenceFixEngine: ExerciseEngine = {
  meta: {
    type: 'sentence-fix',
    title: 'Sentence Fix',
    description: 'Spot the grammatically correct version of the sentence.',
    icon: '✏️',
    domain: 'language',
    category: 'learning',
    interaction: 'multiple-choice',
    // Retired in favour of Analogies as the single language anchor.
    hidden: true,
  },
  generate: (d, count) => Array.from({ length: count }, () => makeSentenceFixQuestion(d)),
  generateOne: (d) => makeSentenceFixQuestion(d),
  parTimeMs: (d) => PAR_TIMES[d],
  isCorrect: (q, raw) => raw === String(q.payload?.answer ?? ''),
  correctAnswerLabel: (q) => String(q.payload?.answer ?? ''),
  formatUserAnswer: (raw) => raw,
};
