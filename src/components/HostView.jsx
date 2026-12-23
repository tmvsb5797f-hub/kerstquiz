import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import QRCode from 'qrcode';
import confetti from 'canvas-confetti';
import { QUIZ_TITLE } from '../data/questions';
import {
  getAllCategories,
  getAllQuestions,
  shuffleQuestions,
} from '../game/questionStore';
import {
  PHASES,
  OPTION_STYLES,
  generateRoomCode,
  getJoinUrl,
} from '../game/constants';
import { evaluateQuestion, getRankedPlayers, computeAwards } from '../game/scoring';
import { useHostPeer } from '../game/peerHost';
import { saveHostSnapshot, loadHostSnapshot, clearHostSnapshot } from '../game/storage';
import { soundEngine } from '../utils/sound';
import FloatingEmojis from './FloatingEmojis';

const INITIAL_HOST = () => {
  const saved = loadHostSnapshot();
  if (saved && saved.roomCode) {
    return {
      roomCode: saved.roomCode,
      phase: saved.phase || PHASES.LOBBY,
      questionIndex: saved.questionIndex || 0,
      players: (saved.players || []).map((p) => ({ ...p, connected: false })),
      pendingSnowballs: saved.pendingSnowballs || {},
      activeDeck: Array.isArray(saved.activeDeck) && saved.activeDeck.length ? saved.activeDeck : null,
      selectedCategoryIds: Array.isArray(saved.selectedCategoryIds)
        ? saved.selectedCategoryIds
        : null,
      shuffleEnabled: Boolean(saved.shuffleEnabled),
    };
  }
  return {
    roomCode: generateRoomCode(4),
    phase: PHASES.LOBBY,
    questionIndex: 0,
    players: [],
    pendingSnowballs: {},
    activeDeck: null,
    selectedCategoryIds: null,
    shuffleEnabled: false,
  };
};

