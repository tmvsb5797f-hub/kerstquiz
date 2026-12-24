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
  QUESTION_TYPE_LABELS,
  ATTACK_TYPES,
  MYSTERY_BOXES,
  generateRoomCode,
  getJoinUrl,
} from '../game/constants';
import { evaluateQuestion, getRankedPlayers, computeAwards } from '../game/scoring';
import { useHostPeer } from '../game/peerHost';
import { saveHostSnapshot, loadHostSnapshot, clearHostSnapshot } from '../game/storage';
import { soundEngine } from '../utils/sound';
import FloatingEmojis from './FloatingEmojis';
import ChristmasTreeClimb from './ChristmasTreeClimb';

function buildShuffledIndices(len) {
  const arr = Array.from({ length: len }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  // Zorg dat de geschudde volgorde niet per ongeluk exact 0,1,2,3 is
  if (arr.every((v, i) => v === i) && arr.length > 1) {
    [arr[0], arr[1]] = [arr[1], arr[0]];
  }
  return arr;
}

function getMysteryTriggerIndices(totalQuestions) {
  if (totalQuestions < 3) return [];
  if (totalQuestions < 7) return [Math.floor(totalQuestions / 2) - 1];
  return [2, Math.floor((totalQuestions * 2) / 3) - 1];
}

const ATTACK_LABELS = {
  [ATTACK_TYPES.SNOWBALL]: { icon: '❄️', name: 'Sneeuwbal' },
  [ATTACK_TYPES.BLACKOUT]: { icon: '🔦', name: 'Stroomstoring' },
  [ATTACK_TYPES.SCRAMBLE]: { icon: '🌪️', name: 'Sneeuwstorm' },
  [ATTACK_TYPES.UPSIDE_DOWN]: { icon: '🙃', name: 'Grinch-kopstand' },
};

const INITIAL_HOST = () => {
  const saved = loadHostSnapshot();
  if (saved && saved.roomCode) {
    return {
      roomCode: saved.roomCode,
      phase: saved.phase || PHASES.LOBBY,
      questionIndex: saved.questionIndex || 0,
      players: (saved.players || []).map((p) => ({ ...p, connected: false })),
      pendingAttacks: saved.pendingAttacks || {},
      activeDeck: Array.isArray(saved.activeDeck) && saved.activeDeck.length ? saved.activeDeck : null,
      selectedCategoryIds: Array.isArray(saved.selectedCategoryIds)
        ? saved.selectedCategoryIds
        : null,
      shuffleEnabled: Boolean(saved.shuffleEnabled),
      partyModeEnabled: saved.partyModeEnabled !== undefined ? Boolean(saved.partyModeEnabled) : true,
    };
  }
  return {
    roomCode: generateRoomCode(4),
    phase: PHASES.LOBBY,
    questionIndex: 0,
    players: [],
    pendingAttacks: {},
    activeDeck: null,
    selectedCategoryIds: null,
    shuffleEnabled: false,
    partyModeEnabled: true,
  };
};

export default function HostView({ onExit, onOpenEditor, snowEnabled, onToggleSnow }) {
  const initData = useMemo(() => INITIAL_HOST(), []);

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
  const [partyModeEnabled, setPartyModeEnabled] = useState(initData.partyModeEnabled);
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
  const [voteSummary, setVoteSummary] = useState(null);
  const [pendingAttacks, setPendingAttacks] = useState(initData.pendingAttacks);
  const [activeAttacks, setActiveAttacks] = useState({});
  const [orderingShuffle, setOrderingShuffle] = useState([0, 1, 2, 3]);
  const [countdownNum, setCountdownNum] = useState(3);
  const [timeRemaining, setTimeRemaining] = useState(20);
  const [emojiRevealCount, setEmojiRevealCount] = useState(1);

  // Mystery Pakje & Finale-inzet state
  const [mysteryState, setMysteryState] = useState(null); // { pickerId, pickerName, pickerAvatar, pickedBox, outcome }
  const [triggeredMysteryIndices, setTriggeredMysteryIndices] = useState([]);
  const [wagers, setWagers] = useState({});
  const [isFinalQuestionActive, setIsFinalQuestionActive] = useState(false);

  // Live commentaar (rangverschuivingen)
  const [prevRanks, setPrevRanks] = useState({});
  const [commentary, setCommentary] = useState('');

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

  const stateRef = useRef({});
  stateRef.current = {
    roomCode,
    phase,
    questionIndex,
    players,
    answers,
    armedStars,
    roundResults,
    pendingAttacks,
    activeAttacks,
    orderingShuffle,
    timeRemaining,
    emojiRevealCount,
    mysteryState,
    wagers,
    isFinalQuestionActive,
    deck: deckInUse,
  };

  const currentQuestion = deckInUse[questionIndex] || null;
  const joinUrl = useMemo(() => getJoinUrl(roomCode), [roomCode]);
  const rankedPlayers = useMemo(() => getRankedPlayers(players), [players]);

  const showToast = useCallback((text, icon = '✨') => {
    setToast({ text, icon, id: Date.now() });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4400);
  }, []);

  const toggleCategory = (catId) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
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
    const leaderOpponent = opponents.find((p) => p.connected) || opponents[0] || null;

    const showAnswer = s.phase !== PHASES.QUESTION && s.phase !== PHASES.COUNTDOWN;
    const totalTime = q?.timeLimit || 20;
    const canAttackPhase =
      s.questionIndex < deck.length - 1 &&
      opponents.length > 0 &&
      s.phase !== PHASES.PODIUM &&
      s.phase !== PHASES.LOBBY;

    const myWagerCap = Math.max(200, me.score);

    return {
      type: 'STATE_SYNC',
      phase: s.phase,
      roomCode: s.roomCode,
      questionIndex: s.questionIndex,
      totalQuestions: deck.length,
      timeRemaining: s.timeRemaining,
      totalTime,
      countdownNum,
      isFinalQuestion: Boolean(s.isFinalQuestionActive),
      question: q
        ? {
            id: q.id,
            type: q.type,
            category: q.categoryIcon ? `${q.categoryIcon} ${q.category}` : q.category,
            question: q.question,
            options: q.options || null,
            emojis: q.type === 'emoji_riddle' ? (q.emojis || []).slice(0, s.emojiRevealCount) : null,
            items: q.type === 'ordering' ? q.items || [] : null,
            orderHint: q.type === 'ordering' ? q.orderHint || '' : null,
            orderingShuffle: q.type === 'ordering' ? s.orderingShuffle : null,
            voteCandidates:
              q.type === 'family_vote'
                ? s.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar }))
                : null,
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
        blackoutUsed: Boolean(me.blackoutUsed),
        scrambleUsed: Boolean(me.scrambleUsed),
        shieldUsed: Boolean(me.shieldUsed),
        shieldArmed: Boolean(me.shieldArmed),
        answered: Boolean(s.answers[playerId]),
        myAnswer: s.answers[playerId]?.value ?? null,
        starArmed: Boolean(s.armedStars[playerId]),
        activeAttack: s.activeAttacks[playerId] || null,
        roundResult: s.roundResults[playerId] || null,
        myWager: s.wagers[playerId] !== undefined ? s.wagers[playerId] : null,
        wagerCap: myWagerCap,
      },
      canAttack: canAttackPhase,
      leaderTarget: leaderOpponent
        ? {
            id: leaderOpponent.id,
            name: leaderOpponent.name,
            avatar: leaderOpponent.avatar,
            rank: leaderOpponent.rank,
          }
        : null,
      mystery: s.mysteryState
        ? {
            isPicker: s.mysteryState.pickerId === playerId,
            pickerName: s.mysteryState.pickerName,
            pickerAvatar: s.mysteryState.pickerAvatar,
            pickedBox: s.mysteryState.pickedBox,
            outcome: s.mysteryState.outcome,
          }
        : null,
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
  }, [countdownNum]);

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
    activeAttacks,
    pendingAttacks,
    activeDeck,
    emojiRevealCount,
    countdownNum,
    mysteryState,
    wagers,
    isFinalQuestionActive,
    broadcast,
    buildSyncPayload,
  ]);

  useEffect(() => {
    saveHostSnapshot({
      roomCode,
      phase: phase === PHASES.COUNTDOWN ? PHASES.QUESTION : phase,
      questionIndex,
      players,
      pendingAttacks,
      activeDeck: phase === PHASES.LOBBY ? null : activeDeck,
      selectedCategoryIds,
      shuffleEnabled,
      partyModeEnabled,
    });
  }, [
    roomCode,
    phase,
    questionIndex,
    players,
    pendingAttacks,
    activeDeck,
    selectedCategoryIds,
    shuffleEnabled,
    partyModeEnabled,
  ]);

  useEffect(() => {
    if (!joinUrl) return;
    QRCode.toDataURL(joinUrl, {
      width: 340,
      margin: 2,
      color: { dark: '#0B261E', light: '#FBF7EE' },
      errorCorrectionLevel: 'M',
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [joinUrl]);

  // Mystery pakje openen (door gekozen speler of Host-klik op TV)
  const openMysteryBox = useCallback(
    (boxIndex) => {
      const s = stateRef.current;
      if (s.phase !== PHASES.MYSTERY_GIFT || !s.mysteryState || s.mysteryState.outcome) {
        return;
      }
      const picker = s.players.find((p) => p.id === s.mysteryState.pickerId);
      if (!picker) return;

      const ranked = getRankedPlayers(s.players);
      const leader = ranked[0];
      const isLeaderPicker = leader && leader.id === picker.id;

      // Kies willekeurig een van de 4 leuke verrassingen
      const outcomes = ['bonus', 'steal', 'powerups', 'grinch'];
      const chosenType = outcomes[(boxIndex + Math.floor(Math.random() * outcomes.length)) % outcomes.length];

      let outcomeObj = null;

      if (chosenType === 'bonus' || (chosenType === 'steal' && (isLeaderPicker || s.players.length < 2))) {
        const pts = 350;
        setPlayers((prev) =>
          prev.map((p) => (p.id === picker.id ? { ...p, score: p.score + pts } : p))
        );
        outcomeObj = {
          icon: '🌟',
          title: 'Kerstbonus!',
          description: `${picker.avatar} ${picker.name} krijgt zomaar +${pts} bonuspunten!`,
        };
      } else if (chosenType === 'steal') {
        const stolen = Math.min(200, leader.score);
        const bonus = Math.max(200, stolen);
        setPlayers((prev) =>
          prev.map((p) => {
            if (p.id === leader.id) return { ...p, score: Math.max(0, p.score - stolen) };
            if (p.id === picker.id) return { ...p, score: p.score + bonus };
            return p;
          })
        );
        outcomeObj = {
          icon: '🎁',
          title: 'Cadeautjesruil!',
          description: `${picker.avatar} ${picker.name} pakt ${bonus} punten af van koploper ${leader.avatar} ${leader.name}!`,
        };
      } else if (chosenType === 'powerups') {
        setPlayers((prev) =>
          prev.map((p) =>
            p.id === picker.id
              ? { ...p, starUsed: false, snowballUsed: false, shieldUsed: false }
              : p
          )
        );
        outcomeObj = {
          icon: '🎒',
          title: 'Extra Powerup-tas!',
          description: `${picker.avatar} ${picker.name} krijgt de Kerstster (2x), Sneeuwbal én Kerstschild opnieuw opgeladen!`,
        };
      } else {
        // Grinch-grapje: kopstand voor koploper (of andere speler) + 150 pt bonus
        const victim = isLeaderPicker ? ranked[1] || picker : leader;
        setPlayers((prev) =>
          prev.map((p) => (p.id === picker.id ? { ...p, score: p.score + 150 } : p))
        );
        if (victim && victim.id !== picker.id) {
          setPendingAttacks((prev) => ({
            ...prev,
            [victim.id]: {
              type: ATTACK_TYPES.UPSIDE_DOWN,
              attackerId: picker.id,
              attackerName: picker.name,
              attackerAvatar: picker.avatar,
            },
          }));
        }
        outcomeObj = {
          icon: '🙃',
          title: 'Grinch-grapje!',
          description:
            victim && victim.id !== picker.id
              ? `${picker.avatar} ${picker.name} wint +150 punten én draait het scherm van ${victim.avatar} ${victim.name} op de kop bij de volgende vraag!`
              : `${picker.avatar} ${picker.name} pakt +150 stiekeme Grinch-bonuspunten!`,
        };
      }

      soundEngine.playMysteryOpen();
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!prefersReduced) {
        confetti({
          particleCount: 55,
          spread: 70,
          origin: { y: 0.58 },
          colors: ['#E6B85C', '#C9303E', '#FBF7EE', '#8ED1E6'],
        });
      }

      setMysteryState((prev) => (prev ? { ...prev, pickedBox: boxIndex, outcome: outcomeObj } : prev));
    },
    []
  );

  // PeerJS inkomende events van spelers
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
          blackoutUsed: false,
          scrambleUsed: false,
          shieldUsed: false,
          shieldArmed: false,
          attacksThrown: 0,
          attacksSurvived: 0,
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
        if (s.phase !== PHASES.QUESTION || player.starUsed || s.answers[playerId]) return;
        const armed = Boolean(msg.armed);
        if (armed) soundEngine.playStar();
        setArmedStars((prev) => ({ ...prev, [playerId]: armed }));
        return;
      }

      if (msg.type === 'ARM_SHIELD') {
        if (player.shieldUsed || player.shieldArmed) return;
        soundEngine.playStar();
        setPlayers((prev) =>
          prev.map((p) => (p.id === playerId ? { ...p, shieldArmed: true } : p))
        );
        showToast(`${player.avatar} ${player.name} zet het Kerstschild klaar!`, '🛡️');
        return;
      }

      if (msg.type === 'PLACE_WAGER') {
        if (s.phase !== PHASES.FINAL_WAGER) return;
        const cap = Math.max(200, player.score);
        const amount = Math.max(0, Math.min(cap, Math.round(Number(msg.amount) || 0)));
        soundEngine.playAnswerLock();
        setWagers((prev) => ({ ...prev, [playerId]: amount }));
        return;
      }

      if (msg.type === 'PICK_GIFT') {
        if (
          s.phase !== PHASES.MYSTERY_GIFT ||
          !s.mysteryState ||
          s.mysteryState.pickerId !== playerId ||
          s.mysteryState.outcome
        ) {
          return;
        }
        const idx = Math.max(0, Math.min(2, Number(msg.boxIndex) || 0));
        openMysteryBox(idx);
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

        const wasAttacked = Boolean(s.activeAttacks[playerId]);
        if (wasAttacked) {
          setPlayers((prev) =>
            prev.map((p) =>
              p.id === playerId ? { ...p, attacksSurvived: (p.attacksSurvived || 0) + 1 } : p
            )
          );
        }

        soundEngine.playAnswerLock();
        setAnswers((prev) => ({
          ...prev,
          [playerId]: {
            value: cleanValue,
            elapsedMs,
            remainingMs,
            usedStar,
            wasAttacked,
          },
        }));
        return;
      }

      if (msg.type === 'THROW_SNOWBALL' || msg.type === 'USE_ATTACK') {
        const attackType = msg.attackType || ATTACK_TYPES.SNOWBALL;
        const usedKey =
          attackType === ATTACK_TYPES.BLACKOUT
            ? 'blackoutUsed'
            : attackType === ATTACK_TYPES.SCRAMBLE
            ? 'scrambleUsed'
            : 'snowballUsed';

        if (player[usedKey] || s.questionIndex >= deck.length - 1) return;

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

        const meta = ATTACK_LABELS[attackType] || ATTACK_LABELS[ATTACK_TYPES.SNOWBALL];

        // Check of het doelwit een Kerstschild heeft klaarstaan!
        if (target.shieldArmed) {
          soundEngine.playShieldReflect();
          setPlayers((prev) =>
            prev.map((p) => {
              if (p.id === playerId) {
                return { ...p, [usedKey]: true, attacksThrown: (p.attacksThrown || 0) + 1 };
              }
              if (p.id === target.id) {
                return {
                  ...p,
                  shieldArmed: false,
                  shieldUsed: true,
                  attacksSurvived: (p.attacksSurvived || 0) + 1,
                };
              }
              return p;
            })
          );
          // Kaats de aanval terug naar de aanvaller!
          setPendingAttacks((prev) => ({
            ...prev,
            [playerId]: {
              type: attackType,
              attackerId: target.id,
              attackerName: target.name,
              attackerAvatar: target.avatar,
              reflected: true,
            },
          }));
          showToast(
            `${target.avatar} ${target.name} kaatste de ${meta.name} met het Kerstschild terug naar ${player.avatar} ${player.name}!`,
            '🛡️'
          );
          return;
        }

        if (attackType === ATTACK_TYPES.BLACKOUT) {
          soundEngine.playBlackout();
        } else {
          soundEngine.playSnowball();
        }

        setPlayers((prev) =>
          prev.map((p) =>
            p.id === playerId
              ? { ...p, [usedKey]: true, attacksThrown: (p.attacksThrown || 0) + 1 }
              : p
          )
        );
        setPendingAttacks((prev) => ({
          ...prev,
          [target.id]: {
            type: attackType,
            attackerId: player.id,
            attackerName: player.name,
            attackerAvatar: player.avatar,
          },
        }));
        showToast(
          `${player.avatar} ${player.name} zette ${meta.icon} ${meta.name} in op ${target.avatar} ${target.name}!`,
          meta.icon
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

  // Start directe actieve vraag ná de 3-2-1 afteller
  const launchActiveQuestion = useCallback((idx, customDeck = null) => {
    const deck = customDeck || stateRef.current.deck || [];
    const q = deck[idx];
    if (!q) return;

    soundEngine.playQuestionStart();
    hasRevealedRef.current = false;
    questionStartRef.current = Date.now();
    setTimeRemaining(q.timeLimit || 20);
    setEmojiRevealCount(1);
    setPhase(PHASES.QUESTION);
  }, []);

  // Begin een vraag met een spannende 3-2-1 aftel-intro
  const startQuestionWithCountdown = useCallback((idx, customDeck = null, isFinal = false) => {
    const deck = customDeck || stateRef.current.deck || [];
    const q = deck[idx];
    if (!q) return;

    soundEngine.init();
    soundEngine.playCountdownBeat(false);

    // Bewaar huidige posities voor live commentaar bij de volgende tussenstand
    const currentRanked = getRankedPlayers(stateRef.current.players);
    const rankMap = {};
    currentRanked.forEach((p) => {
      rankMap[p.id] = p.rank;
    });
    setPrevRanks(rankMap);

    hasRevealedRef.current = false;
    setQuestionIndex(idx);
    setAnswers({});
    setArmedStars({});
    setRoundResults({});
    setVoteSummary(null);
    setIsFinalQuestionActive(isFinal);

    if (q.type === 'ordering') {
      setOrderingShuffle(buildShuffledIndices((q.items || []).length || 4));
    }

    setActiveAttacks(stateRef.current.pendingAttacks || {});
    setPendingAttacks({});
    setCountdownNum(3);
    setPhase(PHASES.COUNTDOWN);
  }, []);

  // 3-2-1 afteltimer
  useEffect(() => {
    if (phase !== PHASES.COUNTDOWN) return undefined;
    const t = setTimeout(() => {
      if (countdownNum > 1) {
        soundEngine.playCountdownBeat(false);
        setCountdownNum((n) => n - 1);
      } else {
        soundEngine.playCountdownBeat(true);
        launchActiveQuestion(questionIndex);
      }
    }, 720);
    return () => clearTimeout(t);
  }, [phase, countdownNum, questionIndex, launchActiveQuestion]);

  // Start quiz vanuit lobby
  const startQuizFromLobby = useCallback(() => {
    if (players.length === 0 || lobbySelectedQuestions.length === 0) return;
    const preparedDeck = shuffleEnabled
      ? shuffleQuestions(lobbySelectedQuestions)
      : [...lobbySelectedQuestions];
    setActiveDeck(preparedDeck);
    setTriggeredMysteryIndices([]);
    setWagers({});
    setIsFinalQuestionActive(false);
    startQuestionWithCountdown(0, preparedDeck, false);
  }, [players.length, lobbySelectedQuestions, shuffleEnabled, startQuestionWithCountdown]);

  // Onthul antwoord & bereken scores (+ live commentaar voorbereiden)
  const revealAnswer = useCallback(() => {
    if (hasRevealedRef.current) return;
    const s = stateRef.current;
    const q = (s.deck || [])[s.questionIndex];
    if (!q) return;

    hasRevealedRef.current = true;
    soundEngine.playReveal();

    const activeWagers = s.isFinalQuestionActive ? s.wagers : {};
    const { updatedPlayers, results, voteSummary: summary } = evaluateQuestion(
      q,
      s.players,
      s.answers,
      activeWagers
    );

    // Genereer levendig TV-commentaar op basis van de nieuwe stand
    const newRanked = getRankedPlayers(updatedPlayers);
    const oldLeaderId = Object.keys(prevRanks).find((id) => prevRanks[id] === 1);
    const newLeader = newRanked[0];
    let note = '';

    if (newLeader && oldLeaderId && newLeader.id !== oldLeaderId && newLeader.score > 0) {
      note = `👑 Nieuwe koploper: ${newLeader.avatar} ${newLeader.name} neemt de leiding over!`;
    } else {
      const biggestClimber = newRanked
        .map((p) => ({ p, gain: (prevRanks[p.id] || p.rank) - p.rank }))
        .sort((a, b) => b.gain - a.gain)[0];
      const hotStreak = newRanked.find((p) => (p.streak || 0) >= 3);
      if (biggestClimber && biggestClimber.gain >= 2) {
        note = `🚀 ${biggestClimber.p.avatar} ${biggestClimber.p.name} stijgt ${biggestClimber.gain} plekken omhoog!`;
      } else if (hotStreak) {
        note = `🔥 ${hotStreak.avatar} ${hotStreak.name} is niet te stoppen — ${hotStreak.streak} op een rij!`;
      }
    }

    setCommentary(note);
    setPlayers(updatedPlayers);
    setRoundResults(results);
    setVoteSummary(summary || null);
    setPhase(PHASES.REVEAL);
  }, [prevRanks]);

  // Naar tussenstand of podium
  const goToLeaderboardOrPodium = useCallback(() => {
    const s = stateRef.current;
    const total = (s.deck || []).length;
    if (s.questionIndex >= total - 1) {
      setPhase(PHASES.PODIUM);
      soundEngine.playPodium();
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!prefersReduced) {
        const colors = ['#E6B85C', '#C9303E', '#FBF7EE', '#2E9E64'];
        confetti({ particleCount: 95, spread: 82, origin: { y: 0.6 }, colors });
        setTimeout(() => {
          confetti({ particleCount: 70, angle: 60, spread: 60, origin: { x: 0.1, y: 0.65 }, colors });
          confetti({ particleCount: 70, angle: 120, spread: 60, origin: { x: 0.9, y: 0.65 }, colors });
        }, 450);
      }
    } else {
      setPhase(PHASES.LEADERBOARD);
    }
  }, []);

  // Na tussenstand: Mystery Pakje, Finale-inzet, óf volgende vraag!
  const advanceAfterLeaderboard = useCallback(() => {
    const s = stateRef.current;
    const deck = s.deck || [];
    const nextIdx = s.questionIndex + 1;

    // 1. Check of het tijd is voor een Mystery Kerstpakje!
    const mysterySpots = getMysteryTriggerIndices(deck.length);
    if (
      partyModeEnabled &&
      mysterySpots.includes(s.questionIndex) &&
      !triggeredMysteryIndices.includes(s.questionIndex) &&
      s.players.length >= 1
    ) {
      const ranked = getRankedPlayers(s.players);
      const connectedRanked = ranked.filter((p) => p.connected);
      const picker =
        connectedRanked[connectedRanked.length - 1] || ranked[ranked.length - 1];
      setTriggeredMysteryIndices((prev) => [...prev, s.questionIndex]);
      setMysteryState({
        pickerId: picker.id,
        pickerName: picker.name,
        pickerAvatar: picker.avatar,
        pickedBox: null,
        outcome: null,
      });
      soundEngine.playStar();
      setPhase(PHASES.MYSTERY_GIFT);
      return;
    }

    // 2. Check of de volgende vraag de Grote Finale is (Alles-of-Niets inzet!)
    if (partyModeEnabled && nextIdx === deck.length - 1 && deck.length >= 2) {
      setQuestionIndex(nextIdx);
      setWagers({});
      setMysteryState(null);
      soundEngine.playQuestionStart();
      setPhase(PHASES.FINAL_WAGER);
      return;
    }

    // 3. Gewone volgende vraag
    setMysteryState(null);
    startQuestionWithCountdown(nextIdx, null, false);
  }, [partyModeEnabled, triggeredMysteryIndices, startQuestionWithCountdown]);

  // Countdown timer tijdens een vraag + progressieve Emoji-raadsel hints
  useEffect(() => {
    if (phase !== PHASES.QUESTION || !currentQuestion) return undefined;

    const totalSec = currentQuestion.timeLimit || 20;
    const timer = setInterval(() => {
      setTimeRemaining((prev) => {
        const next = prev - 1;
        if (currentQuestion.type === 'emoji_riddle') {
          const elapsed = totalSec - next;
          const totalEmojis = (currentQuestion.emojis || []).length || 4;
          const revealed = Math.min(totalEmojis, 1 + Math.floor(elapsed / 3));
          setEmojiRevealCount(revealed);
        }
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

  const connectedPlayers = useMemo(() => players.filter((p) => p.connected), [players]);
  const answeredCount = Object.keys(answers).length;
  const targetAnswerCount = Math.max(connectedPlayers.length, 1);

  // Auto-reveal als alle verbonden spelers hebben geantwoord
  useEffect(() => {
    if (
      phase === PHASES.QUESTION &&
      connectedPlayers.length > 0 &&
      connectedPlayers.every((p) => Boolean(answers[p.id]))
    ) {
      const quickTimer = setTimeout(() => revealAnswer(), 900);
      return () => clearTimeout(quickTimer);
    }
    return undefined;
  }, [phase, connectedPlayers, answers, revealAnswer]);

  // Slimme volgende-stap actie
  const handlePrimaryAdvance = useCallback(() => {
    if (phase === PHASES.LOBBY) {
      startQuizFromLobby();
    } else if (phase === PHASES.COUNTDOWN) {
      launchActiveQuestion(questionIndex);
    } else if (phase === PHASES.QUESTION) {
      revealAnswer();
    } else if (phase === PHASES.REVEAL) {
      goToLeaderboardOrPodium();
    } else if (phase === PHASES.LEADERBOARD) {
      advanceAfterLeaderboard();
    } else if (phase === PHASES.MYSTERY_GIFT) {
      if (!mysteryState?.outcome) {
        openMysteryBox(Math.floor(Math.random() * 3));
      } else {
        const nextIdx = questionIndex + 1;
        setMysteryState(null);
        if (partyModeEnabled && nextIdx === deckInUse.length - 1 && deckInUse.length >= 2) {
          setQuestionIndex(nextIdx);
          setWagers({});
          setPhase(PHASES.FINAL_WAGER);
        } else {
          startQuestionWithCountdown(nextIdx, null, false);
        }
      }
    } else if (phase === PHASES.FINAL_WAGER) {
      startQuestionWithCountdown(questionIndex, null, true);
    }
  }, [
    phase,
    startQuizFromLobby,
    launchActiveQuestion,
    questionIndex,
    revealAnswer,
    goToLeaderboardOrPodium,
    advanceAfterLeaderboard,
    mysteryState,
    openMysteryBox,
    partyModeEnabled,
    deckInUse.length,
    startQuestionWithCountdown,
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
        blackoutUsed: false,
        scrambleUsed: false,
        shieldUsed: false,
        shieldArmed: false,
        attacksThrown: 0,
        attacksSurvived: 0,
        lastRoundPoints: 0,
      }))
    );
    setAnswers({});
    setArmedStars({});
    setRoundResults({});
    setPendingAttacks({});
    setActiveAttacks({});
    setWagers({});
    setIsFinalQuestionActive(false);
    setMysteryState(null);
    setTriggeredMysteryIndices([]);
    setCommentary('');
    setQuestionIndex(0);
    setPhase(PHASES.LOBBY);
  };

  const handleNewRoom = () => {
    clearHostSnapshot();
    setPlayers([]);
    setAnswers({});
    setArmedStars({});
    setRoundResults({});
    setPendingAttacks({});
    setActiveAttacks({});
    setWagers({});
    setIsFinalQuestionActive(false);
    setMysteryState(null);
    setTriggeredMysteryIndices([]);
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
    if (phase === PHASES.COUNTDOWN) return 'Start meteen';
    if (phase === PHASES.QUESTION) return 'Toon antwoord';
    if (phase === PHASES.REVEAL) {
      return questionIndex >= deckInUse.length - 1 ? 'Naar het podium!' : 'Toon tussenstand';
    }
    if (phase === PHASES.LEADERBOARD) {
      const mysterySpots = getMysteryTriggerIndices(deckInUse.length);
      if (
        partyModeEnabled &&
        mysterySpots.includes(questionIndex) &&
        !triggeredMysteryIndices.includes(questionIndex)
      ) {
        return '🎁 Open Mystery Kerstpakje!';
      }
      if (partyModeEnabled && questionIndex + 1 === deckInUse.length - 1 && deckInUse.length >= 2) {
        return '💰 Naar de Finale-inzet!';
      }
      return `Volgende vraag (${questionIndex + 2}/${deckInUse.length})`;
    }
    if (phase === PHASES.MYSTERY_GIFT) {
      return mysteryState?.outcome ? 'Verder met de quiz' : 'Kies willekeurig pakje';
    }
    if (phase === PHASES.FINAL_WAGER) {
      return 'Start de Finale-vraag!';
    }
    return null;
  }, [
    phase,
    lobbySelectedQuestions.length,
    questionIndex,
    deckInUse.length,
    partyModeEnabled,
    triggeredMysteryIndices,
    mysteryState,
  ]);

  const awards = useMemo(
    () => (phase === PHASES.PODIUM ? computeAwards(players) : []),
    [phase, players]
  );

  // Distributie voor MC / TrueFalse / EmojiRiddle bij REVEAL
  const optionBreakdown = useMemo(() => {
    if (!currentQuestion || phase !== PHASES.REVEAL) return [];
    if (
      currentQuestion.type === 'multiple_choice' ||
      currentQuestion.type === 'emoji_riddle'
    ) {
      return (currentQuestion.options || []).map((label, idx) => {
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
      .map((p) => ({ player: p, res: roundResults[p.id] }))
      .sort((a, b) => {
        if (!a.res?.answered && !b.res?.answered) return 0;
        if (!a.res?.answered) return 1;
        if (!b.res?.answered) return -1;
        return a.res.diff - b.res.diff;
      });
  }, [currentQuestion, phase, players, roundResults]);

  const maxScore = Math.max(1000, ...rankedPlayers.map((p) => p.score));
  const wagersPlacedCount = Object.keys(wagers).length;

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
              {isFinalQuestionActive
                ? '💰 FINALE'
                : `Vraag ${questionIndex + 1} van ${deckInUse.length}`}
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
                      width="195"
                      height="195"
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

              {/* Categorie-kiezer, Husselen & Party-modus */}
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
                        checked={partyModeEnabled}
                        onChange={(e) => setPartyModeEnabled(e.target.checked)}
                      />
                      <span>🎁 Pakjes &amp; Finale</span>
                    </label>
                    <label className="shuffle-toggle">
                      <input
                        type="checkbox"
                        checked={shuffleEnabled}
                        onChange={(e) => setShuffleEnabled(e.target.checked)}
                      />
                      <span>Hussel</span>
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
                <span className="lobby-emoji-hint">
                  Powerups klaar: ⭐ 2x · ❄️ Sneeuwbal · 🔦 Stroomstoring · 🌪️ Storm · 🛡️ Schild
                </span>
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

        {/* === 3-2-1 AFTEL-INTRO === */}
        {phase === PHASES.COUNTDOWN && currentQuestion && (
          <section className="countdown-stage" aria-label="Vraag begint bijna">
            <div className="question-meta-badges">
              {isFinalQuestionActive && (
                <span className="final-wager-pill">💰 ALLES-OF-NIETS FINALE</span>
              )}
              <span className="category-badge">
                {currentQuestion.categoryIcon && (
                  <span aria-hidden="true">{currentQuestion.categoryIcon} </span>
                )}
                {currentQuestion.category}
              </span>
              <span className="type-badge">
                {QUESTION_TYPE_LABELS[currentQuestion.type] || 'Vraag'}
              </span>
            </div>

            <div className="countdown-number" key={countdownNum}>
              {countdownNum}
            </div>
            <p className="countdown-caption">
              Vraag {questionIndex + 1} van {deckInUse.length} — houd je telefoon klaar!
            </p>
          </section>
        )}

        {/* === ACTIEVE VRAAG === */}
        {phase === PHASES.QUESTION && currentQuestion && (
          <section className="question-stage" aria-label="Actieve vraag">
            <div className="question-top-row">
              <div className="question-meta-badges">
                {isFinalQuestionActive && (
                  <span className="final-wager-pill">💰 FINALE-INZET ACTIEF</span>
                )}
                <span className="category-badge">
                  {currentQuestion.categoryIcon && (
                    <span aria-hidden="true">{currentQuestion.categoryIcon} </span>
                  )}
                  {currentQuestion.category}
                </span>
                <span className="type-badge">
                  {QUESTION_TYPE_LABELS[currentQuestion.type] || 'Vraag'}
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
              <div>
                <h1 className="tv-question-text">{currentQuestion.question}</h1>
                {currentQuestion.type === 'emoji_riddle' && (
                  <div className="emoji-riddle-strip" aria-label="Emoji aanwijzingen">
                    {(currentQuestion.emojis || []).map((em, idx) => {
                      const revealed = idx < emojiRevealCount;
                      return (
                        <span
                          key={idx}
                          className={`emoji-clue-tile ${revealed ? 'is-revealed' : 'is-locked'}`}
                        >
                          {revealed ? em : '?'}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
              {currentQuestion.image && (
                <figure className="tv-media-frame">
                  <img
                    src={currentQuestion.image}
                    alt={currentQuestion.imageAlt || 'Afbeelding bij deze kerstvraag'}
                  />
                </figure>
              )}
            </div>

            {/* Opties voor Meerkeuze & Emoji-raadsel */}
            {(currentQuestion.type === 'multiple_choice' ||
              currentQuestion.type === 'emoji_riddle') && (
              <div className="tv-options-grid">
                {(currentQuestion.options || []).map((opt, idx) => (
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

            {/* Waar of niet waar */}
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

            {/* Schattingsvraag */}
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

            {/* Op volgorde zetten */}
            {currentQuestion.type === 'ordering' && (
              <div className="tv-ordering-preview">
                <p className="tv-ordering-hint">
                  📊 Tik de 4 kaartjes op je telefoon aan in de juiste volgorde
                  {currentQuestion.orderHint ? ` (${currentQuestion.orderHint})` : ''}:
                </p>
                <div className="tv-ordering-grid">
                  {orderingShuffle.map((origIdx) => (
                    <div key={origIdx} className="tv-order-tile">
                      {(currentQuestion.items || [])[origIdx]}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Wie van de familie...? */}
            {currentQuestion.type === 'family_vote' && (
              <div className="tv-family-vote-grid">
                {players.map((p) => (
                  <div key={p.id} className="tv-family-candidate">
                    <span className="tv-candidate-avatar" aria-hidden="true">{p.avatar}</span>
                    <strong>{p.name}</strong>
                  </div>
                ))}
              </div>
            )}

            {/* Live status van spelers */}
            <div className="question-answer-strip">
              <span className="answer-counter">
                Antwoorden binnen: <strong>{answeredCount}</strong> / {targetAnswerCount}
              </span>
              <div className="player-status-pills">
                {players.map((p) => {
                  const done = Boolean(answers[p.id]);
                  const atk = activeAttacks[p.id];
                  const atkMeta = atk ? ATTACK_LABELS[atk.type] : null;
                  const starred = Boolean(armedStars[p.id]) && !p.starUsed;
                  return (
                    <span
                      key={p.id}
                      className={`mini-player-pill ${done ? 'is-done' : ''} ${
                        atk ? 'is-snowed' : ''
                      }`}
                    >
                      <span aria-hidden="true">{p.avatar}</span>
                      <span>{p.name}</span>
                      {atkMeta && <span title={atkMeta.name}>{atkMeta.icon}</span>}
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
              <div className="question-meta-badges">
                {isFinalQuestionActive && (
                  <span className="final-wager-pill">💰 FINALE-UITSLAG</span>
                )}
                <span className="category-badge">
                  {currentQuestion.categoryIcon && (
                    <span aria-hidden="true">{currentQuestion.categoryIcon} </span>
                  )}
                  {currentQuestion.category}
                </span>
              </div>
              <h1 className="reveal-question">{currentQuestion.question}</h1>
            </div>

            {currentQuestion.type === 'estimation' && (
              <div className="reveal-estimation-layout">
                <div className="exact-answer-card">
                  <span className="exact-label">Het juiste antwoord</span>
                  <div className="exact-number">
                    {currentQuestion.unit === 'jaar'
                      ? String(currentQuestion.correctAnswer)
                      : currentQuestion.correctAnswer.toLocaleString('nl-NL')}
                    {currentQuestion.unit && currentQuestion.unit !== 'jaar' && (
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
                          ? currentQuestion.unit === 'jaar'
                            ? String(res.value)
                            : `${Number(res.value).toLocaleString('nl-NL')} ${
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
                        {(res?.pointsEarned || 0) >= 0 ? '+' : ''}
                        {res?.pointsEarned || 0}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {currentQuestion.type === 'ordering' && (
              <div className="reveal-choice-layout">
                <div className="reveal-ordering-list">
                  <h2>De juiste volgorde</h2>
                  {(currentQuestion.items || []).map((item, idx) => (
                    <div key={idx} className="reveal-order-row">
                      <span className="order-badge-num">{idx + 1}</span>
                      <strong>{item}</strong>
                    </div>
                  ))}
                </div>
                <aside className="reveal-fact-box">
                  <h2>Score deze ronde</h2>
                  <div className="reveal-pickers">
                    {players.map((p) => {
                      const r = roundResults[p.id];
                      return (
                        <span key={p.id} className="picker-chip">
                          {p.avatar} {p.name}: {r?.matches || 0}/{r?.totalSlots || 4} goed (
                          {(r?.pointsEarned || 0) >= 0 ? '+' : ''}
                          {r?.pointsEarned || 0})
                        </span>
                      );
                    })}
                  </div>
                  {currentQuestion.explanation && (
                    <p style={{ marginTop: '0.8rem' }}>{currentQuestion.explanation}</p>
                  )}
                </aside>
              </div>
            )}

            {currentQuestion.type === 'family_vote' && (
              <div className="reveal-choice-layout">
                <div className="reveal-bars">
                  {players.map((candidate) => {
                    const count = voteSummary?.voteCounts?.[candidate.id] || 0;
                    const isWinner = voteSummary?.winningIds?.includes(candidate.id);
                    const voters = players.filter((p) => answers[p.id]?.value === candidate.id);
                    const pct =
                      players.length > 0 ? Math.round((count / players.length) * 100) : 0;
                    return (
                      <div
                        key={candidate.id}
                        className={`reveal-bar-card ${isWinner ? 'is-correct' : 'is-dimmed'}`}
                        style={{ '--card-bg': '#1C6373', '--card-border': '#E6B85C' }}
                      >
                        <div className="reveal-bar-top">
                          <span className="reveal-bar-title">
                            <span>{candidate.avatar}</span> {candidate.name}
                          </span>
                          <span className="reveal-bar-count">
                            {isWinner && <span className="correct-pill">Meeste stemmen! 🏆</span>}
                            <strong>{count}</strong>
                          </span>
                        </div>
                        <div className="reveal-bar-track">
                          <div
                            className="reveal-bar-fill"
                            style={{ width: `${Math.max(pct, count ? 10 : 0)}%` }}
                          />
                        </div>
                        {voters.length > 0 && (
                          <div className="reveal-pickers">
                            {voters.map((v) => (
                              <span key={v.id} className="picker-chip">
                                {v.avatar} {v.name} (+{roundResults[v.id]?.pointsEarned || 0})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {currentQuestion.explanation && (
                  <aside className="reveal-fact-box">
                    <h2>Familie-uitslag</h2>
                    <p>{currentQuestion.explanation}</p>
                  </aside>
                )}
              </div>
            )}

            {(currentQuestion.type === 'multiple_choice' ||
              currentQuestion.type === 'true_false' ||
              currentQuestion.type === 'emoji_riddle') && (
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
                                  {r && r.pointsEarned !== 0 && (
                                    <span className="picker-pts">
                                      {r.pointsEarned > 0 ? `+${r.pointsEarned}` : r.pointsEarned}
                                      {r.usedStar ? ' ⭐' : ''}
                                      {r.wagerOutcome === 'won' ? ' 💰' : ''}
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

        {/* === TUSSENSTAND + KLIM DE KERSTBOOM OP === */}
        {phase === PHASES.LEADERBOARD && (
          <section className="leaderboard-with-tree" aria-label="Tussenstand">
            <div className="leaderboard-col">
              <div className="leaderboard-header leaderboard-header--left">
                <h1>Tussenstand</h1>
                <p>
                  Na vraag {questionIndex + 1} van {deckInUse.length} — nog{' '}
                  {deckInUse.length - questionIndex - 1}{' '}
                  {deckInUse.length - questionIndex - 1 === 1 ? 'vraag' : 'vragen'} te gaan!
                </p>
                {commentary && <div className="commentary-banner">{commentary}</div>}
              </div>

              <ol className="leaderboard-list">
                {rankedPlayers.map((p) => {
                  const widthPct = Math.max(12, Math.round((p.score / maxScore) * 100));
                  const nextAttack = pendingAttacks[p.id];
                  const nextAtkMeta = nextAttack ? ATTACK_LABELS[nextAttack.type] : null;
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
                              <span className="streak-badge">🔥 {p.streak}</span>
                            )}
                            {p.shieldArmed && (
                              <span className="shield-active-badge">🛡️ Schild actief</span>
                            )}
                            {nextAtkMeta && (
                              <span className="snow-warning-badge">
                                {nextAtkMeta.icon} {nextAtkMeta.name}!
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
                        {p.lastRoundPoints !== 0 && (
                          <span
                            className={`lb-delta ${
                              p.lastRoundPoints < 0 ? 'is-negative' : ''
                            }`}
                          >
                            {p.lastRoundPoints > 0 ? `+${p.lastRoundPoints}` : p.lastRoundPoints}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>

            <ChristmasTreeClimb rankedPlayers={rankedPlayers} />
          </section>
        )}

        {/* === 🎁 MYSTERY KERSTPAKJE RONDE === */}
        {phase === PHASES.MYSTERY_GIFT && mysteryState && (
          <section className="mystery-stage" aria-label="Mystery Kerstpakje">
            <span className="final-wager-pill">🎁 BONUSRONDE</span>
            <h1 className="mystery-title">Mystery Kerstpakje!</h1>
            <p className="mystery-sub">
              <strong>
                {mysteryState.pickerAvatar} {mysteryState.pickerName}
              </strong>{' '}
              mag op de telefoon één van de 3 kerstpakjes openmaken!
            </p>

            {!mysteryState.outcome ? (
              <div className="mystery-box-grid">
                {MYSTERY_BOXES.map((box) => (
                  <button
                    key={box.id}
                    type="button"
                    className="mystery-gift-card"
                    style={{ '--gift-bg': box.color, '--gift-ribbon': box.ribbon }}
                    onClick={() => openMysteryBox(box.id)}
                  >
                    <span className="mystery-gift-icon" aria-hidden="true">
                      {box.icon}
                    </span>
                    <strong className="mystery-gift-label">{box.label}</strong>
                    <span className="mystery-gift-hint">Pakje #{box.id + 1}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="mystery-outcome-card">
                <span className="mystery-outcome-icon" aria-hidden="true">
                  {mysteryState.outcome.icon}
                </span>
                <h2>{mysteryState.outcome.title}</h2>
                <p>{mysteryState.outcome.description}</p>
              </div>
            )}
          </section>
        )}

        {/* === 💰 FINALE-INZET (ALLES OF NIETS) === */}
        {phase === PHASES.FINAL_WAGER && currentQuestion && (
          <section className="wager-stage" aria-label="Finale inzet">
            <span className="final-wager-pill">💰 DE GROTE FINALE</span>
            <h1 className="wager-title">Zet je punten in — Alles of Niets!</h1>
            <p className="wager-sub">
              De laatste vraag valt in de categorie{' '}
              <strong>
                {currentQuestion.categoryIcon} {currentQuestion.category}
              </strong>{' '}
              ({QUESTION_TYPE_LABELS[currentQuestion.type]}). Goed antwoord = inzet erbij,
              fout = inzet kwijt!
            </p>

            <div className="wager-status-grid">
              {rankedPlayers.map((p) => {
                const locked = wagers[p.id] !== undefined;
                return (
                  <div
                    key={p.id}
                    className={`wager-player-card ${locked ? 'is-locked' : ''}`}
                  >
                    <span className="wager-player-avatar" aria-hidden="true">
                      {p.avatar}
                    </span>
                    <div>
                      <strong>{p.name}</strong>
                      <span className="wager-player-state">
                        {locked ? '💰 Inzet staat vast!' : 'Kiest inzet op telefoon...'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="wager-counter">
              Inzetten binnen: <strong>{wagersPlacedCount}</strong> / {targetAnswerCount}
            </p>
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
