import { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { DifficultyLevel, QuestionItem, QuestionType, Semester } from '../types/kmk.ts';

interface QuestionBankManagerProps {
  questions: QuestionItem[];
  loading: boolean;
  onSaveQuestion: (question: Omit<QuestionItem, 'id'> & { id?: string }) => Promise<void>;
  onDeleteQuestion: (id: string) => Promise<void>;
  onSeedDemo: () => Promise<void>;
}

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  mcq: 'Pilihan Berganda',
  true_false: 'Betul / Salah',
  matching: 'Padanan',
  fill_blank: 'Isi Tempat Kosong',
  chronology: 'Susunan Kronologi',
  short_response: 'Respons Pendek',
  kbat: 'Soalan KBAT',
  subjective: 'Soalan Subjektif',
  text_excerpt: 'Petikan Teks Sastera',
};

const EMPTY_FORM: Omit<QuestionItem, 'id'> = {
  semester: '1',
  topic: 'Puisi Tradisional',
  subtopic: '',
  difficulty: 'sederhana',
  type: 'mcq',
  prompt: '',
  excerpt: '',
  imageUrl: '',
  options: ['', '', '', ''],
  correctAnswer: '',
  answerScheme: '',
  explanation: '',
  hint: '',
  points: 100,
  isDemo: false,
};

