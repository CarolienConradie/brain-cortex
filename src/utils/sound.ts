import { Audio } from 'expo-av';

type SoundName = 'correct' | 'wrong' | 'countdown' | 'levelup' | 'tap' | 'confetti' | 'tick';

let enabled = true;
const cache = new Map<SoundName, Audio.Sound>();

export function isSoundEnabled() {
  return enabled;
}

export function setSoundEnabled(value: boolean) {
  enabled = value;
  if (!value) {
    cache.forEach((sound) => {
      sound.stopAsync().catch(() => {});
      sound.unloadAsync().catch(() => {});
    });
    cache.clear();
  }
}

function generateWavBase64(
  frequency: number,
  duration: number,
  sampleRate = 44100,
): string {
  const numSamples = Math.floor(sampleRate * duration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  function writeString(offset: number, str: string) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const envelope = Math.min(1, (numSamples - i) / (sampleRate * 0.05));
    const value = Math.sin(2 * Math.PI * frequency * t) * 0.3 * envelope;
    view.setInt16(44 + i * 2, value * 32767, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function generateChimeWav(): string {
  const sampleRate = 44100;
  const duration = 0.3;
  const numSamples = Math.floor(sampleRate * duration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  function writeString(offset: number, str: string) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const envelope = Math.max(0, 1 - t / duration);
    const fadeIn = Math.min(1, t / 0.01);
    const note1 = Math.sin(2 * Math.PI * 523 * t) * 0.2;
    const note2 = Math.sin(2 * Math.PI * 659 * t) * 0.15;
    const note3 = Math.sin(2 * Math.PI * 784 * t) * 0.1;
    const value = (note1 + note2 + note3) * envelope * fadeIn;
    view.setInt16(44 + i * 2, value * 32767, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function generateBuzzWav(): string {
  const sampleRate = 44100;
  const duration = 0.25;
  const numSamples = Math.floor(sampleRate * duration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  function writeString(offset: number, str: string) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const envelope = Math.max(0, 1 - t / duration);
    const sawtooth = 2 * (t * 150 - Math.floor(t * 150 + 0.5));
    const value = sawtooth * 0.15 * envelope;
    view.setInt16(44 + i * 2, value * 32767, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function generateFanfareWav(): string {
  const sampleRate = 44100;
  const duration = 0.8;
  const numSamples = Math.floor(sampleRate * duration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  function writeString(offset: number, str: string) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const envelope = Math.max(0, 1 - t / duration);
    const fadeIn = Math.min(1, t / 0.02);
    const freq = t < 0.2 ? 523 : t < 0.4 ? 659 : t < 0.6 ? 784 : 1047;
    const note = Math.sin(2 * Math.PI * freq * t) * 0.2;
    const harmony = Math.sin(2 * Math.PI * freq * 1.5 * t) * 0.08;
    const value = (note + harmony) * envelope * fadeIn;
    view.setInt16(44 + i * 2, value * 32767, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function generateTickWav(): string {
  const sampleRate = 44100;
  const duration = 0.05;
  const numSamples = Math.floor(sampleRate * duration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  function writeString(offset: number, str: string) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const envelope = Math.max(0, 1 - t / duration);
    const value = Math.sin(2 * Math.PI * 1000 * t) * 0.2 * envelope;
    view.setInt16(44 + i * 2, value * 32767, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function generateTapWav(): string {
  const sampleRate = 44100;
  const duration = 0.04;
  const numSamples = Math.floor(sampleRate * duration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  function writeString(offset: number, str: string) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const envelope = Math.max(0, 1 - t / duration);
    const value = Math.sin(2 * Math.PI * 800 * t) * 0.12 * envelope;
    view.setInt16(44 + i * 2, value * 32767, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

const SOUND_SOURCES: Record<SoundName, string> = {
  correct: generateChimeWav(),
  wrong: generateBuzzWav(),
  countdown: generateWavBase64(880, 0.15),
  levelup: generateFanfareWav(),
  tap: generateTapWav(),
  confetti: generateFanfareWav(),
  tick: generateTickWav(),
};

async function loadSound(name: SoundName): Promise<Audio.Sound> {
  const cached = cache.get(name);
  if (cached) return cached;

  const { sound } = await Audio.Sound.createAsync(
    { uri: SOUND_SOURCES[name] },
    { shouldPlay: false, volume: name === 'tap' || name === 'tick' ? 0.2 : 0.5 },
  );
  cache.set(name, sound);
  return sound;
}

export async function preloadSounds() {
  if (!enabled) return;
  try {
    await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
    const names = Object.keys(SOUND_SOURCES) as SoundName[];
    await Promise.all(names.map(loadSound));
  } catch {
    // Silent fail — sounds are non-critical
  }
}

export async function playSound(name: SoundName) {
  if (!enabled) return;
  try {
    const sound = await loadSound(name);
    // Fire-and-forget: awaiting setPositionAsync before playAsync adds a round-trip
    // that visibly desyncs short cues (countdown ticks) from the animation.
    sound.replayAsync().catch(() => {});
  } catch {
    // Silent fail
  }
}

export async function cleanupSounds() {
  for (const sound of cache.values()) {
    try {
      await sound.unloadAsync();
    } catch {}
  }
  cache.clear();
}
