import { useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Download,
  Lightbulb,
  MessageSquareHeart,
  Printer,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { ExitTicketEntry, QuestionAnalyticsSummary, StudentParticipant, TeamState } from '../types/kmk.ts';
import type { StoredMatchRecord } from '../lib/firebase.ts';

interface TeacherAnalyticsProps {
  storedMatches: StoredMatchRecord[];
  liveParticipants?: StudentParticipant[];
  liveTeams?: TeamState[];
  liveQuestionAnalytics?: QuestionAnalyticsSummary[];
  liveReflections?: ExitTicketEntry[];
  onLoadReflections: (matchId: string) => Promise<ExitTicketEntry[]>;
  onDeleteMatch: (matchId: string) => Promise<void>;
}

export function TeacherAnalytics({
  storedMatches,
  liveParticipants = [],
  liveTeams = [],
  liveQuestionAnalytics = [],
  liveReflections = [],
  onLoadReflections,
  onDeleteMatch,
}: TeacherAnalyticsProps) {
  const [selectedMatchId, setSelectedMatchId] = useState<string>('live');
  const [loadedReflections, setLoadedReflections] = useState<ExitTicketEntry[]>([]);
  const [loadingReflections, setLoadingReflections] = useState(false);

  const hasLive = liveTeams.length > 0 || liveQuestionAnalytics.length > 0;
  const activeMatch =
    selectedMatchId !== 'live'
      ? storedMatches.find((m) => m.id === selectedMatchId) || null
      : null;

  useEffect(() => {
    if (!hasLive && storedMatches.length > 0 && selectedMatchId === 'live') {
      setSelectedMatchId(storedMatches[0].id);
    }
  }, [hasLive, storedMatches, selectedMatchId]);

  useEffect(() => {
    if (!activeMatch) {
      setLoadedReflections([]);
      return;
    }
    let cancelled = false;
    setLoadingReflections(true);
    void onLoadReflections(activeMatch.id)
      .then((rows) => {
        if (!cancelled) setLoadedReflections(rows);
      })
      .finally(() => {
        if (!cancelled) setLoadingReflections(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeMatch?.id, onLoadReflections]);

  const teamsData = activeMatch
    ? activeMatch.teamsSummary
    : liveTeams.map((t) => ({
        id: t.id,
        name: t.name,
        score: t.score,
        rank: t.rank,
        correctCount: t.correctCount,
        wrongCount: t.wrongCount,
        bestStreak: t.bestStreak,
        avgResponseSec: t.answeredCount > 0 ? Number((t.totalResponseMs / t.answeredCount / 1000).toFixed(1)) : 0,
      }));

  const qAnalytics = activeMatch ? activeMatch.questionAnalytics : liveQuestionAnalytics;
  const reflections = activeMatch ? loadedReflections : liveReflections;

  const totalCorrect = teamsData.reduce((s, t) => s + t.correctCount, 0);
  const totalWrong = teamsData.reduce((s, t) => s + t.wrongCount, 0);
  const totalAttempts = totalCorrect + totalWrong;
  const correctPct = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;
  const wrongPct = totalAttempts > 0 ? 100 - correctPct : 0;

  const avgResponseSec =
    teamsData.length > 0
      ? (teamsData.reduce((s, t) => s + t.avgResponseSec, 0) / teamsData.length).toFixed(1)
      : '0.0';

  // Topic Mastery Analysis
  const topicMap = new Map<string, { correct: number; total: number }>();
  for (const qa of qAnalytics) {
    const prev = topicMap.get(qa.topic) || { correct: 0, total: 0 };
    prev.correct += qa.correctAttempts;
    prev.total += qa.correctAttempts + qa.wrongAttempts;
    topicMap.set(qa.topic, prev);
  }
  const topicBreakdown = Array.from(topicMap.entries()).map(([topic, stat]) => ({
    topic,
    pct: stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0,
    total: stat.total,
  }));
  const masteredTopics = topicBreakdown.filter((t) => t.pct >= 70);
  const unmasteredTopics = topicBreakdown.filter((t) => t.pct < 70);

  const hardestQuestions = [...qAnalytics]
    .sort((a, b) => {
      const accA = a.totalAttempts > 0 ? a.correctAttempts / a.totalAttempts : 0;
      const accB = b.totalAttempts > 0 ? b.correctAttempts / b.totalAttempts : 0;
      return accA - accB;
    })
    .slice(0, 4);

  const maxTeamScore = Math.max(100, ...teamsData.map((t) => t.score));

  // Donut stroke dasharray
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const correctArc = (correctPct / 100) * circumference;

  const handleExportCsv = () => {
    const lines = [
      'Jenis,Nama/Topik,Markah/Peratus,Betul,Salah,PurataMasa(s)',
      ...teamsData.map(
        (t) => `"Kumpulan","${t.name.replace(/"/g, '""')}",${t.score},${t.correctCount},${t.wrongCount},${t.avgResponseSec}`
      ),
      ...topicBreakdown.map((tb) => `"Topik","${tb.topic.replace(/"/g, '""')}",${tb.pct}%,${tb.total},0,0`),
      ...reflections.map(
        (r) =>
          `"Refleksi","${r.studentName} (${r.teamName})","Ilmu: ${r.newKnowledge.replace(/"/g, '""')} | Belum Kuasai: ${r.unmasteredTopic.replace(/"/g, '""')}",0,0,0`
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan_analitik_kmk_${activeMatch?.roomCode || 'semasa'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Match Selector & Report Actions */}
      <div className="arena-glass rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-slate-300">Sumber Data Analitik:</span>
          <select
            value={selectedMatchId}
            onChange={(e) => setSelectedMatchId(e.target.value)}
            className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white min-w-[240px]"
          >
            {hasLive && <option value="live">Sesi Pertandingan Semasa (Langsung)</option>}
            {storedMatches.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title} · Kod {m.roomCode} ({m.status})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-100 cursor-pointer"
          >
            <Download className="w-4 h-4 text-sky-400" />
            Eksport CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-100 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-amber-400" />
            Cetak Laporan
          </button>
          {activeMatch && (
            <button
              type="button"
              onClick={() => void onDeleteMatch(activeMatch.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-xs font-medium text-rose-300 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Padam Rekod
            </button>
          )}
        </div>
      </div>

      {teamsData.length === 0 && qAnalytics.length === 0 ? (
        <div className="arena-glass rounded-2xl p-10 text-center text-sm text-slate-400">
          Belum ada data pertandingan untuk dianalisis. Cipta dan jalankan satu sesi pertandingan untuk melihat carta pencapaian dan refleksi pelajar.
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="arena-glass rounded-2xl p-4">
              <div className="text-xs text-slate-400">Ketepatan Keseluruhan</div>
              <div className="font-display text-2xl font-bold text-emerald-400 font-mono-tabular mt-1">
                {correctPct}%
              </div>
              <div className="text-xs text-slate-400 mt-1">{totalCorrect} betul · {totalWrong} salah</div>
            </div>
            <div className="arena-glass rounded-2xl p-4">
              <div className="text-xs text-slate-400">Purata Masa Menjawab</div>
              <div className="font-display text-2xl font-bold text-sky-400 font-mono-tabular mt-1">
                {avgResponseSec}s
              </div>
              <div className="text-xs text-slate-400 mt-1">Setiap pusingan</div>
            </div>
            <div className="arena-glass rounded-2xl p-4">
              <div className="text-xs text-slate-400">Tahap Penyertaan</div>
              <div className="font-display text-2xl font-bold text-amber-300 font-mono-tabular mt-1">
                {activeMatch ? activeMatch.participantCount : liveParticipants.length}
              </div>
              <div className="text-xs text-slate-400 mt-1">Pelajar aktif</div>
            </div>
            <div className="arena-glass rounded-2xl p-4">
              <div className="text-xs text-slate-400">Refleksi Diterima</div>
              <div className="font-display text-2xl font-bold text-purple-300 font-mono-tabular mt-1">
                {reflections.length}
              </div>
              <div className="text-xs text-slate-400 mt-1">Exit Ticket pelajar</div>
            </div>
          </div>

          {/* Interactive Donut & Team Performance Bar Charts */}
          <div className="grid lg:grid-cols-12 gap-5">
            {/* Donut Chart */}
            <div className="lg:col-span-4 arena-glass rounded-2xl p-5 flex flex-col items-center justify-center space-y-4">
              <h3 className="font-display text-sm font-bold text-white self-start">
                Nisbah Ketepatan Jawapan
              </h3>
              <div className="relative w-40 h-40 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 112 112">
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke="rgba(244,63,94,0.35)"
                    strokeWidth="12"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="12"
                    strokeDasharray={`${correctArc} ${circumference}`}
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-2xl font-bold text-white font-mono-tabular">
                    {correctPct}%
                  </span>
                  <span className="text-[11px] text-slate-400">Betul</span>
                </div>
              </div>
              <div className="flex items-center gap-5 text-xs">
                <span className="text-emerald-300">Betul: {correctPct}%</span>
                <span className="text-rose-300">Salah: {wrongPct}%</span>
              </div>
            </div>

            {/* Bar Chart: Team Performance */}
            <div className="lg:col-span-8 arena-glass rounded-2xl p-5 space-y-4">
              <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-sky-400" />
                Prestasi Kumpulan (Markah &amp; Ketepatan)
              </h3>
              <div className="space-y-3">
                {[...teamsData]
                  .sort((a, b) => b.score - a.score)
                  .map((t) => {
                    const widthPct = Math.max(4, Math.round((t.score / maxTeamScore) * 100));
                    return (
                      <div key={t.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-100">{t.name}</span>
                          <span className="font-mono-tabular text-amber-300 font-semibold">
                            {t.score} mata · {t.correctCount} betul · {t.avgResponseSec}s
                          </span>
                        </div>
                        <div className="w-full h-3 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-amber-400 transition-all duration-300"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>

          {/* Topic Mastery, Hardest Questions & Pedagogical Recommendations */}
          <div className="grid lg:grid-cols-2 gap-5">
            <div className="arena-glass rounded-2xl p-5 space-y-4">
              <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                Penguasaan Topik &amp; Cadangan Intervensi
              </h3>

              <div className="space-y-2.5 text-xs">
                <div>
                  <div className="text-emerald-300 font-semibold mb-1">Topik Telah Dikuasai (≥70%)</div>
                  {masteredTopics.length > 0 ? (
                    <div className="space-y-1">
                      {masteredTopics.map((t) => (
                        <div key={t.topic} className="flex justify-between bg-emerald-500/10 rounded-lg px-3 py-1.5">
                          <span className="text-slate-100">{t.topic}</span>
                          <span className="font-mono-tabular text-emerald-300 font-semibold">{t.pct}%</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-slate-400">Tiada topik mencapai ≥70% lagi.</div>
                  )}
                </div>

                <div>
                  <div className="text-rose-300 font-semibold mb-1">Topik Belum Dikuasai (&lt;70%)</div>
                  {unmasteredTopics.length > 0 ? (
                    <div className="space-y-1">
                      {unmasteredTopics.map((t) => (
                        <div key={t.topic} className="flex justify-between bg-rose-500/10 rounded-lg px-3 py-1.5">
                          <span className="text-slate-100">{t.topic}</span>
                          <span className="font-mono-tabular text-rose-300 font-semibold">{t.pct}%</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-slate-400">Semua topik yang diuji telah dikuasai dengan baik.</div>
                  )}
                </div>

                <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-1.5 mt-2">
                  <div className="flex items-center gap-1.5 text-amber-300 font-semibold">
                    <Lightbulb className="w-4 h-4" />
                    Cadangan Pemulihan &amp; Pengayaan
                  </div>
                  {unmasteredTopics.length > 0 ? (
                    <p className="text-slate-300 leading-relaxed">
                      <strong>Pemulihan:</strong> Jalankan sesi ulang kaji berfokus menggunakan mod <em>Detective Battle</em> atau perbincangan petikan teks bagi topik{' '}
                      <strong>{unmasteredTopics.map((u) => u.topic).join(', ')}</strong>.
                    </p>
                  ) : null}
                  {masteredTopics.length > 0 ? (
                    <p className="text-slate-300 leading-relaxed">
                      <strong>Pengayaan:</strong> Cabar pasukan dengan soalan KBAT aras tinggi dan mod <em>Justify Your Answer</em> bagi topik{' '}
                      <strong>{masteredTopics.map((m) => m.topic).join(', ')}</strong>.
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="arena-glass rounded-2xl p-5 space-y-4">
              <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-amber-400" />
                Soalan Paling Mencabar &amp; Prestasi Individu
              </h3>

              <div className="space-y-2">
                {hardestQuestions.map((hq) => {
                  const pct =
                    hq.totalAttempts > 0 ? Math.round((hq.correctAttempts / hq.totalAttempts) * 100) : 0;
                  return (
                    <div key={hq.questionId} className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 text-xs">
                      <div className="flex justify-between gap-2 text-slate-400 mb-1">
                        <span>{hq.topic}</span>
                        <span className="font-mono-tabular text-amber-300">Ketepatan: {pct}%</span>
                      </div>
                      <div className="text-slate-100 line-clamp-2">{hq.prompt}</div>
                    </div>
                  );
                })}
              </div>

              {selectedMatchId === 'live' && liveParticipants.length > 0 && (
                <div className="pt-2 border-t border-slate-800">
                  <div className="text-xs font-semibold text-slate-300 mb-2">Prestasi Individu Teratas</div>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto text-xs">
                    {[...liveParticipants]
                      .sort((a, b) => b.individualPoints - a.individualPoints)
                      .map((p) => (
                        <div key={p.id} className="flex items-center justify-between bg-slate-950/60 rounded-lg px-3 py-1.5">
                          <span className="text-slate-200">{p.name}</span>
                          <span className="font-mono-tabular text-sky-300">
                            {p.individualPoints} mata · {p.individualCorrect} betul
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Exit Ticket Reflections */}
          <div className="arena-glass rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <MessageSquareHeart className="w-4 h-4 text-purple-400" />
              Refleksi Pembelajaran Pelajar (Exit Ticket)
            </h3>

            {loadingReflections ? (
              <div className="text-xs text-slate-400">Memuatkan refleksi...</div>
            ) : reflections.length === 0 ? (
              <div className="text-xs text-slate-400">
                Belum ada Exit Ticket dihantar oleh pelajar untuk sesi ini.
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-3">
                {reflections.map((r) => (
                  <div key={r.id} className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between font-semibold text-white">
                      <span>{r.studentName}</span>
                      <span className="text-amber-300">{r.teamName}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Ilmu baharu: </span>
                      <span className="text-slate-200">{r.newKnowledge}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Belum dikuasai: </span>
                      <span className="text-rose-200">{r.unmasteredTopic}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Kerjasama kumpulan: </span>
                      <span className="text-sky-200">{r.teamworkFeedback}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Tindakan susulan: </span>
                      <span className="text-emerald-200">{r.actionPlan}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
