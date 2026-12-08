import { X, Swords, Zap, Shield, Award, Users } from 'lucide-react';
import { BATTLE_MODES, POWER_UP_CATALOG } from '../data/teamPresets.ts';

interface GuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function GuideModal({ open, onClose }: GuideModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="arena-glass-gold rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg md:text-xl font-bold text-white">
              Panduan Permainan KMK Battle Arena
            </h2>
            <p className="text-xs text-slate-400">
              Think Together, Battle Together, Win Together · Pedagogi TGT &amp; NHT
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer"
            aria-label="Tutup panduan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6 text-sm text-slate-300">
          {/* Pedagogi & Aliran */}
          <section className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sky-400 font-semibold">
                <Users className="w-4 h-4" />
                <span>Aliran Penyertaan Pelajar (Tanpa Akaun)</span>
              </div>
              <ol className="list-decimal list-inside space-y-1 text-xs leading-relaxed">
                <li>Klik <strong>Sertai Pertandingan</strong> dan masukkan kod bilik 6 aksara daripada guru.</li>
                <li>Masukkan nama penuh dan pilih identiti atau avatar tokoh sastera.</li>
                <li>Berbincang bersama ahli pasukan dalam ruang sembang pasukan sebelum menghantar jawapan.</li>
                <li>Dalam mod <strong>Random Warrior (NHT)</strong>, hanya ahli yang dipilih sistem boleh mengunci jawapan selepas perbincangan.</li>
              </ol>
            </div>

            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-2">
              <div className="flex items-center gap-2 text-amber-400 font-semibold">
                <Shield className="w-4 h-4" />
                <span>Peraturan Adil &amp; Sistem Nyawa</span>
              </div>
              <ul className="list-disc list-inside space-y-1 text-xs leading-relaxed">
                <li>Setiap kumpulan bermula dengan <strong>3 nyawa</strong>.</li>
                <li>Jika nyawa habis, pasukan <strong>TIDAK disingkirkan</strong> daripada pembelajaran—mereka kekal menjawab dalam Mod Pemulihan.</li>
                <li>Jawapan betul berturut-turut memberi bonus rentetan (3x = +50 mata, 5x = +100 mata).</li>
                <li>Pusingan akhir dan mod Final Showdown menggandakan markah (2x).</li>
              </ul>
            </div>
          </section>

          {/* 8 Mod Pertandingan */}
          <section>
            <div className="flex items-center gap-2 text-white font-display font-bold text-base mb-3">
              <Swords className="w-4 h-4 text-sky-400" />
              <span>8 Mod Pertandingan</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {BATTLE_MODES.map((m) => (
                <div key={m.id} className="rounded-xl bg-slate-900/60 border border-slate-800 p-3">
                  <div className="font-semibold text-white text-xs">
                    {m.name} <span className="text-sky-400">· {m.subtitle}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{m.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Kuasa Istimewa */}
          <section>
            <div className="flex items-center gap-2 text-white font-display font-bold text-base mb-3">
              <Zap className="w-4 h-4 text-purple-400" />
              <span>Kedai Kuasa Istimewa (Power-Up Shop)</span>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {POWER_UP_CATALOG.map((p) => (
                <div key={p.id} className="rounded-xl bg-slate-900/60 border border-slate-800 p-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-white">
                    <span>{p.name}</span>
                    <span className="font-mono-tabular text-amber-400">{p.cost} mata</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{p.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Pemarkahan */}
          <section className="rounded-xl bg-slate-900/80 border border-slate-800 p-4">
            <div className="flex items-center gap-2 text-amber-400 font-semibold mb-2">
              <Award className="w-4 h-4" />
              <span>Sistem Pemarkahan Lalai (Boleh Ubah Suai oleh Guru)</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>Jawapan Betul: <strong className="text-white">100 mata</strong></div>
              <div>Bonus Kepantasan: <strong className="text-white">maks. +20</strong></div>
              <div>Soalan KBAT: <strong className="text-white">200 mata</strong></div>
              <div>Justifikasi Guru: <strong className="text-white">hingga +100</strong></div>
            </div>
          </section>
        </div>

        <div className="px-6 py-4 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm cursor-pointer"
          >
            Faham &amp; Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
