import AsyncStorage from '@react-native-async-storage/async-storage';
import { CloudCopy, flushCloudSync, startCloudSync } from '../cloudSync';
import {
  claimPlayerData,
  clearPlayerData,
  CloudSnapshot,
  readPlayerData,
} from '../../store/playerData';
import { useProgressStore } from '../../store/progressStore';
import { useMistakeStore } from '../../store/mistakeStore';
import { useFactMasteryStore } from '../../store/factMasteryStore';
import { useCalibrationStore } from '../../store/calibrationStore';
import { applyDemoSnapshot } from '../../utils/demoData';
import { daysAgoStr } from '../../utils/dates';

// Firestore itself. Every test here passes its own in-memory copy instead.
jest.mock('../sync', () => ({
  pullProgress: jest.fn(),
  pushProgress: jest.fn(),
  logSessionToCloud: jest.fn(async () => {}),
}));

/**
 * Sync is where a bug costs a player real progress, and all of it used to live
 * inside a React hook where nothing could reach it. These run the actual engine
 * against the actual stores, with a plain object standing in for Firestore.
 */

const ME = 'player-1';
const DEBOUNCE = 2000;

/** An in-memory cloud whose replies can be held back or made to fail. */
function fakeCloud(initial: CloudSnapshot | null = null) {
  const state = {
    doc: initial,
    pushes: [] as CloudSnapshot[],
    failPulls: 0,
    failPushes: 0,
    /** When set, pulls or pushes wait on it before answering. */
    holdPull: null as Promise<void> | null,
    holdPush: null as Promise<void> | null,
  };
  const copy: CloudCopy = {
    pull: async () => {
      if (state.holdPull) await state.holdPull;
      if (state.failPulls-- > 0) throw { code: 'unavailable', message: 'offline' };
      return state.doc;
    },
    push: async (_id, snapshot) => {
      if (state.holdPush) await state.holdPush;
      if (state.failPushes-- > 0) throw { code: 'unavailable', message: 'offline' };
      state.pushes.push(snapshot);
      state.doc = JSON.parse(JSON.stringify(snapshot));
    },
  };
  return { state, copy };
}

function gate() {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => { open = resolve; });
  return { promise, open };
}

const progress = () => useProgressStore.getState();
const tick = (ms = 0) => jest.advanceTimersByTimeAsync(ms);

/** A cloud document: a clean slate plus whatever the test cares about. */
function snapshot(over: Partial<CloudSnapshot>): CloudSnapshot {
  return { ...pristine, ...over };
}
let pristine: CloudSnapshot;

let stops: (() => void)[] = [];
function start(copy: CloudCopy, playerId = ME) {
  const onSettled = jest.fn();
  const onResult = jest.fn();
  const stop = startCloudSync({ playerId, cloud: copy, onSettled, onResult });
  stops.push(stop);
  return { stop, onSettled, onResult };
}

beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.clear();
  clearPlayerData();
  pristine = readPlayerData();
});

afterEach(() => {
  stops.forEach((stop) => stop());
  stops = [];
  jest.useRealTimers();
});

