import { doc, getDoc, setDoc, serverTimestamp } from '@firebase/firestore';
import { getFirebaseDb } from './firebase';
// Type-only: erased at build time, so there's no runtime import cycle with the
// stores (eventLogStore imports this module).
import type { CloudSnapshot } from '../store/playerData';
import type { SessionLog } from '../utils/sessionLog';

const COLLECTION = 'users';
const SESSIONS = 'sessions';

/**
 * Fetch a user's progress snapshot from Firestore.
 * Returns null if no cloud document exists. Throws on network/permission errors
 * (callers swallow, the app is local-first).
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
 * (`sessions/{id}`), tagged with the owner's uid. Idempotent, re-uploading the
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
