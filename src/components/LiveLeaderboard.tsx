import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, Flame, Heart, Minus, Shield, Sparkles, Trophy } from 'lucide-react';
import type { TeamState } from '../types/kmk.ts';
import { TeamCrest } from './TeamCrest.tsx';

interface LiveLeaderboardProps {
  teams: TeamState[];
  highlightTeamId?: string | null;
  submittedTeamIds?: string[];
  compact?: boolean;
}

export function LiveLeaderboard({
  teams,
  highlightTeamId,
  submittedTeamIds = [],
  compact = false,
}: LiveLeaderboardProps) {
  const sorted = [...teams].sort((a, b) => a.rank - b.rank || b.score - a.score);
  const topScore = Math.max(100, ...sorted.map((t) => t.score));

  const getRankStyle = (rank: number) => {
    if (rank === 1) return 'border-amber-400/60 bg-amber-500/10 text-amber-300';
    if (rank === 2) return 'border-slate-300/50 bg-slate-300/10 text-slate-200';
    if (rank === 3) return 'border-orange-500/50 bg-orange-500/10 text-orange-300';
    return 'border-slate-800 bg-slate-900/70 text-slate-300';
  };

  return (
    <div className="space-y-2.5">
      {sorted.map((team) => {
        const delta = team.previousRank - team.rank;
        const progressPct = Math.min(100, Math.round((team.score / topScore) * 100));
        const powerUpCount = Object.values(team.powerUps).reduce((acc, v) => acc + v, 0);
        const hasSubmitted = submittedTeamIds.includes(team.id);
        const isHighlighted = highlightTeamId === team.id;

        return (
          <motion.div
            key={team.id}
            layout
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className={`rounded-xl border p-3 transition-colors ${getRankStyle(team.rank)} ${
              isHighlighted ? 'ring-2 ring-sky-400' : ''
            }`}
          >
            <div className="flex items-center gap-3">
              {/* Rank & Delta */}
              <div className="w-10 text-center shrink-0">
                <div className="font-display text-lg font-bold tabular-nums">
                  {team.rank === 1 ? (
                    <Trophy className="w-5 h-5 text-amber-400 mx-auto" />
                  ) : (
                    `#${team.rank}`
                  )}
                </div>
                <div className="text-[10px] flex items-center justify-center gap-0.5 mt-0.5">
                  {delta > 0 ? (
                    <span className="text-emerald-400 inline-flex items-center">
                      <ArrowUp className="w-3 h-3" />
                      {delta}
                    </span>
                  ) : delta < 0 ? (
                    <span className="text-rose-400 inline-flex items-center">
                      <ArrowDown className="w-3 h-3" />
                      {Math.abs(delta)}
                    </span>
                  ) : (
                    <Minus className="w-3 h-3 text-slate-500" />
                  )}
                </div>
              </div>

              <TeamCrest
                name={team.name}
                primaryColor={team.primaryColor}
                secondaryColor={team.secondaryColor}
                avatarImage={team.avatarImage}
                crestGlyph={team.crestGlyph}
                size={compact ? 'sm' : 'md'}
              />

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-sm text-white truncate">
                    {team.name}
                    {isHighlighted && (
                      <span className="ml-2 text-[11px] text-sky-400 font-normal">(Pasukan Anda)</span>
                    )}
                  </div>
                  <div className="font-display text-base md:text-lg font-bold text-amber-300 font-mono-tabular shrink-0">
                    {team.score} <span className="text-[11px] font-sans font-normal text-slate-400">mata</span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-1.5 bg-slate-950/80 rounded-full overflow-hidden mt-1.5">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${progressPct}%`,
                      backgroundColor: team.primaryColor,
                    }}
                  />
                </div>

                {/* Metrics Row (unboxed clean metadata) */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1" title="Nyawa Kumpulan">
                      {Array.from({ length: team.maxLives }).map((_, i) => (
                        <Heart
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < team.lives ? 'text-rose-400 fill-rose-400' : 'text-slate-700'
                          }`}
                        />
                      ))}
                      {team.lives === 0 && (
                        <span className="text-amber-300 ml-1">Pemulihan</span>
                      )}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="font-mono-tabular">Betul: {team.correctCount}</span>
                    {team.streak >= 2 && (
                      <>
                        <span className="text-slate-600">·</span>
                        <span className="inline-flex items-center gap-0.5 text-orange-300 font-semibold">
                          <Flame className="w-3.5 h-3.5" />
                          {team.streak}x
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    {team.activePowerUps.includes('shield') && (
                      <span className="inline-flex items-center gap-1 text-sky-300">
                        <Shield className="w-3 h-3" /> Perisai
                      </span>
                    )}
                    {powerUpCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-purple-300 font-mono-tabular">
                        <Sparkles className="w-3 h-3" /> {powerUpCount} kuasa
                      </span>
                    )}
                    {hasSubmitted && (
                      <span className="text-emerald-400 font-medium">Telah Menjawab</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
