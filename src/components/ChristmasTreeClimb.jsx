/**
 * Visuele "Klim de Kerstboom op" spelvoortgang voor op het TV-scherm.
 * Elke speler klimt met zijn of haar avatar omhoog richting de gouden piek!
 */
export default function ChristmasTreeClimb({ rankedPlayers }) {
  if (!rankedPlayers || rankedPlayers.length === 0) return null;

  const maxScore = Math.max(1000, ...rankedPlayers.map((p) => p.score));

  // Posities langs een sierlijk klimpad omhoog over de boom (onder -> piek)
  const computeNodePosition = (player, idx, total) => {
    const ratio = Math.max(0.06, Math.min(0.95, player.score / maxScore));
    // y: 295 (onderaan) tot 72 (vlak onder de gouden piek)
    const y = 295 - ratio * 218;
    // Horizontale spreiding zodat avatars met gelijke scores elkaar niet overlappen
    const halfWidth = 22 + (1 - ratio) * 78;
    const laneOffset =
      total === 1
        ? 0
        : ((idx % 2 === 0 ? 1 : -1) * (0.35 + ((idx % 3) * 0.25))) * halfWidth;
    const x = Math.max(46, Math.min(254, 150 + laneOffset));
    return { x, y };
  };

  return (
    <aside className="tree-climb-panel" aria-label="Klim de kerstboom op naar de piek">
      <h2 className="tree-climb-title">Klim naar de piek!</h2>
      <svg
        viewBox="0 0 300 340"
        className="tree-climb-svg"
        role="img"
        aria-label="Kerstboom waarop spelers omhoog klimmen naar de gouden ster"
      >
        <defs>
          <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F6D586" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#F6D586" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Gouden gloed om piek */}
        <circle cx="150" cy="34" r="32" fill="url(#starGlow)" />

        {/* Boomstam + sneeuwbasis */}
        <ellipse cx="150" cy="324" rx="108" ry="13" fill="rgba(251, 247, 238, 0.16)" />
        <rect x="136" y="294" width="28" height="30" rx="5" fill="#6E3B1D" />

        {/* 3 Lagen dennenboom */}
        <polygon points="150,48 82,146 218,146" fill="#1F6E43" />
        <polygon points="150,104 60,224 240,224" fill="#195C37" />
        <polygon points="150,168 38,302 262,302" fill="#134A2C" />

        {/* Sierlijk slingerpad */}
        <path
          d="M 78 286 Q 150 264 212 246 T 98 188 T 192 128 T 150 66"
          fill="none"
          stroke="rgba(230, 184, 92, 0.48)"
          strokeWidth="3.5"
          strokeDasharray="6 6"
          strokeLinecap="round"
        />

        {/* Gouden piekster */}
        <polygon
          points="150,14 155,28 170,28 158,37 162,51 150,42 138,51 142,37 130,28 145,28"
          fill="#F6D586"
          stroke="#FFF5D6"
          strokeWidth="1.5"
        />

        {/* Speler-avatars op de kerstboom */}
        {rankedPlayers.map((p, idx) => {
          const { x, y } = computeNodePosition(p, idx, rankedPlayers.length);
          const isLeader = p.rank === 1;
          return (
            <g key={p.id} transform={`translate(${x}, ${y})`}>
              <circle
                r={isLeader ? 20 : 16}
                fill={isLeader ? '#9E212B' : '#0B261E'}
                stroke={isLeader ? '#F6D586' : 'rgba(251,247,238,0.65)'}
                strokeWidth={isLeader ? 3 : 2}
              />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={isLeader ? '20' : '17'}
              >
                {p.avatar}
              </text>
              <rect
                x="-34"
                y={isLeader ? 22 : 18}
                width="68"
                height="16"
                rx="8"
                fill="rgba(11, 38, 30, 0.9)"
                stroke="rgba(230, 184, 92, 0.45)"
                strokeWidth="1"
              />
              <text
                y={isLeader ? 33 : 29}
                textAnchor="middle"
                fill="#FBF7EE"
                fontSize="9.5"
                fontWeight="700"
              >
                {p.name.slice(0, 10)}
              </text>
            </g>
          );
        })}
      </svg>
    </aside>
  );
}
