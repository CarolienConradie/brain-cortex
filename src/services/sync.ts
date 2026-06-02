import { doc, getDoc, setDoc } from '@firebase/firestore';
import { getFirebaseDb } from './firebase';
import { ProgressSnapshot } from '../store/progressStore';

const COLLECTION = 'users';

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
