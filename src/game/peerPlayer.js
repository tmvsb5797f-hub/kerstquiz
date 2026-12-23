import { useEffect, useRef, useState, useCallback } from 'react';
import Peer from 'peerjs';
import { PEER_CONFIG, PEER_PREFIX } from './constants';

/**
 * Beheert de PeerJS Speler-verbinding naar de Host met automatische reconnect-logica
 * voor iOS Safari (scherm op zwart, app-wissel, pagina verversen) en heartbeat.
 */
export function usePlayerPeer(session, onStateSync) {
  const [connStatus, setConnStatus] = useState('idle'); // idle | connecting | connected | reconnecting | error
  const [errorMessage, setErrorMessage] = useState('');

  const peerRef = useRef(null);
  const connRef = useRef(null);
  const onStateSyncRef = useRef(onStateSync);
  const lastPongRef = useRef(Date.now());
  const retryCountRef = useRef(0);
  const reconnectTimerRef = useRef(null);
  const heartbeatTimerRef = useRef(null);
  const sessionRef = useRef(session);

  onStateSyncRef.current = onStateSync;
  sessionRef.current = session;

  const sendMessage = useCallback((payload) => {
    const conn = connRef.current;
    const currentSession = sessionRef.current;
    if (conn && conn.open && currentSession) {
      try {
        conn.send({ ...payload, playerId: currentSession.playerId });
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }, []);

  const connectNow = useCallback(() => {
    const activeSession = sessionRef.current;
    if (!activeSession?.roomCode) return;

    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    // Sluit bestaande verbinding netjes
    if (connRef.current) {
      try {
        connRef.current.close();
      } catch {
        // ignore
      }
      connRef.current = null;
    }
    if (peerRef.current) {
      try {
        peerRef.current.destroy();
      } catch {
        // ignore
      }
      peerRef.current = null;
    }

    setConnStatus(retryCountRef.current > 0 ? 'reconnecting' : 'connecting');
    setErrorMessage('');

    const peer = new Peer(undefined, PEER_CONFIG);
    peerRef.current = peer;

    const scheduleReconnect = (reasonMessage) => {
      if (peerRef.current !== peer) return;
      retryCountRef.current += 1;
      const delay = Math.min(1200 * retryCountRef.current, 6000);
      setConnStatus('reconnecting');
      if (reasonMessage) setErrorMessage(reasonMessage);
      reconnectTimerRef.current = setTimeout(() => {
        if (peerRef.current === peer) {
          connectNow();
        }
      }, delay);
    };

    peer.on('open', () => {
      if (peerRef.current !== peer) return;
      const targetId = `${PEER_PREFIX}${activeSession.roomCode}`;
      const conn = peer.connect(targetId, {
        reliable: true,
        metadata: {
          playerId: activeSession.playerId,
          name: activeSession.name,
          avatar: activeSession.avatar,
        },
      });
      connRef.current = conn;

      // Timeout als Host niet bereikbaar is binnen 8 seconden
      const openTimeout = setTimeout(() => {
        if (connRef.current === conn && !conn.open) {
          scheduleReconnect('Kamer nog niet bereikbaar — we blijven proberen...');
        }
      }, 8000);

      conn.on('open', () => {
        clearTimeout(openTimeout);
        if (connRef.current !== conn) return;
        retryCountRef.current = 0;
        lastPongRef.current = Date.now();
        setConnStatus('connected');
        setErrorMessage('');
        conn.send({
          type: 'JOIN',
          playerId: activeSession.playerId,
          name: activeSession.name,
          avatar: activeSession.avatar,
        });
      });

      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        lastPongRef.current = Date.now();
        if (msg.type === 'PONG') return;
        if (msg.type === 'STATE_SYNC') {
          onStateSyncRef.current?.(msg);
        }
      });

      conn.on('close', () => {
        clearTimeout(openTimeout);
        if (connRef.current !== conn) return;
        scheduleReconnect('Verbinding met het TV-scherm verbroken — opnieuw verbinden...');
      });

      conn.on('error', () => {
        clearTimeout(openTimeout);
        if (connRef.current !== conn) return;
        scheduleReconnect('Verbinding hapert — opnieuw verbinden...');
      });
    });

    peer.on('error', (err) => {
      if (peerRef.current !== peer) return;
      if (err.type === 'peer-unavailable') {
        if (retryCountRef.current === 0) {
          setConnStatus('error');
          setErrorMessage(
            `Kamer "${activeSession.roomCode}" niet gevonden. Controleer de 4 letters op het TV-scherm.`
          );
        } else {
          scheduleReconnect('Wachten tot het TV-scherm weer online is...');
        }
      } else {
        scheduleReconnect('Geen verbinding met de server — opnieuw proberen...');
      }
    });

    peer.on('disconnected', () => {
      if (peerRef.current !== peer) return;
      scheduleReconnect('Netwerk onderbroken — opnieuw verbinden...');
    });
  }, []);

  useEffect(() => {
    if (!session?.roomCode) {
      setConnStatus('idle');
      return undefined;
    }

    retryCountRef.current = 0;
    connectNow();

    // Heartbeat om stille iOS Safari disconnects snel te detecteren
    heartbeatTimerRef.current = setInterval(() => {
      const conn = connRef.current;
      if (conn && conn.open) {
        const elapsed = Date.now() - lastPongRef.current;
        if (elapsed > 11000) {
          connectNow();
          return;
        }
        try {
          conn.send({ type: 'PING', ts: Date.now() });
        } catch {
          connectNow();
        }
      }
    }, 4500);

    // iPhone scherm ontgrendeld of terug uit andere app
    const handleResume = () => {
      if (document.visibilityState === 'hidden') return;
      const conn = connRef.current;
      if (!conn || !conn.open) {
        connectNow();
      } else {
        // Stuur meteen een ping + re-join om actuele vraag te ontvangen
        try {
          conn.send({ type: 'PING', ts: Date.now() });
          conn.send({
            type: 'JOIN',
            playerId: sessionRef.current.playerId,
            name: sessionRef.current.name,
            avatar: sessionRef.current.avatar,
          });
        } catch {
          connectNow();
        }
      }
    };

    window.addEventListener('visibilitychange', handleResume);
    window.addEventListener('pageshow', handleResume);
    window.addEventListener('online', handleResume);

    return () => {
      window.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('pageshow', handleResume);
      window.removeEventListener('online', handleResume);
      if (heartbeatTimerRef.current) clearInterval(heartbeatTimerRef.current);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (connRef.current) {
        try {
          connRef.current.close();
        } catch {
          // ignore
        }
        connRef.current = null;
      }
      if (peerRef.current) {
        try {
          peerRef.current.destroy();
        } catch {
          // ignore
        }
        peerRef.current = null;
      }
    };
  }, [session?.roomCode, session?.playerId, connectNow]);

  return {
    connStatus,
    errorMessage,
    sendMessage,
    reconnect: connectNow,
  };
}
