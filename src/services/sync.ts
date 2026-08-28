import { doc, getDoc, setDoc, serverTimestamp } from '@firebase/firestore';
import { getFirebaseDb } from './firebase';
import { ProgressSnapshot } from '../store/progressStore';
import type { FactStats } from '../utils/factMastery';
import type { LevelCalibration } from '../store/calibrationStore';
import type { MistakeEntry } from '../store/mistakeStore';
// Type-only import: erased at build time, so it doesn't create a runtime
// import cycle with eventLogStore (which imports this module).
import type { SessionLog } from '../store/eventLogStore';

const COLLECTION = 'users';
const SESSIONS = 'sessions';

/**
 * The full cloud document. Wider than ProgressSnapshot because several things
 * a player would hate to lose live in sibling stores: the 12 x 12 times-table
 * grid, the difficulty calibration that says where in each level they sit, and
 * the record of what they keep getting wrong. All were local-only, so a
 * reinstall silently wiped months of work.
 *
 * Every extra field is optional — documents written before they existed load
 * fine.
 */
export interface CloudSnapshot extends ProgressSnapshot {
  factMastery?: FactStats;
  calibration?: Record<string, LevelCalibration>;
  mistakes?: MistakeEntry[];
}

/**
 * Fetch a user's progress snapshot from Firestore.
 * Returns null if no cloud document exists. Throws on network/permission errors
 * (callers swallow — the app is local-first).
 */
export async function pullProgress(uid: string): Promise<CloudSnapshot | null> {
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, COLLECTION, uid));
  if (!snap.exists()) return null;
  return snap.data() as CloudSnapshot;
}

/**
 * Write a user's full progress snapshot to Firestore (overwrites the document).
 * Each write is the complete state, so a missed write self-heals on the next one.
 */
export async function pushProgress(uid: string, snapshot: CloudSnapshot): Promise<void> {
  const db = getFirebaseDb();
  await setDoc(doc(db, COLLECTION, uid), snapshot);
}

/**
 * Append one finished session to the cloud event log as an immutable document
 * (`sessions/{id}`), tagged with the owner's uid. Idempotent — re-uploading the
 * same session id overwrites the identical doc. Offline writes are queued by
 * Firestore and flushed on reconnect. Callers fire-and-forget (best effort);
 * the local event log remains the source of truth on-device.
 */
export async function logSessionToCloud(uid: string, session: SessionLog): Promise<void> {
  const db = getFirebaseDb();
  await setDoc(doc(db, SESSIONS, session.id), {
    ...session,
    userId: uid,
    uploadedAt: serverTimestamp(),
  });
}
