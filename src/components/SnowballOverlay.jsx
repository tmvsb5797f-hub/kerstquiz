import { useEffect, useRef, useState, useCallback } from 'react';

const GRID_COLS = 10;
const GRID_ROWS = 10;
const CLEAR_THRESHOLD = 0.5;

/**
 * Interactieve sneeuwlaag die over het antwoordscherm van de speler valt
 * wanneer een tegenstander een Sneeuwbal heeft gegooid.
 * Spelers kunnen met hun vinger vegen op het canvas óf op de knop tikken.
 */
export default function SnowballOverlay({ attackerName, attackerAvatar, onCleared }) {
  const canvasRef = useRef(null);
  const clearedCellsRef = useRef(new Set());
  const isDrawingRef = useRef(false);
  const hasCompletedRef = useRef(false);
  const [progress, setProgress] = useState(0);
  const [tapsLeft, setTapsLeft] = useState(5);

  const finishClearing = useCallback(() => {
    if (hasCompletedRef.current) return;
    hasCompletedRef.current = true;
    setProgress(100);
    setTimeout(() => {
      onCleared?.();
    }, 180);
  }, [onCleared]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.scale(dpr, dpr);

    // Teken een dikke, ijzige sneeuwlaag met textuur
    const grad = ctx.createLinearGradient(0, 0, rect.width, rect.height);
    grad.addColorStop(0, '#EBF7FC');
    grad.addColorStop(0.5, '#D4ECF7');
    grad.addColorStop(1, '#EFF9FD');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, rect.width, rect.height);

    // Zachte sneeuwdriften en ijskristallen
    for (let i = 0; i < 65; i += 1) {
      const x = Math.random() * rect.width;
      const y = Math.random() * rect.height;
      const r = 10 + Math.random() * 28;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.65)' : 'rgba(142,209,230,0.32)';
      ctx.fill();
    }

    // Subtiele sneeuwvlok-icoontjes in de vorst
    ctx.fillStyle = 'rgba(26, 78, 102, 0.22)';
    ctx.font = '26px sans-serif';
    for (let i = 0; i < 12; i += 1) {
      ctx.fillText('❄️', Math.random() * (rect.width - 28), 32 + Math.random() * (rect.height - 40));
    }

    return undefined;
  }, []);

  const eraseAt = (clientX, clientY) => {
    const canvas = canvasRef.current;
    if (!canvas || hasCompletedRef.current) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const radius = Math.max(36, Math.min(rect.width, rect.height) * 0.13);

    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const radial = ctx.createRadialGradient(x, y, radius * 0.35, x, y, radius);
    radial.addColorStop(0, 'rgba(0,0,0,1)');
    radial.addColorStop(1, 'rgba(0,0,0,0.2)');
    ctx.fillStyle = radial;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Markeer omliggende gridcellen als schoongeveegd
    const col = Math.floor((x / rect.width) * GRID_COLS);
    const row = Math.floor((y / rect.height) * GRID_ROWS);
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const nr = row + dr;
        const nc = col + dc;
        if (nr >= 0 && nr < GRID_ROWS && nc >= 0 && nc < GRID_COLS) {
          clearedCellsRef.current.add(`${nr}-${nc}`);
        }
      }
    }

    const ratio = clearedCellsRef.current.size / (GRID_COLS * GRID_ROWS);
    const pct = Math.min(100, Math.round((ratio / CLEAR_THRESHOLD) * 100));
    setProgress(pct);

    if (ratio >= CLEAR_THRESHOLD) {
      finishClearing();
    }
  };

  const handlePointerDown = (e) => {
    isDrawingRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    eraseAt(e.clientX, e.clientY);
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current) return;
    eraseAt(e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const handleTapShake = () => {
    const next = tapsLeft - 1;
    setTapsLeft(next);
    setProgress((p) => Math.min(100, Math.max(p, Math.round(((5 - next) / 5) * 100))));
    if (next <= 0) {
      finishClearing();
    }
  };

  return (
    <div
      className="snowball-overlay"
      role="region"
      aria-label="Sneeuwbal! Veeg het scherm schoon om de antwoorden te zien"
    >
      <canvas
        ref={canvasRef}
        className="snowball-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />
      <div className="snowball-hud">
        <div className="snowball-badge">
          <span aria-hidden="true">❄️</span>
          <span>
            Sneeuwbal van {attackerAvatar || '⛄'} {attackerName || 'een tegenstander'}!
          </span>
        </div>
        <p className="snowball-instruction">Veeg met je vinger de sneeuw weg!</p>
        <div className="snowball-progress-track" aria-hidden="true">
          <div className="snowball-progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <button
          type="button"
          className="snowball-shake-btn"
          onClick={handleTapShake}
        >
          Tik om te schudden ({tapsLeft}x)
        </button>
      </div>
    </div>
  );
}
