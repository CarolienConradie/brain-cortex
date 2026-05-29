// @firebase/auth's top-level "types" export points to auth-public.d.ts which omits
// getReactNativePersistence. The actual RN types live in dist/rn/index.rn.d.ts but
// TypeScript picks up the unconditional "types" field before the "react-native" condition.
// This augmentation closes that gap.
import type { Persistence } from '@firebase/auth';

declare module '@firebase/auth' {
  function getReactNativePersistence(storage: {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
  }): Persistence;
}
