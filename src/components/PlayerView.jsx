import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  AVATARS,
  OPTION_STYLES,
  PHASES,
  REACTION_EMOJIS,
  ATTACK_TYPES,
  MYSTERY_BOXES,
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
import BlackoutOverlay from './BlackoutOverlay';

export default function PlayerView({ initialRoomCode = '', initialSession = null, onExit }) {
  const [roomInput, setRoomInput] = useState(
    normalizeRoomCode(initialSession?.roomCode || initialRoomCode)
  );
  const [nameInput, setNameInput] = useState(initialSession?.name || '');
  const [avatarInput, setAvatarInput] = useState(initialSession?.avatar || AVATARS[0].emoji);
  const [formError, setFormError] = useState('');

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
  const [selectedOrder, setSelectedOrder] = useState([]);
  const [clearedAttackQuestionId, setClearedAttackQuestionId] = useState(null);
  const [scrambledOrder, setScrambledOrder] = useState([0, 1, 2, 3]);
  const [scrambleTriggered, setScrambleTriggered] = useState(false);
  const [attackMode, setAttackMode] = useState('leader');
  const [powerupNotice, setPowerupNotice] = useState('');
  const [recentEmoji, setRecentEmoji] = useState(null);

  const handleStateSync = useCallback((sync) => {
    setGameState(sync);
  }, []);

  const { connStatus, errorMessage, sendMessage, reconnect } = usePlayerPeer(
    session,
    handleStateSync
  );

  const currentQId = gameState?.question?.id || null;
  const activeAttack = gameState?.me?.activeAttack || null;
  const phase = gameState?.phase;
  const question = gameState?.question;

  // Optie-volgorde (altijd boven early return zodat React hook-volgorde vast blijft)
  const optionIndices = useMemo(() => {
    const count = question?.options?.length || 4;
    if (count === 4 && scrambleTriggered) return scrambledOrder;
    return Array.from({ length: count }, (_, i) => i);
  }, [question?.options?.length, scrambleTriggered, scrambledOrder]);

  // Reset per-vraag staten zodra een nieuwe vraag begint
  useEffect(() => {
    setEstimationInput('');
    setEstimationError('');
    setSelectedOrder([]);
    setPowerupNotice('');
    setScrambledOrder([0, 1, 2, 3]);
    setScrambleTriggered(false);
  }, [currentQId]);

  // 🌪️ Sneeuwstorm-hussel: schud de 4 knoppen halverwege door elkaar!
  useEffect(() => {
    if (
      phase !== PHASES.QUESTION ||
      activeAttack?.type !== ATTACK_TYPES.SCRAMBLE ||
      gameState?.me?.answered
    ) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setScrambledOrder([2, 0, 3, 1]);
      setScrambleTriggered(true);
    }, 3200);
    return () => clearTimeout(timer);
  }, [phase, activeAttack?.type, gameState?.me?.answered, currentQId]);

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
    if (session?.roomCode) clearPlayerSession(session.roomCode);
    setSession(null);
    setGameState(null);
    onExit();
  };

  const handleToggleStar = () => {
    if (!gameState?.me || gameState.me.starUsed || gameState.me.answered) return;
    sendMessage({ type: 'TOGGLE_STAR', armed: !gameState.me.starArmed });
  };

  const handleArmShield = () => {
    if (!gameState?.me || gameState.me.shieldUsed || gameState.me.shieldArmed) return;
    const ok = sendMessage({ type: 'ARM_SHIELD' });
    if (ok) {
      setPowerupNotice('🛡️ Kerstschild staat klaar! De volgende aanval kaatst terug.');
    }
  };

  const handleUseAttack = (attackType) => {
    if (!gameState?.canAttack) return;
    const ok = sendMessage({ type: 'USE_ATTACK', attackType, mode: attackMode });
    if (ok) {
      const label =
        attackType === ATTACK_TYPES.BLACKOUT
          ? '🔦 Stroomstoring'
          : attackType === ATTACK_TYPES.SCRAMBLE
          ? '🌪️ Sneeuwstorm'
          : '❄️ Sneeuwbal';
      const targetText =
        attackMode === 'leader' && gameState.leaderTarget
          ? `${gameState.leaderTarget.avatar} ${gameState.leaderTarget.name}`
          : 'een willekeurige tegenstander';
      setPowerupNotice(`${label} klaargezet voor ${targetText}!`);
    }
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

  const handleToggleOrderItem = (origIdx) => {
    if (gameState?.me?.answered) return;
    setSelectedOrder((prev) => {
      if (prev.includes(origIdx)) {
        return prev.filter((i) => i !== origIdx);
      }
      return [...prev, origIdx];
    });
  };

  const handleSubmitOrder = () => {
    const total = gameState?.question?.items?.length || 4;
    if (selectedOrder.length !== total) return;
    sendMessage({ type: 'ANSWER', value: selectedOrder });
  };

  const handlePickGift = (boxIndex) => {
    sendMessage({ type: 'PICK_GIFT', boxIndex });
  };

  const handlePlaceWager = (amount) => {
    sendMessage({ type: 'PLACE_WAGER', amount });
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

  const isOverlayActive =
    phase === PHASES.QUESTION &&
    Boolean(activeAttack) &&
    !me?.answered &&
    clearedAttackQuestionId !== question?.id;

  const isSnowballedNow = isOverlayActive && activeAttack?.type === ATTACK_TYPES.SNOWBALL;
  const isBlackoutNow = isOverlayActive && activeAttack?.type === ATTACK_TYPES.BLACKOUT;
  const isUpsideDownNow =
    phase === PHASES.QUESTION &&
    activeAttack?.type === ATTACK_TYPES.UPSIDE_DOWN &&
    !me?.answered;

  const showEmojiBar =
    phase === PHASES.LOBBY ||
    phase === PHASES.REVEAL ||
    phase === PHASES.LEADERBOARD ||
    phase === PHASES.MYSTERY_GIFT ||
    phase === PHASES.PODIUM;

  const hasAnyPowerupBetween =
    me &&
    ((gameState?.canAttack && (!me.snowballUsed || !me.blackoutUsed || !me.scrambleUsed)) ||
      (!me.shieldUsed && !me.shieldArmed));

  const renderPowerupArsenal = () => {
    if (!me || (!hasAnyPowerupBetween && !powerupNotice)) return null;

    return (
      <div className="snowball-box powerup-arsenal">
        <p className="snowball-box-title">🎁 Powerups voor de volgende vraag</p>

        {!me.shieldUsed && !me.shieldArmed && (
          <button
            type="button"
            className="btn btn-gold btn-sm btn-full"
            onClick={handleArmShield}
          >
            🛡️ Zet Kerstschild klaar (kaatst aanval terug!)
          </button>
        )}

        {me.shieldArmed && (
          <p className="shield-armed-note">🛡️ Kerstschild is actief — je bent beschermd!</p>
        )}

        {gameState?.canAttack && (!me.snowballUsed || !me.blackoutUsed || !me.scrambleUsed) && (
          <>
            <div className="target-mode-row" role="group" aria-label="Kies doelwit">
              <button
                type="button"
                className={`target-pill ${attackMode === 'leader' ? 'is-active' : ''}`}
                onClick={() => setAttackMode('leader')}
              >
                Op koploper{' '}
                {gameState.leaderTarget
                  ? `(${gameState.leaderTarget.avatar} ${gameState.leaderTarget.name})`
                  : ''}
              </button>
              <button
                type="button"
                className={`target-pill ${attackMode === 'random' ? 'is-active' : ''}`}
                onClick={() => setAttackMode('random')}
              >
                🎲 Willekeurig
              </button>
            </div>

            <div className="attack-btn-grid">
              {!me.snowballUsed && (
                <button
                  type="button"
                  className="btn btn-frost btn-sm"
                  onClick={() => handleUseAttack(ATTACK_TYPES.SNOWBALL)}
                >
                  ❄️ Sneeuwbal
                </button>
              )}
              {!me.blackoutUsed && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleUseAttack(ATTACK_TYPES.BLACKOUT)}
                >
                  🔦 Stroomstoring
                </button>
              )}
              {!me.scrambleUsed && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleUseAttack(ATTACK_TYPES.SCRAMBLE)}
                >
                  🌪️ Sneeuwstorm
                </button>
              )}
            </div>
          </>
        )}

        {powerupNotice && <p className="snowball-sent-pill">{powerupNotice}</p>}
      </div>
    );
  };

  return (
    <div className="player-shell">
      {/* Compacte bovenbalk */}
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

      {/* HOOFDINHOUD MOBIEL */}
      <main className="player-main">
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
                <span><strong>Kerstster:</strong> 2x punten op een vraag</span>
              </div>
              <div className="legend-row">
                <span aria-hidden="true">❄️</span>
                <span><strong>Sneeuwbal &amp; 🔦 Stroomstoring:</strong> pest een tegenstander</span>
              </div>
              <div className="legend-row">
                <span aria-hidden="true">🛡️</span>
                <span><strong>Kerstschild:</strong> kaatst een aanval terug naar de gooier!</span>
              </div>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleLeaveGame}>
              Verlaat kamer
            </button>
          </section>
        )}

        {/* 3-2-1 AFTEL-INTRO */}
        {phase === PHASES.COUNTDOWN && question && (
          <section className="player-center-card">
            <span className="category-badge">{question.category}</span>
            <div className="player-countdown-big">{gameState.countdownNum}</div>
            <h1>Houd je vingers klaar!</h1>
            {gameState.isFinalQuestion && (
              <p className="final-wager-pill">
                💰 Finale-inzet: {me?.myWager || 0} punten op het spel!
              </p>
            )}
          </section>
        )}

        {/* 🎁 MYSTERY KERSTPAKJE */}
        {phase === PHASES.MYSTERY_GIFT && gameState.mystery && (
          <section className="player-center-card">
            <span className="final-wager-pill">🎁 BONUSRONDE</span>
            {gameState.mystery.outcome ? (
              <>
                <span className="player-big-emoji" aria-hidden="true">
                  {gameState.mystery.outcome.icon}
                </span>
                <h1>{gameState.mystery.outcome.title}</h1>
                <p>{gameState.mystery.outcome.description}</p>
              </>
            ) : gameState.mystery.isPicker ? (
              <>
                <h1>Kies jouw Mystery Pakje!</h1>
                <p>Tik op één van de 3 cadeautjes — wat zit erin?</p>
                <div className="mobile-gift-grid">
                  {MYSTERY_BOXES.map((box) => (
                    <button
                      key={box.id}
                      type="button"
                      className="mobile-gift-btn"
                      style={{ '--gift-bg': box.color, '--gift-ribbon': box.ribbon }}
                      onClick={() => handlePickGift(box.id)}
                    >
                      <span className="mobile-gift-icon" aria-hidden="true">{box.icon}</span>
                      <strong>{box.label}</strong>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <span className="player-big-emoji" aria-hidden="true">🎁</span>
                <h1>
                  {gameState.mystery.pickerAvatar} {gameState.mystery.pickerName} kiest een
                  pakje!
                </h1>
                <p>Kijk op het TV-scherm en stuur alvast emoji’s!</p>
              </>
            )}
          </section>
        )}

        {/* 💰 FINALE-INZET */}
        {phase === PHASES.FINAL_WAGER && question && me && (
          <section className="player-center-card wager-mobile-card">
            <span className="final-wager-pill">💰 DE GROTE FINALE</span>
            <h1>Zet je punten in!</h1>
            <p>
              Categorie: <strong>{question.category}</strong>. Goed = erbij, fout = kwijt!
            </p>

            {me.myWager !== null ? (
              <div className="wager-locked-banner">
                <strong>Inzet vergrendeld: {me.myWager.toLocaleString('nl-NL')} punten!</strong>
                <span>Even wachten tot iedereen heeft ingezet...</span>
              </div>
            ) : (
              <div className="mobile-wager-grid">
                {[
                  { label: '0% — Veilig', pct: 0 },
                  { label: '25% — Voorzichtig', pct: 0.25 },
                  { label: '50% — Gedurfd', pct: 0.5 },
                  { label: '100% — Alles of niets!', pct: 1 },
                ].map((opt) => {
                  const pts = Math.round((me.wagerCap * opt.pct) / 10) * 10;
                  return (
                    <button
                      key={opt.pct}
                      type="button"
                      className={`mobile-wager-btn ${opt.pct === 1 ? 'is-allin' : ''}`}
                      onClick={() => handlePlaceWager(pts)}
                    >
                      <strong>{opt.label}</strong>
                      <span>{pts.toLocaleString('nl-NL')} pt</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ACTIEVE VRAAG */}
        {phase === PHASES.QUESTION && question && me && (
          <section className="player-question-wrap" aria-label="Antwoord geven">
            <div className="player-q-header">
              <span className="player-q-num">
                {gameState.isFinalQuestion
                  ? `💰 Finale (${me.myWager || 0} pt)`
                  : `Vraag ${gameState.questionIndex + 1}/${gameState.totalQuestions}`}
              </span>
              <span className="player-q-cat">{question.category}</span>
            </div>

            <p className="player-q-text">{question.question}</p>

            {/* Progressieve emoji hints op mobiel */}
            {question.type === 'emoji_riddle' && question.emojis && (
              <div className="mobile-emoji-clues" aria-label="Emoji hints">
                {question.emojis.map((em, i) => (
                  <span key={i} className="mobile-emoji-clue-chip">{em}</span>
                ))}
              </div>
            )}

            {/* Prank-waarschuwing voor Sneeuwstorm of Kopstand */}
            {scrambleTriggered && !me.answered && (
              <div className="prank-banner">
                🌪️ Sneeuwstorm van {activeAttack?.attackerAvatar} {activeAttack?.attackerName}! Knoppen gehusseld!
              </div>
            )}
            {isUpsideDownNow && (
              <div className="prank-banner">
                🙃 Grinch-grapje! Je antwoorden staan op z’n kop!
              </div>
            )}

            {/* Kerstster 2x Powerup */}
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

            {me.answered ? (
              <div className="player-locked-card">
                <span className="locked-icon" aria-hidden="true">✓</span>
                <h2>Antwoord vergrendeld!</h2>
                <p>
                  {me.starArmed
                    ? '⭐ Met 2x Kerstster-bonus! Nu duimen voor de uitslag...'
                    : 'Even wachten tot de rest klaar is.'}
                </p>
                {renderPowerupArsenal()}
              </div>
            ) : (
              <div
                className={`player-pad-container ${
                  isUpsideDownNow ? 'is-upside-down' : ''
                }`}
              >
                {/* Meerkeuze & Emoji-raadsel 2x2 knoppen */}
                {(question.type === 'multiple_choice' ||
                  question.type === 'emoji_riddle') && (
                  <div className="mobile-mc-grid">
                    {optionIndices.map((origIdx) => (
                      <button
                        key={origIdx}
                        type="button"
                        className="mobile-answer-btn"
                        style={{
                          '--btn-bg': OPTION_STYLES[origIdx].bg,
                          '--btn-border': OPTION_STYLES[origIdx].border,
                        }}
                        onClick={() => handleAnswerChoice(origIdx)}
                      >
                        <span className="mobile-answer-shape" aria-hidden="true">
                          {OPTION_STYLES[origIdx].shape}
                        </span>
                        <span className="mobile-answer-label">
                          {question.options[origIdx]}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Waar / Niet waar */}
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

                {/* Op volgorde zetten (1 -> 4 aantikken) */}
                {question.type === 'ordering' && (
                  <div className="mobile-ordering-wrap">
                    <div className="mobile-ordering-hint">
                      <span>
                        Tik aan van 1 naar {question.items?.length || 4}
                        {question.orderHint ? ` (${question.orderHint})` : ''}
                      </span>
                      {selectedOrder.length > 0 && (
                        <button
                          type="button"
                          className="text-action-btn"
                          onClick={() => setSelectedOrder([])}
                        >
                          Opnieuw
                        </button>
                      )}
                    </div>
                    <div className="mobile-ordering-list">
                      {(question.orderingShuffle || [0, 1, 2, 3]).map((origIdx) => {
                        const pos = selectedOrder.indexOf(origIdx);
                        const chosen = pos !== -1;
                        return (
                          <button
                            key={origIdx}
                            type="button"
                            className={`mobile-order-item ${chosen ? 'is-picked' : ''}`}
                            onClick={() => handleToggleOrderItem(origIdx)}
                          >
                            <span className="order-slot-badge">
                              {chosen ? pos + 1 : '•'}
                            </span>
                            <span className="order-item-text">
                              {question.items?.[origIdx]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      className="btn btn-gold btn-full"
                      disabled={selectedOrder.length !== (question.items?.length || 4)}
                      onClick={handleSubmitOrder}
                    >
                      Bevestig volgorde ({selectedOrder.length}/{question.items?.length || 4})
                    </button>
                  </div>
                )}

                {/* Wie van de familie...? */}
                {question.type === 'family_vote' && (
                  <div className="mobile-vote-grid">
                    {(question.voteCandidates || []).map((cand) => (
                      <button
                        key={cand.id}
                        type="button"
                        className="mobile-vote-card"
                        onClick={() => handleAnswerChoice(cand.id)}
                      >
                        <span className="mobile-vote-avatar" aria-hidden="true">
                          {cand.avatar}
                        </span>
                        <strong className="mobile-vote-name">{cand.name}</strong>
                      </button>
                    ))}
                  </div>
                )}

                {/* ❄️ Sneeuwbal-overlay */}
                {isSnowballedNow && (
                  <SnowballOverlay
                    attackerName={activeAttack?.attackerName}
                    attackerAvatar={activeAttack?.attackerAvatar}
                    onCleared={() => setClearedAttackQuestionId(question.id)}
                  />
                )}

                {/* 🔦 Stroomstoring (Zaklamp) overlay */}
                {isBlackoutNow && (
                  <BlackoutOverlay
                    attackerName={activeAttack?.attackerName}
                    attackerAvatar={activeAttack?.attackerAvatar}
                    onCleared={() => setClearedAttackQuestionId(question.id)}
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
                    : question?.type === 'ordering'
                    ? `${me.roundResult.matches || 0} van ${me.roundResult.totalSlots || 4} op de juiste plek!`
                    : question?.type === 'family_vote'
                    ? me.roundResult.isCorrect
                      ? 'Je zat bij de meerderheid!'
                      : 'Gezellige stem!'
                    : me.roundResult.isCorrect
                    ? 'Helemaal goed!'
                    : me.roundResult.answered
                    ? 'Helaas, niet goed'
                    : 'Tijd was om!'}
                </h1>

                <div className="feedback-points">
                  {me.roundResult.pointsEarned >= 0 ? '+' : ''}
                  {me.roundResult.pointsEarned.toLocaleString('nl-NL')} punten
                  {me.roundResult.usedStar && (
                    <span className="star-tag">⭐ 2x Kerstster!</span>
                  )}
                  {me.roundResult.wagerOutcome === 'won' && (
                    <span className="star-tag">💰 Inzet gewonnen!</span>
                  )}
                  {me.roundResult.wagerOutcome === 'lost' && (
                    <span className="wager-lost-tag">💔 Inzet verloren</span>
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

            {renderPowerupArsenal()}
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

      {/* Live Emoji-reactiebalk */}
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
