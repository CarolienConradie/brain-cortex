import fs from 'fs';
import path from 'path';

/**
 * Every tappable thing needs a name a screen reader can announce.
 *
 * When this check was written only 16% of them had one. For an app about
 * thinking clearly, being unusable without sight is a poor look — and the gap
 * is invisible in a browser, so nothing was going to surface it except a test.
 *
 * The debt is now zero, and this keeps it there: a control added without a
 * label or role fails the build.
 */

function tsxFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) tsxFiles(p, out);
    else if (entry.name.endsWith('.tsx')) out.push(p);
  }
  return out;
}

/**
 * The opening tag of a JSX element: up to the first `>` at brace depth zero.
 * Naively taking the first `>` breaks on arrow functions in props, which is
 * how the first version of this check reported a far worse number than the
 * truth.
 */
function openingTag(source: string): string {
  let depth = 0;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0) return source.slice(0, i);
  }
  return source.slice(0, 400);
}

function untaggedTouchables(file: string): number {
  const source = fs.readFileSync(file, 'utf8');
  return source
    .split('<TouchableOpacity')
    .slice(1)
    .map(openingTag)
    .filter((tag) => !/accessibilityLabel|accessibilityRole/.test(tag))
    .length;
}

describe('touchable accessibility', () => {
  const files = tsxFiles('src');

  it('gives every tappable control a name or a role', () => {
    const offenders = files
      .map((f) => [path.basename(f), untaggedTouchables(f)] as const)
      .filter(([, count]) => count > 0);

    expect(offenders).toEqual([]);
  });

  it('actually finds the controls it claims to be checking', () => {
    // A guard against the check passing because the parser silently found
    // nothing — which is how a green test lies.
    const total = files.reduce(
      (n, f) => n + fs.readFileSync(f, 'utf8').split('<TouchableOpacity').length - 1,
      0,
    );
    expect(total).toBeGreaterThan(40);
  });

  it('the shared components are done, so every screen inherits them', () => {
    // These three cover the bulk of taps in the app: every primary button,
    // every multiple-choice option, every memory tile.
    ['PrimaryButton.tsx', 'ChoiceAnswer.tsx', 'SequenceTiles.tsx'].forEach((name) => {
      const file = files.find((f) => path.basename(f) === name)!;
      expect({ name, untagged: untaggedTouchables(file) }).toEqual({ name, untagged: 0 });
    });
  });
});
