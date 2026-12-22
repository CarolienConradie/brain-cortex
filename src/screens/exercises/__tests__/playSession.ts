import type { AnsweredQuestion, AskedQuestion, Session } from '../session';

/** Plays sessions the way the game screen does, for the tests. */

/** The raw answer that's right for any question. */
export function rightAnswer({ engine, question, view }: AskedQuestion): string {
  const { payload } = question;
  if (view.interaction === 'sequence-recall') return (payload?.sequence as string[]).join(',');
  if (view.interaction === 'ufov') {
    return payload?.peripheral == null
      ? String(payload?.centre)
      : `${payload.centre},${payload.peripheral}`;
  }
  return engine.correctAnswerLabel(question);
}

/** Wrong for every question. Text after a right number won't do: it's ignored. */
const WRONG = '99999';

export interface PlayOptions {
  /** Which questions to get right. Default: all of them. */
  right?: (asked: AskedQuestion) => boolean;
  tookMs?: number;
  /** Stop after this many answers. Default: play to the end. */
  stopAfter?: number;
  onAnswer?: (answered: AnsweredQuestion) => void;
}

export function play(session: Session, options: PlayOptions = {}): AnsweredQuestion[] {
  const { right = () => true, tookMs = 1_500, stopAfter = Infinity, onAnswer } = options;
  const answers: AnsweredQuestion[] = [];
  while (answers.length < stopAfter) {
    const asked = session.ask();
    if (!asked) break;
    const answered = session.answer(right(asked) ? rightAnswer(asked) : WRONG, tookMs)!;
    onAnswer?.(answered);
    answers.push(answered);
  }
  return answers;
}
