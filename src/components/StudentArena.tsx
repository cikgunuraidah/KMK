import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Gift,
  Heart,
  Lightbulb,
  MessageSquare,
  Send,
  Shield,
  ShoppingBag,
  Sparkles,
  Swords,
  Users,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { BATTLE_MODES, POWER_UP_CATALOG, TEAM_PRESETS } from '../data/teamPresets.ts';
import type { PowerUpId, PublicRoomState } from '../types/kmk.ts';
import { LiveLeaderboard } from './LiveLeaderboard.tsx';
import { VictoryPodium } from './VictoryPodium.tsx';
import { TeamCrest } from './TeamCrest.tsx';
import { arenaAudio } from '../lib/soundEngine.ts';

interface StudentArenaProps {
  initialCode?: string;
  onBackHome: () => void;
}

interface RoomPreview {
  code: string;
  title: string;
  topic: string;
  semester: string;
  mode: string;
  teacherName: string;
  groupingMode: 'manual' | 'random' | 'student_choice';
  maxMembersPerTeam: number;
  teams: Array<{
    id: string;
    name: string;
    motto: string;
    primaryColor: string;
    secondaryColor: string;
    avatarImage?: string;
    crestGlyph: string;
    memberCount: number;
  }>;
}

const SESSION_STORAGE_KEY = 'kmk_battle_arena_session_v1';

