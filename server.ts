import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { BATTLE_MODES, POWER_UP_CATALOG, TEAM_PRESETS } from './src/data/teamPresets.ts';
import type {
  ExitTicketEntry,
  MysteryBoxOutcome,
  PowerUpId,
  PublicRoomState,
  QuestionAnalyticsSummary,
  QuestionItem,
  RoomConfig,
  SanitizedQuestion,
  SpecialAward,
  StudentParticipant,
  TeamChatMessage,
  TeamState,
  TeamSubmission,
} from './src/types/kmk.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase projectId for ID token verification (requires no IAM)
let firebaseProjectId = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    firebaseProjectId = raw.projectId || '';
  }
} catch (err) {
  console.error('Failed to read firebase-applet-config.json:', err);
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : {});
const adminAuth = getAuth(adminApp);

interface InternalRoom {
  roomId: string;
  code: string;
  expiresAt: number;
  teacherUid: string;
  teacherName: string;
  config: RoomConfig;
  questions: QuestionItem[];
  phase: PublicRoomState['phase'];
  countdownRemaining: number;
  currentQuestionIndex: number;
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  pausedRemainingMs: number | null;
  extraTimeAddedSec: number;
  activeWarriorByTeam: Record<string, string>;
  duelTeamIds: string[];
  mysteryBoxByTeam: Record<string, MysteryBoxOutcome>;
  teamHintsUnlocked: Record<string, string>;
  teams: TeamState[];
  participants: Map<string, StudentParticipant & { sessionToken: string }>;
  submissionsByQuestion: Map<string, Map<string, TeamSubmission>>;
  secondChanceUsed: Set<string>; // `${questionId}:${teamId}`
  teamChats: Record<string, TeamChatMessage[]>;
  questionAnalytics: Map<string, QuestionAnalyticsSummary>;
  awards: SpecialAward[];
  reflections: ExitTicketEntry[];
  clients: Set<ClientMeta>;
}

interface ClientMeta {
  ws: WebSocket;
  role: 'teacher' | 'student';
  roomCode: string;
  userId: string;
  teamId: string | null;
}

const rooms = new Map<string, InternalRoom>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function sanitizeQuestion(q: QuestionItem): SanitizedQuestion {
  return {
    id: q.id,
    semester: q.semester,
    topic: q.topic,
    subtopic: q.subtopic,
    difficulty: q.difficulty,
    type: q.type,
    prompt: q.prompt,
    excerpt: q.excerpt,
    imageUrl: q.imageUrl,
    options: q.options,
    points: q.points,
    isDemo: q.isDemo,
  };
}

function recomputeRanks(room: InternalRoom): void {
  const sorted = [...room.teams].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    return a.totalResponseMs - b.totalResponseMs;
  });
  sorted.forEach((team, idx) => {
    const target = room.teams.find((t) => t.id === team.id);
    if (target) {
      target.previousRank = target.rank;
      target.rank = idx + 1;
    }
  });
}

function buildPublicState(room: InternalRoom, viewerRole: 'teacher' | 'student', viewerTeamId: string | null): PublicRoomState {
  const currentQ =
    room.currentQuestionIndex >= 0 && room.currentQuestionIndex < room.questions.length
      ? room.questions[room.currentQuestionIndex]
      : null;

  const qSubMap = currentQ ? room.submissionsByQuestion.get(currentQ.id) : undefined;
  const submittedTeamIds = qSubMap ? Array.from(qSubMap.keys()) : [];

  let revealedResult: PublicRoomState['revealedResult'] = null;
  if (currentQ && (room.phase === 'round_result' || room.phase === 'finished')) {
    revealedResult = {
      questionId: currentQ.id,
      correctAnswer: currentQ.correctAnswer,
      answerScheme: currentQ.answerScheme || currentQ.correctAnswer,
      explanation: currentQ.explanation || '',
      submissions: qSubMap ? Array.from(qSubMap.values()) : [],
    };
  }

  // Only reveal hints to teams that unlocked them (teacher sees all)
  const visibleHints: Record<string, string> = {};
  if (viewerRole === 'teacher') {
    Object.assign(visibleHints, room.teamHintsUnlocked);
  } else if (viewerTeamId && room.teamHintsUnlocked[viewerTeamId]) {
    visibleHints[viewerTeamId] = room.teamHintsUnlocked[viewerTeamId];
  }

  // Filter team chats for student privacy (student only sees their own team chat)
  const visibleChats: Record<string, TeamChatMessage[]> = {};
  if (viewerRole === 'teacher') {
    Object.assign(visibleChats, room.teamChats);
  } else if (viewerTeamId && room.teamChats[viewerTeamId]) {
    visibleChats[viewerTeamId] = room.teamChats[viewerTeamId];
  }

  return {
    roomId: room.roomId,
    code: room.code,
    expiresAt: room.expiresAt,
    teacherName: room.teacherName,
    config: room.config,
    phase: room.phase,
    countdownRemaining: room.countdownRemaining,
    currentQuestionIndex: room.currentQuestionIndex,
    totalQuestions: room.questions.length,
    currentQuestion: currentQ ? sanitizeQuestion(currentQ) : null,
    questionStartedAt: room.questionStartedAt,
    questionEndsAt: room.questionEndsAt,
    extraTimeAddedSec: room.extraTimeAddedSec,
    activeWarriorByTeam: room.activeWarriorByTeam,
    duelTeamIds: room.duelTeamIds,
    mysteryBoxByTeam: room.mysteryBoxByTeam,
    teamHintsUnlocked: visibleHints,
    teams: room.teams,
    participants: Array.from(room.participants.values()).map(({ sessionToken: _st, ...rest }) => rest),
    submittedTeamIds,
    revealedResult,
    teamChats: visibleChats,
    questionAnalytics: Array.from(room.questionAnalytics.values()),
    awards: room.awards,
    reflections: viewerRole === 'teacher' ? room.reflections : [],
  };
}

