import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInTeacherWithGoogle, signOutTeacher } from './lib/firebase.ts';
import { arenaAudio } from './lib/soundEngine.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { GuideModal } from './components/GuideModal.tsx';
import { TeacherDashboard } from './components/TeacherDashboard.tsx';
import { StudentArena } from './components/StudentArena.tsx';

type AppView = 'landing' | 'teacher' | 'student';

export default function App() {
  const [view, setView] = useState<AppView>('landing');
  const [teacherUser, setTeacherUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [musicEnabled, setMusicEnabled] = useState(false);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [urlRoomCode, setUrlRoomCode] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (code) {
      setUrlRoomCode(code.toUpperCase());
      setView('student');
    }

    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setTeacherUser(u);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const handleTeacherEnter = async () => {
    arenaAudio.playClick();
    setAuthError(null);
    if (teacherUser) {
      setView('teacher');
      return;
    }
    setSigningIn(true);
    try {
      const user = await signInTeacherWithGoogle();
      setTeacherUser(user);
      setView('teacher');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Pengesahan Google dibatalkan atau gagal.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleToggleMusic = () => {
    const active = arenaAudio.toggleMusic();
    setMusicEnabled(active);
  };

  const handleToggleSfx = () => {
    const next = !sfxEnabled;
    arenaAudio.setSfxEnabled(next);
    setSfxEnabled(next);
    if (next) arenaAudio.playClick();
  };

  return (
    <ErrorBoundary>
      {authError && view === 'landing' && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm rounded-xl bg-rose-950/95 border border-rose-500/50 px-4 py-3 text-xs text-rose-200 shadow-xl flex items-center justify-between gap-3">
          <span>{authError}</span>
          <button type="button" onClick={() => setAuthError(null)} className="text-rose-300 font-semibold cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {view === 'landing' && (
        <LandingPage
          onTeacherEnter={() => void handleTeacherEnter()}
          onStudentEnter={() => {
            arenaAudio.playClick();
            setView('student');
          }}
          onOpenGuide={() => {
            arenaAudio.playClick();
            setGuideOpen(true);
          }}
          musicEnabled={musicEnabled}
          sfxEnabled={sfxEnabled}
          onToggleMusic={handleToggleMusic}
          onToggleSfx={handleToggleSfx}
          teacherSigningIn={signingIn}
          teacherUserEmail={teacherUser?.email}
        />
      )}

      {view === 'teacher' && authReady && teacherUser && (
        <TeacherDashboard
          user={teacherUser}
          onSignOut={() => {
            void signOutTeacher().then(() => setView('landing'));
          }}
          onBackHome={() => setView('landing')}
        />
      )}

      {view === 'student' && (
        <StudentArena
          initialCode={urlRoomCode}
          onBackHome={() => setView('landing')}
        />
      )}

      <GuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </ErrorBoundary>
  );
}
