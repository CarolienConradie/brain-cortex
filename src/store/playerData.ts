import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FactStats } from '../utils/factMastery';
import { useCalibrationStore, LevelCalibration } from './calibrationStore';
import { useEventLogStore } from './eventLogStore';
import { useFactMasteryStore } from './factMasteryStore';
import { useMistakeStore, MistakeEntry } from './mistakeStore';
import { mergeProgress } from './progress/mergeProgress';
import {
  completeSnapshot,
  getProgressSnapshot,
  ProgressSnapshot,
  useProgressStore,
} from './progressStore';
import { forgetRecentItems, initRecentItems } from './recentItemsPersistence';
import { useWorkoutStore } from './workoutStore';

/**
 * Everything on this device that belongs to one player.
 *
 * Signing out, resetting the demo, seeding it and syncing all need to act on
 * the same set of stores. Each used to keep its own list, and a store missing
 * from one of them is a quiet bug: the review schedule was in none, so the next
 * account on a shared device was drilled on somebody else's mistakes.
 *
 * Settings are left out on purpose: sound, haptics and reminders belong to the
 * device.
 */

/**
 * The full cloud document. Wider than ProgressSnapshot because several things
 * a player would hate to lose live in sibling stores: the 12 x 12 times-table
 * grid, the difficulty calibration that says where in each level they sit, and
 * the record of what they keep getting wrong.
 *
 * Every extra field is optional, documents written before they existed load
 * fine.
 */
export interface CloudSnapshot extends ProgressSnapshot {
  factMastery?: FactStats;
  calibration?: Record<string, LevelCalibration>;
  mistakes?: MistakeEntry[];
}

/** Every persisted store holding player data, and how to empty it. */
const PLAYER_STORES = [
  { store: useProgressStore, clear: () => useProgressStore.getState().reset() },
  { store: useFactMasteryStore, clear: () => useFactMasteryStore.getState().clearAll() },
  { store: useCalibrationStore, clear: () => useCalibrationStore.getState().clearAll() },
  { store: useMistakeStore, clear: () => useMistakeStore.getState().clearAll() },
  { store: useWorkoutStore, clear: () => useWorkoutStore.getState().reset() },
  { store: useEventLogStore, clear: () => useEventLogStore.getState().reset() },
];

/** Those of them the cloud document carries. */
const SYNCED_STORES = [useProgressStore, useFactMasteryStore, useCalibrationStore, useMistakeStore];

// ─── Loading ─────────────────────────────────────────────────────────────────

/**
 * How long to wait for saved data before going ahead without it. Storage that
 * never answers (blocked site data, a private window) must not leave anyone
 * staring at the loading screen.
 */
const LOAD_TIMEOUT_MS = 2000;

/** Resolves once this device's saved player data is in memory. */
export async function whenPlayerDataLoaded(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all([
      initRecentItems(),
      ...PLAYER_STORES.map(({ store }) => new Promise<void>((resolve) => {
        if (store.persist.hasHydrated()) return resolve();
        const off = store.persist.onFinishHydration(() => {
          off();
          resolve();
        });
      })),
    ]),
    new Promise((resolve) => {
      timer = setTimeout(resolve, LOAD_TIMEOUT_MS);
    }),
  ]);
  clearTimeout(timer);
}

// ─── Whose data this is ──────────────────────────────────────────────────────

const OWNER_KEY = 'brain-cortex:player-data-owner:v1';

/**
 * Make this device's data `playerId`'s, clearing it first if it was recorded as
 * somebody else's. Resolves once that has been settled.
 *
 * Clearing on sign-out isn't enough on its own. A session can end while the app
 * is closed, and a demo is over the moment the app is killed; in both cases the
 * data stays behind, and the next account to sign in would upload it as theirs.
 *
 * Data with no recorded owner was saved before owners were, by whoever is
 * signed in now, so it's kept.
 */
export async function claimPlayerData(playerId: string): Promise<void> {
  const owner = await AsyncStorage.getItem(OWNER_KEY).catch(() => null);
  if (owner === playerId) return;
  if (owner) clearPlayerData();
  await AsyncStorage.setItem(OWNER_KEY, playerId).catch(() => {});
}

/** Empty every player-owned store, for when the player leaves this device. */
export function clearPlayerData(): void {
  PLAYER_STORES.forEach(({ clear }) => clear());
  forgetRecentItems();
}

/** Start this device over as `playerId`'s, holding exactly `data`. */
export function replacePlayerData(playerId: string, data: CloudSnapshot): void {
  clearPlayerData();
  mergePlayerData(data);
  void AsyncStorage.setItem(OWNER_KEY, playerId).catch(() => {});
}

// ─── The cloud document ──────────────────────────────────────────────────────

/** This device's data, as the document we store. */
export function readPlayerData(): CloudSnapshot {
  return {
    ...getProgressSnapshot(useProgressStore.getState()),
    factMastery: useFactMasteryStore.getState().stats,
    calibration: useCalibrationStore.getState().byLevel,
    mistakes: useMistakeStore.getState().mistakes,
  };
}

/**
 * Bring another copy of this player's data into this device's.
 *
 * Progress is one interlinked record, so it's combined as a whole, see
 * mergeProgress. The rest is a set of independent facts that merge one by one:
 * being behind on progress says nothing about who last practised 7 x 8.
 *
 * `lastSynced` is what this device and the cloud last agreed on, if known.
 */
export function mergePlayerData(incoming: CloudSnapshot, lastSynced?: CloudSnapshot | null): void {
  const mine = getProgressSnapshot(useProgressStore.getState());
  const merged = mergeProgress(mine, completeSnapshot(incoming), lastSynced);
  if (merged !== mine) {
    useProgressStore.getState().hydrateFromCloud(merged);
    // It may be days old, and Home's own check has usually run by now.
    useProgressStore.getState().checkAndUpdateStreak();
  }
  if (incoming.factMastery) useFactMasteryStore.getState().hydrateFromCloud(incoming.factMastery);
  if (incoming.calibration) useCalibrationStore.getState().hydrateFromCloud(incoming.calibration);
  if (incoming.mistakes) useMistakeStore.getState().hydrateFromCloud(incoming.mistakes);
}

/** Observe changes to anything the cloud document carries. */
export function onPlayerDataChange(listener: () => void): () => void {
  const offs = SYNCED_STORES.map((store) => store.subscribe(listener));
  return () => offs.forEach((off) => off());
}
