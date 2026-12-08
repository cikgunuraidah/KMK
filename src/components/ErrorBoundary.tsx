import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Ralat aplikasi berlaku.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#060B18] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full arena-glass rounded-2xl p-8 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center">
              <AlertTriangle className="w-7 h-7 text-rose-400" />
            </div>
            <h2 className="font-display text-xl font-bold text-white">Gangguan Sistem Dikesan</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Sesi arena mengalami ralat sementara. Sila muat semula halaman untuk memulihkan sambungan.
            </p>
            <p className="text-xs font-mono-tabular text-rose-300 bg-slate-950/70 rounded-lg p-3 break-words">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Muat Semula Arena
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
