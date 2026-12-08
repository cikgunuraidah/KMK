import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { DEMO_QUESTIONS } from '../data/demoQuestions.ts';
import type {
  ExitTicketEntry,
  QuestionAnalyticsSummary,
  QuestionItem,
  RoomConfig,
  SpecialAward,
  TeamState,
} from '../types/kmk.ts';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInTeacherWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  await upsertTeacherProfile(result.user);
  return result.user;
}

export async function signOutTeacher(): Promise<void> {
  await signOut(auth);
}

export async function upsertTeacherProfile(user: User): Promise<void> {
  const path = `teachers/${user.uid}`;
  const ref = doc(db, 'teachers', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || 'Guru KMK').slice(0, 120),
        email: (user.email || '').slice(0, 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: (user.displayName || 'Guru KMK').slice(0, 120),
        email: (user.email || '').slice(0, 160),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadTeacherQuestions(uid: string): Promise<QuestionItem[]> {
  const path = 'questions';
  try {
    const q = query(
      collection(db, path),
      where('ownerUid', '==', uid),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerUid: data.ownerUid,
        semester: data.semester,
        topic: data.topic,
        subtopic: data.subtopic || '',
        difficulty: data.difficulty,
        type: data.type,
        prompt: data.prompt,
        excerpt: data.excerpt || '',
        imageUrl: data.imageUrl || '',
        options: Array.isArray(data.options) ? data.options : [],
        correctAnswer: data.correctAnswer || '',
        answerScheme: data.answerScheme || '',
        explanation: data.explanation || '',
        hint: data.hint || '',
        points: Number(data.points) || 100,
        isDemo: Boolean(data.isDemo),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function seedDemoQuestionsForTeacher(uid: string): Promise<number> {
  const path = 'questions';
  try {
    const existingSnap = await getDocs(
      query(collection(db, path), where('ownerUid', '==', uid), limit(1))
    );
    if (!existingSnap.empty) {
      return 0;
    }

    const batch = writeBatch(db);
    for (const q of DEMO_QUESTIONS) {
      const docId = `${uid.slice(0, 10)}_${q.id}`;
      const docRef = doc(db, path, docId);
      const payload: Record<string, unknown> = {
        ownerUid: uid,
        semester: q.semester,
        topic: q.topic.slice(0, 120),
        difficulty: q.difficulty,
        type: q.type,
        prompt: q.prompt.slice(0, 2000),
        correctAnswer: q.correctAnswer.slice(0, 1000),
        points: Math.max(10, Math.min(1000, q.points)),
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (q.subtopic) payload.subtopic = q.subtopic.slice(0, 120);
      if (q.excerpt) payload.excerpt = q.excerpt.slice(0, 4000);
      if (q.imageUrl) payload.imageUrl = q.imageUrl.slice(0, 1000);
      if (q.options && q.options.length > 0) payload.options = q.options.slice(0, 8);
      if (q.answerScheme) payload.answerScheme = q.answerScheme.slice(0, 2000);
      if (q.explanation) payload.explanation = q.explanation.slice(0, 2000);
      if (q.hint) payload.hint = q.hint.slice(0, 500);
      batch.set(docRef, payload);
    }
    await batch.commit();
    return DEMO_QUESTIONS.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveTeacherQuestion(
  uid: string,
  question: Omit<QuestionItem, 'id'> & { id?: string }
): Promise<string> {
  const path = 'questions';
  const id = question.id || `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const ref = doc(db, path, id);

  const payload: Record<string, unknown> = {
    ownerUid: uid,
    semester: question.semester,
    topic: question.topic.trim().slice(0, 120),
    difficulty: question.difficulty,
    type: question.type,
    prompt: question.prompt.trim().slice(0, 2000),
    correctAnswer: question.correctAnswer.trim().slice(0, 1000),
    points: Math.max(10, Math.min(1000, Number(question.points) || 100)),
    isDemo: Boolean(question.isDemo),
    updatedAt: serverTimestamp(),
  };

  if (question.subtopic?.trim()) payload.subtopic = question.subtopic.trim().slice(0, 120);
  if (question.excerpt?.trim()) payload.excerpt = question.excerpt.trim().slice(0, 4000);
  if (question.imageUrl?.trim()) payload.imageUrl = question.imageUrl.trim().slice(0, 1000);
  if (question.options && question.options.length > 0) {
    payload.options = question.options.map((o) => o.trim().slice(0, 400)).filter(Boolean).slice(0, 8);
  }
  if (question.answerScheme?.trim()) payload.answerScheme = question.answerScheme.trim().slice(0, 2000);
  if (question.explanation?.trim()) payload.explanation = question.explanation.trim().slice(0, 2000);
  if (question.hint?.trim()) payload.hint = question.hint.trim().slice(0, 500);

  try {
    if (question.id) {
      const { ownerUid: _o, ...updateFields } = payload;
      await updateDoc(ref, updateFields);
    } else {
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${id}`);
  }
}

export async function deleteTeacherQuestion(questionId: string): Promise<void> {
  const path = `questions/${questionId}`;
  try {
    await deleteDoc(doc(db, 'questions', questionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface StoredMatchRecord {
  id: string;
  teacherUid: string;
  roomCode: string;
  title: string;
  topic: string;
  semester: string;
  mode: string;
  status: 'lobby' | 'active' | 'paused' | 'finished';
  totalQuestions: number;
  participantCount: number;
  teamsSummary: Array<{
    id: string;
    name: string;
    score: number;
    rank: number;
    correctCount: number;
    wrongCount: number;
    bestStreak: number;
    avgResponseSec: number;
  }>;
  questionAnalytics: QuestionAnalyticsSummary[];
  awards: SpecialAward[];
  createdAt?: Timestamp;
}

export async function createMatchRecord(
  uid: string,
  matchId: string,
  roomCode: string,
  config: RoomConfig,
  totalQuestions: number
): Promise<void> {
  const path = `matches/${matchId}`;
  try {
    await setDoc(doc(db, 'matches', matchId), {
      teacherUid: uid,
      roomCode,
      title: config.title.slice(0, 160),
      topic: config.topic.slice(0, 120),
      semester: config.semester,
      mode: config.mode,
      status: 'lobby',
      totalQuestions,
      participantCount: 0,
      teamsSummary: [],
      questionAnalytics: [],
      awards: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncLiveMatchToFirestore(
  matchId: string,
  phase: 'lobby' | 'countdown' | 'question' | 'round_result' | 'paused' | 'finished',
  participantCount: number,
  teams: TeamState[],
  questionAnalytics: QuestionAnalyticsSummary[],
  awards: SpecialAward[]
): Promise<void> {
  if (phase === 'finished') return;
  const path = `matches/${matchId}`;
  const mappedStatus: 'lobby' | 'active' | 'paused' =
    phase === 'lobby' ? 'lobby' : phase === 'paused' ? 'paused' : 'active';

  const teamsSummary = teams.slice(0, 16).map((t) => ({
    id: t.id,
    name: t.name,
    score: t.score,
    rank: t.rank,
    correctCount: t.correctCount,
    wrongCount: t.wrongCount,
    bestStreak: t.bestStreak,
    avgResponseSec: t.answeredCount > 0 ? Number((t.totalResponseMs / t.answeredCount / 1000).toFixed(1)) : 0,
  }));

  try {
    await updateDoc(doc(db, 'matches', matchId), {
      status: mappedStatus,
      participantCount,
      teamsSummary,
      questionAnalytics: questionAnalytics.slice(0, 60),
      awards: awards.slice(0, 12),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function finalizeMatchRecord(
  matchId: string,
  participantCount: number,
  teams: TeamState[],
  questionAnalytics: QuestionAnalyticsSummary[],
  awards: SpecialAward[]
): Promise<void> {
  const path = `matches/${matchId}`;
  try {
    const teamsSummary = teams.slice(0, 16).map((t) => ({
      id: t.id,
      name: t.name,
      score: t.score,
      rank: t.rank,
      correctCount: t.correctCount,
      wrongCount: t.wrongCount,
      bestStreak: t.bestStreak,
      avgResponseSec: t.answeredCount > 0 ? Number((t.totalResponseMs / t.answeredCount / 1000).toFixed(1)) : 0,
    }));

    await updateDoc(doc(db, 'matches', matchId), {
      status: 'finished',
      participantCount,
      teamsSummary,
      questionAnalytics: questionAnalytics.slice(0, 60),
      awards: awards.slice(0, 12),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveExitTicketReflection(
  matchId: string,
  teacherUid: string,
  entry: ExitTicketEntry
): Promise<void> {
  const path = `matches/${matchId}/reflections/${entry.id}`;
  try {
    await setDoc(doc(db, 'matches', matchId, 'reflections', entry.id), {
      matchId,
      teacherUid,
      studentName: entry.studentName.slice(0, 80),
      teamName: entry.teamName.slice(0, 80),
      newKnowledge: entry.newKnowledge.slice(0, 1000),
      unmasteredTopic: entry.unmasteredTopic.slice(0, 1000),
      teamworkFeedback: entry.teamworkFeedback.slice(0, 1000),
      actionPlan: entry.actionPlan.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadTeacherMatches(uid: string): Promise<StoredMatchRecord[]> {
  const path = 'matches';
  try {
    const q = query(
      collection(db, path),
      where('teacherUid', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<StoredMatchRecord, 'id'>),
      }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeTeacherQuestions(
  uid: string,
  onData: (questions: QuestionItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'questions';
  const q = query(collection(db, path), where('ownerUid', '==', uid), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerUid: data.ownerUid,
          semester: data.semester,
          topic: data.topic,
          subtopic: data.subtopic || '',
          difficulty: data.difficulty,
          type: data.type,
          prompt: data.prompt,
          excerpt: data.excerpt || '',
          imageUrl: data.imageUrl || '',
          options: Array.isArray(data.options) ? data.options : [],
          correctAnswer: data.correctAnswer || '',
          answerScheme: data.answerScheme || '',
          explanation: data.explanation || '',
          hint: data.hint || '',
          points: Number(data.points) || 100,
          isDemo: Boolean(data.isDemo),
        } as QuestionItem;
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export function subscribeTeacherMatches(
  uid: string,
  onData: (matches: StoredMatchRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'matches';
  const q = query(collection(db, path), where('teacherUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StoredMatchRecord, 'id'>),
        }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function loadMatchReflections(matchId: string): Promise<ExitTicketEntry[]> {
  const path = `matches/${matchId}/reflections`;
  try {
    const snap = await getDocs(query(collection(db, 'matches', matchId, 'reflections'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        studentId: d.id,
        studentName: data.studentName,
        teamName: data.teamName,
        newKnowledge: data.newKnowledge,
        unmasteredTopic: data.unmasteredTopic,
        teamworkFeedback: data.teamworkFeedback,
        actionPlan: data.actionPlan,
        createdAt: data.createdAt?.toMillis?.() || Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteMatchRecord(matchId: string): Promise<void> {
  const path = `matches/${matchId}`;
  try {
    const refSnap = await getDocs(query(collection(db, 'matches', matchId, 'reflections'), limit(100)));
    const batch = writeBatch(db);
    refSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'matches', matchId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