function broadcastRoomState(room: InternalRoom, event?: { type: string; payload?: unknown }): void {
  for (const client of room.clients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    const state = buildPublicState(room, client.role, client.teamId);
    client.ws.send(
      JSON.stringify({
        type: 'ROOM_STATE',
        state,
        event,
      })
    );
  }
}

function setupQuestionRound(room: InternalRoom, index: number): void {
  room.currentQuestionIndex = index;
  const q = room.questions[index];
  if (!q) return;

  room.phase = 'question';
  room.extraTimeAddedSec = 0;
  room.pausedRemainingMs = null;
  room.teamHintsUnlocked = {};
  room.mysteryBoxByTeam = {};
  room.questionStartedAt = Date.now();
  room.questionEndsAt = room.questionStartedAt + room.config.questionTimeSec * 1000;

  // Clear active powerups from previous round
  for (const team of room.teams) {
    team.activePowerUps = [];
  }

  // Random Warrior (NHT): pick 1 online member per team
  const activeWarriors: Record<string, string> = {};
  for (const team of room.teams) {
    const onlineMembers = team.memberIds.filter((id) => room.participants.get(id)?.online);
    const pool = onlineMembers.length > 0 ? onlineMembers : team.memberIds;
    if (pool.length > 0) {
      activeWarriors[team.id] = pool[crypto.randomInt(0, pool.length)];
    }
  }
  room.activeWarriorByTeam = activeWarriors;

  // Duel Battle: pick 2 teams (rotate or top 2)
  if (room.config.mode === 'duel' && room.teams.length >= 2) {
    const startIdx = (index * 2) % room.teams.length;
    const t1 = room.teams[startIdx];
    const t2 = room.teams[(startIdx + 1) % room.teams.length];
    room.duelTeamIds = [t1.id, t2.id];
  } else {
    room.duelTeamIds = [];
  }

  if (!room.submissionsByQuestion.has(q.id)) {
    room.submissionsByQuestion.set(q.id, new Map());
  }
}

function finalizeCurrentQuestionRound(room: InternalRoom): void {
  if (room.phase !== 'question' && room.phase !== 'paused') return;
  const q = room.questions[room.currentQuestionIndex];
  if (!q) return;

  room.phase = 'round_result';
  room.questionEndsAt = Date.now();
  room.pausedRemainingMs = null;

  const subMap = room.submissionsByQuestion.get(q.id) || new Map<string, TeamSubmission>();
  let correctCount = 0;
  let wrongCount = 0;
  let totalElapsed = 0;

  // Teams participating in this round
  const activeTeams =
    room.config.mode === 'duel' && room.duelTeamIds.length === 2
      ? room.teams.filter((t) => room.duelTeamIds.includes(t.id))
      : room.teams;

  for (const team of activeTeams) {
    const sub = subMap.get(team.id);
    if (!sub) {
      // Unanswered team loses 1 life if gamification lives enabled (never eliminated if 0)
      if (room.config.gamification.enabled && room.config.gamification.livesEnabled) {
        if (!team.activePowerUps.includes('shield') && team.lives > 0) {
          team.lives = Math.max(0, team.lives - 1);
        }
      }
      team.streak = 0;
      team.wrongCount += 1;
      wrongCount += 1;
    } else {
      totalElapsed += sub.elapsedMs;
      if (sub.isCorrect === true) correctCount += 1;
      if (sub.isCorrect === false) wrongCount += 1;
    }
  }

  // Update analytics summary for this question
  room.questionAnalytics.set(q.id, {
    questionId: q.id,
    topic: q.topic,
    type: q.type,
    prompt: q.prompt,
    totalAttempts: subMap.size,
    correctAttempts: correctCount,
    wrongAttempts: wrongCount,
    avgElapsedMs: subMap.size > 0 ? Math.round(totalElapsed / subMap.size) : 0,
  });

  recomputeRanks(room);
}

function normalizeAnswer(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.,!?;:"'()]/g, '');
}

function evaluateObjectiveAnswer(q: QuestionItem, submittedAnswer: string): boolean | null {
  if (q.type === 'subjective' || q.type === 'kbat') {
    return null; // Teacher grades using marking scheme
  }
  const cleanSub = normalizeAnswer(submittedAnswer);
  const cleanKey = normalizeAnswer(q.correctAnswer);
  if (!cleanSub) return false;
  if (cleanSub === cleanKey) return true;

  if (q.type === 'fill_blank') {
    const accepted = cleanKey.split('/').map((s) => s.trim());
    return accepted.some((a) => a === cleanSub);
  }
  if (q.type === 'short_response') {
    // Allow teacher review if uncertain, or accept high keyword overlap
    const keywords = cleanKey.split(' ').filter((w) => w.length >= 4);
    if (keywords.length === 0) return cleanSub === cleanKey;
    const hits = keywords.filter((kw) => cleanSub.includes(kw));
    if (hits.length / keywords.length >= 0.65) return true;
    return null; // Send to teacher for fair verification!
  }
  return false;
}