describe('which copy wins', () => {
  it('takes the cloud copy on a fresh install', async () => {
    const { copy } = fakeCloud(snapshot({ xp: 5000, updatedAt: 2000 }));
    const { onSettled } = start(copy);
    await tick();
    expect(progress().xp).toBe(5000);
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it('uploads local progress when the cloud has none', async () => {
    useProgressStore.setState({ xp: 300, updatedAt: 1000 });
    const { state, copy } = fakeCloud();
    start(copy);
    await tick();
    expect(state.doc?.xp).toBe(300);
  });

  it('does not let a device that sat idle overwrite newer progress', async () => {
    // Opening the app after a few days breaks the streak, and that used to
    // stamp the old copy as the newest one. It then replaced the real progress
    // made on the other device in the meantime.
    useProgressStore.setState({
      xp: 100, streak: 4, lastActiveDate: daysAgoStr(5), updatedAt: 1000,
    });
    const { state, copy } = fakeCloud(snapshot({
      xp: 9000, streak: 9, lastActiveDate: daysAgoStr(0), updatedAt: 2000,
    }));
    start(copy);
    progress().checkAndUpdateStreak(); // what Home does as it mounts
    await tick(DEBOUNCE * 2);

    expect(progress()).toMatchObject({ xp: 9000, streak: 9 });
    expect(state.doc?.xp).toBe(9000);
  });

  it('settles the streak of a copy that was already out of date', async () => {
    // Home has done its own check by the time this arrives.
    const { copy } = fakeCloud(snapshot({
      xp: 9000, streak: 9, lastActiveDate: daysAgoStr(4), updatedAt: 2000,
    }));
    start(copy);
    await tick();
    expect(progress()).toMatchObject({ xp: 9000, streak: 0 });
  });

  it('merges the rest even when local progress is the newer one', async () => {
    // Local winning used to mean the cloud's facts, calibration and mistakes
    // were overwritten unread.
    useProgressStore.setState({ xp: 700, updatedAt: 3000 });
    useFactMasteryStore.getState().recordAttempt('2x3', true, 900);
    const { state, copy } = fakeCloud(snapshot({
      updatedAt: 2000,
      factMastery: {
        '7x8': { attempts: 6, correct: 6, streak: 4, lastSeen: '2026-06-01T10:00:00.000Z', lastMs: 900, bestMs: 800 },
      },
      calibration: { 'pattern:2': { intensity: 0.7, trials: 40, sessions: 4 } },
      mistakes: [{
        exerciseType: 'analogies', difficulty: 'medium', prompt: 'p', displayText: 'cat is to kitten',
        correctAnswer: 'puppy', userAnswer: 'calf', consecutiveCorrect: 0, lastSeen: '2026-06-01T10:00:00.000Z',
      }],
    }));
    start(copy);
    await tick();

    expect(progress().xp).toBe(700);
    expect(Object.keys(useFactMasteryStore.getState().stats).sort()).toEqual(['2x3', '7x8']);
    expect(useCalibrationStore.getState().byLevel['pattern:2'].trials).toBe(40);
    expect(useMistakeStore.getState().mistakes).toHaveLength(1);
    // And the cloud ends up with both sides, not just the local one.
    expect(Object.keys(state.doc?.factMastery ?? {}).sort()).toEqual(['2x3', '7x8']);
    expect(state.doc?.mistakes).toHaveLength(1);
  });
});

describe('order: never push over a copy that has not been read', () => {
  it('holds changes back until a slow first pull has answered', async () => {
    useProgressStore.setState({ xp: 100, updatedAt: 1000 });
    const { state, copy } = fakeCloud(snapshot({ xp: 9000, updatedAt: 2000 }));
    const pull = gate();
    state.holdPull = pull.promise;
    start(copy);
    await tick();
    useMistakeStore.getState().clearAll(); // any change schedules a push
    await tick(DEBOUNCE * 3);
    expect(state.pushes).toHaveLength(0);

    pull.open();
    await tick();
    expect(progress().xp).toBe(9000);
    expect(state.doc?.xp).toBe(9000);
  });

  it('pulls again after a failed pull, rather than pushing blind', async () => {
    useProgressStore.setState({ xp: 100, updatedAt: 1000 });
    const { state, copy } = fakeCloud(snapshot({ xp: 9000, updatedAt: 2000 }));
    state.failPulls = 1;
    const { onResult, onSettled } = start(copy);
    await tick();
    expect(onResult).toHaveBeenLastCalledWith('unavailable: offline');
    expect(onSettled).toHaveBeenCalled(); // being offline must not block the app
    expect(state.pushes).toHaveLength(0);

    await tick(60_000);
    expect(progress().xp).toBe(9000);
    expect(onResult).toHaveBeenLastCalledWith(null);
  });

  it('looks again if older saved data turns up after the first sync', async () => {
    const { state, copy } = fakeCloud(snapshot({ xp: 9000, updatedAt: 2000 }));
    start(copy);
    await tick();
    useProgressStore.setState({ xp: 100, updatedAt: 1000 }); // storage was slow
    await tick(DEBOUNCE);
    expect(progress().xp).toBe(9000);
    expect(state.doc?.xp).toBe(9000);
  });
});

describe('pushing changes', () => {
  it('debounces a burst of changes into one upload', async () => {
    const { state, copy } = fakeCloud();
    start(copy);
    await tick();
    const before = state.pushes.length;
    useProgressStore.setState({ xp: 10, updatedAt: 1000 });
    await tick(500);
    useProgressStore.setState({ xp: 20, updatedAt: 1001 });
    await tick(DEBOUNCE);
    expect(state.pushes.length - before).toBe(1);
    expect(state.doc?.xp).toBe(20);
  });

  it('retries a failed upload without waiting for another change', async () => {
    // It used to be marked as sent before it was, so it never was.
    const { state, copy } = fakeCloud();
    start(copy);
    await tick();
    state.failPushes = 2;
    useProgressStore.setState({ xp: 42, updatedAt: 1000 });
    await tick(DEBOUNCE);
    expect(state.doc?.xp).not.toBe(42);
    await tick(60_000);
    expect(state.doc?.xp).toBe(42);
  });

  it('sends a change made while another upload was still going', async () => {
    const { state, copy } = fakeCloud();
    start(copy);
    await tick();
    const push = gate();
    state.holdPush = push.promise;
    useProgressStore.setState({ xp: 1, updatedAt: 1000 });
    await tick(DEBOUNCE);
    useProgressStore.setState({ xp: 2, updatedAt: 1001 });
    await tick(DEBOUNCE);
    state.holdPush = null;
    push.open();
    await tick();
    expect(state.doc?.xp).toBe(2);
  });
});

describe('whose data is on this device', () => {
  it('never uploads the last player\'s progress to the next account', async () => {
    // Their session ended while the app was closed, so nothing cleared it.
    await claimPlayerData('player-0');
    useProgressStore.setState({ xp: 8000, updatedAt: 5000 });
    const { state, copy } = fakeCloud(snapshot({ xp: 50, updatedAt: 2000 }));
    start(copy);
    await tick();
    expect(progress().xp).toBe(50);
    expect(state.doc?.xp).toBe(50);
  });

  it('never uploads demo progress to a real account', async () => {
    // "Continue as demo", close the app, come back and sign in. The seed is
    // stamped with the moment it was made, so it always looked the newest.
    applyDemoSnapshot();
    expect(progress().xp).toBeGreaterThan(0);
    const { state, copy } = fakeCloud(snapshot({ xp: 50, updatedAt: 2000 }));
    start(copy);
    await tick();
    expect(progress().xp).toBe(50);
    expect(state.doc?.xp).toBe(50);
    expect(useMistakeStore.getState().mistakes).toEqual([]);
  });

  it('keeps unsynced progress when the same player signs back in', async () => {
    await claimPlayerData(ME);
    useProgressStore.setState({ xp: 640, updatedAt: 3000 });
    const { state, copy } = fakeCloud(snapshot({ xp: 600, updatedAt: 2000 }));
    start(copy);
    await tick();
    expect(state.doc?.xp).toBe(640);
  });

  it('treats data from before owners were recorded as the current player\'s', async () => {
    useProgressStore.setState({ xp: 640, updatedAt: 3000 });
    const { state, copy } = fakeCloud(snapshot({ xp: 600, updatedAt: 2000 }));
    start(copy);
    await tick();
    expect(state.doc?.xp).toBe(640);
  });
});

describe('starting and stopping', () => {
  it('lets the app open after a few seconds even if the cloud never answers', async () => {
    const { state, copy } = fakeCloud();
    state.holdPull = new Promise(() => {});
    const { onSettled } = start(copy);
    await tick(3000);
    expect(onSettled).not.toHaveBeenCalled();
    await tick(1500);
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it('writes nothing anywhere once stopped', async () => {
    const { state, copy } = fakeCloud(snapshot({ xp: 9000, updatedAt: 2000 }));
    const pull = gate();
    state.holdPull = pull.promise;
    const { stop, onSettled, onResult } = start(copy);
    await tick();
    stop();
    pull.open();
    useProgressStore.setState({ xp: 5, updatedAt: 1 });
    await tick(60_000);
    expect(progress().xp).toBe(5);
    expect(state.pushes).toHaveLength(0);
    expect(onSettled).not.toHaveBeenCalled();
    expect(onResult).not.toHaveBeenCalled();
  });

  it('uploads what is still waiting before a sign-out clears it', async () => {
    const { state, copy } = fakeCloud();
    start(copy);
    await tick();
    useProgressStore.setState({ xp: 77, updatedAt: 1000 });
    const flushed = flushCloudSync(); // straight away, inside the debounce
    await tick();
    await flushed;
    expect(state.doc?.xp).toBe(77);
  });

  it('does not hold up a sign-out for long when offline', async () => {
    const { state, copy } = fakeCloud();
    start(copy);
    await tick();
    state.holdPush = new Promise(() => {});
    useProgressStore.setState({ xp: 77, updatedAt: 1000 });
    let done = false;
    void flushCloudSync().then(() => { done = true; });
    await tick(3500);
    expect(done).toBe(true);
  });
});
