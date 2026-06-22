import { Mechanic, humanizeMechanic } from '../engines/levelSpec';

const ALL_MECHANICS: Mechanic[] = [
  'distractors',
  'hint',
  'timePressure',
  'memoryLoad',
  'mixedSkills',
  'abstraction',
  'extraRules',
  'noUndo',
  'boss',
];

describe('humanizeMechanic', () => {
  it.each(ALL_MECHANICS)('returns a non-empty player-facing label for %s', (m) => {
    const label = humanizeMechanic(m);
    expect(label.length).toBeGreaterThan(0);
    // Labels are lowercase chip-friendly strings, not the camelCase enum key.
    expect(label).not.toMatch(/[A-Z]/);
  });

  it('returns distinct labels for distinct mechanics', () => {
    const labels = new Set(ALL_MECHANICS.map(humanizeMechanic));
    expect(labels.size).toBe(ALL_MECHANICS.length);
  });

  it('honours specific copy that ships in the UI', () => {
    expect(humanizeMechanic('boss')).toBe('boss round');
    expect(humanizeMechanic('extraRules')).toBe('new rules');
    expect(humanizeMechanic('timePressure')).toBe('tighter par');
    expect(humanizeMechanic('hint')).toBe('fewer hints');
  });
});
