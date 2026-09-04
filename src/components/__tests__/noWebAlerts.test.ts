import fs from 'fs';
import path from 'path';

/**
 * `Alert.alert` must not gate anything the user needs to be able to do.
 *
 * React Native Web's Alert is literally `static alert() {}` — a no-op. This
 * app has a `deploy:web` script, so on the web build every Alert-gated action
 * silently did nothing: Sign Out ignored you, with no dialog and no error.
 *
 * Consequential confirmations go through ConfirmModal, which renders the same
 * on every platform. A plain informational Alert is still allowed — the worst
 * case there is a message nobody sees — but anything with an `onPress` is a
 * decision the user can't make on web.
 */

function tsxFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) tsxFiles(p, out);
    else if (entry.name.endsWith('.tsx')) out.push(p);
  }
  return out;
}

/** Alert calls that carry a button with an action attached. */
function actionableAlerts(source: string): number {
  let count = 0;
  let from = 0;
  for (;;) {
    const start = source.indexOf('Alert.alert(', from);
    if (start === -1) return count;
    // Scan to the matching close paren so multi-line calls are read whole.
    let depth = 0;
    let i = source.indexOf('(', start);
    for (; i < source.length; i++) {
      if (source[i] === '(') depth++;
      else if (source[i] === ')') { depth--; if (depth === 0) break; }
    }
    if (/onPress\s*:/.test(source.slice(start, i))) count++;
    from = i + 1;
  }
}

describe('no web-dead confirmations', () => {
  const files = tsxFiles('src');

  it('routes every actionable confirmation through ConfirmModal', () => {
    const offenders = files
      .map((f) => [path.basename(f), actionableAlerts(fs.readFileSync(f, 'utf8'))] as const)
      .filter(([, count]) => count > 0);

    expect(offenders).toEqual([]);
  });

  it('ConfirmModal does not itself depend on Alert', () => {
    // Matching the bare word would also hit the doc comment explaining *why*
    // Alert isn't used here, so this looks for real usage instead.
    const source = fs.readFileSync('src/components/ConfirmModal.tsx', 'utf8');
    expect(source).not.toMatch(/Alert\.alert\(/);
    expect(source).not.toMatch(/^import[^;]*\bAlert\b[^;]*from 'react-native'/m);
  });

  it('the scanner reads a whole multi-line call, not just the first line', () => {
    // Guards the check itself: a naive line-based scan would miss the exact
    // shape these calls are written in.
    const sample = `
      Alert.alert('T', 'M', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Go', onPress: () => run() },
      ]);
    `;
    expect(actionableAlerts(sample)).toBe(1);
    expect(actionableAlerts("Alert.alert('T', 'just a message');")).toBe(0);
  });
});
