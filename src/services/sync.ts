import {
  doc,
  DocumentData,
  getDocFromServer,
  runTransaction,
  serverTimestamp,
  setDoc,
} from '@firebase/firestore';
import { getFirebaseDb } from './firebase';
// Type-only: erased at build time, so there's no runtime import cycle with the
// stores (eventLogStore imports this module).
import type { CloudSnapshot } from '../store/playerData';
import type { SessionLog } from '../utils/sessionLog';

const COLLECTION = 'users';
const SESSIONS = 'sessions';

/** A cloud document as it was read, and which save it came from. */
export interface CloudDocument {
  snapshot: CloudSnapshot;
  revision: string;
}

/**
 * Every save stamps the document with a revision of its own. `updatedAt` can't
 * do that job: it only covers progress, and a reviewed mistake doesn't move it.
 * App versions from before revisions leave none, so theirs is made up from it.
 */
function revisionOf(data: DocumentData): string {
  return data.revision ?? `updated-${data.updatedAt ?? 0}`;
}

/**
 * Fetch a user's progress from Firestore, never from its offline cache.
 * Returns null if no cloud document exists. Throws on network/permission errors
 * (callers swallow, the app is local-first).
 */
export async function pullProgress(uid: string): Promise<CloudDocument | null> {
  const snap = await getDocFromServer(doc(getFirebaseDb(), COLLECTION, uid));
  if (!snap.exists()) return null;
  const { revision: _, ...snapshot } = snap.data();
  return { snapshot: snapshot as CloudSnapshot, revision: revisionOf(snap.data()) };
}

/**
 * Write a user's full progress to Firestore, but only over the revision it was
 * based on (null: no document yet). Returns the new revision, or null when the
 * cloud holds a different one by now and nothing was written.
 *
 * Each write is the complete state, so a missed write self-heals on the next one.
 */
export async function pushProgress(
  uid: string,
  snapshot: CloudSnapshot,
  replaces: string | null,
): Promise<string | null> {
  const db = getFirebaseDb();
  const ref = doc(db, COLLECTION, uid);
  const revision = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return runTransaction(db, async (transaction) => {
    const current = await transaction.get(ref);
    if ((current.exists() ? revisionOf(current.data()) : null) !== replaces) return null;
    transaction.set(ref, { ...snapshot, revision });
    return revision;
  });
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
