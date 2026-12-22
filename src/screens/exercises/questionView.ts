import type { TextStyle } from 'react-native';
import type { ExerciseQuestion, InteractionKind } from '../../types';
import type { ExerciseEngine } from '../../utils/engines';

/**
 * What a question looks like and how it's answered, for every screen that asks
 * one.
 *
 * The game, the baseline and the weekly check-in each worked this out for
 * themselves, and only the game kept up as exercises gained new formats. The
 * other two showed Stroop's word without its ink colour, so there was nothing
 * to name, and put a number pad under "Which is bigger?".
 */
export interface QuestionView {
  /** The question's own format, falling back to its exercise's usual one. */
  interaction: InteractionKind;
  /** The small line above the question. */
  prompt: string;
  /** The question itself. Empty for purely visual exercises. */
  body: string;
  /** Size for the length of the text, and the ink when colour is the question. */
  bodyStyle: TextStyle;
}

const DEFAULT_PROMPT: Partial<Record<InteractionKind, string>> = {
  'numeric-input': 'What is',
  'multiple-choice': 'What comes next?',
};

/** Stroop inks. Fixed rather than themed: the colour is the answer. */
const INK_COLORS: Record<string, string> = {
  RED: '#E53E3E', BLUE: '#3182CE', GREEN: '#38A169',
  YELLOW: '#D69E2E', PURPLE: '#805AD5', ORANGE: '#DD6B20',
};

function bodyStyleFor(text: string, inkColor: string | undefined): TextStyle {
  if (inkColor) return { fontSize: 64, fontWeight: '900', color: inkColor };
  const { length } = text;
  // Stepped to the text so "embargo is to trade as curfew is to …" still fits
  // a narrow phone. Tight letter spacing only suits large numerals: on longer
  // text it makes the characters overlap.
  if (length <= 12) return { fontSize: 54 };
  return { fontSize: length > 60 ? 18 : length > 40 ? 22 : length > 24 ? 28 : 38, letterSpacing: 0 };
}

export function viewQuestion(engine: ExerciseEngine, question: ExerciseQuestion): QuestionView {
  const interaction = question.interaction ?? engine.meta.interaction;
  const text = question.displayText;
  // A bare expression gets " = ?" ("5 + 4 = ?"). A word problem is already a
  // sentence, and would read "…and find 6 more. = ?".
  const isExpression = interaction === 'numeric-input' && !/[.!?]$/.test(text.trim());
  return {
    interaction,
    prompt: question.prompt ?? DEFAULT_PROMPT[interaction] ?? 'Recall the sequence',
    body: isExpression ? `${text} = ?` : text,
    bodyStyle: bodyStyleFor(text, INK_COLORS[String(question.payload?.inkColor ?? '')]),
  };
}
