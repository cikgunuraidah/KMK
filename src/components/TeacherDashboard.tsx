import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Check,
  Copy,
  Eye,
  LogOut,
  Pause,
  Play,
  PlusCircle,
  Shuffle,
  Sliders,
  Square,
  Swords,
  Users,
} from 'lucide-react';
import { BATTLE_MODES, TEAM_PRESETS } from '../data/teamPresets.ts';
import type {
  BattleMode,
  ExitTicketEntry,
  PublicRoomState,
  QuestionItem,
  RoomConfig,
  Semester,
} from '../types/kmk.ts';
import {
  createMatchRecord,
  deleteMatchRecord,
  deleteTeacherQuestion,
  finalizeMatchRecord,
  loadMatchReflections,
  saveExitTicketReflection,
  saveTeacherQuestion,
  seedDemoQuestionsForTeacher,
  subscribeTeacherMatches,
  subscribeTeacherQuestions,
  syncLiveMatchToFirestore,
  type StoredMatchRecord,
} from '../lib/firebase.ts';
import { QuestionBankManager } from './QuestionBankManager.tsx';
import { LiveLeaderboard } from './LiveLeaderboard.tsx';
import { VictoryPodium } from './VictoryPodium.tsx';
import { TeacherAnalytics } from './TeacherAnalytics.tsx';
import { TeamCrest } from './TeamCrest.tsx';
import { arenaAudio } from '../lib/soundEngine.ts';

interface TeacherDashboardProps {
  user: User;
  onSignOut: () => void;
  onBackHome: () => void;
}

type TeacherTab = 'arena' | 'bank' | 'analytics';

