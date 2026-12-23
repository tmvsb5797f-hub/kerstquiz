/**
 * Bereken punten en round-resultaten voor een vraag.
 * Retourneert een map van playerId -> roundResult en een bijgewerkte spelerslijst.
 */
export function evaluateQuestion(question, players, answersMap) {
  const results = {};

  if (question.type === 'multiple_choice' || question.type === 'true_false') {
    const correctVal = question.correctAnswer;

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
        speedBonus = Math.round((remainingMs / totalMs) * 400);
        newStreak = (player.streak || 0) + 1;
        if (newStreak >= 2) {
          streakBonus = Math.min(300, (newStreak - 1) * 100);
        }
      }

      const subtotal = basePoints + speedBonus + streakBonus;
      const multiplier = usedStar ? 2 : 1;
      const pointsEarned = subtotal * multiplier;

      results[player.id] = {
        answered,
        value: answered ? entry.value : null,
        isCorrect,
        basePoints,
        speedBonus,
        streakBonus,
        multiplier,
        pointsEarned,
        streak: newStreak,
        usedStar,
        wasSnowballed: Boolean(entry?.wasSnowballed),
      };

      return {
        ...player,
        score: player.score + pointsEarned,
        streak: newStreak,
        bestStreak: Math.max(player.bestStreak || 0, newStreak),
        correctCount: (player.correctCount || 0) + (isCorrect ? 1 : 0),
        totalSpeedMs: (player.totalSpeedMs || 0) + (isCorrect ? (entry.elapsedMs || 0) : 0),
        starUsed: player.starUsed || usedStar,
        lastRoundPoints: pointsEarned,
      };
    });

    return { updatedPlayers, results };
  }

  // Schattingsvraag: wie het dichtst bij zit wint de meeste punten!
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
      results[player.id] = {
        answered: false,
        value: null,
        diff: null,
        isCorrect: false,
        isClosest: false,
        multiplier: usedStar ? 2 : 1,
        pointsEarned: 0,
        streak: 0,
        usedStar,
        wasSnowballed: Boolean(entry?.wasSnowballed),
      };
      return {
        ...player,
        streak: 0,
        starUsed: player.starUsed || usedStar,
        lastRoundPoints: 0,
      };
    }

    // Gelijke afstand krijgt dezelfde beste ranking
    const bestIndex = validGuesses.findIndex((g) => g.diff === guessInfo.diff);
    const isExact = guessInfo.diff === 0;
    const isClosest = bestIndex === 0;

    // Combineer positie (wie zit het dichtst bij) met nauwkeurigheid
    const basePlacement = rankPoints[Math.min(bestIndex, rankPoints.length - 1)] || 120;
    const accuracyRatio = Math.max(0.25, 1 - Math.min(guessInfo.diff / (tolerance * 2), 0.75));
    const rawScore = isExact
      ? 1000
      : Math.max(100, Math.round(basePlacement * (0.55 + 0.45 * accuracyRatio)));

    const newStreak = isClosest || isExact ? (player.streak || 0) + 1 : player.streak || 0;
    const multiplier = usedStar ? 2 : 1;
    const pointsEarned = rawScore * multiplier;

    results[player.id] = {
      answered: true,
      value: guessInfo.guess,
      diff: guessInfo.diff,
      isCorrect: isExact || isClosest,
      isExact,
      isClosest,
      placement: bestIndex + 1,
      multiplier,
      pointsEarned,
      streak: newStreak,
      usedStar,
      wasSnowballed: Boolean(entry?.wasSnowballed),
    };

    return {
      ...player,
      score: player.score + pointsEarned,
      streak: newStreak,
      bestStreak: Math.max(player.bestStreak || 0, newStreak),
      correctCount: (player.correctCount || 0) + (isClosest || isExact ? 1 : 0),
      estimationWins: (player.estimationWins || 0) + (isClosest ? 1 : 0),
      starUsed: player.starUsed || usedStar,
      lastRoundPoints: pointsEarned,
    };
  });

  return { updatedPlayers, results };
}

export function getRankedPlayers(players) {
  return [...players]
    .sort((a, b) => b.score - a.score || (b.correctCount || 0) - (a.correctCount || 0) || a.name.localeCompare(b.name))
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

  const estimator = [...players].sort((a, b) => (b.estimationWins || 0) - (a.estimationWins || 0))[0];
  if (estimator && (estimator.estimationWins || 0) >= 1) {
    awards.push({
      icon: '🎯',
      title: 'Beste schatter',
      player: estimator,
      detail: `${estimator.estimationWins}x het dichtst bij`,
    });
  }

  const snowballer = players.find((p) => p.snowballUsed);
  if (snowballer) {
    const countThrowers = players.filter((p) => p.snowballUsed);
    const chosen = countThrowers[0];
    awards.push({
      icon: '❄️',
      title: 'Sneeuwbal-held',
      player: chosen,
      detail: 'Gooide raak op de tegenstander',
    });
  }

  return awards.slice(0, 3);
}
