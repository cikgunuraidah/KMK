export type Semester = '1' | '2' | '3';

export type DifficultyLevel = 'asas' | 'sederhana' | 'tinggi';

export type QuestionType =
  | 'mcq'
  | 'true_false'
  | 'matching'
  | 'fill_blank'
  | 'chronology'
  | 'short_response'
  | 'kbat'
  | 'subjective'
  | 'text_excerpt';

export type BattleMode =
  | 'lightning'
  | 'boss'
  | 'mystery_box'
  | 'duel'
  | 'detective'
  | 'final_showdown'
  | 'random_warrior'
  | 'justify';

export type RoomPhase =
  | 'lobby'
  | 'countdown'
  | 'question'
  | 'round_result'
  | 'paused'
  | 'finished';

export type PowerUpId =
  | 'double_points'
  | 'shield'
  | 'hint'
  | 'extra_time'
  | 'second_chance';

export interface PowerUpCatalogItem {
  id: PowerUpId;
  name: string;
  description: string;
  cost: number;
  accentColor: string;
}

export interface ScoringConfig {
  baseCorrect: number;
  speedBonusMax: number;
  kbatPoints: number;
  justifyBonusMax: number;
  streak3Bonus: number;
  streak5Bonus: number;
  finalShowdownMultiplier: number;
}

export interface GamificationConfig {
  enabled: boolean;
  livesEnabled: boolean;
  powerUpShopEnabled: boolean;
  streakBonusEnabled: boolean;
  comebackModeEnabled: boolean;
  mysteryRewardEnabled: boolean;
}

export interface QuestionItem {
  id: string;
  ownerUid?: string;
  semester: Semester;
  topic: string;
  subtopic?: string;
  difficulty: DifficultyLevel;
  type: QuestionType;
  prompt: string;
  excerpt?: string;
  imageUrl?: string;
  options?: string[];
  correctAnswer: string;
  answerScheme?: string;
  explanation?: string;
  hint?: string;
  points: number;
  isDemo: boolean;
}

export interface SanitizedQuestion {
  id: string;
  semester: Semester;
  topic: string;
  subtopic?: string;
  difficulty: DifficultyLevel;
  type: QuestionType;
  prompt: string;
  excerpt?: string;
  imageUrl?: string;
  options?: string[];
  points: number;
  isDemo: boolean;
  // Note: correctAnswer, answerScheme, explanation, and hint are NEVER sent prematurely.
  // Hint is only sent to a team if they activate the 'hint' power-up!
}

export interface TeamPreset {
  id: string;
  name: string;
  title: string;
  motto: string;
  primaryColor: string;
  secondaryColor: string;
  avatarImage?: string;
  crestGlyph: string;
}

export interface TeamChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface StudentParticipant {
  id: string;
  name: string;
  avatarId: string;
  teamId: string | null;
  ready: boolean;
  online: boolean;
  joinedAt: number;
  individualCorrect: number;
  individualPoints: number;
  answersSubmitted: number;
}

export interface TeamState {
  id: string;
  presetId: string;
  name: string;
  motto: string;
  primaryColor: string;
  secondaryColor: string;
  avatarImage?: string;
  crestGlyph: string;
  captainId: string | null;
  memberIds: string[];
  score: number;
  lives: number;
  maxLives: number;
  correctCount: number;
  wrongCount: number;
  streak: number;
  bestStreak: number;
  rank: number;
  previousRank: number;
  powerUps: Record<PowerUpId, number>;
  activePowerUps: PowerUpId[];
  badges: string[];
  totalResponseMs: number;
  answeredCount: number;
}

export interface TeamSubmission {
  teamId: string;
  studentId: string;
  studentName: string;
  answer: string;
  justification?: string;
  submittedAt: number;
  elapsedMs: number;
  isCorrect: boolean | null; // null = pending teacher subjective grading
  pointsAwarded: number;
  justificationBonus: number;
  teacherFeedback?: string;
  attemptNumber: number;
}

export interface MysteryBoxOutcome {
  type: 'bonus_points' | 'free_powerup' | 'challenge_2x' | 'extra_life';
  label: string;
  detail: string;
  powerUpId?: PowerUpId;
  pointsDelta?: number;
}

export interface QuestionAnalyticsSummary {
  questionId: string;
  topic: string;
  type: QuestionType;
  prompt: string;
  totalAttempts: number;
  correctAttempts: number;
  wrongAttempts: number;
  avgElapsedMs: number;
}

export interface SpecialAward {
  key: string;
  title: string;
  subtitle: string;
  teamId: string;
  teamName: string;
  metric: string;
}

export interface ExitTicketEntry {
  id: string;
  studentId: string;
  studentName: string;
  teamName: string;
  newKnowledge: string;
  unmasteredTopic: string;
  teamworkFeedback: string;
  actionPlan: string;
  createdAt: number;
}

export interface RoomConfig {
  title: string;
  topic: string;
  semester: Semester;
  mode: BattleMode;
  teamCount: number;
  maxMembersPerTeam: number;
  groupingMode: 'manual' | 'random' | 'student_choice';
  questionTimeSec: number;
  scoring: ScoringConfig;
  gamification: GamificationConfig;
}

export interface PublicRoomState {
  roomId: string;
  code: string;
  expiresAt: number;
  teacherName: string;
  config: RoomConfig;
  phase: RoomPhase;
  countdownRemaining: number;
  currentQuestionIndex: number;
  totalQuestions: number;
  currentQuestion: SanitizedQuestion | null;
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  extraTimeAddedSec: number;
  activeWarriorByTeam: Record<string, string>; // For Random Warrior mode
  duelTeamIds: string[]; // For Duel Battle mode (2 teams)
  mysteryBoxByTeam: Record<string, MysteryBoxOutcome>;
  teamHintsUnlocked: Record<string, string>;
  teams: TeamState[];
  participants: StudentParticipant[];
  submittedTeamIds: string[];
  revealedResult: {
    questionId: string;
    correctAnswer: string;
    answerScheme: string;
    explanation: string;
    submissions: TeamSubmission[];
  } | null;
  teamChats: Record<string, TeamChatMessage[]>;
  questionAnalytics: QuestionAnalyticsSummary[];
  awards: SpecialAward[];
  reflections: ExitTicketEntry[];
}