export function TeacherDashboard({ user, onSignOut, onBackHome }: TeacherDashboardProps) {
  const [tab, setTab] = useState<TeacherTab>('arena');
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(true);
  const [storedMatches, setStoredMatches] = useState<StoredMatchRecord[]>([]);

  // Room builder configuration
  const [title, setTitle] = useState('Kejohanan KMK STPM Pusingan 1');
  const [topic, setTopic] = useState('Puisi & Prosa KMK');
  const [semester, setSemester] = useState<Semester>('1');
  const [mode, setMode] = useState<BattleMode>('lightning');
  const [teamCount, setTeamCount] = useState(4);
  const [maxMembersPerTeam, setMaxMembersPerTeam] = useState(5);
  const [groupingMode, setGroupingMode] = useState<'student_choice' | 'random' | 'manual'>('student_choice');
  const [questionCount, setQuestionCount] = useState(8);
  const [questionTimeSec, setQuestionTimeSec] = useState(45);
  const [customTeamNames, setCustomTeamNames] = useState<string[]>(
    TEAM_PRESETS.slice(0, 6).map((t) => t.name)
  );
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);

  // Editable scoring & gamification
  const [scoring, setScoring] = useState({
    baseCorrect: 100,
    speedBonusMax: 20,
    kbatPoints: 200,
    justifyBonusMax: 100,
    streak3Bonus: 50,
    streak5Bonus: 100,
    finalShowdownMultiplier: 2,
  });
  const [gamification, setGamification] = useState({
    enabled: true,
    livesEnabled: true,
    powerUpShopEnabled: true,
    streakBonusEnabled: true,
    comebackModeEnabled: true,
    mysteryRewardEnabled: true,
  });

  // Active live room state
  const [roomState, setRoomState] = useState<PublicRoomState | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);
  const [bonusTeamId, setBonusTeamId] = useState('');
  const [bonusPoints, setBonusPoints] = useState(50);
  const [bonusReason, setBonusReason] = useState('Hujah & Kerjasama Cemerlang');
  const [gradePointsMap, setGradePointsMap] = useState<Record<string, number>>({});
  const [gradeFeedbackMap, setGradeFeedbackMap] = useState<Record<string, string>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const savedMatchFinishedRef = useRef<Set<string>>(new Set());
  const savedReflectionsRef = useRef<Set<string>>(new Set());
  const seededOnceRef = useRef(false);
  const liveSyncTimerRef = useRef<number | null>(null);

  // Real-time Firebase Firestore subscriptions for Questions & Matches
  useEffect(() => {
    setLoadingQuestions(true);
    let initialLoadDone = false;

    const unsubQuestions = subscribeTeacherQuestions(
      user.uid,
      (qList) => {
        if (!initialLoadDone) {
          initialLoadDone = true;
          if (qList.length === 0 && !seededOnceRef.current) {
            seededOnceRef.current = true;
            void seedDemoQuestionsForTeacher(user.uid);
          }
          setLoadingQuestions(false);
        }
        if (qList.length > 0) {
          setSelectedQuestionIds((prev) =>
            prev.length > 0 ? prev : qList.slice(0, 8).map((q) => q.id)
          );
        }
        setQuestions(qList);
      },
      (err) => {
        setRoomError(err.message);
        setLoadingQuestions(false);
      }
    );

    const unsubMatches = subscribeTeacherMatches(
      user.uid,
      (mList) => {
        setStoredMatches(mList);
      },
      (err) => {
        setRoomError(err.message);
      }
    );

    // Recover active live room if teacher refreshed browser
    const savedRoomCode = localStorage.getItem('kmk_teacher_active_room');
    if (savedRoomCode) {
      void fetch(`/api/rooms/${encodeURIComponent(savedRoomCode)}/check`)
        .then((res) => (res.ok ? connectWebSocket(savedRoomCode) : localStorage.removeItem('kmk_teacher_active_room')))
        .catch(() => localStorage.removeItem('kmk_teacher_active_room'));
    }

    return () => {
      unsubQuestions();
      unsubMatches();
      if (liveSyncTimerRef.current) window.clearTimeout(liveSyncTimerRef.current);
    };
  }, [user.uid]);

  // Synchronized countdown display
  useEffect(() => {
    if (!roomState || roomState.phase !== 'question' || !roomState.questionEndsAt) {
      setRemainingSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((roomState.questionEndsAt! - Date.now()) / 1000));
      setRemainingSec(rem);
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [roomState?.phase, roomState?.questionEndsAt]);

  // Auto-persist live state, finished match, and student exit tickets to Firebase Firestore
  useEffect(() => {
    if (!roomState) return;
    if (roomState.phase === 'finished') {
      if (!savedMatchFinishedRef.current.has(roomState.roomId)) {
        savedMatchFinishedRef.current.add(roomState.roomId);
        localStorage.removeItem('kmk_teacher_active_room');
        void finalizeMatchRecord(
          roomState.roomId,
          roomState.participants.length,
          roomState.teams,
          roomState.questionAnalytics,
          roomState.awards
        );
      }
    } else {
      if (liveSyncTimerRef.current) window.clearTimeout(liveSyncTimerRef.current);
      liveSyncTimerRef.current = window.setTimeout(() => {
        void syncLiveMatchToFirestore(
          roomState.roomId,
          roomState.phase,
          roomState.participants.length,
          roomState.teams,
          roomState.questionAnalytics,
          roomState.awards
        );
      }, 1200);
    }

    for (const refItem of roomState.reflections) {
      const key = `${roomState.roomId}:${refItem.id}`;
      if (!savedReflectionsRef.current.has(key)) {
        savedReflectionsRef.current.add(key);
        void saveExitTicketReflection(roomState.roomId, user.uid, refItem);
      }
    }
  }, [roomState, user.uid]);

  // Cleanup WS on unmount
  useEffect(() => {
    return () => {
      wsRef.current?.close();
    };
  }, []);

  const connectWebSocket = async (roomCode: string) => {
    wsRef.current?.close();
    const idToken = await user.getIdToken();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'TEACHER_CONNECT', roomCode, idToken }));
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'CONNECTED' || msg.type === 'ROOM_STATE') {
          setRoomState(msg.state);
          if (msg.event?.type === 'ROUND_STARTED') arenaAudio.playBattleStart();
          if (msg.event?.type === 'COUNTDOWN_TICK') arenaAudio.playCountdownTick();
        } else if (msg.type === 'ERROR') {
          setRoomError(msg.error);
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = () => {
      // Auto reconnect if room still open
      window.setTimeout(() => {
        if (wsRef.current === ws && roomState && roomState.phase !== 'finished') {
          void connectWebSocket(roomCode);
        }
      }, 2000);
    };
  };

  const sendWs = (payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const availableQuestionsForFilter = useMemo(() => {
    const matching = questions.filter((q) => q.semester === semester);
    return matching.length > 0 ? matching : questions;
  }, [questions, semester]);

  const handleAutoSelectQuestions = (count: number) => {
    setQuestionCount(count);
    const pool = availableQuestionsForFilter.length >= count ? availableQuestionsForFilter : questions;
    setSelectedQuestionIds(pool.slice(0, count).map((q) => q.id));
  };

  const handleCreateRoom = async () => {
    setRoomError(null);
    const chosenQuestions = questions.filter((q) => selectedQuestionIds.includes(q.id));
    if (chosenQuestions.length === 0) {
      setRoomError('Sila pilih sekurang-kurangnya 1 soalan daripada Bank Soalan.');
      return;
    }
    setCreatingRoom(true);
    try {
      const idToken = await user.getIdToken();
      const config: RoomConfig = {
        title: title.trim() || 'Arena KMK STPM',
        topic: topic.trim() || 'Kesusasteraan Melayu Komunikatif',
        semester,
        mode,
        teamCount,
        maxMembersPerTeam,
        groupingMode,
        questionTimeSec,
        scoring,
        gamification,
      };

      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          config,
          questions: chosenQuestions,
          customTeamNames,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setRoomError(data.error || 'Gagal mencipta bilik pertandingan.');
        return;
      }

      await createMatchRecord(user.uid, data.roomId, data.code, config, chosenQuestions.length);
      localStorage.setItem('kmk_teacher_active_room', data.code);
      setRoomState(data.state);
      await connectWebSocket(data.code);
      arenaAudio.playJoin();
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'Ralat rangkaian.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const joinUrl = roomState
    ? `${window.location.origin}/?code=${roomState.code}`
    : '';

  const handleCopyCode = () => {
    if (!roomState) return;
    void navigator.clipboard.writeText(roomState.code);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCloseLiveRoom = async () => {
    if (!roomState) return;
    localStorage.removeItem('kmk_teacher_active_room');
    const idToken = await user.getIdToken();
    await fetch(`/api/rooms/${roomState.code}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    wsRef.current?.close();
    setRoomState(null);
  };

  return (
    <div className="min-h-screen bg-[#060B18] text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-800/90 bg-[#080F22]/90 backdrop-blur-md sticky top-0 z-30 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackHome}
            className="font-display text-base md:text-lg font-bold text-white tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
          >
            KMK BATTLE ARENA
          </button>

          <nav className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-800">
            <button
              type="button"
              onClick={() => setTab('arena')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'arena' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              Arena Guru
            </button>
            <button
              type="button"
              onClick={() => setTab('bank')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'bank' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Bank Soalan ({questions.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('analytics')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'analytics' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Analitik
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-slate-300 truncate max-w-[160px]">
              {user.displayName || user.email}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Log Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {tab === 'bank' && (
          <QuestionBankManager
            questions={questions}
            loading={loadingQuestions}
            onSaveQuestion={async (q) => {
              await saveTeacherQuestion(user.uid, q);
            }}
            onDeleteQuestion={async (id) => {
              await deleteTeacherQuestion(id);
              setSelectedQuestionIds((prev) => prev.filter((qid) => qid !== id));
            }}
            onSeedDemo={async () => {
              await seedDemoQuestionsForTeacher(user.uid);
            }}
          />
        )}

        {tab === 'analytics' && (
          <TeacherAnalytics
            storedMatches={storedMatches}
            liveParticipants={roomState?.participants}
            liveTeams={roomState?.teams}
            liveQuestionAnalytics={roomState?.questionAnalytics}
            liveReflections={roomState?.reflections}
            onLoadReflections={loadMatchReflections}
            onDeleteMatch={async (matchId) => {
              await deleteMatchRecord(matchId);
              setStoredMatches((prev) => prev.filter((m) => m.id !== matchId));
            }}
          />
        )}

        {tab === 'arena' && !roomState && (
          <div className="grid lg:grid-cols-12 gap-6">
            {/* Room Configuration Form */}
            <div className="lg:col-span-7 space-y-5">
              <div className="arena-glass rounded-2xl p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      Cipta Bilik Pertandingan Baharu
                    </h2>
                    <p className="text-xs text-slate-400">
                      Tetapkan topik KMK STPM, mod permainan, pasukan dan peraturan pemarkahan.
                    </p>
                  </div>
                </div>

                {roomError && (
                  <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-xs text-rose-200">
                    {roomError}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Tajuk Pertandingan</label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Topik Fokus</label>
                    <input
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Semester STPM</label>
                    <select
                      value={semester}
                      onChange={(e) => setSemester(e.target.value as Semester)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white"
                    >
                      <option value="1">Semester 1</option>
                      <option value="2">Semester 2</option>
                      <option value="3">Semester 3</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Mod Pertandingan</label>
                    <select
                      value={mode}
                      onChange={(e) => setMode(e.target.value as BattleMode)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white"
                    >
                      {BATTLE_MODES.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.subtitle})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Tempoh Jawab (Saat)</label>
                    <select
                      value={questionTimeSec}
                      onChange={(e) => setQuestionTimeSec(Number(e.target.value))}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white font-mono-tabular"
                    >
                      {[20, 30, 45, 60, 90, 120].map((s) => (
                        <option key={s} value={s}>
                          {s} saat
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Bilangan Kumpulan</label>
                    <input
                      type="number"
                      min={2}
                      max={12}
                      value={teamCount}
                      onChange={(e) => {
                        const cnt = Math.max(2, Math.min(12, Number(e.target.value) || 2));
                        setTeamCount(cnt);
                        setCustomTeamNames(
                          Array.from({ length: cnt }, (_, i) => customTeamNames[i] || TEAM_PRESETS[i % TEAM_PRESETS.length].name)
                        );
                      }}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Maks. Ahli / Kumpulan</label>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={maxMembersPerTeam}
                      onChange={(e) => setMaxMembersPerTeam(Math.max(1, Math.min(15, Number(e.target.value) || 4)))}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Pembentukan Kumpulan</label>
                    <select
                      value={groupingMode}
                      onChange={(e) => setGroupingMode(e.target.value as 'student_choice' | 'random' | 'manual')}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white"
                    >
                      <option value="student_choice">Pelajar Pilih Kumpulan</option>
                      <option value="random">Agihan Rawak Automatik</option>
                      <option value="manual">Susunan Manual Guru</option>
                    </select>
                  </div>
                </div>

                {/* Custom Team Names */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-300">
                    Nama Kumpulan Bertema Sastera (Boleh Disunting)
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {Array.from({ length: teamCount }).map((_, idx) => (
                      <input
                        key={idx}
                        type="text"
                        value={customTeamNames[idx] ?? TEAM_PRESETS[idx % TEAM_PRESETS.length].name}
                        onChange={(e) => {
                          const next = [...customTeamNames];
                          next[idx] = e.target.value;
                          setCustomTeamNames(next);
                        }}
                        placeholder={`Kumpulan ${idx + 1}`}
                        className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100"
                      />
                    ))}
                  </div>
                </div>

                {/* Scoring & Gamification */}
                <div className="pt-3 border-t border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-sky-400" />
                      Pemarkahan &amp; Gamifikasi
                    </span>
                    <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={gamification.enabled}
                        onChange={(e) => setGamification({ ...gamification, enabled: e.target.checked })}
                        className="accent-amber-400"
                      />
                      Aktifkan Gamifikasi
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div>
                      <label className="block text-slate-400 mb-1">Betul Asas</label>
                      <input
                        type="number"
                        value={scoring.baseCorrect}
                        onChange={(e) => setScoring({ ...scoring, baseCorrect: Number(e.target.value) || 100 })}
                        className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 font-mono-tabular text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Bonus Pantas</label>
                      <input
                        type="number"
                        value={scoring.speedBonusMax}
                        onChange={(e) => setScoring({ ...scoring, speedBonusMax: Number(e.target.value) || 20 })}
                        className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 font-mono-tabular text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Soalan KBAT</label>
                      <input
                        type="number"
                        value={scoring.kbatPoints}
                        onChange={(e) => setScoring({ ...scoring, kbatPoints: Number(e.target.value) || 200 })}
                        className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 font-mono-tabular text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Justifikasi Maks.</label>
                      <input
                        type="number"
                        value={scoring.justifyBonusMax}
                        onChange={(e) => setScoring({ ...scoring, justifyBonusMax: Number(e.target.value) || 100 })}
                        className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 font-mono-tabular text-white"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCreateRoom()}
                  disabled={creatingRoom || loadingQuestions}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <PlusCircle className="w-5 h-5" />
                  {creatingRoom ? 'Menjana Bilik Arena...' : `Buka Bilik Pertandingan (${selectedQuestionIds.length} Soalan)`}
                </button>
              </div>
            </div>

            {/* Question Selection Deck */}
            <div className="lg:col-span-5 arena-glass rounded-2xl p-6 flex flex-col space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    Pilih Soalan ({selectedQuestionIds.length})
                  </h3>
                  <p className="text-xs text-slate-400">Tapisan pantas mengikut bilangan soalan</p>
                </div>
                <select
                  value={questionCount}
                  onChange={(e) => handleAutoSelectQuestions(Number(e.target.value))}
                  className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white font-mono-tabular"
                >
                  {[5, 8, 10, 15, 20, 24].map((n) => (
                    <option key={n} value={n}>
                      Pilih {n} soalan
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex-1 max-h-[540px] overflow-y-auto space-y-2 pr-1">
                {questions.map((q) => {
                  const checked = selectedQuestionIds.includes(q.id);
                  return (
                    <label
                      key={q.id}
                      className={`block rounded-xl border p-3 text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'border-sky-400/60 bg-sky-500/10'
                          : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setSelectedQuestionIds((prev) =>
                              checked ? prev.filter((id) => id !== q.id) : [...prev, q.id]
                            );
                          }}
                          className="mt-0.5 accent-sky-400"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] text-slate-400">
                            Sem {q.semester} · {q.topic} · {q.points}m
                          </div>
                          <div className="text-slate-100 font-medium mt-0.5 line-clamp-2">
                            {q.prompt}
                          </div>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {storedMatches.length > 0 && (
              <div className="lg:col-span-12 arena-glass rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">
                      Rekod Pertandingan Tersimpan (Firebase Firestore)
                    </h3>
                    <p className="text-xs text-slate-400">
                      Semua sesi pertandingan, markah kumpulan dan refleksi disimpan dalam pangkalan data awan Firebase.
                    </p>
                  </div>
                  <span className="text-xs font-mono-tabular text-sky-300">{storedMatches.length} rekod</span>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {storedMatches.slice(0, 6).map((m) => (
                    <div key={m.id} className="rounded-xl bg-slate-950/75 border border-slate-800 p-3.5 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white truncate">{m.title}</span>
                        <span className="font-mono-tabular text-amber-300 shrink-0">{m.roomCode}</span>
                      </div>
                      <div className="text-slate-400">
                        Sem {m.semester} · {m.topic} · {m.participantCount} peserta · {m.status}
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => setTab('analytics')}
                          className="text-sky-300 hover:text-sky-200 font-medium cursor-pointer"
                        >
                          Lihat Analitik
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteMatchRecord(m.id)}
                          className="text-rose-300 hover:text-rose-200 cursor-pointer"
                        >
                          Padam
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Live Room Control Console */}
        {tab === 'arena' && roomState && (
          <div className="space-y-6">
            {/* Room Header Bar with Code, QR & Master Controls */}
            <div className="arena-glass-gold rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex flex-wrap items-center gap-5">
                <div className="bg-white p-2 rounded-xl shrink-0">
                  <QRCodeSVG value={joinUrl} size={76} />
                </div>
                <div className="space-y-1">
                  <div className="text-xs text-amber-300 font-semibold">
                    {roomState.config.title} · Semester {roomState.config.semester}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-display text-3xl font-extrabold tracking-widest text-white font-mono-tabular">
                      {roomState.code}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCode ? 'Disalin' : 'Salin Kod'}
                    </button>
                  </div>
                  <div className="text-xs text-slate-400">
                    Peserta dalam talian:{' '}
                    <strong className="text-white font-mono-tabular">
                      {roomState.participants.filter((p) => p.online).length}/{roomState.participants.length}
                    </strong>
                    {' · '}
                    Soalan:{' '}
                    <strong className="text-sky-300 font-mono-tabular">
                      {Math.max(0, roomState.currentQuestionIndex + 1)}/{roomState.totalQuestions}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Master Flow Controls */}
              <div className="flex flex-wrap items-center gap-2.5">
                {roomState.phase === 'lobby' && (
                  <>
                    <button
                      type="button"
                      onClick={() => sendWs({ type: 'RANDOMIZE_TEAMS' })}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                    >
                      <Shuffle className="w-4 h-4 text-purple-400" />
                      Susun Rawak
                    </button>
                    <button
                      type="button"
                      onClick={() => sendWs({ type: 'START_MATCH' })}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      <Play className="w-4 h-4" />
                      Mulakan Pertandingan
                    </button>
                  </>
                )}

                {roomState.phase === 'question' && (
                  <>
                    <button
                      type="button"
                      onClick={() => sendWs({ type: 'PAUSE_MATCH' })}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-semibold cursor-pointer"
                    >
                      <Pause className="w-4 h-4" />
                      Jeda
                    </button>
                    <button
                      type="button"
                      onClick={() => sendWs({ type: 'REVEAL_ANSWER' })}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      Dedah Jawapan
                    </button>
                  </>
                )}

                {roomState.phase === 'paused' && (
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'RESUME_MATCH' })}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    Sambung Semula
                  </button>
                )}

                {roomState.phase === 'round_result' && (
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'NEXT_QUESTION' })}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                    {roomState.currentQuestionIndex + 1 >= roomState.totalQuestions
                      ? 'Papar Podium Juara'
                      : 'Soalan Seterusnya'}
                  </button>
                )}

                {roomState.phase !== 'finished' && (
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'END_MATCH' })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 text-xs font-semibold cursor-pointer"
                  >
                    <Square className="w-4 h-4" />
                    Tamatkan
                  </button>
                )}

                {roomState.phase === 'finished' && (
                  <button
                    type="button"
                    onClick={() => void handleCloseLiveRoom()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-white cursor-pointer"
                  >
                    Cipta Pertandingan Baharu
                  </button>
                )}
              </div>
            </div>

            {/* Finished State: Victory Podium */}
            {roomState.phase === 'finished' ? (
              <VictoryPodium
                teams={roomState.teams}
                participants={roomState.participants}
                awards={roomState.awards}
                title={roomState.config.title}
                isTeacher
                onAssignSpecialAward={(key, awardTitle, subtitle, targetTeamId) => {
                  sendWs({
                    type: 'ASSIGN_SPECIAL_AWARD',
                    key,
                    title: awardTitle,
                    subtitle,
                    teamId: targetTeamId,
                    metric: 'Penilaian Pedagogi Guru',
                  });
                }}
              />
            ) : (
              <div className="grid lg:grid-cols-12 gap-6">
                {/* Left Column: Stage / Lobby / Grading */}
                <div className="lg:col-span-7 space-y-5">
                  {roomState.phase === 'lobby' && (
                    <div className="arena-glass rounded-2xl p-5 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                          <Users className="w-4 h-4 text-sky-400" />
                          Ruang Menunggu Langsung &amp; Susunan Kumpulan
                        </h3>
                        <span className="text-xs text-slate-400">
                          {roomState.participants.filter((p) => p.ready).length} bersedia
                        </span>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3.5">
                        {roomState.teams.map((team) => {
                          const members = roomState.participants.filter((p) => p.teamId === team.id);
                          return (
                            <div key={team.id} className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2.5">
                              <div className="flex items-center gap-2.5">
                                <TeamCrest
                                  name={team.name}
                                  primaryColor={team.primaryColor}
                                  secondaryColor={team.secondaryColor}
                                  avatarImage={team.avatarImage}
                                  crestGlyph={team.crestGlyph}
                                  size="sm"
                                />
                                <input
                                  type="text"
                                  defaultValue={team.name}
                                  onBlur={(e) => sendWs({ type: 'RENAME_TEAM', teamId: team.id, name: e.target.value })}
                                  className="flex-1 bg-transparent border-b border-transparent focus:border-sky-400 text-sm font-semibold text-white outline-none"
                                />
                                <span className="text-xs font-mono-tabular text-slate-400">
                                  {members.length}/{roomState.config.maxMembersPerTeam}
                                </span>
                              </div>

                              <div className="space-y-1.5">
                                {members.length === 0 ? (
                                  <div className="text-xs text-slate-500">Menunggu peserta...</div>
                                ) : (
                                  members.map((m) => (
                                    <div key={m.id} className="flex items-center justify-between gap-2 text-xs bg-slate-900/70 rounded-lg px-2.5 py-1.5">
                                      <span className={m.online ? 'text-slate-100' : 'text-slate-500'}>
                                        {m.name} {m.id === team.captainId ? '(Kapten)' : ''} ·{' '}
                                        <span className={m.ready ? 'text-emerald-400' : 'text-slate-400'}>
                                          {m.ready ? 'Sedia' : 'Menunggu'}
                                        </span>
                                      </span>
                                      <select
                                        value={team.id}
                                        onChange={(e) =>
                                          sendWs({ type: 'MOVE_STUDENT_TEAM', studentId: m.id, targetTeamId: e.target.value })
                                        }
                                        className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-300"
                                      >
                                        {roomState.teams.map((opt) => (
                                          <option key={opt.id} value={opt.id}>
                                            Pindah: {opt.name}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {roomState.phase === 'countdown' && (
                    <div className="arena-glass-gold rounded-2xl p-12 text-center space-y-3">
                      <div className="text-xs font-semibold text-amber-300 tracking-wider">ARENA AKAN BERMULA</div>
                      <div className="font-display text-7xl font-extrabold text-white font-mono-tabular">
                        {roomState.countdownRemaining}
                      </div>
                    </div>
                  )}

                  {(roomState.phase === 'question' || roomState.phase === 'paused' || roomState.phase === 'round_result') &&
                    roomState.currentQuestion && (
                      <div className="arena-glass rounded-2xl p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2 text-xs text-slate-300">
                            <span className="text-sky-300 font-semibold">{roomState.currentQuestion.topic}</span>
                            <span>·</span>
                            <span>{roomState.currentQuestion.points} mata</span>
                            <span>·</span>
                            <span>
                              Dijawab:{' '}
                              <strong className="text-emerald-300 font-mono-tabular">
                                {roomState.submittedTeamIds.length}/{roomState.teams.length}
                              </strong>
                            </span>
                          </div>
                          <div className="font-display text-2xl font-bold font-mono-tabular text-amber-300">
                            {roomState.phase === 'paused' ? 'DIJEDA' : `${remainingSec}s`}
                          </div>
                        </div>

                        {/* Mode switcher during match */}
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-slate-400">Mod Semasa:</span>
                          <select
                            value={roomState.config.mode}
                            onChange={(e) => sendWs({ type: 'SET_MODE', mode: e.target.value })}
                            className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs text-sky-300"
                          >
                            {BATTLE_MODES.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                          <label className="ml-auto inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={roomState.config.gamification.enabled}
                              onChange={(e) => sendWs({ type: 'TOGGLE_GAMIFICATION', enabled: e.target.checked })}
                              className="accent-amber-400"
                            />
                            Gamifikasi
                          </label>
                        </div>

                        <h3 className="text-lg font-semibold text-white leading-snug">
                          {roomState.currentQuestion.prompt}
                        </h3>

                        {roomState.currentQuestion.excerpt && (
                          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 text-sm text-slate-200 italic whitespace-pre-line">
                            {roomState.currentQuestion.excerpt}
                          </div>
                        )}

                        {roomState.revealedResult && (
                          <div className="space-y-4 pt-3 border-t border-slate-800">
                            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/40 p-4 text-xs space-y-1">
                              <div className="font-semibold text-emerald-300">
                                Skema Jawapan Rasmi: {roomState.revealedResult.correctAnswer}
                              </div>
                              <div className="text-slate-200">{roomState.revealedResult.answerScheme}</div>
                              {roomState.revealedResult.explanation && (
                                <div className="text-slate-300 pt-1">{roomState.revealedResult.explanation}</div>
                              )}
                            </div>

                            {/* Submissions & Teacher Subjective / Justification Grading */}
                            <div className="space-y-2.5">
                              <div className="text-xs font-semibold text-slate-300">
                                Penilaian Jawapan Kumpulan ({roomState.revealedResult.submissions.length})
                              </div>
                              {roomState.revealedResult.submissions.map((sub) => {
                                const team = roomState.teams.find((t) => t.id === sub.teamId);
                                const jBonus = gradePointsMap[sub.teamId] ?? sub.justificationBonus ?? 0;
                                const feedback = gradeFeedbackMap[sub.teamId] ?? sub.teacherFeedback ?? '';
                                return (
                                  <div
                                    key={sub.teamId}
                                    className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 text-xs space-y-2"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-semibold text-white">
                                        {team?.name} · <span className="text-slate-400">{sub.studentName}</span>
                                      </span>
                                      <span className="font-mono-tabular text-amber-300">
                                        +{sub.pointsAwarded + sub.justificationBonus} mata · {(sub.elapsedMs / 1000).toFixed(1)}s
                                      </span>
                                    </div>
                                    <div className="text-slate-200 bg-slate-900 rounded-lg p-2.5">
                                      {sub.answer}
                                    </div>
                                    {sub.justification && (
                                      <div className="text-sky-200 bg-sky-500/10 rounded-lg p-2.5">
                                        <strong>Justifikasi:</strong> {sub.justification}
                                      </div>
                                    )}
                                    <div className="flex flex-wrap items-center gap-2 pt-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          sendWs({
                                            type: 'GRADE_SUBMISSION',
                                            questionId: roomState.revealedResult!.questionId,
                                            teamId: sub.teamId,
                                            isCorrect: true,
                                            justificationBonus: jBonus,
                                            teacherFeedback: feedback,
                                          })
                                        }
                                        className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                                          sub.isCorrect === true
                                            ? 'bg-emerald-500 text-slate-950'
                                            : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                                        }`}
                                      >
                                        Sah Betul
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          sendWs({
                                            type: 'GRADE_SUBMISSION',
                                            questionId: roomState.revealedResult!.questionId,
                                            teamId: sub.teamId,
                                            isCorrect: false,
                                            justificationBonus: 0,
                                            teacherFeedback: feedback,
                                          })
                                        }
                                        className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                                          sub.isCorrect === false
                                            ? 'bg-rose-500 text-white'
                                            : 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30'
                                        }`}
                                      >
                                        Kurang Tepat
                                      </button>
                                      <input
                                        type="number"
                                        min={0}
                                        max={roomState.config.scoring.justifyBonusMax}
                                        value={jBonus}
                                        onChange={(e) =>
                                          setGradePointsMap({ ...gradePointsMap, [sub.teamId]: Number(e.target.value) || 0 })
                                        }
                                        placeholder="Bonus Justifikasi"
                                        className="w-24 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-white font-mono-tabular"
                                      />
                                      <input
                                        type="text"
                                        value={feedback}
                                        onChange={(e) =>
                                          setGradeFeedbackMap({ ...gradeFeedbackMap, [sub.teamId]: e.target.value })
                                        }
                                        placeholder="Ulasan ringkas guru..."
                                        className="flex-1 min-w-[140px] rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 text-white"
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                  {/* Manual Bonus Points Control */}
                  <div className="arena-glass rounded-2xl p-5 space-y-3">
                    <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                      <Award className="w-4 h-4" />
                      Beri Markah Tambahan Manual
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <select
                        value={bonusTeamId || roomState.teams[0]?.id || ''}
                        onChange={(e) => setBonusTeamId(e.target.value)}
                        className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                      >
                        {roomState.teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.score}m)
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        value={bonusPoints}
                        onChange={(e) => setBonusPoints(Number(e.target.value) || 0)}
                        className="w-24 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white font-mono-tabular"
                      />
                      <input
                        type="text"
                        value={bonusReason}
                        onChange={(e) => setBonusReason(e.target.value)}
                        placeholder="Sebab markah bonus..."
                        className="flex-1 min-w-[160px] rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          sendWs({
                            type: 'AWARD_BONUS_POINTS',
                            teamId: bonusTeamId || roomState.teams[0]?.id,
                            delta: bonusPoints,
                            reason: bonusReason,
                          })
                        }
                        className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
                      >
                        Anugerah
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right Column: Live Leaderboard */}
                <div className="lg:col-span-5 arena-glass rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-white">
                      Papan Kedudukan Langsung
                    </h3>
                    <span className="text-xs text-slate-400">Masa nyata</span>
                  </div>
                  <LiveLeaderboard
                    teams={roomState.teams}
                    submittedTeamIds={roomState.submittedTeamIds}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
