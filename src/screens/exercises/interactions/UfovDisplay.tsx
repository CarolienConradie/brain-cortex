import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, FontWeight, FontSize, Radius } from '../../../constants/theme';
import {
  FIXATION_MS,
  MASK_MS,
  SPOKES,
  UfovDistractor,
} from '../../../utils/engines/ufov';
import { DistractorMark, Vehicle, VehicleKind } from './UfovShapes';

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

export interface UfovStimulusProps {
  centre: string;
  peripheral: number | null;
  eccentricity: number;
  distractors: UfovDistractor[];
  /** Side length of the square display area, in px. */
  size: number;
}

/**
 * The stimulus frame on its own — no timers, no sequencing.
 *
 * Split out from the sequencer below so the thing that is only ever on screen
 * for a few frames can still be rendered, inspected and reviewed statically
 * (see the dev Component Gallery). A visual you cannot look at is a visual
 * nobody can check.
 */
export function UfovStimulus({
  centre,
  peripheral,
  eccentricity,
  distractors,
  size,
}: UfovStimulusProps) {
  const radius = size / 2;
  const kind: VehicleKind = centre === 'truck' ? 'truck' : 'car';
  const targetSize = Math.round(size * 0.17);
  const distractorSize = Math.round(size * 0.075);

  /** Convert a spoke index + radial fraction into a top/left offset. */
  const place = (angle: number, r: number, glyphSize: number) => {
    // Spoke 0 points straight up, then clockwise in 45° steps.
    const theta = (angle / SPOKES) * 2 * Math.PI - Math.PI / 2;
    // Keep the glyph fully inside the box. Inset by half its width, which is
    // exactly enough — the previous 0.75x was over-cautious and quietly
    // compressed the whole scale: level 7's nominal 0.85 eccentricity landed
    // at only ~0.63 of the actual radius. Pushing the target outward is the
    // trained outcome here, so losing a quarter of the range mattered.
    const usable = radius - glyphSize * 0.5;
    return {
      left: radius + Math.cos(theta) * usable * r - glyphSize / 2,
      top: radius + Math.sin(theta) * usable * r - glyphSize / 2,
    };
  };

  return (
    <>
      <View style={styles.centred}>
        <Vehicle kind={kind} size={targetSize} />
      </View>

      {distractors.map((d, i) => (
        <View key={i} style={[styles.placed, place(d.angle, d.radius, distractorSize)]}>
          <DistractorMark size={distractorSize} />
        </View>
      ))}

      {peripheral != null && (
        <View style={[styles.placed, place(peripheral, eccentricity, targetSize)]}>
          <Vehicle kind={kind} size={targetSize} />
        </View>
      )}
    </>
  );
}

/** The square frame the stimulus and mask are drawn inside. */
export function UfovStage({ size, children }: { size: number; children: React.ReactNode }) {
  return <View style={[styles.stage, { width: size, height: size }]}>{children}</View>;
}

export default function UfovDisplay({
  centre,
  peripheral,
  eccentricity,
  distractors,
  exposureMs,
  size,
}: UfovStimulusProps & { exposureMs: number }) {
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

  return (
    <UfovStage size={size}>
      {stage === 'fixation' && <Text style={styles.fixation}>+</Text>}
      {stage === 'stimulus' && (
        <UfovStimulus
          centre={centre}
          peripheral={peripheral}
          eccentricity={eccentricity}
          distractors={distractors}
          size={size}
        />
      )}
      {stage === 'mask' && <Mask size={size} />}
    </UfovStage>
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
  centred: { position: 'absolute' },
  placed: { position: 'absolute' },
  mask: { flexDirection: 'row', flexWrap: 'wrap' },
});