function applyScoreForSubmission(room: InternalRoom, q: QuestionItem, team: TeamState, sub: TeamSubmission): void {
  const scoring = room.config.scoring;
  const gami = room.config.gamification;

  if (sub.isCorrect === true) {
    let base = q.type === 'kbat' ? scoring.kbatPoints : q.points || scoring.baseCorrect;

    // Speed bonus (proportional to remaining time)
    const totalMs = (room.config.questionTimeSec + room.extraTimeAddedSec) * 1000;
    const remainingRatio = Math.max(0, Math.min(1, (totalMs - sub.elapsedMs) / Math.max(1, totalMs)));
    const speedBonus = Math.round(scoring.speedBonusMax * remainingRatio);

    let earned = base + speedBonus;

    // Final Showdown multiplier or Final question multiplier
    const isFinalRound = room.config.mode === 'final_showdown' || room.currentQuestionIndex === room.questions.length - 1;
    if (isFinalRound && gami.enabled) {
      earned = Math.round(earned * (scoring.finalShowdownMultiplier || 2));
    }

    // Double points powerup
    if (gami.enabled && team.activePowerUps.includes('double_points')) {
      earned *= 2;
    }

    // Mystery box 2x challenge
    const mb = room.mysteryBoxByTeam[team.id];
    if (mb?.type === 'challenge_2x') {
      earned *= 2;
    }

    // Comeback mode bonus (+25% if team was last rank and >2 teams)
    if (gami.enabled && gami.comebackModeEnabled && room.teams.length >= 3 && team.rank === room.teams.length) {
      earned = Math.round(earned * 1.25);
    }

    // Winning streak
    team.streak += 1;
    if (team.streak > team.bestStreak) team.bestStreak = team.streak;
    if (gami.enabled && gami.streakBonusEnabled) {
      if (team.streak === 3) {
        earned += scoring.streak3Bonus;
        if (!team.badges.includes('Rentetan 3x')) team.badges.push('Rentetan 3x');
      } else if (team.streak >= 5 && team.streak % 5 === 0) {
        earned += scoring.streak5Bonus;
        if (!team.badges.includes('Juara Konsisten 5x')) team.badges.push('Juara Konsisten 5x');
      }
    }

    sub.pointsAwarded = earned;
    team.score += earned;
    team.correctCount += 1;
    team.answeredCount += 1;
    team.totalResponseMs += sub.elapsedMs;

    const student = room.participants.get(sub.studentId);
    if (student) {
      student.individualCorrect += 1;
      student.individualPoints += earned;
      student.answersSubmitted += 1;
    }

    if (speedBonus >= Math.round(scoring.speedBonusMax * 0.75) && !team.badges.includes('Kilat Sastera')) {
      team.badges.push('Kilat Sastera');
    }
  } else if (sub.isCorrect === false) {
    sub.pointsAwarded = 0;
    team.streak = 0;
    team.wrongCount += 1;
    team.answeredCount += 1;
    team.totalResponseMs += sub.elapsedMs;

    const student = room.participants.get(sub.studentId);
    if (student) {
      student.answersSubmitted += 1;
    }

    if (gami.enabled && gami.livesEnabled && !team.activePowerUps.includes('shield') && team.lives > 0) {
      team.lives = Math.max(0, team.lives - 1);
    }
  }
}

function computeAutomaticAwards(room: InternalRoom): SpecialAward[] {
  if (room.teams.length === 0) return [];
  const byScore = [...room.teams].sort((a, b) => b.score - a.score);
  const champion = byScore[0];

  const fastest = [...room.teams]
    .filter((t) => t.answeredCount > 0)
    .sort((a, b) => a.totalResponseMs / a.answeredCount - b.totalResponseMs / b.answeredCount)[0] || champion;

  const consistent = [...room.teams].sort((a, b) => b.bestStreak - a.bestStreak)[0] || champion;

  const comeback = [...room.teams]
    .filter((t) => t.id !== champion.id)
    .sort((a, b) => (b.previousRank - b.rank) - (a.previousRank - a.rank))[0] || byScore[byScore.length - 1] || champion;

  const autoAwards: SpecialAward[] = [
    {
      key: 'grand_champion',
      title: 'Grand Champion',
      subtitle: 'Markah Tertinggi Arena',
      teamId: champion.id,
      teamName: champion.name,
      metric: `${champion.score} mata`,
    },
    {
      key: 'fastest_warrior',
      title: 'Fastest Warrior',
      subtitle: 'Purata Masa Menjawab Terpantas',
      teamId: fastest.id,
      teamName: fastest.name,
      metric: fastest.answeredCount > 0 ? `${(fastest.totalResponseMs / fastest.answeredCount / 1000).toFixed(1)}s` : 'Pantas',
    },
    {
      key: 'most_consistent',
      title: 'Most Consistent Team',
      subtitle: 'Rentetan Jawapan Betul Terbaik',
      teamId: consistent.id,
      teamName: consistent.name,
      metric: `${consistent.bestStreak} berturut-turut`,
    },
    {
      key: 'comeback_champion',
      title: 'Comeback Champion',
      subtitle: 'Lonjakan Kedudukan & Semangat Juang',
      teamId: comeback.id,
      teamName: comeback.name,
      metric: `Kedudukan #${comeback.rank}`,
    },
  ];

  // Preserve teacher-assigned awards (Best Strategic Team, Critical Thinker, Best Collaboration)
  const manualKeys = new Set(['best_strategic', 'critical_thinker', 'best_collaboration']);
  const preservedManual = room.awards.filter((a) => manualKeys.has(a.key));
  return [...autoAwards, ...preservedManual];
}

