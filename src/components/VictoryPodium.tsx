import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { motion } from 'motion/react';
import { Award, Crown, Flame, Medal, Sparkles, Timer, Users } from 'lucide-react';
import type { SpecialAward, StudentParticipant, TeamState } from '../types/kmk.ts';
import { TeamCrest } from './TeamCrest.tsx';
import { arenaAudio } from '../lib/soundEngine.ts';

interface VictoryPodiumProps {
  teams: TeamState[];
  participants: StudentParticipant[];
  awards: SpecialAward[];
  title: string;
  isTeacher?: boolean;
  onAssignSpecialAward?: (key: string, title: string, subtitle: string, teamId: string) => void;
}

export function VictoryPodium({
  teams,
  participants,
  awards,
  title,
  isTeacher = false,
  onAssignSpecialAward,
}: VictoryPodiumProps) {
  const sorted = [...teams].sort((a, b) => a.rank - b.rank || b.score - a.score);
  const top3 = sorted.slice(0, 3);

  useEffect(() => {
    arenaAudio.playVictory();
    const timer = window.setTimeout(() => {
      void confetti({
        particleCount: 90,
        spread: 75,
        origin: { y: 0.6 },
        colors: ['#F5B942', '#38BDF8', '#A855F7', '#10B981'],
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, []);

  const getMembers = (team: TeamState) =>
    participants.filter((p) => p.teamId === team.id).map((p) => p.name);

  return (
    <div className="space-y-8">
      {/* Championship Header & Trophy */}
      <div className="arena-glass-gold rounded-3xl p-6 md:p-8 text-center relative overflow-hidden">
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="w-28 h-28 mx-auto rounded-2xl overflow-hidden border-2 border-amber-400/60 shadow-xl shadow-amber-500/20">
            <img
              src="/src/assets/images/trophy_grand_champion_1796699606722.jpg"
              alt="Piala Juara KMK Battle Arena"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="text-xs font-semibold tracking-wider text-amber-300">
            PERTANDINGAN TAMAT · KEPUTUSAN RASMI
          </div>
          <h2 className="font-display text-2xl md:text-4xl font-extrabold text-white">
            Juara {title}
          </h2>
          {top3[0] && (
            <p className="text-base text-slate-200">
              Tahniah kepada pasukan <strong className="text-amber-300">{top3[0].name}</strong> dengan{' '}
              <span className="font-mono-tabular font-bold text-sky-300">{top3[0].score}</span> mata!
            </p>
          )}
        </div>
      </div>

      {/* Top 3 Podium */}
      <div className="grid md:grid-cols-3 gap-5 items-end">
        {[top3[1], top3[0], top3[2]].map((team, slotIdx) => {
          if (!team) return <div key={slotIdx} className="hidden md:block" />;
          const isFirst = team.rank === 1;
          const isSecond = team.rank === 2;
          const borderClass = isFirst
            ? 'border-amber-400/70 bg-gradient-to-b from-amber-500/15 to-slate-900/90 md:-translate-y-4'
            : isSecond
              ? 'border-slate-300/50 bg-gradient-to-b from-slate-300/10 to-slate-900/90'
              : 'border-orange-500/50 bg-gradient-to-b from-orange-500/10 to-slate-900/90';

          const members = getMembers(team);

          return (
            <motion.div
              key={team.id}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: slotIdx * 0.12 }}
              className={`rounded-2xl border p-6 text-center space-y-4 ${borderClass}`}
            >
              <div className="flex items-center justify-center gap-2 font-display text-sm font-bold">
                {isFirst ? (
                  <Crown className="w-5 h-5 text-amber-400" />
                ) : (
                  <Medal className={`w-5 h-5 ${isSecond ? 'text-slate-300' : 'text-orange-400'}`} />
                )}
                <span className={isFirst ? 'text-amber-300' : isSecond ? 'text-slate-200' : 'text-orange-300'}>
                  KEDUDUKAN #{team.rank}
                </span>
              </div>

              <div className="flex justify-center">
                <TeamCrest
                  name={team.name}
                  primaryColor={team.primaryColor}
                  secondaryColor={team.secondaryColor}
                  avatarImage={team.avatarImage}
                  crestGlyph={team.crestGlyph}
                  size={isFirst ? 'xl' : 'lg'}
                />
              </div>

              <div>
                <h3 className="font-display text-lg font-bold text-white">{team.name}</h3>
                <div className="font-display text-2xl font-extrabold text-amber-300 font-mono-tabular mt-1">
                  {team.score} <span className="text-xs font-sans font-normal text-slate-400">mata</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs bg-slate-950/60 rounded-xl p-2.5 border border-slate-800">
                <div>
                  <div className="text-slate-400">Betul</div>
                  <div className="font-bold text-emerald-400 font-mono-tabular">{team.correctCount}</div>
                </div>
                <div>
                  <div className="text-slate-400">Rentetan</div>
                  <div className="font-bold text-orange-300 font-mono-tabular">{team.bestStreak}x</div>
                </div>
                <div>
                  <div className="text-slate-400">Purata</div>
                  <div className="font-bold text-sky-300 font-mono-tabular">
                    {team.answeredCount > 0 ? `${(team.totalResponseMs / team.answeredCount / 1000).toFixed(1)}s` : '-'}
                  </div>
                </div>
              </div>

              <div className="text-xs text-slate-300">
                <div className="text-slate-400 mb-1 flex items-center justify-center gap-1">
                  <Users className="w-3.5 h-3.5" /> Ahli Kumpulan
                </div>
                <div className="leading-relaxed">
                  {members.length > 0 ? members.join(', ') : 'Tiada ahli berdaftar'}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Special Awards */}
      <div className="arena-glass rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-400" />
              Anugerah Khas Kejohanan
            </h3>
            <p className="text-xs text-slate-400">
              Anugerah automatik berdasarkan statistik arena dan penilaian pedagogi guru.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {awards.map((award) => (
            <div key={award.key} className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-1.5">
              <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {award.title}
              </div>
              <div className="font-display text-sm font-bold text-white">{award.teamName}</div>
              <div className="text-xs text-slate-400">{award.subtitle}</div>
              <div className="text-xs font-mono-tabular text-sky-300 pt-1">{award.metric}</div>
            </div>
          ))}
        </div>

        {/* Teacher Manual Pedagogical Award Assignment */}
        {isTeacher && onAssignSpecialAward && teams.length > 0 && (
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <div className="text-xs font-semibold text-slate-300">
              Penilaian Guru: Anugerah Strategi, Pemikiran Kritis &amp; Kolaborasi
            </div>
            <div className="grid md:grid-cols-3 gap-3">
              {[
                { key: 'best_strategic', title: 'Best Strategic Team', subtitle: 'Penggunaan Kuasa & Taktik Terbaik' },
                { key: 'critical_thinker', title: 'Critical Thinker', subtitle: 'Hujah KBAT & Justifikasi Paling Bernas' },
                { key: 'best_collaboration', title: 'Best Collaboration', subtitle: 'Kerjasama Kumpulan Terbaik (TGT/NHT)' },
              ].map((cfg) => {
                const current = awards.find((a) => a.key === cfg.key);
                return (
                  <div key={cfg.key} className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 space-y-2">
                    <div className="text-xs font-semibold text-white">{cfg.title}</div>
                    <select
                      value={current?.teamId || ''}
                      onChange={(e) => {
                        if (e.target.value) {
                          onAssignSpecialAward(cfg.key, cfg.title, cfg.subtitle, e.target.value);
                        }
                      }}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-slate-100"
                    >
                      <option value="">Pilih pasukan penerima...</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.score} mata)
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Full Rankings Summary */}
      {sorted.length > 3 && (
        <div className="arena-glass rounded-2xl p-6">
          <h3 className="font-display text-base font-bold text-white mb-4 flex items-center gap-2">
            <Flame className="w-4 h-4 text-sky-400" />
            Senarai Kedudukan Keseluruhan
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Kedudukan</th>
                  <th className="py-2 pr-4">Pasukan</th>
                  <th className="py-2 pr-4 text-right">Markah</th>
                  <th className="py-2 pr-4 text-right">Betul</th>
                  <th className="py-2 pr-4 text-right">Rentetan</th>
                  <th className="py-2 text-right">Purata Masa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {sorted.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 pr-4 font-mono-tabular font-bold text-slate-300">#{t.rank}</td>
                    <td className="py-2.5 pr-4 text-white font-medium">{t.name}</td>
                    <td className="py-2.5 pr-4 text-right font-mono-tabular text-amber-300 font-semibold">{t.score}</td>
                    <td className="py-2.5 pr-4 text-right font-mono-tabular text-emerald-400">{t.correctCount}</td>
                    <td className="py-2.5 pr-4 text-right font-mono-tabular text-orange-300">{t.bestStreak}x</td>
                    <td className="py-2.5 text-right font-mono-tabular text-sky-300 inline-flex items-center justify-end gap-1 w-full">
                      <Timer className="w-3.5 h-3.5" />
                      {t.answeredCount > 0 ? `${(t.totalResponseMs / t.answeredCount / 1000).toFixed(1)}s` : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
