import { motion } from 'motion/react';
import {
  BookOpen,
  Gamepad2,
  Music,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BATTLE_MODES, TEAM_PRESETS } from '../data/teamPresets.ts';
import { TeamCrest } from './TeamCrest.tsx';

interface LandingPageProps {
  onTeacherEnter: () => void;
  onStudentEnter: () => void;
  onOpenGuide: () => void;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  teacherSigningIn: boolean;
  teacherUserEmail?: string | null;
}

export function LandingPage({
  onTeacherEnter,
  onStudentEnter,
  onOpenGuide,
  musicEnabled,
  sfxEnabled,
  onToggleMusic,
  onToggleSfx,
  teacherSigningIn,
  teacherUserEmail,
}: LandingPageProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#060B18] text-slate-100 relative overflow-hidden">
      {/* Subtle animated atmospheric backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <img
          src="/src/assets/images/hero_arena_backdrop_1796699605797.jpg"
          alt="Latar Arena KMK Battle"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-25 scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#060B18]/85 via-[#060B18]/78 to-[#060B18]" />
        <div className="absolute -top-32 left-1/4 w-[520px] h-[520px] rounded-full bg-sky-500/12 blur-[120px] animate-arena-pulse" />
        <div className="absolute bottom-0 right-1/4 w-[480px] h-[480px] rounded-full bg-purple-600/12 blur-[120px] animate-arena-pulse" />
      </div>

      {/* 3-Zone Top Bar */}
      <header className="relative z-20 border-b border-slate-800/80 bg-[#060B18]/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#utama"
            className="font-display text-lg md:text-xl font-bold tracking-wider text-white whitespace-nowrap shrink-0"
          >
            KMK BATTLE ARENA
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a href="#mod-pertandingan" className="hover:text-sky-400 transition-colors whitespace-nowrap shrink-0">
              Mod Arena
            </a>
            <a href="#kumpulan-sastera" className="hover:text-sky-400 transition-colors whitespace-nowrap shrink-0">
              Kumpulan
            </a>
            <button
              type="button"
              onClick={onOpenGuide}
              className="hover:text-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Panduan
            </button>
            <button
              type="button"
              onClick={onToggleMusic}
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {musicEnabled ? 'Muzik: Aktif' : 'Muzik: Senyap'}
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onStudentEnter}
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs md:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sertai Pertandingan
            </button>
          </div>
        </div>
      </header>

      {/* Hero Stage */}
      <main id="utama" className="relative z-10 flex-1">
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-7 space-y-6"
            >
              <div className="flex flex-wrap items-center gap-3 text-xs md:text-sm text-sky-300 font-medium tracking-wide">
                <span>Kesusasteraan Melayu Komunikatif (KMK) STPM</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-amber-300">Pedagogi TGT &amp; NHT</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.08] text-balance">
                KMK BATTLE <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-400">ARENA</span>
              </h1>

              <p className="text-lg sm:text-xl font-semibold text-amber-300 tracking-wide">
                Think Together, Battle Together, Win Together
              </p>

              <p className="text-slate-300 text-base leading-relaxed max-w-2xl">
                Daripada kelas biasa kepada arena pembelajaran. Platform pertandingan akademik berbilang pengguna secara langsung untuk pelajar Tingkatan 6 menguasai puisi, prosa, pengurusan sastera, multimedia dan penulisan kreatif secara kolaboratif.
              </p>

              {/* Primary Actions */}
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={onTeacherEnter}
                  disabled={teacherSigningIn}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-bold text-sm md:text-base shadow-lg shadow-amber-500/20 transition-transform active:scale-[0.98] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-5 h-5" />
                  {teacherSigningIn
                    ? 'Mengesahkan Akaun Guru...'
                    : teacherUserEmail
                      ? 'Masuk Panel Guru'
                      : 'Masuk sebagai Guru'}
                </button>

                <button
                  type="button"
                  onClick={onStudentEnter}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 text-sky-200 font-semibold text-sm md:text-base transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Swords className="w-5 h-5 text-sky-400" />
                  Sertai Pertandingan
                </button>

                <button
                  type="button"
                  onClick={onOpenGuide}
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4 text-purple-400" />
                  Panduan Permainan
                </button>
              </div>

              {/* Audio Controls */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onToggleMusic}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    musicEnabled
                      ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                      : 'bg-slate-900/70 border-slate-700/80 text-slate-300 hover:text-white'
                  }`}
                >
                  <Music className="w-4 h-4" />
                  {musicEnabled ? 'Muzik Epik Melayu: Hidup' : 'Mainkan Muzik Arena'}
                </button>

                <button
                  type="button"
                  onClick={onToggleSfx}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    sfxEnabled
                      ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                      : 'bg-slate-900/70 border-slate-700/80 text-slate-400 hover:text-white'
                  }`}
                >
                  {sfxEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  {sfxEnabled ? 'Kesan Bunyi: Hidup' : 'Kesan Bunyi: Mati'}
                </button>
              </div>
            </motion.div>

            {/* Emblem Focal Anchor */}
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="lg:col-span-5 flex justify-center"
            >
              <div className="arena-glass-gold rounded-3xl p-6 w-full max-w-md neon-gold-ring relative">
                <div className="aspect-square rounded-2xl overflow-hidden bg-slate-950 border border-amber-400/30">
                  <img
                    src="/src/assets/images/emblem_kmk_arena_1796699604244.jpg"
                    alt="Logo Rasmi KMK Battle Arena"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="mt-5 grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-slate-950/75 border border-slate-800 py-3 px-2">
                    <div className="font-display text-lg font-bold text-sky-400 tabular-nums">8</div>
                    <div className="text-xs text-slate-400 mt-0.5">Mod Arena</div>
                  </div>
                  <div className="rounded-xl bg-slate-950/75 border border-slate-800 py-3 px-2">
                    <div className="font-display text-lg font-bold text-amber-400 tabular-nums">12</div>
                    <div className="text-xs text-slate-400 mt-0.5">Pasukan Tokoh</div>
                  </div>
                  <div className="rounded-xl bg-slate-950/75 border border-slate-800 py-3 px-2">
                    <div className="font-display text-lg font-bold text-purple-400 tabular-nums">24+</div>
                    <div className="text-xs text-slate-400 mt-0.5">Soalan STPM</div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 8 Battle Modes Section */}
        <section id="mod-pertandingan" className="border-t border-slate-800/80 bg-[#080E20]/70 py-14">
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="font-display text-2xl md:text-3xl font-bold text-white">
                  Lapan Mod Pertandingan Akademik
                </h2>
                <p className="text-slate-300 text-sm mt-1">
                  Menggabungkan kepantasan, perbincangan kolaboratif TGT &amp; NHT, serta pemikiran kritis KBAT.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Gamepad2 className="w-4 h-4 text-sky-400" />
                <span>Penyegerakan masa nyata merentas peranti</span>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {BATTLE_MODES.map((mode, idx) => (
                <div
                  key={mode.id}
                  className="arena-glass rounded-2xl p-5 hover:border-sky-400/50 transition-colors"
                >
                  <div className="text-xs text-sky-400 font-semibold mb-1.5">
                    0{idx + 1}. {mode.subtitle}
                  </div>
                  <h3 className="font-display text-base font-bold text-white mb-2">
                    {mode.name}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {mode.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Malay Literary Teams Showcase */}
        <section id="kumpulan-sastera" className="border-t border-slate-800/80 py-14">
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="font-display text-2xl md:text-3xl font-bold text-white">
                  Identiti Kumpulan Watak Kesusasteraan Melayu
                </h2>
                <p className="text-slate-300 text-sm mt-1">
                  Setiap pasukan dilengkapi tiga nyawa pemula, kuasa istimewa dan carta kedudukan langsung.
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-amber-400" />
                  12 Tokoh Legenda
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-purple-400" />
                  Kedai Kuasa Istimewa
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  7 Anugerah Khas
                </span>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {TEAM_PRESETS.slice(0, 8).map((team) => (
                <div
                  key={team.id}
                  className="arena-glass rounded-2xl p-4 flex items-center gap-3.5"
                >
                  <TeamCrest
                    name={team.name}
                    primaryColor={team.primaryColor}
                    secondaryColor={team.secondaryColor}
                    avatarImage={team.avatarImage}
                    crestGlyph={team.crestGlyph}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-white truncate">{team.name}</div>
                    <div className="text-xs text-slate-400 truncate">{team.title}</div>
                    <div className="text-[11px] text-amber-300/90 truncate mt-0.5">{team.motto}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer with Developer Info */}
      <footer className="relative z-10 border-t border-slate-800/90 bg-[#040812] py-6">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <div>
            <span className="text-slate-200 font-semibold">KMK Battle Arena</span>
            <span className="mx-2 text-slate-600">·</span>
            <span>Pembangun Idea: <strong className="text-amber-300">Cikgu Nuraidah Mustapah</strong></span>
          </div>
          <div>
            Daripada pelajar pasif kepada pejuang ilmu · Kesusasteraan Melayu Komunikatif STPM
          </div>
        </div>
      </footer>
    </div>
  );
}
