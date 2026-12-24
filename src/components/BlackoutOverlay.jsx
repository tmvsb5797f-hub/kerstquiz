import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Interactieve Stroomstoring-overlay (🔦 Kerstlichtjes uit!).
 * De speler schijnt met de vinger als een zaklamp over het donkere scherm
 * om de antwoorden te lezen — na genoeg zoeken (of 4x tikken op het noodlicht)
 * springen de kerstlichtjes weer aan!
 */
export default function BlackoutOverlay({ attackerName, attackerAvatar, onCleared }) {
  const containerRef = useRef(null);
  const visitedRef = useRef(new Set());
  const completedRef = useRef(false);
  const [beam, setBeam] = useState({ x: 50, y: 42 });
  const [charge, setCharge] = useState(0);
  const [tapsLeft, setTapsLeft] = useState(4);

  const finish = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setCharge(100);
    setTimeout(() => onCleared?.(), 160);
  }, [onCleared]);

  const updateBeam = (clientX, clientY) => {
    const el = containerRef.current;
    if (!el || completedRef.current) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const py = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    setBeam({ x: px, y: py });

    const col = Math.floor((px / 100) * 6);
    const row = Math.floor((py / 100) * 6);
    visitedRef.current.add(`${row}-${col}`);
    const pct = Math.min(100, Math.round((visitedRef.current.size / 14) * 100));
    setCharge(pct);
    if (pct >= 100) {
      finish();
    }
  };

  useEffect(() => {
    visitedRef.current.clear();
    completedRef.current = false;
  }, []);

  const handleEmergencyTap = () => {
    const next = tapsLeft - 1;
    setTapsLeft(next);
    setCharge((c) => Math.min(100, Math.max(c, Math.round(((4 - next) / 4) * 100))));
    if (next <= 0) finish();
  };

  return (
    <div
      ref={containerRef}
      className="blackout-overlay"
      role="region"
      aria-label="Stroomstoring! Beweeg je vinger als zaklamp of zet het noodlicht aan"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        updateBeam(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (e.buttons > 0 || e.pointerType === 'touch') {
          updateBeam(e.clientX, e.clientY);
        }
      }}
    >
      <div
        className="blackout-mask"
        style={{
          background: `radial-gradient(circle 88px at ${beam.x}% ${beam.y}%, rgba(255, 232, 160, 0.08) 0%, rgba(4, 10, 14, 0.92) 70%, rgba(4, 10, 14, 0.98) 100%)`,
        }}
      />

      <div className="snowball-hud blackout-hud">
        <div className="snowball-badge">
          <span aria-hidden="true">🔦</span>
          <span>
            Stroomstoring van {attackerAvatar || '😈'} {attackerName || 'een tegenstander'}!
          </span>
        </div>
        <p className="snowball-instruction">
          Schijn rond met je vinger om de kerstlichtjes weer aan te krijgen!
        </p>
        <div className="snowball-progress-track" aria-hidden="true">
          <div
            className="snowball-progress-fill blackout-progress-fill"
            style={{ width: `${charge}%` }}
          />
        </div>
        <button
          type="button"
          className="snowball-shake-btn blackout-btn"
          onClick={handleEmergencyTap}
        >
          Schakel noodlicht in ({tapsLeft}x)
        </button>
      </div>
    </div>
  );
}