// 1-second authoritative game timer loop
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (now > room.expiresAt + 60 * 60 * 1000 && room.clients.size === 0) {
      rooms.delete(code);
      continue;
    }
    if (room.phase === 'countdown') {
      if (room.countdownRemaining > 1) {
        room.countdownRemaining -= 1;
        broadcastRoomState(room, { type: 'COUNTDOWN_TICK', payload: room.countdownRemaining });
      } else {
        room.countdownRemaining = 0;
        setupQuestionRound(room, room.currentQuestionIndex < 0 ? 0 : room.currentQuestionIndex);
        broadcastRoomState(room, { type: 'ROUND_STARTED' });
      }
    } else if (room.phase === 'question' && room.questionEndsAt && now >= room.questionEndsAt) {
      finalizeCurrentQuestionRound(room);
      broadcastRoomState(room, { type: 'TIME_UP' });
    }
  }
}, 1000);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  // Verify Firebase ID token for Teacher HTTP routes
  async function verifyTeacher(req: express.Request): Promise<{ uid: string; email: string; name: string } | null> {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) return null;
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      return {
        uid: decoded.uid,
        email: decoded.email || '',
        name: decoded.name || decoded.email || 'Guru KMK',
      };
    } catch {
      return null;
    }
  }

  // Create a live Battle Room (Teacher only)
  app.post('/api/rooms', async (req, res) => {
    const teacher = await verifyTeacher(req);
    if (!teacher) {
      res.status(401).json({ error: 'Pengesahan guru diperlukan.' });
      return;
    }

    const { config, questions, customTeamNames } = req.body as {
      config?: RoomConfig;
      questions?: QuestionItem[];
      customTeamNames?: string[];
    };

    if (!config || !Array.isArray(questions) || questions.length === 0) {
      res.status(400).json({ error: 'Konfigurasi bilik dan sekurang-kurangnya 1 soalan diperlukan.' });
      return;
    }

    const teamCount = Math.max(2, Math.min(12, Number(config.teamCount) || 4));
    const code = generateRoomCode();
    const roomId = `room_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    const teams: TeamState[] = [];
    for (let i = 0; i < teamCount; i++) {
      const preset = TEAM_PRESETS[i % TEAM_PRESETS.length];
      const customName = customTeamNames?.[i]?.trim();
      teams.push({
        id: `team-${i + 1}`,
        presetId: preset.id,
        name: customName && customName.length > 0 ? customName : preset.name,
        motto: preset.motto,
        primaryColor: preset.primaryColor,
        secondaryColor: preset.secondaryColor,
        avatarImage: preset.avatarImage,
        crestGlyph: preset.crestGlyph,
        captainId: null,
        memberIds: [],
        score: 0,
        lives: 3,
        maxLives: 3,
        correctCount: 0,
        wrongCount: 0,
        streak: 0,
        bestStreak: 0,
        rank: i + 1,
        previousRank: i + 1,
        powerUps: {
          double_points: 0,
          shield: 0,
          hint: 0,
          extra_time: 0,
          second_chance: 0,
        },
        activePowerUps: [],
        badges: [],
        totalResponseMs: 0,
        answeredCount: 0,
      });
    }

    const room: InternalRoom = {
      roomId,
      code,
      expiresAt: Date.now() + 4 * 60 * 60 * 1000, // 4 hours validity
      teacherUid: teacher.uid,
      teacherName: teacher.name,
      config: {
        ...config,
        teamCount,
      },
      questions,
      phase: 'lobby',
      countdownRemaining: 0,
      currentQuestionIndex: -1,
      questionStartedAt: null,
      questionEndsAt: null,
      pausedRemainingMs: null,
      extraTimeAddedSec: 0,
      activeWarriorByTeam: {},
      duelTeamIds: [],
      mysteryBoxByTeam: {},
      teamHintsUnlocked: {},
      teams,
      participants: new Map(),
      submissionsByQuestion: new Map(),
      secondChanceUsed: new Set(),
      teamChats: {},
      questionAnalytics: new Map(),
      awards: [],
      reflections: [],
      clients: new Set(),
    };

    rooms.set(code, room);
    res.json({
      roomId: room.roomId,
      code: room.code,
      expiresAt: room.expiresAt,
      state: buildPublicState(room, 'teacher', null),
    });
  });

  // Public check before student joins (no questions/answers exposed)
  app.get('/api/rooms/:code/check', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Kod pertandingan tidak ditemui atau telah tamat.' });
      return;
    }
    if (Date.now() > room.expiresAt) {
      res.status(410).json({ error: 'Tempoh sah kod pertandingan ini telah tamat.' });
      return;
    }
    res.json({
      code: room.code,
      title: room.config.title,
      topic: room.config.topic,
      semester: room.config.semester,
      mode: room.config.mode,
      teacherName: room.teacherName,
      groupingMode: room.config.groupingMode,
      maxMembersPerTeam: room.config.maxMembersPerTeam,
      phase: room.phase,
      teams: room.teams.map((t) => ({
        id: t.id,
        name: t.name,
        motto: t.motto,
        primaryColor: t.primaryColor,
        secondaryColor: t.secondaryColor,
        avatarImage: t.avatarImage,
        crestGlyph: t.crestGlyph,
        memberCount: t.memberIds.length,
      })),
    });
  });

  // Delete live room from memory (Teacher only)
  app.delete('/api/rooms/:code', async (req, res) => {
    const teacher = await verifyTeacher(req);
    if (!teacher) {
      res.status(401).json({ error: 'Pengesahan guru diperlukan.' });
      return;
    }
    const code = String(req.params.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (room && room.teacherUid === teacher.uid) {
      for (const client of room.clients) {
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.send(JSON.stringify({ type: 'ROOM_CLOSED' }));
        }
      }
      rooms.delete(code);
    }
    res.json({ ok: true });
  });

  wss.on('connection', (ws) => {
    let clientMeta: ClientMeta | null = null;

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (!msg || typeof msg.type !== 'string') return;

        // 1. Teacher handshake
        if (msg.type === 'TEACHER_CONNECT') {
          const code = String(msg.roomCode || '').trim().toUpperCase();
          const room = rooms.get(code);
          if (!room) {
            ws.send(JSON.stringify({ type: 'ERROR', error: 'Bilik tidak ditemui.' }));
            return;
          }
          try {
            const decoded = await adminAuth.verifyIdToken(String(msg.idToken || ''));
            if (decoded.uid !== room.teacherUid) {
              ws.send(JSON.stringify({ type: 'ERROR', error: 'Akses ditolak: anda bukan guru hos bilik ini.' }));
              return;
            }
          } catch {
            ws.send(JSON.stringify({ type: 'ERROR', error: 'Token pengesahan guru tidak sah.' }));
            return;
          }

          if (clientMeta) room.clients.delete(clientMeta);
          clientMeta = {
            ws,
            role: 'teacher',
            roomCode: code,
            userId: room.teacherUid,
            teamId: null,
          };
          room.clients.add(clientMeta);
          ws.send(JSON.stringify({ type: 'CONNECTED', role: 'teacher', state: buildPublicState(room, 'teacher', null) }));
          return;
        }

        // 2. Student join or reconnect
        if (msg.type === 'STUDENT_JOIN') {
          const code = String(msg.roomCode || '').trim().toUpperCase();
          const room = rooms.get(code);
          if (!room || Date.now() > room.expiresAt) {
            ws.send(JSON.stringify({ type: 'ERROR', error: 'Kod pertandingan tidak sah atau telah tamat tempoh.' }));
            return;
          }

          const providedToken = typeof msg.sessionToken === 'string' ? msg.sessionToken : '';
          let participant: (StudentParticipant & { sessionToken: string }) | undefined;

          if (providedToken) {
            for (const p of room.participants.values()) {
              if (p.sessionToken === providedToken) {
                participant = p;
                break;
              }
            }
          }

          if (participant) {
            participant.online = true;
            if (typeof msg.avatarId === 'string' && msg.avatarId) {
              participant.avatarId = msg.avatarId;
            }
          } else {
            const name = String(msg.name || '').trim().slice(0, 40);
            if (!name) {
              ws.send(JSON.stringify({ type: 'ERROR', error: 'Sila masukkan nama anda.' }));
              return;
            }
            const id = `stu_${crypto.randomBytes(4).toString('hex')}`;
            const sessionToken = crypto.randomBytes(16).toString('hex');

            // Assign team
            let chosenTeam: TeamState | undefined;
            if (room.config.groupingMode === 'student_choice' && typeof msg.preferredTeamId === 'string') {
              const candidate = room.teams.find((t) => t.id === msg.preferredTeamId);
              if (candidate && candidate.memberIds.length < room.config.maxMembersPerTeam) {
                chosenTeam = candidate;
              }
            }
            if (!chosenTeam) {
              chosenTeam = [...room.teams].sort((a, b) => a.memberIds.length - b.memberIds.length)[0];
            }

            participant = {
              id,
              name,
              avatarId: String(msg.avatarId || chosenTeam.presetId),
              teamId: chosenTeam.id,
              ready: false,
              online: true,
              joinedAt: Date.now(),
              individualCorrect: 0,
              individualPoints: 0,
              answersSubmitted: 0,
              sessionToken,
            };

            room.participants.set(id, participant);
            chosenTeam.memberIds.push(id);
            if (!chosenTeam.captainId) chosenTeam.captainId = id;
          }

          if (clientMeta) room.clients.delete(clientMeta);
          clientMeta = {
            ws,
            role: 'student',
            roomCode: code,
            userId: participant.id,
            teamId: participant.teamId,
          };
          room.clients.add(clientMeta);

          ws.send(
            JSON.stringify({
              type: 'CONNECTED',
              role: 'student',
              studentId: participant.id,
              sessionToken: participant.sessionToken,
              state: buildPublicState(room, 'student', participant.teamId),
            })
          );
          broadcastRoomState(room, { type: 'PARTICIPANT_JOINED', payload: participant.name });
          return;
        }

        if (!clientMeta) return;
        const room = rooms.get(clientMeta.roomCode);
        if (!room) return;

        // 3. Teacher Actions
        if (clientMeta.role === 'teacher') {
          switch (msg.type) {
            case 'RANDOMIZE_TEAMS': {
              const allIds = Array.from(room.participants.keys());
              for (let i = allIds.length - 1; i > 0; i--) {
                const j = crypto.randomInt(0, i + 1);
                [allIds[i], allIds[j]] = [allIds[j], allIds[i]];
              }
              room.teams.forEach((t) => {
                t.memberIds = [];
                t.captainId = null;
              });
              allIds.forEach((sid, idx) => {
                const team = room.teams[idx % room.teams.length];
                team.memberIds.push(sid);
                if (!team.captainId) team.captainId = sid;
                const p = room.participants.get(sid);
                if (p) p.teamId = team.id;
              });
              for (const c of room.clients) {
                if (c.role === 'student') {
                  c.teamId = room.participants.get(c.userId)?.teamId || null;
                }
              }
              broadcastRoomState(room, { type: 'TEAMS_UPDATED' });
              break;
            }
            case 'MOVE_STUDENT_TEAM': {
              const { studentId, targetTeamId } = msg;
              const p = room.participants.get(studentId);
              const targetTeam = room.teams.find((t) => t.id === targetTeamId);
              if (!p || !targetTeam) break;
              room.teams.forEach((t) => {
                t.memberIds = t.memberIds.filter((id) => id !== studentId);
                if (t.captainId === studentId) t.captainId = t.memberIds[0] || null;
              });
              targetTeam.memberIds.push(studentId);
              if (!targetTeam.captainId) targetTeam.captainId = studentId;
              p.teamId = targetTeam.id;
              for (const c of room.clients) {
                if (c.userId === studentId) c.teamId = targetTeam.id;
              }
              broadcastRoomState(room, { type: 'TEAMS_UPDATED' });
              break;
            }
            case 'RENAME_TEAM': {
              const team = room.teams.find((t) => t.id === msg.teamId);
              const nextName = String(msg.name || '').trim().slice(0, 48);
              if (team && nextName) {
                team.name = nextName;
                broadcastRoomState(room);
              }
              break;
            }
            case 'SET_MODE': {
              const modeExists = BATTLE_MODES.some((m) => m.id === msg.mode);
              if (modeExists) {
                room.config.mode = msg.mode;
                broadcastRoomState(room, { type: 'MODE_CHANGED', payload: msg.mode });
              }
              break;
            }
            case 'TOGGLE_GAMIFICATION': {
              room.config.gamification.enabled = Boolean(msg.enabled);
              broadcastRoomState(room);
              break;
            }
            case 'START_MATCH': {
              room.currentQuestionIndex = 0;
              room.phase = 'countdown';
              room.countdownRemaining = 3;
              broadcastRoomState(room, { type: 'COUNTDOWN_START' });
              break;
            }
            case 'PAUSE_MATCH': {
              if (room.phase === 'question' && room.questionEndsAt) {
                room.pausedRemainingMs = Math.max(1000, room.questionEndsAt - Date.now());
                room.phase = 'paused';
                broadcastRoomState(room, { type: 'MATCH_PAUSED' });
              }
              break;
            }
            case 'RESUME_MATCH': {
              if (room.phase === 'paused') {
                const rem = room.pausedRemainingMs ?? room.config.questionTimeSec * 1000;
                room.questionEndsAt = Date.now() + rem;
                room.pausedRemainingMs = null;
                room.phase = 'question';
                broadcastRoomState(room, { type: 'MATCH_RESUMED' });
              }
              break;
            }
            case 'REVEAL_ANSWER': {
              finalizeCurrentQuestionRound(room);
              broadcastRoomState(room, { type: 'ANSWER_REVEALED' });
              break;
            }
            case 'NEXT_QUESTION': {
              const nextIdx = room.currentQuestionIndex + 1;
              if (nextIdx >= room.questions.length) {
                room.phase = 'finished';
                room.awards = computeAutomaticAwards(room);
                broadcastRoomState(room, { type: 'MATCH_FINISHED' });
              } else {
                setupQuestionRound(room, nextIdx);
                broadcastRoomState(room, { type: 'ROUND_STARTED' });
              }
              break;
            }
            case 'GRADE_SUBMISSION': {
              const { questionId, teamId, isCorrect, justificationBonus, teacherFeedback } = msg;
              const q = room.questions.find((item) => item.id === questionId);
              const subMap = room.submissionsByQuestion.get(questionId);
              const sub = subMap?.get(teamId);
              const team = room.teams.find((t) => t.id === teamId);
              if (!q || !sub || !team) break;

              // Reverse prior points if re-graded cleanly (prevents double counting!)
              if (sub.pointsAwarded > 0) {
                team.score = Math.max(0, team.score - sub.pointsAwarded);
                sub.pointsAwarded = 0;
              }
              if (sub.justificationBonus > 0) {
                team.score = Math.max(0, team.score - sub.justificationBonus);
                sub.justificationBonus = 0;
              }
              if (sub.isCorrect === true) team.correctCount = Math.max(0, team.correctCount - 1);
              if (sub.isCorrect === false) team.wrongCount = Math.max(0, team.wrongCount - 1);

              sub.isCorrect = Boolean(isCorrect);
              sub.teacherFeedback = String(teacherFeedback || '').slice(0, 300);

              applyScoreForSubmission(room, q, team, sub);

              const jBonus = Math.max(0, Math.min(room.config.scoring.justifyBonusMax, Number(justificationBonus) || 0));
              if (jBonus > 0) {
                sub.justificationBonus = jBonus;
                team.score += jBonus;
                const student = room.participants.get(sub.studentId);
                if (student) student.individualPoints += jBonus;
              }

              recomputeRanks(room);
              broadcastRoomState(room, { type: 'SUBMISSION_GRADED', payload: { teamName: team.name } });
              break;
            }
            case 'AWARD_BONUS_POINTS': {
              const { teamId, delta, reason } = msg;
              const team = room.teams.find((t) => t.id === teamId);
              const numericDelta = Math.max(-500, Math.min(500, Math.round(Number(delta) || 0)));
              if (team && numericDelta !== 0) {
                team.score = Math.max(0, team.score + numericDelta);
                recomputeRanks(room);
                broadcastRoomState(room, {
                  type: 'BONUS_AWARDED',
                  payload: { teamName: team.name, delta: numericDelta, reason: String(reason || 'Penilaian Guru') },
                });
              }
              break;
            }
            case 'ASSIGN_SPECIAL_AWARD': {
              const { key, title, subtitle, teamId, metric } = msg;
              const team = room.teams.find((t) => t.id === teamId);
              if (!team) break;
              const existingIdx = room.awards.findIndex((a) => a.key === key);
              const entry: SpecialAward = {
                key: String(key),
                title: String(title),
                subtitle: String(subtitle),
                teamId: team.id,
                teamName: team.name,
                metric: String(metric || 'Pilihan Guru'),
              };
              if (existingIdx >= 0) room.awards[existingIdx] = entry;
              else room.awards.push(entry);
              broadcastRoomState(room);
              break;
            }
            case 'END_MATCH': {
              if (room.phase === 'question' || room.phase === 'paused') {
                finalizeCurrentQuestionRound(room);
              }
              room.phase = 'finished';
              room.awards = computeAutomaticAwards(room);
              broadcastRoomState(room, { type: 'MATCH_FINISHED' });
              break;
            }
          }
          return;
        }

        // 4. Student Actions
        if (clientMeta.role === 'student') {
          const student = room.participants.get(clientMeta.userId);
          if (!student || !student.teamId) return;
          const team = room.teams.find((t) => t.id === student.teamId);
          if (!team) return;

          switch (msg.type) {
            case 'TOGGLE_READY': {
              student.ready = !student.ready;
              broadcastRoomState(room);
              break;
            }
            case 'SWITCH_TEAM': {
              if (room.phase !== 'lobby' || room.config.groupingMode !== 'student_choice') break;
              const target = room.teams.find((t) => t.id === msg.teamId);
              if (!target || target.memberIds.length >= room.config.maxMembersPerTeam) break;
              team.memberIds = team.memberIds.filter((id) => id !== student.id);
              if (team.captainId === student.id) team.captainId = team.memberIds[0] || null;
              target.memberIds.push(student.id);
              if (!target.captainId) target.captainId = student.id;
              student.teamId = target.id;
              clientMeta.teamId = target.id;
              broadcastRoomState(room);
              break;
            }
            case 'SEND_TEAM_CHAT': {
              const text = String(msg.text || '').trim().slice(0, 300);
              if (!text) break;
              if (!room.teamChats[team.id]) room.teamChats[team.id] = [];
              room.teamChats[team.id].push({
                id: crypto.randomBytes(4).toString('hex'),
                senderId: student.id,
                senderName: student.name,
                text,
                timestamp: Date.now(),
              });
              if (room.teamChats[team.id].length > 50) {
                room.teamChats[team.id] = room.teamChats[team.id].slice(-50);
              }
              broadcastRoomState(room);
              break;
            }
            case 'BUY_POWERUP': {
              if (!room.config.gamification.enabled || !room.config.gamification.powerUpShopEnabled) break;
              const item = POWER_UP_CATALOG.find((p) => p.id === msg.powerUpId);
              if (!item || team.score < item.cost) {
                ws.send(JSON.stringify({ type: 'ERROR', error: 'Mata tidak mencukupi untuk membeli kuasa ini.' }));
                break;
              }
              team.score -= item.cost;
              team.powerUps[item.id] = (team.powerUps[item.id] || 0) + 1;
              recomputeRanks(room);
              broadcastRoomState(room, { type: 'POWERUP_BOUGHT', payload: { teamName: team.name, powerUp: item.name } });
              break;
            }
            case 'ACTIVATE_POWERUP': {
              if (!room.config.gamification.enabled || room.phase !== 'question') break;
              const pId = msg.powerUpId as PowerUpId;
              if (!team.powerUps[pId] || team.powerUps[pId] <= 0) break;
              if (team.activePowerUps.includes(pId)) break;

              team.powerUps[pId] -= 1;
              team.activePowerUps.push(pId);

              const q = room.questions[room.currentQuestionIndex];
              if (pId === 'hint' && q) {
                room.teamHintsUnlocked[team.id] = q.hint || 'Teliti kata kunci utama dalam soalan dan konteks teks.';
              }
              if (pId === 'extra_time' && room.questionEndsAt) {
                room.extraTimeAddedSec += 15;
                room.questionEndsAt += 15000;
              }

              broadcastRoomState(room, { type: 'POWERUP_ACTIVATED', payload: { teamName: team.name, powerUpId: pId } });
              break;
            }
            case 'OPEN_MYSTERY_BOX': {
              if (room.config.mode !== 'mystery_box' || room.phase !== 'question') break;
              if (room.mysteryBoxByTeam[team.id]) break;
              const roll = crypto.randomInt(0, 4);
              let outcome: MysteryBoxOutcome;
              if (roll === 0) {
                team.score += 50;
                outcome = { type: 'bonus_points', label: 'Ganjaran Khazanah +50', detail: '+50 mata bonus terus ke papan markah!', pointsDelta: 50 };
              } else if (roll === 1) {
                team.powerUps.hint += 1;
                outcome = { type: 'free_powerup', label: 'Kuasa Petunjuk Percuma', detail: 'Memperoleh 1x Petunjuk percuma.', powerUpId: 'hint' };
              } else if (roll === 2) {
                outcome = { type: 'challenge_2x', label: 'Cabaran Gandakan 2x', detail: 'Jawapan betul pusingan ini digandakan 2x!' };
              } else {
                team.lives = Math.min(team.maxLives, team.lives + 1);
                outcome = { type: 'extra_life', label: 'Nyawa Tambahan', detail: 'Nyawa pasukan dipulihkan +1 (maksimum 3).' };
              }
              room.mysteryBoxByTeam[team.id] = outcome;
              recomputeRanks(room);
              broadcastRoomState(room, { type: 'MYSTERY_OPENED', payload: { teamName: team.name, label: outcome.label } });
              break;
            }
            case 'SUBMIT_ANSWER': {
              if (room.phase !== 'question') break;
              const q = room.questions[room.currentQuestionIndex];
              if (!q) break;

              // Random Warrior enforcement (NHT)
              if (room.config.mode === 'random_warrior') {
                const chosenWarrior = room.activeWarriorByTeam[team.id];
                if (chosenWarrior && chosenWarrior !== student.id) {
                  ws.send(JSON.stringify({ type: 'ERROR', error: 'Hanya Pahlawan Terpilih pusingan ini boleh menghantar jawapan pasukan.' }));
                  break;
                }
              }

              // Duel Battle check
              if (room.config.mode === 'duel' && room.duelTeamIds.length === 2 && !room.duelTeamIds.includes(team.id)) {
                ws.send(JSON.stringify({ type: 'ERROR', error: 'Pusingan Duel ini khusus untuk dua kumpulan yang bertarung.' }));
                break;
              }

              const subMap = room.submissionsByQuestion.get(q.id) || new Map<string, TeamSubmission>();
              room.submissionsByQuestion.set(q.id, subMap);

              const existingSub = subMap.get(team.id);
              const scKey = `${q.id}:${team.id}`;
              const canUseSecondChance =
                existingSub &&
                existingSub.isCorrect === false &&
                team.activePowerUps.includes('second_chance') &&
                !room.secondChanceUsed.has(scKey);

              if (existingSub && !canUseSecondChance) {
                ws.send(JSON.stringify({ type: 'ERROR', error: 'Jawapan kumpulan anda bagi soalan ini telah direkodkan.' }));
                break;
              }

              if (canUseSecondChance) {
                room.secondChanceUsed.add(scKey);
              }

              const answer = String(msg.answer || '').trim().slice(0, 1500);
              const justification = String(msg.justification || '').trim().slice(0, 1000);
              if (!answer) {
                ws.send(JSON.stringify({ type: 'ERROR', error: 'Sila pilih atau tulis jawapan anda.' }));
                break;
              }

              const now = Date.now();
              const elapsedMs = Math.max(200, now - (room.questionStartedAt || now));
              const isCorrect = evaluateObjectiveAnswer(q, answer);

              const sub: TeamSubmission = {
                teamId: team.id,
                studentId: student.id,
                studentName: student.name,
                answer,
                justification: justification || undefined,
                submittedAt: now,
                elapsedMs,
                isCorrect,
                pointsAwarded: 0,
                justificationBonus: 0,
                attemptNumber: existingSub ? 2 : 1,
              };

              subMap.set(team.id, sub);
              if (isCorrect !== null) {
                applyScoreForSubmission(room, q, team, sub);
                recomputeRanks(room);
              }

              broadcastRoomState(room, { type: 'ANSWER_SUBMITTED', payload: team.name });
              break;
            }
            case 'SUBMIT_REFLECTION': {
              const entry: ExitTicketEntry = {
                id: crypto.randomBytes(4).toString('hex'),
                studentId: student.id,
                studentName: student.name,
                teamName: team.name,
                newKnowledge: String(msg.newKnowledge || '').trim().slice(0, 1000),
                unmasteredTopic: String(msg.unmasteredTopic || '').trim().slice(0, 1000),
                teamworkFeedback: String(msg.teamworkFeedback || '').trim().slice(0, 1000),
                actionPlan: String(msg.actionPlan || '').trim().slice(0, 1000),
                createdAt: Date.now(),
              };
              if (!entry.newKnowledge || !entry.unmasteredTopic || !entry.teamworkFeedback || !entry.actionPlan) {
                break;
              }
              // Prevent duplicate reflection per student
              if (!room.reflections.some((r) => r.studentId === student.id)) {
                room.reflections.push(entry);
                broadcastRoomState(room, { type: 'REFLECTION_ADDED', payload: entry });
              }
              break;
            }
          }
        }
      } catch (err) {
        console.error('WebSocket message error:', err);
      }
    });

    ws.on('close', () => {
      if (!clientMeta) return;
      const room = rooms.get(clientMeta.roomCode);
      if (!room) return;
      room.clients.delete(clientMeta);
      if (clientMeta.role === 'student') {
        const p = room.participants.get(clientMeta.userId);
        if (p) {
          p.online = false;
          broadcastRoomState(room);
        }
      }
    });
  });

  // Mount Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`KMK Battle Arena server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
