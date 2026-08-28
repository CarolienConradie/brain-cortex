import React from 'react';
import Svg, { Circle, Path, Rect, Polygon } from 'react-native-svg';
import { Colors } from '../../../constants/theme';

/**
 * Vector silhouettes for the Useful Field of View task.
 *
 * These were emoji (🚗 / 🚚), which is a real problem for this exercise
 * specifically: emoji are rendered by the platform's own font, so the two
 * targets look materially different on iOS, Android and web — different
 * shapes, different colours, different amounts of ink. In an exercise where
 * how easily you can tell the two apart *is* the measurement, that means the
 * task was quietly harder or easier depending on the device, and a threshold
 * measured on one wouldn't mean the same on another.
 *
 * Drawn instead: the same two silhouettes everywhere, matched in bounding box
 * and roughly in ink area, distinguished by outline — a car is low with a
 * sloped cabin, a truck is tall and boxy. That's the contrast the original
 * ACTIVE task used, and it survives being flashed for 160ms.
 */

export type VehicleKind = 'car' | 'truck';

export function Vehicle({
  kind,
  size,
  color = Colors.text,
}: {
  kind: VehicleKind;
  size: number;
  color?: string;
}) {
  // A wide box for both, so neither is easier to spot by extent alone.
  const height = size * 0.62;
  return (
    <Svg width={size} height={height} viewBox="0 0 100 62" fill="none">
      {kind === 'car' ? (
        <>
          {/* Low body with a sloped cabin. */}
          <Path
            d="M6 46 L6 34 Q6 30 11 29 L30 29 L42 15 Q44 12 48 12 L66 12 Q71 12 73 16 L80 29 L92 32 Q96 33 96 37 L96 46 Z"
            fill={color}
          />
          <Circle cx="28" cy="47" r="9" fill={color} />
          <Circle cx="74" cy="47" r="9" fill={color} />
        </>
      ) : (
        <>
          {/* Tall boxy cargo body plus a squarer cab. */}
          <Rect x="6" y="10" width="52" height="36" rx="3" fill={color} />
          <Path d="M62 46 L62 20 L80 20 Q84 20 86 24 L94 34 L94 46 Z" fill={color} />
          <Circle cx="24" cy="47" r="9" fill={color} />
          <Circle cx="78" cy="47" r="9" fill={color} />
        </>
      )}
    </Svg>
  );
}

/**
 * The clutter for the selective-attention levels. A plain triangle: clearly
 * not a vehicle, but enough visual noise that the peripheral target has to be
 * picked out rather than simply noticed.
 */
export function DistractorMark({ size, color = Colors.textMuted }: { size: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polygon points="12,3 22,21 2,21" fill={color} />
    </Svg>
  );
}
