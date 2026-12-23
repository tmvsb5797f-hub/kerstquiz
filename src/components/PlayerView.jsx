import { useState, useEffect, useCallback } from 'react';
import {
  AVATARS,
  OPTION_STYLES,
  PHASES,
  REACTION_EMOJIS,
  createPlayerId,
  normalizeRoomCode,
} from '../game/constants';
import {
  savePlayerSession,
  loadPlayerSession,
  clearPlayerSession,
} from '../game/storage';
import { usePlayerPeer } from '../game/peerPlayer';
import SnowballOverlay from './SnowballOverlay';

export default function PlayerView({ initialRoomCode = '', initialSession = null, onExit }) {
  const [roomInput, setRoomInput] = useState(
    normalizeRoomCode(initialSession?.roomCode || initialRoomCode)
  );
  const [nameInput, setNameInput] = useState(initialSession?.name || '');
  const [avatarInput, setAvatarInput] = useState(initialSession?.avatar || AVATARS[0].emoji);
  const [formError, setFormError] = useState('');

  // Actieve sessie zodra speler is ingelogd/herverbonden
  const [session, setSession] = useState(() => {
    if (initialSession?.roomCode) return initialSession;
    const cleanCode = normalizeRoomCode(initialRoomCode);
    if (cleanCode) {
      const existing = loadPlayerSession(cleanCode);
      if (existing) return existing;
    }
    return null;
  });

  const [gameState, setGameState] = useState(null);
  const [estimationInput, setEstimationInput] = useState('');
  const [estimationError, setEstimationError] = useState('');
  const [clearedQuestionId, setClearedQuestionId] = useState(null);
  const [snowballSentNotice, setSnowballSentNotice] = useState('');
  const [recentEmoji, setRecentEmoji] = useState(null);

  const handleStateSync = useCallback((sync) => {
    setGameState(sync);
  }, []);

  const { connStatus, errorMessage, sendMessage, reconnect } = usePlayerPeer(
    session,
    handleStateSync
  );

  // Reset schattingsinvoer en meldingen bij nieuwe vraag
  const currentQId = gameState?.question?.id || null;
  useEffect(() => {
    setEstimationInput('');
    setEstimationError('');
    setSnowballSentNotice('');
  }, [currentQId]);

  const handleJoinSubmit = (e) => {
    e.preventDefault();
    const code = normalizeRoomCode(roomInput);
    const trimmedName = nameInput.trim();

    if (code.length !== 4) {
      setFormError('Vul de 4 letters van de kamercode in (staat op het TV-scherm).');
      return;
    }
    if (trimmedName.length < 1) {
      setFormError('Vul je naam in zodat iedereen weet wie je bent.');
      return;
    }

    setFormError('');
    const existing = loadPlayerSession(code);
    const newSession = {
      roomCode: code,
      playerId: existing?.playerId || createPlayerId(),
      name: trimmedName.slice(0, 18),
      avatar: avatarInput,
    };
    savePlayerSession(newSession);
    setSession(newSession);
  };

  const handleLeaveGame = () => {
    if (session?.roomCode) {
      clearPlayerSession(session.roomCode);
    }
    setSession(null);
    setGameState(null);
    onExit();
  };

  const handleToggleStar = () => {
    if (!gameState?.me || gameState.me.starUsed || gameState.me.answered) return;
    sendMessage({
      type: 'TOGGLE_STAR',
      armed: !gameState.me.starArmed,
    });
  };

  const handleAnswerChoice = (value) => {
    if (!gameState?.me || gameState.me.answered) return;
    sendMessage({ type: 'ANSWER', value });
  };

  const handleEstimationSubmit = (e) => {
    e.preventDefault();
    if (!gameState?.me || gameState.me.answered) return;
    const cleaned = estimationInput.trim().replace(',', '.');
    if (!cleaned || Number.isNaN(Number(cleaned))) {
      setEstimationError('Vul een geldig getal in.');
      return;
    }
    setEstimationError('');
    sendMessage({ type: 'ANSWER', value: Number(cleaned) });
  };

  const handleThrowSnowball = (mode) => {
    if (!gameState?.canThrowSnowball) return;
    const ok = sendMessage({ type: 'THROW_SNOWBALL', mode });
    if (ok) {
      setSnowballSentNotice(
        mode === 'leader' && gameState.leaderTarget
          ? `Sneeuwbal klaargezet voor ${gameState.leaderTarget.avatar} ${gameState.leaderTarget.name}!`
          : 'Sneeuwbal gegooid naar een willekeurige tegenstander!'
      );
    }
  };

  const handleEmojiTap = (emoji) => {
    sendMessage({ type: 'EMOJI', emoji });
    setRecentEmoji(emoji);
    setTimeout(() => setRecentEmoji(null), 260);
  };

  // === STAP 1: JOIN-FORMULIER ===
  if (!session) {
    return (
      <main className="player-join-shell">
        <div className="player-join-card">
          <div className="player-join-top">
            <button type="button" className="back-link-btn" onClick={onExit}>
              Terug
            </button>
            <h1 className="player-join-title">Meedoen aan de Kerstquiz</h1>
          </div>

          <form className="join-form" onSubmit={handleJoinSubmit} noValidate>
            <div className="form-field">
              <label htmlFor="room-code">Kamercode (4 letters op TV)</label>
              <input
                id="room-code"
                name="roomCode"
                type="text"
                className="input-code"
                value={roomInput}
                onChange={(e) => {
                  setRoomInput(normalizeRoomCode(e.target.value));
                  setFormError('');
                }}
                maxLength={4}
                placeholder="ABCD"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck="false"
                enterKeyHint="next"
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="player-name">Jouw naam</label>
              <input
                id="player-name"
                name="playerName"
                type="text"
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  setFormError('');
                }}
                maxLength={18}
                placeholder="Bijv. Oma, Sem, Lisa"
                autoComplete="given-name"
                enterKeyHint="done"
                required
              />
            </div>

            <fieldset className="avatar-fieldset">
              <legend>Kies jouw kerst-avatar</legend>
              <div className="avatar-grid">
                {AVATARS.map((av) => {
                  const selected = avatarInput === av.emoji;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      className={`avatar-choice ${selected ? 'is-selected' : ''}`}
                      onClick={() => setAvatarInput(av.emoji)}
                      aria-pressed={selected}
                      aria-label={av.label}
                    >
                      <span aria-hidden="true">{av.emoji}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {formError && (
              <p className="form-error" role="alert">
                {formError}
              </p>
            )}

            <button type="submit" className="btn btn-crimson btn-full btn-lg">
              Doe mee!
            </button>
          </form>
        </div>
      </main>
    );
  }

  // === STAP 2: VERBONDEN MOBIELE CONTROLLER ===
  const me = gameState?.me;
  const phase = gameState?.phase;
  const question = gameState?.question;

  const isSnowballedNow =
    phase === PHASES.QUESTION &&
    Boolean(me?.snowballedBy) &&
    !me?.answered &&
    clearedQuestionId !== question?.id;

  const showEmojiBar =
    phase === PHASES.LOBBY ||
    phase === PHASES.REVEAL ||
    phase === PHASES.LEADERBOARD ||
    phase === PHASES.PODIUM;

  return (
    <div className="player-shell">
      {/* Compacte bovenbalk met score, rang en verbindingsstatus */}
      <header className="player-topbar">
        <div className="player-identity">
          <span className="player-top-avatar" aria-hidden="true">
            {me?.avatar || session.avatar}
          </span>
          <div className="player-top-text">
            <strong className="player-top-name">{me?.name || session.name}</strong>
            <span className="player-top-room">Kamer {session.roomCode}</span>
          </div>
        </div>

        <div className="player-stats-row">
          {me && (
            <>
              <span className="player-stat-score">
                {me.score.toLocaleString('nl-NL')} pt
              </span>
              {me.rank > 0 && phase !== PHASES.LOBBY && (
                <span className="player-stat-rank">#{me.rank}</span>
              )}
              {me.streak >= 2 && (
                <span className="player-stat-streak" title="Reeks goede antwoorden">
                  🔥{me.streak}
                </span>
              )}
            </>
          )}
          <span
            className={`status-dot status-dot--${
              connStatus === 'connected' ? 'ready' : connStatus
            }`}
            title={connStatus === 'connected' ? 'Verbonden' : 'Verbinding herstellen'}
          />
        </div>
      </header>

      {/* Reconnect- of foutmelding zonder punten te verliezen */}
      {connStatus !== 'connected' && (
        <div className="player-conn-banner" role="status" aria-live="polite">
          <span>
            {connStatus === 'connecting' && `Verbinden met kamer ${session.roomCode}...`}
            {connStatus === 'reconnecting' &&
              (errorMessage || 'Verbinding herstellen — je punten blijven bewaard...')}
            {connStatus === 'error' && errorMessage}
          </span>
          <div className="player-conn-actions">
            <button type="button" className="btn btn-gold btn-xs" onClick={reconnect}>
              Opnieuw
            </button>
            <button type="button" className="btn btn-ghost btn-xs" onClick={handleLeaveGame}>
              Andere kamer
            </button>
          </div>
        </div>
      )}

      {/* HOOFDINHOUD MOBIEL — 100dvh, geen scrollen tijdens antwoorden */}
      <main className="player-main">
        {/* Wachten op eerste STATE_SYNC */}
        {!gameState && (
          <section className="player-center-card">
            <span className="player-big-emoji" aria-hidden="true">
              {session.avatar}
            </span>
            <h1>Even verbinding maken...</h1>
            <p>
              We koppelen jouw telefoon aan kamer <strong>{session.roomCode}</strong>.
            </p>
          </section>
        )}

        {/* LOBBY */}
        {phase === PHASES.LOBBY && (
          <section className="player-center-card">
            <span className="player-big-emoji" aria-hidden="true">
              {me?.avatar || session.avatar}
            </span>
            <h1>Je zit in de kamer!</h1>
            <p>
              Kijk op het TV-scherm — zodra iedereen er is start de host de eerste vraag.
            </p>
            <div className="player-powerup-legend">
              <div className="legend-row">
                <span aria-hidden="true">⭐</span>
                <span>
                  <strong>Kerstster (2x):</strong> zet aan vóór je antwoordt (1x per spel)
                </span>
              </div>
              <div className="legend-row">
                <span aria-hidden="true">❄️</span>
                <span>
                  <strong>Sneeuwbal:</strong> laat iemand scherm vegen bij de volgende vraag
                </span>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleLeaveGame}
            >
              Verlaat kamer
            </button>
          </section>
        )}

        {/* ACTIEVE VRAAG */}
        {phase === PHASES.QUESTION && question && me && (
          <section className="player-question-wrap" aria-label="Antwoord geven">
            <div className="player-q-header">
              <span className="player-q-num">
                Vraag {gameState.questionIndex + 1}/{gameState.totalQuestions}
              </span>
              <span className="player-q-cat">{question.category}</span>
            </div>

            <p className="player-q-text">{question.question}</p>

            {/* Kerstster 2x Powerup-knop (vóór het antwoorden) */}
            {!me.answered && !me.starUsed && (
              <button
                type="button"
                className={`star-toggle-btn ${me.starArmed ? 'is-armed' : ''}`}
                onClick={handleToggleStar}
                aria-pressed={me.starArmed}
              >
                <span aria-hidden="true">⭐</span>
                <span>
                  {me.starArmed
                    ? 'Kerstster actief — 2x punten op deze vraag!'
                    : 'Zet Kerstster in (2x punten)'}
                </span>
              </button>
            )}

            {/* Antwoordveld of vergrendeld-scherm */}
            {me.answered ? (
              <div className="player-locked-card">
                <span className="locked-icon" aria-hidden="true">✓</span>
                <h2>Antwoord vergrendeld!</h2>
                <p>
                  {me.starArmed
                    ? '⭐ Met 2x Kerstster-bonus! Nu duimen voor de uitslag...'
                    : 'Even wachten tot de rest klaar is.'}
                </p>

                {gameState.canThrowSnowball && !snowballSentNotice && (
                  <div className="snowball-box">
                    <p className="snowball-box-title">
                      ❄️ Gooi je sneeuwbal voor de volgende vraag?
                    </p>
                    <div className="snowball-btn-row">
                      {gameState.leaderTarget && (
                        <button
                          type="button"
                          className="btn btn-frost"
                          onClick={() => handleThrowSnowball('leader')}
                        >
                          Op koploper ({gameState.leaderTarget.avatar}{' '}
                          {gameState.leaderTarget.name})
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => handleThrowSnowball('random')}
                      >
                        Willekeurig
                      </button>
                    </div>
                  </div>
                )}

                {snowballSentNotice && (
                  <p className="snowball-sent-pill">{snowballSentNotice}</p>
                )}
              </div>
            ) : (
              <div className="player-pad-container">
                {/* Meerkeuze 2x2 knoppen (geen scrollen) */}
                {question.type === 'multiple_choice' && (
                  <div className="mobile-mc-grid">
                    {question.options.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="mobile-answer-btn"
                        style={{
                          '--btn-bg': OPTION_STYLES[idx].bg,
                          '--btn-border': OPTION_STYLES[idx].border,
                        }}
                        onClick={() => handleAnswerChoice(idx)}
                      >
                        <span className="mobile-answer-shape" aria-hidden="true">
                          {OPTION_STYLES[idx].shape}
                        </span>
                        <span className="mobile-answer-label">{opt}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Waar of niet waar */}
                {question.type === 'true_false' && (
                  <div className="mobile-tf-grid">
                    <button
                      type="button"
                      className="mobile-answer-btn mobile-answer-btn--tf"
                      style={{ '--btn-bg': '#1E6B42', '--btn-border': '#5AC48A' }}
                      onClick={() => handleAnswerChoice(true)}
                    >
                      <span className="mobile-answer-shape" aria-hidden="true">✓</span>
                      <span className="mobile-answer-label">Waar</span>
                    </button>
                    <button
                      type="button"
                      className="mobile-answer-btn mobile-answer-btn--tf"
                      style={{ '--btn-bg': '#A82431', '--btn-border': '#E86B77' }}
                      onClick={() => handleAnswerChoice(false)}
                    >
                      <span className="mobile-answer-shape" aria-hidden="true">✗</span>
                      <span className="mobile-answer-label">Niet waar</span>
                    </button>
                  </div>
                )}

                {/* Schattingsvraag */}
                {question.type === 'estimation' && (
                  <form
                    className="mobile-estimation-form"
                    onSubmit={handleEstimationSubmit}
                    noValidate
                  >
                    <label htmlFor="est-input" className="est-field-label">
                      Jouw schatting{question.unit ? ` (${question.unit})` : ''}
                    </label>
                    <div className="est-input-wrap">
                      <input
                        id="est-input"
                        name="estimation"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="off"
                        enterKeyHint="send"
                        className="est-input"
                        placeholder="Typ een getal..."
                        value={estimationInput}
                        onChange={(e) => {
                          setEstimationInput(e.target.value.replace(/[^0-9.,-]/g, ''));
                          setEstimationError('');
                        }}
                      />
                      {question.unit && (
                        <span className="est-input-unit">{question.unit}</span>
                      )}
                    </div>
                    {estimationError && (
                      <p className="form-error" role="alert">
                        {estimationError}
                      </p>
                    )}
                    <button type="submit" className="btn btn-gold btn-full btn-lg">
                      Verstuur schatting
                    </button>
                  </form>
                )}

                {/* Interactieve Sneeuwbal-laag die weggeveegd moet worden! */}
                {isSnowballedNow && (
                  <SnowballOverlay
                    attackerName={me.snowballedBy?.attackerName}
                    attackerAvatar={me.snowballedBy?.attackerAvatar}
                    onCleared={() => setClearedQuestionId(question.id)}
                  />
                )}
              </div>
            )}
          </section>
        )}

        {/* UITSLAG NA VRAAG (REVEAL) & TUSSENSTAND */}
        {(phase === PHASES.REVEAL || phase === PHASES.LEADERBOARD) && me && (
          <section className="player-feedback-wrap" aria-label="Resultaat van deze vraag">
            {me.roundResult ? (
              <div
                className={`feedback-card ${
                  me.roundResult.isCorrect
                    ? 'is-correct'
                    : me.roundResult.pointsEarned > 0
                    ? 'is-partial'
                    : 'is-wrong'
                }`}
              >
                <span className="feedback-icon" aria-hidden="true">
                  {me.roundResult.isCorrect
                    ? '🎉'
                    : me.roundResult.pointsEarned > 0
                    ? '🎯'
                    : '❄️'}
                </span>

                <h1 className="feedback-title">
                  {question?.type === 'estimation'
                    ? !me.roundResult.answered
                      ? 'Geen schatting ingevuld'
                      : me.roundResult.isExact
                      ? 'Exact goed!'
                      : me.roundResult.isClosest
                      ? 'Jij zat het dichtst bij!'
                      : `${me.roundResult.diff.toLocaleString('nl-NL')} ${
                          question.unit || ''
                        } eraf`
                    : me.roundResult.isCorrect
                    ? 'Helemaal goed!'
                    : me.roundResult.answered
                    ? 'Helaas, niet goed'
                    : 'Tijd was om!'}
                </h1>

                <div className="feedback-points">
                  +{me.roundResult.pointsEarned.toLocaleString('nl-NL')} punten
                  {me.roundResult.usedStar && (
                    <span className="star-tag">⭐ 2x Kerstster!</span>
                  )}
                </div>

                <div className="feedback-meta-row">
                  <span>
                    Positie: <strong>#{me.rank}</strong> van {me.totalPlayers}
                  </span>
                  {me.streak >= 2 && (
                    <span className="streak-badge">🔥 {me.streak} op een rij!</span>
                  )}
                </div>
              </div>
            ) : (
              <div className="feedback-card is-partial">
                <h1>Tussenstand op het TV-scherm</h1>
                <p>
                  Jij staat op plek <strong>#{me.rank}</strong> met{' '}
                  <strong>{me.score.toLocaleString('nl-NL')}</strong> punten.
                </p>
              </div>
            )}

            {/* Sneeuwbal powerup gooien tussen de vragen door */}
            {gameState.canThrowSnowball && !snowballSentNotice && (
              <div className="snowball-box">
                <p className="snowball-box-title">
                  ❄️ Powerup beschikbaar: Gooi een sneeuwbal!
                </p>
                <p className="snowball-box-sub">
                  Laat het scherm van je tegenstander bij de volgende vraag ondersneeuwen.
                </p>
                <div className="snowball-btn-row">
                  {gameState.leaderTarget && (
                    <button
                      type="button"
                      className="btn btn-frost"
                      onClick={() => handleThrowSnowball('leader')}
                    >
                      Gooi op koploper ({gameState.leaderTarget.avatar}{' '}
                      {gameState.leaderTarget.name})
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => handleThrowSnowball('random')}
                  >
                    Willekeurige speler
                  </button>
                </div>
              </div>
            )}

            {snowballSentNotice && (
              <div className="snowball-sent-pill">{snowballSentNotice}</div>
            )}
          </section>
        )}

        {/* PODIUM */}
        {phase === PHASES.PODIUM && me && (
          <section className="player-center-card player-podium-card">
            <span className="player-big-emoji" aria-hidden="true">
              {me.rank === 1 ? '👑' : me.rank === 2 ? '🥈' : me.rank === 3 ? '🥉' : '🎄'}
            </span>
            <h1>
              {me.rank === 1
                ? 'Jij bent de Kerstkampioen!'
                : `Je eindigde op plek #${me.rank}!`}
            </h1>
            <p className="podium-player-total">
              Eindscore: <strong>{me.score.toLocaleString('nl-NL')} punten</strong>
            </p>
            <p>
              Druk hieronder op de kerst-emoji’s om live te juichen op het TV-scherm!
            </p>
          </section>
        )}
      </main>

      {/* Live Emoji-reactiebalk (in lobby, na vragen, tussenstand en podium) */}
      {showEmojiBar && (
        <footer className="emoji-bar" aria-label="Stuur live reactie naar het TV-scherm">
          {REACTION_EMOJIS.map((item) => (
            <button
              key={item.emoji}
              type="button"
              className={`emoji-tap-btn ${recentEmoji === item.emoji ? 'is-popped' : ''}`}
              onClick={() => handleEmojiTap(item.emoji)}
              aria-label={`Stuur ${item.label}`}
            >
              <span aria-hidden="true">{item.emoji}</span>
            </button>
          ))}
        </footer>
      )}
    </div>
  );
}