function parseCsvRow(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function QuestionBankManager({
  questions,
  loading,
  onSaveQuestion,
  onDeleteQuestion,
  onSeedDemo,
}: QuestionBankManagerProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterSemester, setFilterSemester] = useState<'all' | Semester>('all');
  const [filterTopic, setFilterTopic] = useState<string>('all');
  const [filterDifficulty, setFilterDifficulty] = useState<'all' | DifficultyLevel>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<Omit<QuestionItem, 'id'>>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);

  const topics = useMemo(() => {
    const set = new Set(questions.map((q) => q.topic).filter(Boolean));
    return Array.from(set).sort();
  }, [questions]);

  const filtered = useMemo(() => {
    const qLower = searchTerm.trim().toLowerCase();
    return questions.filter((q) => {
      if (filterSemester !== 'all' && q.semester !== filterSemester) return false;
      if (filterTopic !== 'all' && q.topic !== filterTopic) return false;
      if (filterDifficulty !== 'all' && q.difficulty !== filterDifficulty) return false;
      if (qLower) {
        const hay = `${q.prompt} ${q.topic} ${q.subtopic || ''} ${q.excerpt || ''}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });
  }, [questions, searchTerm, filterSemester, filterTopic, filterDifficulty]);

  const openNew = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, options: ['', '', '', ''] });
    setModalOpen(true);
  };

  const openEdit = (q: QuestionItem) => {
    setEditingId(q.id);
    setForm({
      semester: q.semester,
      topic: q.topic,
      subtopic: q.subtopic || '',
      difficulty: q.difficulty,
      type: q.type,
      prompt: q.prompt,
      excerpt: q.excerpt || '',
      imageUrl: q.imageUrl || '',
      options: q.options && q.options.length > 0 ? [...q.options] : ['', '', '', ''],
      correctAnswer: q.correctAnswer,
      answerScheme: q.answerScheme || '',
      explanation: q.explanation || '',
      hint: q.hint || '',
      points: q.points,
      isDemo: q.isDemo,
    });
    setModalOpen(true);
  };

  const handleDuplicate = async (q: QuestionItem) => {
    await onSaveQuestion({
      semester: q.semester,
      topic: q.topic,
      subtopic: q.subtopic,
      difficulty: q.difficulty,
      type: q.type,
      prompt: `${q.prompt} (Salinan)`,
      excerpt: q.excerpt,
      imageUrl: q.imageUrl,
      options: q.options,
      correctAnswer: q.correctAnswer,
      answerScheme: q.answerScheme,
      explanation: q.explanation,
      hint: q.hint,
      points: q.points,
      isDemo: false,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.prompt.trim() || !form.topic.trim()) return;
    setSaving(true);
    try {
      const cleanedOptions =
        form.type === 'true_false'
          ? ['Betul', 'Salah']
          : ['mcq', 'matching', 'chronology', 'text_excerpt'].includes(form.type)
            ? (form.options || []).map((o) => o.trim()).filter(Boolean)
            : [];

      await onSaveQuestion({
        ...(editingId ? { id: editingId } : {}),
        ...form,
        options: cleanedOptions,
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadCsvTemplate = () => {
    const header =
      'semester,topic,subtopic,difficulty,type,prompt,excerpt,options_pipe_separated,correctAnswer,answerScheme,explanation,hint,points\n';
    const sample =
      '"1","Puisi Tradisional","Pantun","asas","mcq","Apakah rima akhir pantun empat kerat?","","a-b-a-b|a-a-a-a|a-b-b-a|a-a-b-b","a-b-a-b","Rima berselang a-b-a-b","Pantun empat kerat mempunyai rima berselang.","Lihat baris 1 dan 3","100"\n';
    const blob = new Blob([header + sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'templat_bank_soalan_kmk.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      setCsvFeedback('Fail CSV kosong atau tiada baris data.');
      return;
    }

    let imported = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvRow(lines[i]);
      if (cols.length < 9) continue;
      const [
        semesterRaw,
        topic,
        subtopic,
        diffRaw,
        typeRaw,
        prompt,
        excerpt,
        optionsPipe,
        correctAnswer,
        answerScheme = '',
        explanation = '',
        hint = '',
        pointsRaw = '100',
      ] = cols;

      const semester: Semester = semesterRaw === '2' || semesterRaw === '3' ? semesterRaw : '1';
      const difficulty: DifficultyLevel =
        diffRaw === 'asas' || diffRaw === 'tinggi' ? diffRaw : 'sederhana';
      const type: QuestionType = (typeRaw in QUESTION_TYPE_LABELS ? typeRaw : 'mcq') as QuestionType;
      const options = optionsPipe
        ? optionsPipe.split('|').map((o) => o.trim()).filter(Boolean)
        : type === 'true_false'
          ? ['Betul', 'Salah']
          : [];

      if (!prompt || !topic) continue;

      await onSaveQuestion({
        semester,
        topic,
        subtopic,
        difficulty,
        type,
        prompt,
        excerpt,
        options,
        correctAnswer: correctAnswer || answerScheme || 'Jawapan Guru',
        answerScheme,
        explanation,
        hint,
        points: Number(pointsRaw) || 100,
        isDemo: false,
      });
      imported++;
    }
    setCsvFeedback(`${imported} soalan berjaya diimport ke Bank Soalan awan.`);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="arena-glass rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari soalan, topik atau petikan..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <select
            value={filterSemester}
            onChange={(e) => setFilterSemester(e.target.value as 'all' | Semester)}
            className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-200"
          >
            <option value="all">Semua Semester</option>
            <option value="1">Semester 1</option>
            <option value="2">Semester 2</option>
            <option value="3">Semester 3</option>
          </select>

          <select
            value={filterTopic}
            onChange={(e) => setFilterTopic(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-200"
          >
            <option value="all">Semua Topik</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={filterDifficulty}
            onChange={(e) => setFilterDifficulty(e.target.value as 'all' | DifficultyLevel)}
            className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-200"
          >
            <option value="all">Semua Aras</option>
            <option value="asas">Asas</option>
            <option value="sederhana">Sederhana</option>
            <option value="tinggi">Tinggi (KBAT)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {questions.length === 0 && (
            <button
              type="button"
              onClick={() => void onSeedDemo()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/50 text-purple-200 text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              Muat 24 Soalan Demonstrasi
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadCsvTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Templat CSV
          </button>

          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Import CSV
            <input type="file" accept=".csv" onChange={(e) => void handleCsvImport(e)} className="hidden" />
          </label>

          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Soalan
          </button>
        </div>
      </div>

      {csvFeedback && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/40 px-4 py-2.5 text-xs text-emerald-200 flex items-center justify-between">
          <span className="inline-flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4" />
            {csvFeedback}
          </span>
          <button type="button" onClick={() => setCsvFeedback(null)} className="text-emerald-300 cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {/* Question List */}
      {loading ? (
        <div className="arena-glass rounded-2xl p-10 text-center text-sm text-slate-400">
          Memuatkan bank soalan daripada pangkalan data awan...
        </div>
      ) : filtered.length === 0 ? (
        <div className="arena-glass rounded-2xl p-10 text-center space-y-3">
          <div className="text-slate-300 font-medium">Tiada soalan ditemui untuk tapisan ini.</div>
          <p className="text-xs text-slate-400">
            Anda boleh menambah soalan baharu, mengimport CSV atau memuatkan 24 soalan demonstrasi KMK STPM.
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((q) => (
            <div key={q.id} className="arena-glass rounded-2xl p-4 sm:p-5 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="text-sky-300 font-semibold">Semester {q.semester}</span>
                    <span>·</span>
                    <span className="text-slate-200">{q.topic}</span>
                    {q.subtopic && (
                      <>
                        <span>·</span>
                        <span>{q.subtopic}</span>
                      </>
                    )}
                    <span>·</span>
                    <span>{QUESTION_TYPE_LABELS[q.type]}</span>
                    <span>·</span>
                    <span className="capitalize">Aras {q.difficulty}</span>
                    <span>·</span>
                    <span className="font-mono-tabular text-amber-300">{q.points} mata</span>
                    {q.isDemo && (
                      <>
                        <span>·</span>
                        <span className="text-purple-300 font-medium">Soalan Demonstrasi</span>
                      </>
                    )}
                  </div>
                  <h4 className="text-sm sm:text-base font-medium text-white leading-snug">
                    {q.prompt}
                  </h4>
                  {q.excerpt && (
                    <p className="text-xs text-slate-300 italic bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 whitespace-pre-line">
                      {q.excerpt}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(q)}
                    className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
                    title="Edit soalan"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDuplicate(q)}
                    className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
                    title="Duplikat soalan"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteQuestion(q.id)}
                    className="p-2 rounded-lg bg-slate-900 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-500/50 text-rose-300 cursor-pointer"
                    title="Padam soalan"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="text-xs text-emerald-300/90 pt-1 border-t border-slate-800/60">
                <strong>Skema / Jawapan:</strong> {q.answerScheme || q.correctAnswer}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Question Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="arena-glass-gold rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                {editingId ? 'Kemaskini Soalan KMK' : 'Tambah Soalan Baharu'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg bg-slate-900 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div className="grid sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Semester</label>
                  <select
                    value={form.semester}
                    onChange={(e) => setForm({ ...form, semester: e.target.value as Semester })}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  >
                    <option value="1">Semester 1</option>
                    <option value="2">Semester 2</option>
                    <option value="3">Semester 3</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Jenis Soalan</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value as QuestionType })}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  >
                    {Object.entries(QUESTION_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Aras Kesukaran</label>
                  <select
                    value={form.difficulty}
                    onChange={(e) => setForm({ ...form, difficulty: e.target.value as DifficultyLevel })}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  >
                    <option value="asas">Asas</option>
                    <option value="sederhana">Sederhana</option>
                    <option value="tinggi">Tinggi (KBAT)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Markah</label>
                  <input
                    type="number"
                    min={10}
                    max={1000}
                    value={form.points}
                    onChange={(e) => setForm({ ...form, points: Number(e.target.value) || 100 })}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white font-mono-tabular"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Topik Utama *</label>
                  <input
                    type="text"
                    required
                    value={form.topic}
                    onChange={(e) => setForm({ ...form, topic: e.target.value })}
                    placeholder="cth. Puisi Tradisional / Prosa Moden"
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Subtopik</label>
                  <input
                    type="text"
                    value={form.subtopic || ''}
                    onChange={(e) => setForm({ ...form, subtopic: e.target.value })}
                    placeholder="cth. Gurindam Dua Belas"
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Teks Soalan *</label>
                <textarea
                  required
                  rows={3}
                  value={form.prompt}
                  onChange={(e) => setForm({ ...form, prompt: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Petikan Teks Sastera (Pilihan)</label>
                <textarea
                  rows={3}
                  value={form.excerpt || ''}
                  onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
                  placeholder="Masukkan rangkap puisi atau petikan prosa jika ada..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">URL Imej Rangsangan (Pilihan)</label>
                <input
                  type="url"
                  value={form.imageUrl || ''}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>

              {['mcq', 'matching', 'chronology', 'text_excerpt'].includes(form.type) && (
                <div className="space-y-2">
                  <label className="block text-xs text-slate-400">
                    {form.type === 'chronology'
                      ? 'Item Susunan Kronologi (mengikut urutan betul dari atas ke bawah)'
                      : 'Pilihan Jawapan'}
                  </label>
                  {(form.options || []).map((opt, idx) => (
                    <input
                      key={idx}
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const next = [...(form.options || [])];
                        next[idx] = e.target.value;
                        setForm({ ...form, options: next });
                      }}
                      placeholder={`Pilihan ${idx + 1}`}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  ))}
                </div>
              )}

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Jawapan Tepat (untuk semakan automatik / rujukan guru) *
                </label>
                <input
                  type="text"
                  required
                  value={form.correctAnswer}
                  onChange={(e) => setForm({ ...form, correctAnswer: e.target.value })}
                  placeholder={
                    form.type === 'true_false'
                      ? 'Betul atau Salah'
                      : form.type === 'chronology'
                        ? 'Item 1 > Item 2 > Item 3 > Item 4'
                        : 'Salin teks jawapan tepat atau kata kunci'
                  }
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Skema Jawapan</label>
                  <textarea
                    rows={2}
                    value={form.answerScheme || ''}
                    onChange={(e) => setForm({ ...form, answerScheme: e.target.value })}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Penerangan Jawapan</label>
                  <textarea
                    rows={2}
                    value={form.explanation || ''}
                    onChange={(e) => setForm({ ...form, explanation: e.target.value })}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Petunjuk (Hint) untuk Power-Up</label>
                <input
                  type="text"
                  value={form.hint || ''}
                  onChange={(e) => setForm({ ...form, hint: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-800 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-slate-300 text-xs font-medium cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Simpan Soalan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