export function StudentArena({ initialCode = '', onBackHome }: StudentArenaProps) {
  const [joinCode, setJoinCode] = useState(initialCode.toUpperCase());
  const [roomPreview, setRoomPreview] = useState<RoomPreview | null>(null);
  const [studentName, setStudentName] = useState('');
  const [avatarId, setAvatarId] = useState(TEAM_PRESETS[0].id);
  const [preferredTeamId, setPreferredTeamId] = useState('');
  const [checkingCode, setCheckingCode] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [roomState, setRoomState] = useState<PublicRoomState | null>(null);
  const [studentId, setStudentId] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);

  const [answerDraft, setAnswerDraft] = useState('');
  const [chronologyOrder, setChronologyOrder] = useState<string[]>([]);
  const [justificationDraft, setJustificationDraft] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [remainingSec, setRemainingSec] = useState(0);
  const [shopOpen, setShopOpen] = useState(false);

  // Exit ticket state
  const [newKnowledge, setNewKnowledge] = useState('');
  const [unmasteredTopic, setUnmasteredTopic] = useState('');
  const [teamworkFeedback, setTeamworkFeedback] = useState('');
  const [actionPlan, setActionPlan] = useState('');
  const [reflectionSent, setReflectionSent] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const sessionTokenRef = useRef<string | null>(null);
  const lastQuestionIdRef = useRef<string | null>(null);

  // Attempt automatic session recovery if stored in localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.roomCode && parsed.sessionToken) {
          if (!initialCode || initialCode.toUpperCase() === parsed.roomCode) {
            setJoinCode(parsed.roomCode);
            setStudentName(parsed.name || '');
            setAvatarId(parsed.avatarId || TEAM_PRESETS[0].id);
            sessionTokenRef.current = parsed.sessionToken;
            connectWs(parsed.roomCode, parsed.name || '', parsed.avatarId || TEAM_PRESETS[0].id, '', parsed.sessionToken);
            return;
          }
        }
      }
    } catch {
      // ignore storage errors
    }

    if (initialCode) {
      void lookupCode(initialCode);
    }

    return () => {
      wsRef.current?.close();
    };
  }, []);

  // Reset answer draft when question changes
  useEffect(() => {
    const q = roomState?.currentQuestion;
    if (!q) return;
    if (lastQuestionIdRef.current !== q.id) {
      lastQuestionIdRef.current = q.id;
      setAnswerDraft('');
      setJustificationDraft('');
      if (q.type === 'chronology' && q.options) {
        // Shuffle initial order gently so student arranges it
        const shuffled = [...q.options].reverse();
        setChronologyOrder(shuffled);
        setAnswerDraft(shuffled.join(' > '));
      } else {
        setChronologyOrder([]);
      }
    }
  }, [roomState?.currentQuestion?.id]);

  // Synchronized timer countdown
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

  const lookupCode = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return;
    setCheckingCode(true);
    setJoinError(null);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/check`);
      const data = await res.json();
      if (!res.ok) {
        setJoinError(data.error || 'Kod pertandingan tidak ditemui.');
        setRoomPreview(null);
        return;
      }
      setRoomPreview(data);
      if (data.teams?.[0]?.id) {
        setPreferredTeamId(data.teams[0].id);
      }
    } catch {
      setJoinError('Gagal menyemak kod bilik. Semak sambungan Internet.');
    } finally {
      setCheckingCode(false);
    }
  };

  const connectWs = (
    code: string,
    name: string,
    selectedAvatar: string,
    teamChoice: string,
    existingToken?: string | null
  ) => {
    wsRef.current?.close();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
      setReconnecting(false);
      ws.send(
        JSON.stringify({
          type: 'STUDENT_JOIN',
          roomCode: code,
          name,
          avatarId: selectedAvatar,
          preferredTeamId: teamChoice,
          sessionToken: existingToken || undefined,
        })
      );
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'CONNECTED') {
          setStudentId(msg.studentId);
          sessionTokenRef.current = msg.sessionToken;
          setRoomState(msg.state);
          localStorage.setItem(
            SESSION_STORAGE_KEY,
            JSON.stringify({
              roomCode: code,
              sessionToken: msg.sessionToken,
              studentId: msg.studentId,
              name,
              avatarId: selectedAvatar,
            })
          );
          arenaAudio.playJoin();
        } else if (msg.type === 'ROOM_STATE') {
          setRoomState(msg.state);
          if (msg.event?.type === 'ROUND_STARTED') arenaAudio.playBattleStart();
          if (msg.event?.type === 'COUNTDOWN_TICK') arenaAudio.playCountdownTick();
          if (msg.event?.type === 'ANSWER_REVEALED') {
            const state: PublicRoomState = msg.state;
            const myStu = state.participants.find((p) => p.id === studentId);
            const mySub = state.revealedResult?.submissions.find((s) => s.teamId === myStu?.teamId);
            if (mySub?.isCorrect === true) arenaAudio.playCorrect();
            else if (mySub?.isCorrect === false) arenaAudio.playWrong();
          }
        } else if (msg.type === 'ROOM_CLOSED') {
          localStorage.removeItem(SESSION_STORAGE_KEY);
          setRoomState(null);
          setRoomPreview(null);
          setJoinError('Bilik pertandingan telah ditutup oleh guru.');
        } else if (msg.type === 'ERROR') {
          setJoinError(msg.error);
          if (String(msg.error).includes('tidak sah')) {
            localStorage.removeItem(SESSION_STORAGE_KEY);
          }
        }
      } catch {
        // ignore parse error
      }
    };

    ws.onclose = () => {
      setWsConnected(false);
      if (sessionTokenRef.current) {
        setReconnecting(true);
        window.setTimeout(() => {
          if (sessionTokenRef.current) {
            connectWs(code, name, selectedAvatar, teamChoice, sessionTokenRef.current);
          }
        }, 2200);
      }
    };
  };

  const sendWs = (payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const handleLeaveArena = () => {
    sessionTokenRef.current = null;
    localStorage.removeItem(SESSION_STORAGE_KEY);
    wsRef.current?.close();
    setRoomState(null);
    setRoomPreview(null);
  };

  // Join screen when not yet inside a live room
  if (!roomState) {
    return (
      <div className="min-h-screen bg-[#060B18] text-slate-100 flex flex-col">
        <header className="border-b border-slate-800/80 px-6 py-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Halaman Utama
          </button>
          <span className="font-display text-sm font-bold text-amber-300">SERTAI ARENA PELAJAR</span>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="arena-glass-gold rounded-3xl max-w-xl w-full p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-1.5">
              <h1 className="font-display text-2xl font-bold text-white">Masuk ke Gelanggang</h1>
              <p className="text-xs text-slate-400">
                Tiada pendaftaran akaun diperlukan. Masukkan kod pertandingan daripada guru anda.
              </p>
            </div>

            {joinError && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-xs text-rose-200">
                {joinError}
              </div>
            )}

            {/* Step 1: Room Code */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-300">Kod Bilik Pertandingan</label>
              <div className="flex gap-2.5">
                <input
                  type="text"
                  maxLength={10}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="cth. KMK84A"
                  className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 font-display text-lg tracking-widest text-white uppercase font-mono-tabular"
                />
                <button
                  type="button"
                  onClick={() => void lookupCode(joinCode)}
                  disabled={checkingCode || !joinCode.trim()}
                  className="px-5 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
                >
                  {checkingCode ? 'Menyemak...' : 'Semak Kod'}
                </button>
              </div>
            </div>

            {/* Step 2: Profile & Team Selection */}
            {roomPreview && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!studentName.trim()) {
                    setJoinError('Sila masukkan nama anda.');
                    return;
                  }
                  connectWs(roomPreview.code, studentName.trim(), avatarId, preferredTeamId);
                }}
                className="space-y-5 pt-4 border-t border-slate-800"
              >
                <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 text-xs space-y-1">
                  <div className="font-semibold text-amber-300">{roomPreview.title}</div>
                  <div className="text-slate-400">
                    Topik: {roomPreview.topic} · Semester {roomPreview.semester} · Hos: {roomPreview.teacherName}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Nama Penuh / Gelaran</label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="cth. Aisyah Humaira"
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-2">Pilih Avatar Tokoh</label>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {TEAM_PRESETS.slice(0, 6).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setAvatarId(preset.id)}
                        className={`p-2 rounded-xl border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                          avatarId === preset.id
                            ? 'border-amber-400 bg-amber-500/15'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        }`}
                      >
                        <TeamCrest
                          name={preset.name}
                          primaryColor={preset.primaryColor}
                          secondaryColor={preset.secondaryColor}
                          avatarImage={preset.avatarImage}
                          crestGlyph={preset.crestGlyph}
                          size="sm"
                        />
                        <span className="text-[10px] text-slate-300 truncate w-full text-center">
                          {preset.name.split(' ')[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {roomPreview.groupingMode === 'student_choice' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-2">Pilih Kumpulan</label>
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      {roomPreview.teams.map((t) => {
                        const isFull = t.memberCount >= roomPreview.maxMembersPerTeam;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            disabled={isFull}
                            onClick={() => setPreferredTeamId(t.id)}
                            className={`p-3 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer disabled:opacity-45 ${
                              preferredTeamId === t.id
                                ? 'border-sky-400 bg-sky-500/15'
                                : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                            }`}
                          >
                            <TeamCrest
                              name={t.name}
                              primaryColor={t.primaryColor}
                              secondaryColor={t.secondaryColor}
                              avatarImage={t.avatarImage}
                              crestGlyph={t.crestGlyph}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">{t.name}</div>
                              <div className="text-[11px] text-slate-400 font-mono-tabular">
                                {t.memberCount}/{roomPreview.maxMembersPerTeam} ahli
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-sky-400 to-sky-500 hover:from-sky-300 hover:to-sky-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Swords className="w-4 h-4" />
                  Sertai Pertandingan Sekarang
                </button>
              </form>
            )}
          </div>
        </main>
      </div>
    );
  }

  const me = roomState.participants.find((p) => p.id === studentId);
  const myTeam = roomState.teams.find((t) => t.id === me?.teamId);
  const teamMembers = roomState.participants.filter((p) => p.teamId === myTeam?.id);
  const myChats = myTeam ? roomState.teamChats[myTeam.id] || [] : [];
  const hasSubmitted = myTeam ? roomState.submittedTeamIds.includes(myTeam.id) : false;
  const mySubmission = roomState.revealedResult?.submissions.find((s) => s.teamId === myTeam?.id);
  const currentModeInfo = BATTLE_MODES.find((m) => m.id === roomState.config.mode);

  const myTeamWarriorId = myTeam ? roomState.activeWarriorByTeam[myTeam.id] : null;
  const isWarriorBlocked =
    roomState.config.mode === 'random_warrior' && myTeamWarriorId && myTeamWarriorId !== studentId;
  const isDuelSpectator =
    roomState.config.mode === 'duel' &&
    roomState.duelTeamIds.length === 2 &&
    myTeam &&
    !roomState.duelTeamIds.includes(myTeam.id);

  const canUseSecondChance =
    hasSubmitted &&
    myTeam?.activePowerUps.includes('second_chance') &&
    roomState.phase === 'question';

  const handleSubmitAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    const finalAns =
      roomState.currentQuestion?.type === 'chronology'
        ? chronologyOrder.join(' > ')
        : answerDraft;
    if (!finalAns.trim()) return;
    arenaAudio.playClick();
    sendWs({
      type: 'SUBMIT_ANSWER',
      answer: finalAns.trim(),
      justification: justificationDraft.trim(),
    });
  };

  return (
    <div className="min-h-screen bg-[#060B18] text-slate-100 flex flex-col">
      {/* Arena HUD Header */}
      <header className="border-b border-slate-800/90 bg-[#080F22]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {myTeam && (
              <TeamCrest
                name={myTeam.name}
                primaryColor={myTeam.primaryColor}
                secondaryColor={myTeam.secondaryColor}
                avatarImage={myTeam.avatarImage}
                crestGlyph={myTeam.crestGlyph}
                size="sm"
              />
            )}
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-white truncate">
                {myTeam?.name || 'Kumpulan'}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {me?.name} · Kod <span className="font-mono-tabular text-sky-300">{roomState.code}</span>
              </div>
            </div>
          </div>

          {/* Team Vital Meters */}
          {myTeam && (
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="flex items-center gap-1">
                {Array.from({ length: myTeam.maxLives }).map((_, i) => (
                  <Heart
                    key={i}
                    className={`w-4 h-4 ${i < myTeam.lives ? 'text-rose-400 fill-rose-400' : 'text-slate-700'}`}
                  />
                ))}
                {myTeam.lives === 0 && <span className="text-amber-300 text-[11px] ml-1">Mod Pemulihan</span>}
              </div>

              <div className="font-display text-base font-bold text-amber-300 font-mono-tabular">
                {myTeam.score} mata
              </div>

              <div className="text-slate-300 font-mono-tabular">
                Kedudukan #{myTeam.rank}
              </div>

              {roomState.config.gamification.enabled && roomState.config.gamification.powerUpShopEnabled && (
                <button
                  type="button"
                  onClick={() => setShopOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/50 text-purple-200 font-semibold cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  Kedai Kuasa
                </button>
              )}

              <button
                type="button"
                onClick={handleLeaveArena}
                className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
              >
                Keluar
              </button>
            </div>
          )}
        </div>

        {/* Real reconnection alert only when dropped */}
        {(!wsConnected || reconnecting) && (
          <div className="bg-amber-500/20 border-t border-amber-500/40 px-4 py-1.5 text-center text-xs text-amber-200 flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5" />
            Sambungan terputus sementara — memulihkan sesi anda secara automatik...
          </div>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {joinError && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between">
            <span>{joinError}</span>
            <button type="button" onClick={() => setJoinError(null)} className="text-rose-300 cursor-pointer">
              Tutup
            </button>
          </div>
        )}

        {/* PHASE: FINISHED — Victory Podium + Individual Stats + Exit Ticket */}
        {roomState.phase === 'finished' ? (
          <div className="space-y-8">
            <VictoryPodium
              teams={roomState.teams}
              participants={roomState.participants}
              awards={roomState.awards}
              title={roomState.config.title}
            />

            {/* Individual & Team Stats */}
            {me && myTeam && (
              <div className="arena-glass rounded-2xl p-6 grid sm:grid-cols-4 gap-4 text-center">
                <div>
                  <div className="text-xs text-slate-400">Sumbangan Mata Individu</div>
                  <div className="font-display text-2xl font-bold text-sky-300 font-mono-tabular mt-1">
                    {me.individualPoints}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Jawapan Individu Betul</div>
                  <div className="font-display text-2xl font-bold text-emerald-400 font-mono-tabular mt-1">
                    {me.individualCorrect}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Markah Akhir Kumpulan</div>
                  <div className="font-display text-2xl font-bold text-amber-300 font-mono-tabular mt-1">
                    {myTeam.score}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Lencana Pasukan</div>
                  <div className="text-xs text-purple-300 font-semibold mt-2">
                    {myTeam.badges.length > 0 ? myTeam.badges.join(' · ') : 'Pejuang KMK'}
                  </div>
                </div>
              </div>
            )}

            {/* Exit Ticket Reflection Form (§15) */}
            <div className="arena-glass-gold rounded-2xl p-6 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Refleksi Pembelajaran (Exit Ticket)
                </h3>
                <p className="text-xs text-slate-300">
                  Jawapan anda dihantar terus kepada guru untuk membantu tindakan pengukuhan topik.
                </p>
              </div>

              {reflectionSent ? (
                <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 p-4 text-sm text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5" />
                  Terima kasih! Refleksi pembelajaran anda telah dihantar kepada guru.
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendWs({
                      type: 'SUBMIT_REFLECTION',
                      newKnowledge,
                      unmasteredTopic,
                      teamworkFeedback,
                      actionPlan,
                    });
                    setReflectionSent(true);
                    arenaAudio.playCorrect();
                  }}
                  className="grid sm:grid-cols-2 gap-4 text-xs"
                >
                  <div>
                    <label className="block text-slate-300 font-medium mb-1">
                      1. Apakah ilmu baharu yang anda peroleh?
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={newKnowledge}
                      onChange={(e) => setNewKnowledge(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-medium mb-1">
                      2. Apakah topik yang masih belum anda kuasai?
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={unmasteredTopic}
                      onChange={(e) => setUnmasteredTopic(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-medium mb-1">
                      3. Bagaimanakah kumpulan anda bekerjasama?
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={teamworkFeedback}
                      onChange={(e) => setTeamworkFeedback(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-medium mb-1">
                      4. Apakah tindakan anda untuk meningkatkan penguasaan topik?
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={actionPlan}
                      onChange={(e) => setActionPlan(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-end">
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Hantar Refleksi kepada Guru
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-6">
            {/* Main Interactive Stage */}
            <div className="lg:col-span-8 space-y-5">
              {/* LOBBY */}
              {roomState.phase === 'lobby' && myTeam && (
                <div className="arena-glass rounded-2xl p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <TeamCrest
                        name={myTeam.name}
                        primaryColor={myTeam.primaryColor}
                        secondaryColor={myTeam.secondaryColor}
                        avatarImage={myTeam.avatarImage}
                        crestGlyph={myTeam.crestGlyph}
                        size="lg"
                      />
                      <div>
                        <div className="text-xs text-sky-400 font-semibold">
                          {roomState.config.title} · {currentModeInfo?.name}
                        </div>
                        <h2 className="font-display text-xl font-bold text-white">{myTeam.name}</h2>
                        <p className="text-xs text-amber-300/90 italic">{myTeam.motto}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => sendWs({ type: 'TOGGLE_READY' })}
                      className={`px-5 py-2.5 rounded-xl font-bold text-xs cursor-pointer transition-colors ${
                        me?.ready
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-sky-500/20 border border-sky-400/50 text-sky-200 hover:bg-sky-500/30'
                      }`}
                    >
                      {me?.ready ? 'Status: Sedia Bertarung' : 'Tandakan Sedia'}
                    </button>
                  </div>

                  {/* Team Roster */}
                  <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-2.5">
                    <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-sky-400" />
                      Ahli Kumpulan Anda ({teamMembers.length})
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {teamMembers.map((m) => (
                        <div key={m.id} className="rounded-lg bg-slate-900 px-3 py-2 text-xs flex items-center justify-between">
                          <span className="text-white font-medium">
                            {m.name} {m.id === myTeam.captainId ? '· Kapten' : ''}
                          </span>
                          <span className={m.ready ? 'text-emerald-400' : 'text-slate-400'}>
                            {m.ready ? 'Sedia' : 'Menunggu'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {roomState.config.groupingMode === 'student_choice' && (
                    <div className="space-y-2">
                      <div className="text-xs text-slate-400">Tukar Kumpulan (Sebelum Pertandingan Bermula)</div>
                      <div className="flex flex-wrap gap-2">
                        {roomState.teams.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => sendWs({ type: 'SWITCH_TEAM', teamId: t.id })}
                            disabled={t.id === myTeam.id}
                            className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer disabled:opacity-50 ${
                              t.id === myTeam.id
                                ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                                : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            {t.name} ({t.memberIds.length})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="text-xs text-slate-400 text-center pt-2">
                    Menunggu guru memulakan pertandingan. Gunakan ruang sembang pasukan untuk membina strategi!
                  </div>
                </div>
              )}

              {/* COUNTDOWN */}
              {roomState.phase === 'countdown' && (
                <motion.div
                  initial={{ scale: 0.9 }}
                  animate={{ scale: 1 }}
                  className="arena-glass-gold rounded-3xl p-12 text-center space-y-3"
                >
                  <div className="text-xs font-semibold text-amber-300 tracking-wider">
                    BERSIAP SEDIA · SOALAN AKAN MUNCUL
                  </div>
                  <div className="font-display text-7xl font-extrabold text-white font-mono-tabular">
                    {roomState.countdownRemaining}
                  </div>
                </motion.div>
              )}

              {/* ACTIVE QUESTION / PAUSED / ROUND RESULT */}
              {(roomState.phase === 'question' || roomState.phase === 'paused' || roomState.phase === 'round_result') &&
                roomState.currentQuestion && (
                  <div className="arena-glass rounded-2xl p-5 sm:p-6 space-y-5">
                    {/* Question Meta & Timer */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-slate-300">
                        <span className="font-semibold text-sky-300">
                          Soalan {roomState.currentQuestionIndex + 1}/{roomState.totalQuestions}
                        </span>
                        <span className="mx-2 text-slate-600">·</span>
                        <span>{roomState.currentQuestion.topic}</span>
                        <span className="mx-2 text-slate-600">·</span>
                        <span className="text-amber-300 font-semibold">{currentModeInfo?.name}</span>
                      </div>

                      <div
                        className={`font-display text-2xl font-bold font-mono-tabular ${
                          remainingSec <= 8 ? 'text-rose-400' : 'text-amber-300'
                        }`}
                      >
                        {roomState.phase === 'paused' ? 'DIJEDA' : `${remainingSec}s`}
                      </div>
                    </div>

                    {/* Special Mode Notices */}
                    {roomState.config.mode === 'random_warrior' && myTeam && (
                      <div className="rounded-xl bg-purple-500/15 border border-purple-400/40 px-4 py-2.5 text-xs text-purple-200">
                        <strong>Mod Random Warrior (NHT):</strong> Pahlawan dipilih untuk mengunci jawapan:{' '}
                        <strong>
                          {roomState.participants.find((p) => p.id === myTeamWarriorId)?.name || 'Ahli Pasukan'}
                        </strong>
                        {isWarriorBlocked ? ' — Sila berbincang dan bantu rakan anda melalui sembang!' : ' — Anda ialah Pahlawan Terpilih!'}
                      </div>
                    )}

                    {isDuelSpectator && (
                      <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 px-4 py-2.5 text-xs text-amber-200">
                        Pusingan Duel Battle ini sedang berlangsung antara dua kumpulan pencabar.
                      </div>
                    )}

                    {/* Mystery Box Interaction */}
                    {roomState.config.mode === 'mystery_box' && myTeam && roomState.phase === 'question' && (
                      <div className="rounded-xl bg-gradient-to-r from-purple-500/20 to-amber-500/20 border border-amber-400/40 p-4 flex items-center justify-between gap-3">
                        {roomState.mysteryBoxByTeam[myTeam.id] ? (
                          <div className="text-xs">
                            <div className="font-bold text-amber-300 flex items-center gap-1.5">
                              <Sparkles className="w-4 h-4" />
                              {roomState.mysteryBoxByTeam[myTeam.id].label}
                            </div>
                            <div className="text-slate-200 mt-0.5">{roomState.mysteryBoxByTeam[myTeam.id].detail}</div>
                          </div>
                        ) : (
                          <>
                            <div className="text-xs text-slate-200">
                              <strong>Kotak Misteri Tersedia!</strong> Buka sebelum menjawab untuk ganjaran rawak.
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                arenaAudio.playPowerUp();
                                sendWs({ type: 'OPEN_MYSTERY_BOX' });
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shrink-0 cursor-pointer"
                            >
                              <Gift className="w-4 h-4" />
                              Buka Kotak
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    {/* Power-Up Activation Bar */}
                    {roomState.config.gamification.enabled && myTeam && roomState.phase === 'question' && (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-slate-400">Aktifkan Kuasa:</span>
                        {POWER_UP_CATALOG.map((p) => {
                          const qty = myTeam.powerUps[p.id] || 0;
                          const isActive = myTeam.activePowerUps.includes(p.id);
                          if (qty === 0 && !isActive) return null;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              disabled={isActive || qty === 0}
                              onClick={() => {
                                arenaAudio.playPowerUp();
                                sendWs({ type: 'ACTIVATE_POWERUP', powerUpId: p.id });
                              }}
                              className={`px-3 py-1.5 rounded-lg border font-medium cursor-pointer ${
                                isActive
                                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                  : 'bg-purple-500/20 border-purple-400/50 text-purple-200 hover:bg-purple-500/30'
                              }`}
                            >
                              {p.name} ({isActive ? 'Aktif' : `${qty}x`})
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Unlocked Team Hint */}
                    {myTeam && roomState.teamHintsUnlocked[myTeam.id] && (
                      <div className="rounded-xl bg-purple-500/15 border border-purple-400/50 p-3.5 text-xs text-purple-200 flex items-start gap-2">
                        <Lightbulb className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                        <div>
                          <strong>Petunjuk Kumpulan:</strong> {roomState.teamHintsUnlocked[myTeam.id]}
                        </div>
                      </div>
                    )}

                    {/* Stimulus Image & Excerpt */}
                    {roomState.currentQuestion.imageUrl && (
                      <div className="rounded-xl overflow-hidden border border-slate-800 max-h-64 bg-slate-950">
                        <img
                          src={roomState.currentQuestion.imageUrl}
                          alt="Rangsangan Soalan"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    )}

                    {roomState.currentQuestion.excerpt && (
                      <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 text-sm text-amber-100/90 italic whitespace-pre-line leading-relaxed">
                        {roomState.currentQuestion.excerpt}
                      </div>
                    )}

                    {/* Question Prompt */}
                    <h2 className="text-lg sm:text-xl font-semibold text-white leading-snug">
                      {roomState.currentQuestion.prompt}
                    </h2>

                    {/* Answer Input Area */}
                    {roomState.phase === 'question' && (
                      <form onSubmit={handleSubmitAnswer} className="space-y-4">
                        {/* MCQ / True-False / Matching / Text Excerpt */}
                        {['mcq', 'true_false', 'matching', 'text_excerpt'].includes(roomState.currentQuestion.type) &&
                          roomState.currentQuestion.options && (
                            <div className="grid sm:grid-cols-2 gap-3">
                              {roomState.currentQuestion.options.map((opt, idx) => {
                                const selected = answerDraft === opt;
                                return (
                                  <button
                                    key={idx}
                                    type="button"
                                    disabled={(hasSubmitted && !canUseSecondChance) || Boolean(isWarriorBlocked) || Boolean(isDuelSpectator)}
                                    onClick={() => {
                                      arenaAudio.playClick();
                                      setAnswerDraft(opt);
                                    }}
                                    className={`min-h-[52px] p-4 rounded-xl border text-left text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                                      selected
                                        ? 'border-amber-400 bg-amber-500/20 text-white'
                                        : 'border-slate-800 bg-slate-950/70 text-slate-200 hover:border-sky-400/50'
                                    }`}
                                  >
                                    <span className="font-display text-xs text-sky-400 mr-2">
                                      {String.fromCharCode(65 + idx)}.
                                    </span>
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                        {/* Chronology Sequence Ordering */}
                        {roomState.currentQuestion.type === 'chronology' && (
                          <div className="space-y-2">
                            <div className="text-xs text-slate-400">
                              Susun urutan dari atas (pertama) ke bawah (terakhir):
                            </div>
                            {chronologyOrder.map((item, idx) => (
                              <div
                                key={item}
                                className="flex items-center justify-between gap-2 rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm"
                              >
                                <span className="text-slate-100">
                                  <strong className="text-sky-400 mr-2 font-mono-tabular">{idx + 1}.</strong>
                                  {item}
                                </span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => {
                                      const next = [...chronologyOrder];
                                      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                      setChronologyOrder(next);
                                      setAnswerDraft(next.join(' > '));
                                    }}
                                    className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 disabled:opacity-40 cursor-pointer"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === chronologyOrder.length - 1}
                                    onClick={() => {
                                      const next = [...chronologyOrder];
                                      [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                      setChronologyOrder(next);
                                      setAnswerDraft(next.join(' > '));
                                    }}
                                    className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 disabled:opacity-40 cursor-pointer"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Fill Blank / Short Response / KBAT / Subjective */}
                        {['fill_blank', 'short_response', 'kbat', 'subjective'].includes(
                          roomState.currentQuestion.type
                        ) && (
                          <textarea
                            rows={roomState.currentQuestion.type === 'fill_blank' ? 2 : 4}
                            disabled={(hasSubmitted && !canUseSecondChance) || Boolean(isWarriorBlocked) || Boolean(isDuelSpectator)}
                            value={answerDraft}
                            onChange={(e) => setAnswerDraft(e.target.value)}
                            placeholder="Taip jawapan kumpulan anda di sini selepas berbincang..."
                            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 text-sm text-white placeholder:text-slate-500"
                          />
                        )}

                        {/* Optional or Justify-Mode Justification Box */}
                        {(roomState.config.mode === 'justify' ||
                          roomState.currentQuestion.type === 'kbat' ||
                          roomState.currentQuestion.type === 'subjective') && (
                          <div>
                            <label className="block text-xs text-sky-300 font-medium mb-1">
                              Justifikasi &amp; Hujah Kumpulan (Markah Tambahan Guru hingga +{roomState.config.scoring.justifyBonusMax})
                            </label>
                            <textarea
                              rows={2}
                              value={justificationDraft}
                              onChange={(e) => setJustificationDraft(e.target.value)}
                              placeholder="Nyatakan hujah, bukti teks atau contoh sastera untuk menyokong jawapan..."
                              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                            />
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-3">
                          <div className="text-xs text-slate-400">
                            {hasSubmitted
                              ? canUseSecondChance
                                ? 'Peluang Kedua aktif! Anda boleh menghantar jawapan baharu.'
                                : 'Jawapan kumpulan anda telah dihantar. Menunggu pusingan tamat...'
                              : 'Berbincang dengan ahli pasukan sebelum mengunci jawapan.'}
                          </div>

                          {(!hasSubmitted || canUseSecondChance) && !isWarriorBlocked && !isDuelSpectator && (
                            <button
                              type="submit"
                              className="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-bold text-sm cursor-pointer shrink-0"
                            >
                              Kunci Jawapan
                            </button>
                          )}
                        </div>
                      </form>
                    )}

                    {/* Round Result Reveal */}
                    {roomState.phase === 'round_result' && roomState.revealedResult && (
                      <div className="space-y-4 pt-3 border-t border-slate-800">
                        {mySubmission ? (
                          <div
                            className={`rounded-xl border p-4 text-sm flex items-start gap-3 ${
                              mySubmission.isCorrect === true
                                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200'
                                : mySubmission.isCorrect === false
                                  ? 'bg-rose-500/15 border-rose-500/50 text-rose-200'
                                  : 'bg-sky-500/15 border-sky-500/50 text-sky-200'
                            }`}
                          >
                            {mySubmission.isCorrect === true ? (
                              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                            ) : mySubmission.isCorrect === false ? (
                              <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
                            ) : (
                              <Sparkles className="w-5 h-5 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <div className="font-bold">
                                {mySubmission.isCorrect === true
                                  ? `Jawapan Betul! +${mySubmission.pointsAwarded + mySubmission.justificationBonus} mata`
                                  : mySubmission.isCorrect === false
                                    ? 'Jawapan Kurang Tepat'
                                    : 'Menunggu Penilaian Guru'}
                              </div>
                              {mySubmission.teacherFeedback && (
                                <div className="text-xs mt-1">Ulasan Guru: {mySubmission.teacherFeedback}</div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3 text-xs text-slate-400">
                            Kumpulan anda tidak sempat menghantar jawapan pada pusingan ini.
                          </div>
                        )}

                        <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 text-xs space-y-1.5">
                          <div className="font-semibold text-amber-300">
                            Jawapan Tepat: {roomState.revealedResult.correctAnswer}
                          </div>
                          <div className="text-slate-200">{roomState.revealedResult.answerScheme}</div>
                          {roomState.revealedResult.explanation && (
                            <div className="text-slate-400 pt-1">{roomState.revealedResult.explanation}</div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

              {/* Team Discussion Chat */}
              {myTeam && (
                <div className="arena-glass rounded-2xl p-4 space-y-3">
                  <div className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                    <MessageSquare className="w-4 h-4" />
                    Perbincangan Pasukan ({myTeam.name})
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1.5 text-xs pr-1">
                    {myChats.length === 0 ? (
                      <div className="text-slate-500">Mulakan perbincangan bersama rakan pasukan anda...</div>
                    ) : (
                      myChats.map((c) => (
                        <div key={c.id} className="bg-slate-950/70 rounded-lg px-3 py-1.5">
                          <strong className="text-amber-300">{c.senderName}: </strong>
                          <span className="text-slate-200">{c.text}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!chatDraft.trim()) return;
                      sendWs({ type: 'SEND_TEAM_CHAT', text: chatDraft });
                      setChatDraft('');
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      maxLength={250}
                      value={chatDraft}
                      onChange={(e) => setChatDraft(e.target.value)}
                      placeholder="Bincang jawapan dengan ahli pasukan..."
                      className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Hantar
                    </button>
                  </form>
                </div>
              )}
            </div>

            {/* Live Leaderboard Sidebar */}
            <div className="lg:col-span-4 arena-glass rounded-2xl p-5 space-y-4">
              <h3 className="font-display text-base font-bold text-white">Kedudukan Langsung</h3>
              <LiveLeaderboard
                teams={roomState.teams}
                highlightTeamId={myTeam?.id}
                submittedTeamIds={roomState.submittedTeamIds}
                compact
              />
            </div>
          </div>
        )}
      </main>

      {/* Power-Up Shop Modal */}
      {shopOpen && myTeam && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="arena-glass-gold rounded-2xl max-w-xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <Shield className="w-5 h-5 text-purple-400" />
                  Kedai Kuasa Istimewa
                </h3>
                <p className="text-xs text-slate-400">
                  Tebus mata permainan kumpulan anda ({myTeam.score} mata tersedia).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShopOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-xs text-slate-300 cursor-pointer"
              >
                Tutup
              </button>
            </div>

            <div className="space-y-2.5">
              {POWER_UP_CATALOG.map((item) => {
                const owned = myTeam.powerUps[item.id as PowerUpId] || 0;
                const affordable = myTeam.score >= item.cost;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {item.name}{' '}
                        <span className="text-xs text-purple-300 font-normal">· Dimiliki: {owned}x</span>
                      </div>
                      <div className="text-xs text-slate-400">{item.description}</div>
                    </div>
                    <button
                      type="button"
                      disabled={!affordable}
                      onClick={() => {
                        arenaAudio.playPowerUp();
                        sendWs({ type: 'BUY_POWERUP', powerUpId: item.id });
                      }}
                      className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shrink-0 disabled:opacity-40 cursor-pointer font-mono-tabular"
                    >
                      Tebus {item.cost}m
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
