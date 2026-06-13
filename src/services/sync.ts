import { doc, getDoc, setDoc, serverTimestamp } from '@firebase/firestore';
import { getFirebaseDb } from './firebase';
import { ProgressSnapshot } from '../store/progressStore';
// Type-only import: erased at build time, so it doesn't create a runtime
// import cycle with eventLogStore (which imports this module).
import type { SessionLog } from '../store/eventLogStore';

const COLLECTION = 'users';
const SESSIONS = 'sessions';

/**
 * Fetch a user's progress snapshot from Firestore.
 * Returns null if no cloud document exists. Throws on network/permission errors
 * (callers swallow — the app is local-first).
 */
export async function pullProgress(uid: string): Promise<ProgressSnapshot | null> {
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, COLLECTION, uid));
  if (!snap.exists()) return null;
  return snap.data() as ProgressSnapshot;
}

/**
 * Write a user's full progress snapshot to Firestore (overwrites the document).
 * Each write is the complete state, so a missed write self-heals on the next one.
 */
export async function pushProgress(uid: string, snapshot: ProgressSnapshot): Promise<void> {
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