export default function HostView({ onExit, onOpenEditor, snowEnabled, onToggleSnow }) {
  const initData = useMemo(() => INITIAL_HOST(), []);

  // Beschikbare categorieën en vragen (standaard + eigen vragen uit localStorage)
  const allCategories = useMemo(() => getAllCategories(), []);
  const allQuestions = useMemo(() => getAllQuestions(), []);

  const categoriesWithCounts = useMemo(() => {
    const counts = {};
    for (const q of allQuestions) {
      counts[q.categoryId] = (counts[q.categoryId] || 0) + 1;
    }
    return allCategories
      .map((cat) => ({ ...cat, count: counts[cat.id] || 0 }))
      .filter((cat) => cat.count > 0);
  }, [allCategories, allQuestions]);

  const [selectedCategoryIds, setSelectedCategoryIds] = useState(() => {
    const validIds = categoriesWithCounts.map((c) => c.id);
    if (initData.selectedCategoryIds && initData.selectedCategoryIds.length > 0) {
      const filtered = initData.selectedCategoryIds.filter((id) => validIds.includes(id));
      if (filtered.length > 0) return filtered;
    }
    return validIds;
  });
  const [shuffleEnabled, setShuffleEnabled] = useState(initData.shuffleEnabled);
  const [activeDeck, setActiveDeck] = useState(() => initData.activeDeck || allQuestions);

  const lobbySelectedQuestions = useMemo(() => {
    const set = new Set(selectedCategoryIds);
    return allQuestions.filter((q) => set.has(q.categoryId));
  }, [allQuestions, selectedCategoryIds]);

  const [roomCode, setRoomCode] = useState(initData.roomCode);
  const [phase, setPhase] = useState(initData.phase);
  const [questionIndex, setQuestionIndex] = useState(initData.questionIndex);
  const [players, setPlayers] = useState(initData.players);
  const [answers, setAnswers] = useState({});
  const [armedStars, setArmedStars] = useState({});
  const [roundResults, setRoundResults] = useState({});
  const [pendingSnowballs, setPendingSnowballs] = useState(initData.pendingSnowballs);
  const [activeSnowballs, setActiveSnowballs] = useState({});
  const [timeRemaining, setTimeRemaining] = useState(20);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [muted, setMuted] = useState(false);
  const [floatingEmojis, setFloatingEmojis] = useState([]);
  const [toast, setToast] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const questionStartRef = useRef(Date.now());
  const toastTimerRef = useRef(null);
  const hasRevealedRef = useRef(false);

  const deckInUse = phase === PHASES.LOBBY ? lobbySelectedQuestions : activeDeck;

  // Houd verse state-refs bij voor PeerJS callbacks
  const stateRef = useRef({});
  stateRef.current = {
    roomCode,
    phase,
    questionIndex,
    players,
    answers,
    armedStars,
    roundResults,
    pendingSnowballs,
    activeSnowballs,
    timeRemaining,
    deck: deckInUse,
  };

  const currentQuestion = deckInUse[questionIndex] || null;
  const joinUrl = useMemo(() => getJoinUrl(roomCode), [roomCode]);
  const rankedPlayers = useMemo(() => getRankedPlayers(players), [players]);

  const showToast = useCallback((text, icon = '✨') => {
    setToast({ text, icon, id: Date.now() });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4200);
  }, []);

  const toggleCategory = (catId) => {
    setSelectedCategoryIds((prev) => {
      if (prev.includes(catId)) {
        return prev.filter((id) => id !== catId);
      }
      return [...prev, catId];
    });
  };

  const selectAllCategories = () => {
    setSelectedCategoryIds(categoriesWithCounts.map((c) => c.id));
  };

  // Bouw een gepersonaliseerd sync-pakket per speler
  const buildSyncPayload = useCallback((playerId, overrideState = null) => {
    const s = overrideState || stateRef.current;
    const deck = s.deck || [];
    const q = deck[s.questionIndex] || null;
    const ranked = getRankedPlayers(s.players);
    const me = ranked.find((p) => p.id === playerId);
    if (!me) return null;

    const opponents = ranked.filter((p) => p.id !== playerId);
    const leaderOpponent =
      opponents.find((p) => p.connected) || opponents[0] || null;

    const showAnswer = s.phase !== PHASES.QUESTION;
    const totalTime = q?.timeLimit || 20;

    return {
      type: 'STATE_SYNC',
      phase: s.phase,
      roomCode: s.roomCode,
      questionIndex: s.questionIndex,
      totalQuestions: deck.length,
      timeRemaining: s.timeRemaining,
      totalTime,
      question: q
        ? {
            id: q.id,
            type: q.type,
            category: q.categoryIcon ? `${q.categoryIcon} ${q.category}` : q.category,
            question: q.question,
            options: q.options || null,
            unit: q.unit || null,
            timeLimit: totalTime,
            ...(showAnswer
              ? {
                  correctAnswer: q.correctAnswer,
                  explanation: q.explanation,
                }
              : {}),
          }
        : null,
      me: {
        id: me.id,
        name: me.name,
        avatar: me.avatar,
        score: me.score,
        rank: me.rank,
        totalPlayers: ranked.length,
        streak: me.streak || 0,
        starUsed: Boolean(me.starUsed),
        snowballUsed: Boolean(me.snowballUsed),
        answered: Boolean(s.answers[playerId]),
        myAnswer: s.answers[playerId]?.value ?? null,
        starArmed: Boolean(s.armedStars[playerId]),
        snowballedBy: s.activeSnowballs[playerId] || null,
        roundResult: s.roundResults[playerId] || null,
      },
      canThrowSnowball:
        !me.snowballUsed &&
        s.questionIndex < deck.length - 1 &&
        opponents.length > 0 &&
        s.phase !== PHASES.PODIUM,
      leaderTarget: leaderOpponent
        ? {
            id: leaderOpponent.id,
            name: leaderOpponent.name,
            avatar: leaderOpponent.avatar,
            rank: leaderOpponent.rank,
          }
        : null,
      hasOpponents: opponents.length > 0,
      podiumTop3:
        s.phase === PHASES.PODIUM
          ? ranked.slice(0, 3).map((p) => ({
              id: p.id,
              name: p.name,
              avatar: p.avatar,
              score: p.score,
              rank: p.rank,
            }))
          : null,
    };
  }, []);

  const handlersRef = useRef({});
  const { status: peerStatus, errorMessage: peerError, broadcast } = useHostPeer(
    roomCode,
    handlersRef
  );

  useEffect(() => {
    broadcast((playerId) => buildSyncPayload(playerId));
  }, [
    phase,
    questionIndex,
    players,
    answers,
    armedStars,
    roundResults,
    activeSnowballs,
    pendingSnowballs,
    activeDeck,
    broadcast,
    buildSyncPayload,
  ]);

  // Bewaar herstel-snapshot in sessionStorage
  useEffect(() => {
    saveHostSnapshot({
      roomCode,
      phase,
      questionIndex,
      players,
      pendingSnowballs,
      activeDeck: phase === PHASES.LOBBY ? null : activeDeck,
      selectedCategoryIds,
      shuffleEnabled,
    });
  }, [
    roomCode,
    phase,
    questionIndex,
    players,
    pendingSnowballs,
    activeDeck,
    selectedCategoryIds,
    shuffleEnabled,
  ]);

  // Genereer haarscherpe QR-code voor de lobby
  useEffect(() => {
    if (!joinUrl) return;
    QRCode.toDataURL(joinUrl, {
      width: 340,
      margin: 2,
      color: {
        dark: '#0B261E',
        light: '#FBF7EE',
      },
      errorCorrectionLevel: 'M',
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [joinUrl]);

  // Registreer PeerJS inkomende events
  handlersRef.current = {
    onPlayerJoin: ({ playerId, name, avatar }, sendDirect) => {
      let nextPlayers = [];
      let isNewPlayer = false;

      setPlayers((prev) => {
        const byId = prev.findIndex((p) => p.id === playerId);
        const byName =
          byId === -1
            ? prev.findIndex(
                (p) => !p.connected && p.name.toLowerCase() === name.toLowerCase()
              )
            : -1;
        const matchIndex = byId !== -1 ? byId : byName;

        if (matchIndex !== -1) {
          const existing = prev[matchIndex];
          const updated = {
            ...existing,
            id: playerId,
            name: name || existing.name,
            avatar: avatar || existing.avatar,
            connected: true,
          };
          nextPlayers = prev.map((p, idx) => (idx === matchIndex ? updated : p));
          return nextPlayers;
        }

        isNewPlayer = true;
        const created = {
          id: playerId,
          name: name || 'Speler',
          avatar: avatar || '🎅',
          score: 0,
          streak: 0,
          bestStreak: 0,
          correctCount: 0,
          estimationWins: 0,
          totalSpeedMs: 0,
          starUsed: false,
          snowballUsed: false,
          lastRoundPoints: 0,
          connected: true,
        };
        nextPlayers = [...prev, created];
        return nextPlayers;
      });

      if (isNewPlayer) {
        soundEngine.playJoin();
      } else {
        showToast(`${avatar} ${name} is weer verbonden!`, '🔌');
      }

      setTimeout(() => {
        const payload = buildSyncPayload(playerId, {
          ...stateRef.current,
          players: nextPlayers.length ? nextPlayers : stateRef.current.players,
        });
        if (payload) sendDirect(payload);
      }, 30);
    },

    onPlayerDisconnect: (playerId) => {
      setPlayers((prev) =>
        prev.map((p) => (p.id === playerId ? { ...p, connected: false } : p))
      );
    },

    onPlayerMessage: (playerId, msg) => {
      const s = stateRef.current;
      const deck = s.deck || [];
      const player = s.players.find((p) => p.id === playerId);
      if (!player) return;

      if (msg.type === 'TOGGLE_STAR') {
        if (s.phase !== PHASES.QUESTION || player.starUsed || s.answers[playerId]) {
          return;
        }
        const armed = Boolean(msg.armed);
        if (armed) soundEngine.playStar();
        setArmedStars((prev) => ({ ...prev, [playerId]: armed }));
        return;
      }

      if (msg.type === 'ANSWER') {
        if (s.phase !== PHASES.QUESTION || s.answers[playerId]) return;
        const q = deck[s.questionIndex];
        if (!q) return;

        const elapsedMs = Math.max(0, Date.now() - questionStartRef.current);
        const totalMs = (q.timeLimit || 20) * 1000;
        const remainingMs = Math.max(0, totalMs - elapsedMs);
        const usedStar = Boolean(s.armedStars[playerId]) && !player.starUsed;

        let cleanValue = msg.value;
        if (q.type === 'estimation') {
          const parsed = Number(String(msg.value).replace(',', '.'));
          if (Number.isNaN(parsed)) return;
          cleanValue = parsed;
        }

        soundEngine.playAnswerLock();
        setAnswers((prev) => ({
          ...prev,
          [playerId]: {
            value: cleanValue,
            elapsedMs,
            remainingMs,
            usedStar,
            wasSnowballed: Boolean(s.activeSnowballs[playerId]),
          },
        }));
        return;
      }

      if (msg.type === 'THROW_SNOWBALL') {
        if (player.snowballUsed || s.questionIndex >= deck.length - 1) return;
        const ranked = getRankedPlayers(s.players);
        const opponents = ranked.filter((p) => p.id !== playerId);
        if (!opponents.length) return;

        let target = null;
        if (msg.mode === 'random') {
          const pool = opponents.filter((p) => p.connected);
          const list = pool.length ? pool : opponents;
          target = list[Math.floor(Math.random() * list.length)];
        } else {
          target = opponents.find((p) => p.connected) || opponents[0];
        }

        if (!target) return;

        soundEngine.playSnowball();
        setPlayers((prev) =>
          prev.map((p) => (p.id === playerId ? { ...p, snowballUsed: true } : p))
        );
        setPendingSnowballs((prev) => ({
          ...prev,
          [target.id]: {
            attackerId: player.id,
            attackerName: player.name,
            attackerAvatar: player.avatar,
          },
        }));
        showToast(
          `${player.avatar} ${player.name} gooide een sneeuwbal naar ${target.avatar} ${target.name}!`,
          '❄️'
        );
        return;
      }

      if (msg.type === 'EMOJI') {
        const allowed = ['🎄', '😂', '❄️', '🔥', '👏'];
        if (!allowed.includes(msg.emoji)) return;
        soundEngine.playEmojiPop();
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const bubble = {
          id,
          emoji: msg.emoji,
          senderName: player.name,
          senderAvatar: player.avatar,
          x: 10 + Math.random() * 78,
          drift: Math.round((Math.random() - 0.5) * 90),
          scale: (0.9 + Math.random() * 0.45).toFixed(2),
        };
        setFloatingEmojis((prev) => [...prev.slice(-24), bubble]);
        setTimeout(() => {
          setFloatingEmojis((prev) => prev.filter((item) => item.id !== id));
        }, 3600);
      }
    },
  };

  // Start een specifieke vraag uit het actieve deck
  const startQuestion = useCallback((idx, customDeck = null) => {
    const deck = customDeck || stateRef.current.deck || [];
    const q = deck[idx];
    if (!q) return;

    soundEngine.init();
    soundEngine.playQuestionStart();

    hasRevealedRef.current = false;
    questionStartRef.current = Date.now();
    setQuestionIndex(idx);
    setAnswers({});
    setArmedStars({});
    setRoundResults({});

    setActiveSnowballs(stateRef.current.pendingSnowballs || {});
    setPendingSnowballs({});

    setTimeRemaining(q.timeLimit || 20);
    setPhase(PHASES.QUESTION);
  }, []);

  // Start een nieuwe quiz vanuit de lobby met de gekozen categorieën
  const startQuizFromLobby = useCallback(() => {
    if (players.length === 0 || lobbySelectedQuestions.length === 0) return;
    const preparedDeck = shuffleEnabled
      ? shuffleQuestions(lobbySelectedQuestions)
      : [...lobbySelectedQuestions];
    setActiveDeck(preparedDeck);
    startQuestion(0, preparedDeck);
  }, [players.length, lobbySelectedQuestions, shuffleEnabled, startQuestion]);

  // Onthul het juiste antwoord en bereken de scores
  const revealAnswer = useCallback(() => {
    if (hasRevealedRef.current) return;
    const s = stateRef.current;
    const q = (s.deck || [])[s.questionIndex];
    if (!q) return;

    hasRevealedRef.current = true;
    soundEngine.playReveal();

    const { updatedPlayers, results } = evaluateQuestion(q, s.players, s.answers);
    setPlayers(updatedPlayers);
    setRoundResults(results);
    setPhase(PHASES.REVEAL);
  }, []);

  // Ga naar tussenstand of podium
  const goToLeaderboardOrPodium = useCallback(() => {
    const s = stateRef.current;
    const total = (s.deck || []).length;
    if (s.questionIndex >= total - 1) {
      setPhase(PHASES.PODIUM);
      soundEngine.playPodium();
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!prefersReduced) {
        const colors = ['#E6B85C', '#C9303E', '#FBF7EE', '#2E9E64'];
        confetti({ particleCount: 90, spread: 78, origin: { y: 0.6 }, colors });
        setTimeout(() => {
          confetti({ particleCount: 70, angle: 60, spread: 60, origin: { x: 0.1, y: 0.65 }, colors });
          confetti({ particleCount: 70, angle: 120, spread: 60, origin: { x: 0.9, y: 0.65 }, colors });
        }, 450);
      }
    } else {
      setPhase(PHASES.LEADERBOARD);
    }
  }, []);

  // Countdown timer tijdens een vraag
  useEffect(() => {
    if (phase !== PHASES.QUESTION || !currentQuestion) return undefined;

    const timer = setInterval(() => {
      setTimeRemaining((prev) => {
        const next = prev - 1;
        if (next > 0 && next <= 5) {
          soundEngine.playTick(true);
        } else if (next > 5 && next <= 10) {
          soundEngine.playTick(false);
        }
        if (next <= 0) {
          clearInterval(timer);
          setTimeout(() => revealAnswer(), 180);
          return 0;
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [phase, currentQuestion, revealAnswer]);

  const connectedPlayers = useMemo(
    () => players.filter((p) => p.connected),
    [players]
  );
  const answeredCount = Object.keys(answers).length;
  const targetAnswerCount = Math.max(connectedPlayers.length, 1);

  useEffect(() => {
    if (
      phase === PHASES.QUESTION &&
      connectedPlayers.length > 0 &&
      connectedPlayers.every((p) => Boolean(answers[p.id]))
    ) {
      const quickTimer = setTimeout(() => {
        revealAnswer();
      }, 900);
      return () => clearTimeout(quickTimer);
    }
    return undefined;
  }, [phase, connectedPlayers, answers, revealAnswer]);

  // Slimme volgende-stap actie (voor knoppen én spatiebalk/pijltjestoets)
  const handlePrimaryAdvance = useCallback(() => {
    if (phase === PHASES.LOBBY) {
      startQuizFromLobby();
    } else if (phase === PHASES.QUESTION) {
      revealAnswer();
    } else if (phase === PHASES.REVEAL) {
      goToLeaderboardOrPodium();
    } else if (phase === PHASES.LEADERBOARD) {
      startQuestion(questionIndex + 1);
    }
  }, [
    phase,
    startQuizFromLobby,
    revealAnswer,
    goToLeaderboardOrPodium,
    startQuestion,
    questionIndex,
  ]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'BUTTON'].includes(e.target.tagName)) {
        if (e.code === 'ArrowRight') {
          e.preventDefault();
          handlePrimaryAdvance();
        }
        return;
      }
      if (e.code === 'Space' || e.code === 'ArrowRight') {
        e.preventDefault();
        handlePrimaryAdvance();
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePrimaryAdvance, handleToggleMute]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const handleResetGame = () => {
    setPlayers((prev) =>
      prev.map((p) => ({
        ...p,
        score: 0,
        streak: 0,
        bestStreak: 0,
        correctCount: 0,
        estimationWins: 0,
        totalSpeedMs: 0,
        starUsed: false,
        snowballUsed: false,
        lastRoundPoints: 0,
      }))
    );
    setAnswers({});
    setArmedStars({});
    setRoundResults({});
    setPendingSnowballs({});
    setActiveSnowballs({});
    setQuestionIndex(0);
    setPhase(PHASES.LOBBY);
  };

  const handleNewRoom = () => {
    clearHostSnapshot();
    setPlayers([]);
    setAnswers({});
    setArmedStars({});
    setRoundResults({});
    setPendingSnowballs({});
    setActiveSnowballs({});
    setQuestionIndex(0);
    setPhase(PHASES.LOBBY);
    setRoomCode(generateRoomCode(4));
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // negeren
    }
  };

  const removePlayer = (id) => {
    setPlayers((prev) => prev.filter((p) => p.id !== id));
  };

  const primaryButtonLabel = useMemo(() => {
    if (phase === PHASES.LOBBY) {
      return `Start de Kerstquiz (${lobbySelectedQuestions.length} ${
        lobbySelectedQuestions.length === 1 ? 'vraag' : 'vragen'
      })`;
    }
    if (phase === PHASES.QUESTION) return 'Toon antwoord';
    if (phase === PHASES.REVEAL) {
      return questionIndex >= deckInUse.length - 1 ? 'Naar het podium!' : 'Toon tussenstand';
    }
    if (phase === PHASES.LEADERBOARD) {
      return `Volgende vraag (${questionIndex + 2}/${deckInUse.length})`;
    }
    return null;
  }, [phase, lobbySelectedQuestions.length, questionIndex, deckInUse.length]);

  const awards = useMemo(
    () => (phase === PHASES.PODIUM ? computeAwards(players) : []),
    [phase, players]
  );

  const optionBreakdown = useMemo(() => {
    if (!currentQuestion || phase !== PHASES.REVEAL) return [];
    if (currentQuestion.type === 'multiple_choice') {
      return currentQuestion.options.map((label, idx) => {
        const pickedBy = players.filter((p) => answers[p.id]?.value === idx);
        return {
          key: OPTION_STYLES[idx].key,
          shape: OPTION_STYLES[idx].shape,
          label,
          isCorrect: idx === currentQuestion.correctAnswer,
          pickedBy,
          style: OPTION_STYLES[idx],
        };
      });
    }
    if (currentQuestion.type === 'true_false') {
      return [
        {
          key: 'W',
          shape: '✓',
          label: 'Waar',
          isCorrect: currentQuestion.correctAnswer === true,
          pickedBy: players.filter((p) => answers[p.id]?.value === true),
          style: { bg: '#1E6B42', border: '#5AC48A' },
        },
        {
          key: 'N',
          shape: '✗',
          label: 'Niet waar',
          isCorrect: currentQuestion.correctAnswer === false,
          pickedBy: players.filter((p) => answers[p.id]?.value === false),
          style: { bg: '#A82431', border: '#E86B77' },
        },
      ];
    }
    return [];
  }, [currentQuestion, phase, players, answers]);

  const estimationRanking = useMemo(() => {
    if (!currentQuestion || currentQuestion.type !== 'estimation' || phase !== PHASES.REVEAL) {
      return [];
    }
    return players
      .map((p) => ({
        player: p,
        res: roundResults[p.id],
      }))
      .sort((a, b) => {
        if (!a.res?.answered && !b.res?.answered) return 0;
        if (!a.res?.answered) return 1;
        if (!b.res?.answered) return -1;
        return a.res.diff - b.res.diff;
      });
  }, [currentQuestion, phase, players, roundResults]);

  const maxScore = Math.max(1000, ...rankedPlayers.map((p) => p.score));

  return (
    <div className="host-layout">
      <div className="lights-garland" aria-hidden="true">
        {Array.from({ length: 18 }).map((_, i) => (
          <span key={i} className={`light-bulb light-bulb--${i % 4}`} />
        ))}
      </div>

      {/* Bovenbalk voor de Host */}
      <header className="host-header">
        <div className="host-brand">
          <span className="host-brand-star" aria-hidden="true">★</span>
          <span className="host-brand-name">{QUIZ_TITLE}</span>
          {phase !== PHASES.LOBBY && phase !== PHASES.PODIUM && (
            <span className="host-progress-pill">
              Vraag {questionIndex + 1} van {deckInUse.length}
            </span>
          )}
        </div>

        <div className="host-status-group">
          <div className="host-room-pill" title="Kamercode">
            <span className="host-room-label">Kamer</span>
            <strong className="host-room-code">{roomCode}</strong>
            <span
              className={`status-dot status-dot--${peerStatus}`}
              title={
                peerStatus === 'ready'
                  ? 'Verbonden en klaar voor spelers'
                  : 'Verbinding maken...'
              }
            />
          </div>

          {phase === PHASES.LOBBY && onOpenEditor && (
            <button
              type="button"
              className="icon-pill icon-pill--text"
              onClick={onOpenEditor}
            >
              ✏️ Vragen beheren
            </button>
          )}

          <button
            type="button"
            className="icon-pill"
            onClick={onToggleSnow}
            aria-label={snowEnabled ? 'Sneeuw pauzeren' : 'Sneeuw aanzetten'}
            title={snowEnabled ? 'Sneeuw pauzeren' : 'Sneeuw aanzetten'}
          >
            <span aria-hidden="true">{snowEnabled ? '❄️' : '🌙'}</span>
          </button>

          <button
            type="button"
            className="icon-pill"
            onClick={handleToggleMute}
            aria-label={muted ? 'Geluid aanzetten' : 'Geluid dempen'}
            title={muted ? 'Geluid aanzetten (M)' : 'Geluid dempen (M)'}
          >
            <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span>
          </button>

          <button
            type="button"
            className="icon-pill"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Volledig scherm sluiten' : 'Volledig scherm openen'}
            title="Volledig scherm"
          >
            <span aria-hidden="true">{isFullscreen ? '⤢' : '⛶'}</span>
          </button>

          <button
            type="button"
            className="icon-pill icon-pill--text"
            onClick={() => {
              clearHostSnapshot();
              onExit();
            }}
          >
            Startpagina
          </button>
        </div>
      </header>

      {toast && (
        <div className="host-toast" role="status" aria-live="polite" key={toast.id}>
          <span aria-hidden="true">{toast.icon}</span>
          <span>{toast.text}</span>
        </div>
      )}

      {peerError && (
        <div className="host-error-banner" role="alert">
          <span>{peerError}</span>
          <button type="button" className="btn btn-gold btn-sm" onClick={handleNewRoom}>
            Nieuwe kamercode
          </button>
        </div>
      )}

      {/* HOOFDPODIUM (16:9 TV-STAGE) */}
      <main className="host-stage">
        {/* === LOBBY === */}
        {phase === PHASES.LOBBY && (
          <section className="lobby-grid" aria-label="Lobby">
            <div className="lobby-join-panel">
              <div>
                <h1 className="lobby-heading">Doe mee op je telefoon!</h1>
                <p className="lobby-lead">
                  Scan de QR-code met je camera of open de pagina en typ de kamercode in.
                </p>
              </div>

              <div className="qr-showcase">
                <div className="qr-frame">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR-code om mee te doen aan kamer ${roomCode}`}
                      width="210"
                      height="210"
                    />
                  ) : (
                    <div className="qr-placeholder">QR laden...</div>
                  )}
                </div>

                <div className="code-callout">
                  <span className="code-caption">Kamercode</span>
                  <div
                    className="code-letters"
                    aria-label={`Kamercode ${roomCode.split('').join(' ')}`}
                  >
                    {roomCode.split('').map((ch, idx) => (
                      <span key={idx} className="code-tile">
                        {ch}
                      </span>
                    ))}
                  </div>

                  <div className="url-row">
                    <code className="join-url-text">{joinUrl}</code>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleCopyUrl}
                    >
                      {copiedUrl ? 'Gekopieerd!' : 'Kopieer link'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Categorie-kiezer & hussel-optie in de Lobby */}
              <div className="lobby-categories-box">
                <div className="lobby-cat-header">
                  <strong>
                    Categorieën ({lobbySelectedQuestions.length}{' '}
                    {lobbySelectedQuestions.length === 1 ? 'vraag' : 'vragen'} actief)
                  </strong>
                  <div className="lobby-cat-tools">
                    {selectedCategoryIds.length < categoriesWithCounts.length && (
                      <button
                        type="button"
                        className="text-action-btn"
                        onClick={selectAllCategories}
                      >
                        Alles kiezen
                      </button>
                    )}
                    <label className="shuffle-toggle">
                      <input
                        type="checkbox"
                        checked={shuffleEnabled}
                        onChange={(e) => setShuffleEnabled(e.target.checked)}
                      />
                      <span>Hussel volgorde</span>
                    </label>
                  </div>
                </div>

                <div className="lobby-cat-pills" role="group" aria-label="Kies categorieën">
                  {categoriesWithCounts.map((cat) => {
                    const active = selectedCategoryIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        className={`cat-chip ${active ? 'is-selected' : ''}`}
                        onClick={() => toggleCategory(cat.id)}
                        aria-pressed={active}
                      >
                        <span aria-hidden="true">{cat.icon}</span>
                        <span>{cat.name}</span>
                        <span className="cat-chip-count">{cat.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="lobby-players-panel">
              <div className="lobby-players-header">
                <h2>
                  Spelers in de kamer{' '}
                  <span className="player-count-badge">{players.length}</span>
                </h2>
                {players.length > 0 ? (
                  <span className="lobby-emoji-hint">
                    Test alvast de emoji-knoppen op je telefoon!
                  </span>
                ) : (
                  <span className="lobby-emoji-hint">
                    ⭐ Kerstster (2x) &amp; ❄️ Sneeuwbal staan klaar voor elke speler.
                  </span>
                )}
              </div>

              {players.length === 0 ? (
                <div className="lobby-empty">
                  <span className="lobby-empty-icon" aria-hidden="true">🎄</span>
                  <p>Wachten op de eerste familieleden...</p>
                  <p className="lobby-empty-sub">
                    Zodra iemand de QR-code scant verschijnt hun naam hier direct.
                  </p>
                </div>
              ) : (
                <ul className="lobby-player-list">
                  {players.map((p) => (
                    <li
                      key={p.id}
                      className={`lobby-player-card ${!p.connected ? 'is-offline' : ''}`}
                    >
                      <span className="player-avatar-lg" aria-hidden="true">
                        {p.avatar}
                      </span>
                      <div className="player-card-meta">
                        <strong className="player-card-name">{p.name}</strong>
                        <span className="player-card-status">
                          {p.connected ? 'Klaar om te spelen' : 'Even opnieuw verbinden...'}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="player-remove-btn"
                        onClick={() => removePlayer(p.id)}
                        aria-label={`Verwijder ${p.name}`}
                        title="Verwijder speler"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {/* === ACTIEVE VRAAG === */}
        {phase === PHASES.QUESTION && currentQuestion && (
          <section className="question-stage" aria-label="Actieve vraag">
            <div className="question-top-row">
              <div className="question-meta-badges">
                <span className="category-badge">
                  {currentQuestion.categoryIcon && (
                    <span aria-hidden="true">{currentQuestion.categoryIcon} </span>
                  )}
                  {currentQuestion.category}
                </span>
                <span className="type-badge">
                  {currentQuestion.type === 'multiple_choice' && 'Meerkeuze'}
                  {currentQuestion.type === 'true_false' && 'Waar of niet waar'}
                  {currentQuestion.type === 'estimation' && 'Schattingsvraag'}
                </span>
              </div>

              <div
                className={`timer-orb ${timeRemaining <= 5 ? 'is-urgent' : ''}`}
                aria-live="off"
              >
                <span className="timer-value">{timeRemaining}</span>
                <span className="timer-unit">s</span>
              </div>
            </div>

            <div className="timer-bar-track" aria-hidden="true">
              <div
                className={`timer-bar-fill ${timeRemaining <= 5 ? 'is-urgent' : ''}`}
                style={{
                  width: `${Math.max(
                    0,
                    (timeRemaining / (currentQuestion.timeLimit || 20)) * 100
                  )}%`,
                }}
              />
            </div>

            <div className={`question-hero ${currentQuestion.image ? 'has-media' : ''}`}>
              <h1 className="tv-question-text">{currentQuestion.question}</h1>
              {currentQuestion.image && (
                <figure className="tv-media-frame">
                  <img
                    src={currentQuestion.image}
                    alt={currentQuestion.imageAlt || 'Afbeelding bij deze kerstvraag'}
                  />
                </figure>
              )}
            </div>

            {currentQuestion.type === 'multiple_choice' && (
              <div className="tv-options-grid">
                {currentQuestion.options.map((opt, idx) => (
                  <div
                    key={idx}
                    className="tv-option-card"
                    style={{
                      '--card-bg': OPTION_STYLES[idx].bg,
                      '--card-border': OPTION_STYLES[idx].border,
                    }}
                  >
                    <span className="tv-option-marker" aria-hidden="true">
                      {OPTION_STYLES[idx].shape}
                    </span>
                    <span className="tv-option-text">{opt}</span>
                  </div>
                ))}
              </div>
            )}

            {currentQuestion.type === 'true_false' && (
              <div className="tv-tf-grid">
                <div
                  className="tv-option-card tv-option-card--tf"
                  style={{ '--card-bg': '#1E6B42', '--card-border': '#5AC48A' }}
                >
                  <span className="tv-option-marker" aria-hidden="true">✓</span>
                  <span className="tv-option-text">Waar</span>
                </div>
                <div
                  className="tv-option-card tv-option-card--tf"
                  style={{ '--card-bg': '#A82431', '--card-border': '#E86B77' }}
                >
                  <span className="tv-option-marker" aria-hidden="true">✗</span>
                  <span className="tv-option-text">Niet waar</span>
                </div>
              </div>
            )}

            {currentQuestion.type === 'estimation' && (
              <div className="tv-estimation-banner">
                <span className="tv-estimation-icon" aria-hidden="true">🎯</span>
                <div>
                  <strong>Typ jouw schatting op je telefoon!</strong>
                  <p>
                    Wie het dichtst bij het juiste getal
                    {currentQuestion.unit ? ` (in ${currentQuestion.unit})` : ''} zit, pakt
                    de meeste punten.
                  </p>
                </div>
              </div>
            )}

            <div className="question-answer-strip">
              <span className="answer-counter">
                Antwoorden binnen: <strong>{answeredCount}</strong> / {targetAnswerCount}
              </span>
              <div className="player-status-pills">
                {players.map((p) => {
                  const done = Boolean(answers[p.id]);
                  const snowed = Boolean(activeSnowballs[p.id]);
                  const starred = Boolean(armedStars[p.id]) && !p.starUsed;
                  return (
                    <span
                      key={p.id}
                      className={`mini-player-pill ${done ? 'is-done' : ''} ${
                        snowed ? 'is-snowed' : ''
                      }`}
                    >
                      <span aria-hidden="true">{p.avatar}</span>
                      <span>{p.name}</span>
                      {snowed && <span title="Moet sneeuw wegvegen">❄️</span>}
                      {starred && <span title="Kerstster 2x actief">⭐</span>}
                      {done && <span className="mini-check" aria-label="Geantwoord">✓</span>}
                    </span>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* === ANTWOORD ONTHULLING === */}
        {phase === PHASES.REVEAL && currentQuestion && (
          <section className="reveal-stage" aria-label="Antwoord onthulling">
            <div className="reveal-header">
              <span className="category-badge">
                {currentQuestion.categoryIcon && (
                  <span aria-hidden="true">{currentQuestion.categoryIcon} </span>
                )}
                {currentQuestion.category}
              </span>
              <h1 className="reveal-question">{currentQuestion.question}</h1>
            </div>

            {currentQuestion.type === 'estimation' ? (
              <div className="reveal-estimation-layout">
                <div className="exact-answer-card">
                  <span className="exact-label">Het juiste antwoord</span>
                  <div className="exact-number">
                    {currentQuestion.correctAnswer.toLocaleString('nl-NL')}
                    {currentQuestion.unit && (
                      <span className="exact-unit"> {currentQuestion.unit}</span>
                    )}
                  </div>
                  {currentQuestion.explanation && (
                    <p className="reveal-explanation">{currentQuestion.explanation}</p>
                  )}
                </div>

                <div className="estimation-results-list">
                  <h2>Alle schattingen</h2>
                  {estimationRanking.map(({ player, res }, idx) => (
                    <div
                      key={player.id}
                      className={`est-row ${res?.isClosest ? 'is-winner' : ''}`}
                    >
                      <span className="est-rank">#{idx + 1}</span>
                      <span className="est-player">
                        <span aria-hidden="true">{player.avatar}</span> {player.name}
                        {res?.usedStar && <span className="star-tag">⭐ 2x</span>}
                      </span>
                      <span className="est-guess">
                        {res?.answered
                          ? `${Number(res.value).toLocaleString('nl-NL')} ${
                              currentQuestion.unit || ''
                            }`
                          : 'Geen schatting'}
                      </span>
                      <span className="est-diff">
                        {res?.answered
                          ? res.diff === 0
                            ? 'Exact goed! 🎯'
                            : `${res.diff.toLocaleString('nl-NL')} eraf`
                          : '—'}
                      </span>
                      <strong className="est-points">
                        +{res?.pointsEarned || 0}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="reveal-choice-layout">
                <div className="reveal-bars">
                  {optionBreakdown.map((item) => {
                    const pct =
                      players.length > 0
                        ? Math.round((item.pickedBy.length / players.length) * 100)
                        : 0;
                    return (
                      <div
                        key={item.key}
                        className={`reveal-bar-card ${
                          item.isCorrect ? 'is-correct' : 'is-dimmed'
                        }`}
                        style={{
                          '--card-bg': item.style.bg,
                          '--card-border': item.style.border,
                        }}
                      >
                        <div className="reveal-bar-top">
                          <span className="reveal-bar-title">
                            <span className="reveal-shape" aria-hidden="true">
                              {item.shape}
                            </span>
                            {item.label}
                          </span>
                          <span className="reveal-bar-count">
                            {item.isCorrect && (
                              <span className="correct-pill">Juist antwoord ✓</span>
                            )}
                            <strong>{item.pickedBy.length}</strong>
                          </span>
                        </div>

                        <div className="reveal-bar-track">
                          <div
                            className="reveal-bar-fill"
                            style={{
                              width: `${Math.max(pct, item.pickedBy.length ? 8 : 0)}%`,
                            }}
                          />
                        </div>

                        {item.pickedBy.length > 0 && (
                          <div className="reveal-pickers">
                            {item.pickedBy.map((p) => {
                              const r = roundResults[p.id];
                              return (
                                <span key={p.id} className="picker-chip">
                                  {p.avatar} {p.name}
                                  {r?.pointsEarned > 0 && (
                                    <span className="picker-pts">
                                      +{r.pointsEarned}
                                      {r.usedStar ? ' ⭐' : ''}
                                    </span>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {currentQuestion.explanation && (
                  <aside className="reveal-fact-box">
                    <h2>Kerstweetje</h2>
                    <p>{currentQuestion.explanation}</p>
                  </aside>
                )}
              </div>
            )}
          </section>
        )}

        {/* === TUSSENSTAND === */}
        {phase === PHASES.LEADERBOARD && (
          <section className="leaderboard-stage" aria-label="Tussenstand">
            <div className="leaderboard-header">
              <h1>Tussenstand</h1>
              <p>
                Na vraag {questionIndex + 1} van {deckInUse.length} — nog{' '}
                {deckInUse.length - questionIndex - 1}{' '}
                {deckInUse.length - questionIndex - 1 === 1 ? 'vraag' : 'vragen'} te gaan!
              </p>
            </div>

            <ol className="leaderboard-list">
              {rankedPlayers.map((p) => {
                const widthPct = Math.max(12, Math.round((p.score / maxScore) * 100));
                const nextSnowballed = Boolean(pendingSnowballs[p.id]);
                return (
                  <li key={p.id} className={`lb-row ${p.rank === 1 ? 'is-leader' : ''}`}>
                    <span className="lb-rank">#{p.rank}</span>
                    <span className="lb-avatar" aria-hidden="true">
                      {p.avatar}
                    </span>
                    <div className="lb-main">
                      <div className="lb-name-line">
                        <strong className="lb-name">{p.name}</strong>
                        <div className="lb-badges">
                          {p.streak >= 2 && (
                            <span className="streak-badge">🔥 {p.streak} op een rij</span>
                          )}
                          {nextSnowballed && (
                            <span className="snow-warning-badge">
                              ❄️ Sneeuwbal bij volgende vraag!
                            </span>
                          )}
                          {!p.starUsed && (
                            <span className="powerup-dot" title="Heeft Kerstster (2x) nog over">
                              ⭐
                            </span>
                          )}
                          {!p.snowballUsed && (
                            <span className="powerup-dot" title="Heeft Sneeuwbal nog over">
                              ❄️
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="lb-bar-track">
                        <div className="lb-bar-fill" style={{ width: `${widthPct}%` }} />
                      </div>
                    </div>
                    <div className="lb-score-col">
                      <strong className="lb-score">
                        {p.score.toLocaleString('nl-NL')}
                      </strong>
                      {p.lastRoundPoints > 0 && (
                        <span className="lb-delta">+{p.lastRoundPoints}</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {/* === PODIUM === */}
        {phase === PHASES.PODIUM && (
          <section className="podium-stage" aria-label="Eindstand en podium">
            <h1 className="podium-title">Gefeliciteerd — De Winnaars!</h1>
            <p className="podium-subtitle">
              Stuur applaus en kerst-emoji’s vanaf jullie telefoons!
            </p>

            <div className="podium-blocks">
              {rankedPlayers[1] && (
                <div className="podium-col podium-col--2">
                  <div className="podium-player">
                    <span className="podium-avatar" aria-hidden="true">
                      {rankedPlayers[1].avatar}
                    </span>
                    <strong className="podium-name">{rankedPlayers[1].name}</strong>
                    <span className="podium-score">
                      {rankedPlayers[1].score.toLocaleString('nl-NL')} pt
                    </span>
                  </div>
                  <div className="podium-step podium-step--2">2</div>
                </div>
              )}

              {rankedPlayers[0] && (
                <div className="podium-col podium-col--1">
                  <div className="podium-player">
                    <span className="podium-crown" aria-hidden="true">👑</span>
                    <span className="podium-avatar podium-avatar--winner" aria-hidden="true">
                      {rankedPlayers[0].avatar}
                    </span>
                    <strong className="podium-name">{rankedPlayers[0].name}</strong>
                    <span className="podium-score">
                      {rankedPlayers[0].score.toLocaleString('nl-NL')} pt
                    </span>
                  </div>
                  <div className="podium-step podium-step--1">1</div>
                </div>
              )}

              {rankedPlayers[2] && (
                <div className="podium-col podium-col--3">
                  <div className="podium-player">
                    <span className="podium-avatar" aria-hidden="true">
                      {rankedPlayers[2].avatar}
                    </span>
                    <strong className="podium-name">{rankedPlayers[2].name}</strong>
                    <span className="podium-score">
                      {rankedPlayers[2].score.toLocaleString('nl-NL')} pt
                    </span>
                  </div>
                  <div className="podium-step podium-step--3">3</div>
                </div>
              )}
            </div>

            {rankedPlayers.length > 3 && (
              <div className="podium-rest">
                {rankedPlayers.slice(3).map((p) => (
                  <span key={p.id} className="podium-rest-chip">
                    #{p.rank} {p.avatar} {p.name} ({p.score.toLocaleString('nl-NL')} pt)
                  </span>
                ))}
              </div>
            )}

            {awards.length > 0 && (
              <div className="podium-awards">
                {awards.map((aw) => (
                  <div key={aw.title} className="award-card">
                    <span className="award-icon" aria-hidden="true">{aw.icon}</span>
                    <div>
                      <strong>{aw.title}</strong>
                      <span>
                        {aw.player.avatar} {aw.player.name} — {aw.detail}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Onderste bedieningsbalk voor de Host */}
      <footer className="host-footer">
        <div className="host-shortcuts">
          <span>Tip: druk op <kbd>Spatie</kbd> of <kbd>→</kbd> voor de volgende stap</span>
        </div>

        <div className="host-actions">
          {phase === PHASES.PODIUM ? (
            <>
              <button type="button" className="btn btn-gold btn-lg" onClick={handleResetGame}>
                Nog een potje spelen
              </button>
              <button type="button" className="btn btn-ghost" onClick={handleNewRoom}>
                Nieuwe kamer
              </button>
            </>
          ) : (
            primaryButtonLabel && (
              <button
                type="button"
                className="btn btn-gold btn-lg"
                onClick={handlePrimaryAdvance}
                disabled={
                  phase === PHASES.LOBBY &&
                  (players.length === 0 || lobbySelectedQuestions.length === 0)
                }
              >
                {primaryButtonLabel}
              </button>
            )
          )}
        </div>
      </footer>

      <FloatingEmojis reactions={floatingEmojis} />
    </div>
  );
}
