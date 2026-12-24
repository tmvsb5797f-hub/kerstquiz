/**
 * Bereken punten, finale-inzet (wager) en round-resultaten voor alle 6 vraagtypes.
 */
export function evaluateQuestion(question, players, answersMap, wagersMap = {}) {
  const results = {};
  const isFinalWager = Object.keys(wagersMap || {}).length > 0;

  const applyWagerAndScore = (player, baseEarned, isSuccess, extraResult) => {
    const wager = isFinalWager ? Math.max(0, Number(wagersMap[player.id] || 0)) : 0;
    let delta = baseEarned;
    let wagerOutcome = null;

    if (isFinalWager && wager > 0) {
      if (isSuccess) {
        delta = baseEarned + wager;
        wagerOutcome = 'won';
      } else {
        delta = -wager;
        wagerOutcome = 'lost';
      }
    }

    const nextScore = Math.max(0, player.score + delta);
    results[player.id] = {
      ...extraResult,
      pointsEarned: delta,
      wager,
      wagerOutcome,
    };

    return {
      ...player,
      score: nextScore,
      lastRoundPoints: delta,
    };
  };

  // 1. MEERKEUZE, WAAR/NIET WAAR & EMOJI-RAADSEL
  if (
    question.type === 'multiple_choice' ||
    question.type === 'true_false' ||
    question.type === 'emoji_riddle'
  ) {
    const correctVal = question.correctAnswer;
    const maxSpeedBonus = question.type === 'emoji_riddle' ? 600 : 400;

    const updatedPlayers = players.map((player) => {
      const entry = answersMap[player.id];
      const usedStar = Boolean(entry?.usedStar);
      const answered = entry !== undefined && entry.value !== null && entry.value !== undefined;
      const isCorrect = answered && entry.value === correctVal;

      let basePoints = 0;
      let speedBonus = 0;
      let streakBonus = 0;
      let newStreak = 0;

      if (isCorrect) {
        basePoints = 600;
        const totalMs = (question.timeLimit || 20) * 1000;
        const remainingMs = Math.max(0, Math.min(totalMs, entry.remainingMs || 0));
        speedBonus = Math.round((remainingMs / totalMs) * maxSpeedBonus);
        newStreak = (player.streak || 0) + 1;
        if (newStreak >= 2) {
          streakBonus = Math.min(300, (newStreak - 1) * 100);
        }
      }

      const subtotal = basePoints + speedBonus + streakBonus;
      const multiplier = usedStar ? 2 : 1;
      const rawEarned = subtotal * multiplier;

      const updated = applyWagerAndScore(player, rawEarned, isCorrect, {
        answered,
        value: answered ? entry.value : null,
        isCorrect,
        basePoints,
        speedBonus,
        streakBonus,
        multiplier,
        streak: newStreak,
        usedStar,
        wasAttacked: Boolean(entry?.wasAttacked),
      });

      return {
        ...updated,
        streak: newStreak,
        bestStreak: Math.max(player.bestStreak || 0, newStreak),
        correctCount: (player.correctCount || 0) + (isCorrect ? 1 : 0),
        totalSpeedMs: (player.totalSpeedMs || 0) + (isCorrect ? entry.elapsedMs || 0 : 0),
        starUsed: player.starUsed || usedStar,
      };
    });

    return { updatedPlayers, results };
  }

  // 2. OP VOLGORDE ZETTEN (ORDERING)
  if (question.type === 'ordering') {
    const items = question.items || [];
    const totalSlots = items.length || 4;

    const updatedPlayers = players.map((player) => {
      const entry = answersMap[player.id];
      const usedStar = Boolean(entry?.usedStar);
      const order = Array.isArray(entry?.value) ? entry.value : null;
      const answered = Boolean(order && order.length === totalSlots);

      let matches = 0;
      if (answered) {
        for (let i = 0; i < totalSlots; i += 1) {
          if (order[i] === i) matches += 1;
        }
      }

      const isPerfect = answered && matches === totalSlots;
      const isGood = answered && matches >= Math.ceil(totalSlots / 2);

      let rawEarned = 0;
      if (isPerfect) {
        const totalMs = (question.timeLimit || 24) * 1000;
        const remainingMs = Math.max(0, Math.min(totalMs, entry.remainingMs || 0));
        rawEarned = 750 + Math.round((remainingMs / totalMs) * 350);
      } else if (matches > 0) {
        rawEarned = matches * 180;
      }

      const newStreak = isPerfect ? (player.streak || 0) + 1 : isGood ? player.streak || 0 : 0;
      const multiplier = usedStar ? 2 : 1;
      const earned = rawEarned * multiplier;

      const updated = applyWagerAndScore(player, earned, isPerfect || isGood, {
        answered,
        value: order,
        matches,
        totalSlots,
        isCorrect: isPerfect,
        isPartial: !isPerfect && matches > 0,
        multiplier,
        streak: newStreak,
        usedStar,
        wasAttacked: Boolean(entry?.wasAttacked),
      });

      return {
        ...updated,
        streak: newStreak,
        bestStreak: Math.max(player.bestStreak || 0, newStreak),
        correctCount: (player.correctCount || 0) + (isPerfect ? 1 : 0),
        starUsed: player.starUsed || usedStar,
      };
    });

    return { updatedPlayers, results };
  }

  // 3. WIE VAN DE FAMILIE...? (FAMILY VOTE)
  if (question.type === 'family_vote') {
    const voteCounts = {};
    Object.values(answersMap).forEach((entry) => {
      if (entry?.value) {
        voteCounts[entry.value] = (voteCounts[entry.value] || 0) + 1;
      }
    });

    const maxVotes = Math.max(0, ...Object.values(voteCounts));
    const winningIds = Object.keys(voteCounts).filter(
      (id) => voteCounts[id] === maxVotes && maxVotes > 0
    );

    const updatedPlayers = players.map((player) => {
      const entry = answersMap[player.id];
      const usedStar = Boolean(entry?.usedStar);
      const answered = Boolean(entry?.value);
      const matchedMajority = answered && winningIds.includes(entry.value);
      const rawEarned = matchedMajority ? 750 : answered ? 200 : 0;
      const multiplier = usedStar ? 2 : 1;
      const earned = rawEarned * multiplier;
      const newStreak = matchedMajority ? (player.streak || 0) + 1 : player.streak || 0;

      const updated = applyWagerAndScore(player, earned, matchedMajority, {
        answered,
        value: entry?.value || null,
        isCorrect: matchedMajority,
        winningIds,
        voteCounts,
        multiplier,
        streak: newStreak,
        usedStar,
        wasAttacked: Boolean(entry?.wasAttacked),
      });

      return {
        ...updated,
        streak: newStreak,
        bestStreak: Math.max(player.bestStreak || 0, newStreak),
        correctCount: (player.correctCount || 0) + (matchedMajority ? 1 : 0),
        starUsed: player.starUsed || usedStar,
      };
    });

    return { updatedPlayers, results, voteSummary: { voteCounts, winningIds, maxVotes } };
  }

  // 4. SCHATTINGSVRAAG (ESTIMATION)
  const target = Number(question.correctAnswer);
  const tolerance = Number(question.tolerance) || Math.max(Math.abs(target) * 0.5, 50);

  const validGuesses = players
    .map((p) => {
      const entry = answersMap[p.id];
      if (!entry || entry.value === null || entry.value === undefined || Number.isNaN(Number(entry.value))) {
        return null;
      }
      const num = Number(entry.value);
      return {
        playerId: p.id,
        guess: num,
        diff: Math.abs(num - target),
        elapsedMs: entry.elapsedMs || 999999,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.diff - b.diff || a.elapsedMs - b.elapsedMs);

  const rankPoints = [1000, 750, 550, 380, 250, 150];

  const updatedPlayers = players.map((player) => {
    const entry = answersMap[player.id];
    const usedStar = Boolean(entry?.usedStar);
    const guessInfo = validGuesses.find((g) => g.playerId === player.id);

    if (!guessInfo) {
      const updated = applyWagerAndScore(player, 0, false, {
        answered: false,
        value: null,
        diff: null,
        isCorrect: false,
        isClosest: false,
        multiplier: usedStar ? 2 : 1,
        streak: 0,
        usedStar,
        wasAttacked: Boolean(entry?.wasAttacked),
      });
      return {
        ...updated,
        streak: 0,
        starUsed: player.starUsed || usedStar,
      };
    }

    const bestIndex = validGuesses.findIndex((g) => g.diff === guessInfo.diff);
    const isExact = guessInfo.diff === 0;
    const isClosest = bestIndex === 0;

    const basePlacement = rankPoints[Math.min(bestIndex, rankPoints.length - 1)] || 120;
    const accuracyRatio = Math.max(0.25, 1 - Math.min(guessInfo.diff / (tolerance * 2), 0.75));
    const rawScore = isExact
      ? 1000
      : Math.max(100, Math.round(basePlacement * (0.55 + 0.45 * accuracyRatio)));

    const newStreak = isClosest || isExact ? (player.streak || 0) + 1 : player.streak || 0;
    const multiplier = usedStar ? 2 : 1;
    const earned = rawScore * multiplier;

    // Bij finale-inzet telt dichtstbij OF binnen de tolerantie als winst!
    const wagerWon = isExact || isClosest || guessInfo.diff <= tolerance;

    const updated = applyWagerAndScore(player, earned, wagerWon, {
      answered: true,
      value: guessInfo.guess,
      diff: guessInfo.diff,
      isCorrect: isExact || isClosest,
      isExact,
      isClosest,
      placement: bestIndex + 1,
      multiplier,
      streak: newStreak,
      usedStar,
      wasAttacked: Boolean(entry?.wasAttacked),
    });

    return {
      ...updated,
      streak: newStreak,
      bestStreak: Math.max(player.bestStreak || 0, newStreak),
      correctCount: (player.correctCount || 0) + (isClosest || isExact ? 1 : 0),
      estimationWins: (player.estimationWins || 0) + (isClosest ? 1 : 0),
      starUsed: player.starUsed || usedStar,
    };
  });

  return { updatedPlayers, results };
}

export function getRankedPlayers(players) {
  return [...players]
    .sort(
      (a, b) =>
        b.score - a.score ||
        (b.correctCount || 0) - (a.correctCount || 0) ||
        a.name.localeCompare(b.name)
    )
    .map((p, idx) => ({ ...p, rank: idx + 1 }));
}

export function computeAwards(players) {
  if (!players.length) return [];
  const awards = [];

  const streakWinner = [...players].sort((a, b) => (b.bestStreak || 0) - (a.bestStreak || 0))[0];
  if (streakWinner && (streakWinner.bestStreak || 0) >= 2) {
    awards.push({
      icon: '🔥',
      title: 'Langste reeks',
      player: streakWinner,
      detail: `${streakWinner.bestStreak} op een rij`,
    });
  }

  const fastest = [...players]
    .filter((p) => (p.correctCount || 0) >= 2 && (p.totalSpeedMs || 0) > 0)
    .sort((a, b) => a.totalSpeedMs / a.correctCount - b.totalSpeedMs / b.correctCount)[0];
  if (fastest) {
    const avgSec = (fastest.totalSpeedMs / fastest.correctCount / 1000).toFixed(1);
    awards.push({
      icon: '⚡',
      title: 'Kerst-Sneltrein',
      player: fastest,
      detail: `Gemiddeld ${avgSec}s per goed antwoord`,
    });
  }

  const grinch = [...players].sort((a, b) => (b.attacksThrown || 0) - (a.attacksThrown || 0))[0];
  if (grinch && (grinch.attacksThrown || 0) >= 1) {
    awards.push({
      icon: '😈',
      title: 'De Grinch',
      player: grinch,
      detail: `${grinch.attacksThrown}x een streek uitgehaald`,
    });
  }

  const estimator = [...players].sort(
    (a, b) => (b.estimationWins || 0) - (a.estimationWins || 0)
  )[0];
  if (estimator && (estimator.estimationWins || 0) >= 1) {
    awards.push({
      icon: '🎯',
      title: 'Gouden Gokker',
      player: estimator,
      detail: `${estimator.estimationWins}x beste schatter`,
    });
  }

  const survivor = [...players].sort((a, b) => (b.attacksSurvived || 0) - (a.attacksSurvived || 0))[0];
  if (survivor && (survivor.attacksSurvived || 0) >= 1) {
    awards.push({
      icon: '🛡️',
      title: 'IJskonijn',
      player: survivor,
      detail: `Overleefde ${survivor.attacksSurvived}x een aanval`,
    });
  }

  return awards.slice(0, 4);
}
