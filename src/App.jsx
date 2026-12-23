import { useState, useEffect } from 'react';
import { normalizeRoomCode } from './game/constants';
import { loadLastPlayerSession } from './game/storage';
import { loadCustomQuestions } from './game/questionStore';
import SnowfallCanvas from './components/SnowfallCanvas';
import LandingView from './components/LandingView';
import HostView from './components/HostView';
import PlayerView from './components/PlayerView';
import QuestionEditorView from './components/QuestionEditorView';

function getInitialRoute() {
  const params = new URLSearchParams(window.location.search);
  const roomFromUrl = normalizeRoomCode(params.get('room'));
  if (roomFromUrl.length === 4) {
    return { mode: 'player', roomCode: roomFromUrl };
  }
  return { mode: 'landing', roomCode: '' };
}

export default function App() {
  const [route, setRoute] = useState(() => getInitialRoute());
  const [editorReturnMode, setEditorReturnMode] = useState('landing');
  const [resumeSession, setResumeSession] = useState(null);
  const [savedSession, setSavedSession] = useState(() => loadLastPlayerSession());
  const [customCount, setCustomCount] = useState(() => loadCustomQuestions().length);
  const [snowEnabled, setSnowEnabled] = useState(true);

  useEffect(() => {
    if (route.mode === 'landing') {
      setSavedSession(loadLastPlayerSession());
      setCustomCount(loadCustomQuestions().length);
    }
  }, [route.mode]);

  const handleExitToLanding = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
    setResumeSession(null);
    setRoute({ mode: 'landing', roomCode: '' });
  };

  const openEditor = (fromMode) => {
    setEditorReturnMode(fromMode);
    setRoute({ mode: 'editor', roomCode: '' });
  };

  return (
    <div className="app-root">
      <SnowfallCanvas enabled={snowEnabled} density={route.mode === 'player' ? 28 : 54} />

      {route.mode === 'landing' && (
        <LandingView
          onSelectHost={() => setRoute({ mode: 'host', roomCode: '' })}
          onSelectPlayer={() => {
            setResumeSession(null);
            setRoute({ mode: 'player', roomCode: '' });
          }}
          onOpenEditor={() => openEditor('landing')}
          customQuestionCount={customCount}
          savedSession={savedSession}
          onResumeSession={(session) => {
            setResumeSession(session);
            setRoute({ mode: 'player', roomCode: session.roomCode });
          }}
        />
      )}

      {route.mode === 'host' && (
        <HostView
          onExit={handleExitToLanding}
          onOpenEditor={() => openEditor('host')}
          snowEnabled={snowEnabled}
          onToggleSnow={() => setSnowEnabled((v) => !v)}
        />
      )}

      {route.mode === 'player' && (
        <PlayerView
          initialRoomCode={route.roomCode}
          initialSession={resumeSession}
          onExit={handleExitToLanding}
        />
      )}

      {route.mode === 'editor' && (
        <QuestionEditorView
          backLabel={editorReturnMode === 'host' ? 'Terug naar lobby' : 'Terug naar start'}
          onBack={() =>
            setRoute({
              mode: editorReturnMode === 'host' ? 'host' : 'landing',
              roomCode: '',
            })
          }
        />
      )}
    </div>
  );
}
