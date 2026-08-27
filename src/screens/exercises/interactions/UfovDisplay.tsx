import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, FontWeight, FontSize, Radius } from '../../../constants/theme';
import {
  FIXATION_MS,
  MASK_MS,
  SPOKES,
  UfovDistractor,
} from '../../../utils/engines/ufov';

/**
 * The Useful Field of View stimulus: a fixation cross, a brief flash, a mask.
 *
 * The three phases are sequenced here rather than by the game screen, because
 * their timing is the exercise. The screen runs one timer for the whole span
 * (see ufovEngine.studyDurationMs) and this component subdivides it.
 *
 * The mask is not decoration. Without a patterned field replacing the stimulus
 * the moment it ends, the visual system keeps reading the afterimage and the
 * exposure duration stops meaning anything — a 100 ms trial would be no harder
 * than a 500 ms one.
 */

const VEHICLES: Record<string, string> = { car: '🚗', truck: '🚚' };
const DISTRACTOR = '▲';

export default function UfovDisplay({
  centre,
  peripheral,
  eccentricity,
  distractors,
  exposureMs,
  size,
}: {
  centre: string;
  peripheral: number | null;
  eccentricity: number;
  distractors: UfovDistractor[];
  exposureMs: number;
  /** Side length of the square display area, in px. */
  size: number;
}) {
  const [stage, setStage] = useState<'fixation' | 'stimulus' | 'mask'>('fixation');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    timers.current.forEach(clearTimeout);
    setStage('fixation');
    timers.current = [
      setTimeout(() => setStage('stimulus'), FIXATION_MS),
      setTimeout(() => setStage('mask'), FIXATION_MS + exposureMs),
    ];
    return () => timers.current.forEach(clearTimeout);
  }, [exposureMs, centre, peripheral]);

  const radius = size / 2;
  const glyph = VEHICLES[centre] ?? '🚗';
  const targetFont = Math.round(size * 0.13);
  const distractorFont = Math.round(size * 0.075);

  /** Convert a spoke index + radial fraction into a top/left offset. */
  const place = (angle: number, r: number, glyphSize: number) => {
    // Spoke 0 points straight up, then clockwise in 45° steps.
    const theta = (angle / SPOKES) * 2 * Math.PI - Math.PI / 2;
    // Keep the glyph fully inside the box.
    const usable = radius - glyphSize * 0.75;
    return {
      left: radius + Math.cos(theta) * usable * r - glyphSize / 2,
      top: radius + Math.sin(theta) * usable * r - glyphSize / 2,
    };
  };

  return (
    <View style={[styles.stage, { width: size, height: size }]}>
      {stage === 'fixation' && <Text style={styles.fixation}>+</Text>}

      {stage === 'stimulus' && (
        <>
          <Text style={[styles.target, { fontSize: targetFont }]}>{glyph}</Text>

          {distractors.map((d, i) => (
            <Text
              key={i}
              style={[
                styles.distractor,
                { fontSize: distractorFont },
                place(d.angle, d.radius, distractorFont),
              ]}
            >
              {DISTRACTOR}
            </Text>
          ))}

          {peripheral != null && (
            <Text
              style={[
                styles.peripheral,
                { fontSize: targetFont },
                place(peripheral, eccentricity, targetFont),
              ]}
            >
              {glyph}
            </Text>
          )}
        </>
      )}

      {stage === 'mask' && <Mask size={size} />}
    </View>
  );
}

/**
 * A dense patterned field. Its only job is to overwrite the retinal trace of
 * the stimulus, so it needs to be busy across the whole display area.
 */
function Mask({ size }: { size: number }) {
  const cols = 9;
  const cell = size / cols;
  const cells = Array.from({ length: cols * cols }, (_, i) => i);
  return (
    <View style={[styles.mask, { width: size, height: size }]}>
      {cells.map((i) => (
        <View
          key={i}
          style={{
            width: cell,
            height: cell,
            backgroundColor: (i + Math.floor(i / cols)) % 2 === 0
              ? Colors.textMuted
              : Colors.surfaceAlt,
          }}
        />
      ))}
    </View>
  );
}

export { MASK_MS };

const styles = StyleSheet.create({
  stage: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  fixation: {
    fontSize: FontSize.xxxl,
    fontWeight: FontWeight.bold,
    color: Colors.textMuted,
  },
  target: { position: 'absolute' },
  peripheral: { position: 'absolute' },
  distractor: { position: 'absolute', color: Colors.textMuted, opacity: 0.85 },
  mask: { flexDirection: 'row', flexWrap: 'wrap' },
});
