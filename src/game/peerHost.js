import { useEffect, useRef, useState, useCallback } from 'react';
import Peer from 'peerjs';
import { PEER_CONFIG, PEER_PREFIX } from './constants';

/**
 * Beheert de PeerJS Host-verbinding voor het TV-hoofdscherm.
 * Accepteert realtime verbindingen van mobiele spelers en herstelt
 * automatisch bij netwerkonderbrekingen.
 */
export function useHostPeer(roomCode, handlersRef) {
  const [status, setStatus] = useState('connecting'); // connecting | ready | reconnecting | error
  const [errorMessage, setErrorMessage] = useState('');
  const peerRef = useRef(null);
  const connectionsRef = useRef(new Map()); // playerId -> DataConnection
  const connToPlayerRef = useRef(new Map()); // peerId -> playerId

  const sendToPlayer = useCallback((playerId, payload) => {
    const conn = connectionsRef.current.get(playerId);
    if (conn && conn.open) {
      try {
        conn.send(payload);
      } catch {
        // Verbinding gesloten tijdens zenden
      }
    }
  }, []);

  const broadcast = useCallback((buildPayloadForPlayer) => {
    connectionsRef.current.forEach((conn, playerId) => {
      if (conn && conn.open) {
        try {
          const payload =
            typeof buildPayloadForPlayer === 'function'
              ? buildPayloadForPlayer(playerId)
              : buildPayloadForPlayer;
          conn.send(payload);
        } catch {
          // Negeer verbroken verbinding
        }
      }
    });
  }, []);

  useEffect(() => {
    if (!roomCode) return undefined;

    let destroyed = false;
    let reconnectTimer = null;
    const hostPeerId = `${PEER_PREFIX}${roomCode}`;

    setStatus('connecting');
    setErrorMessage('');

    const peer = new Peer(hostPeerId, PEER_CONFIG);
    peerRef.current = peer;

    peer.on('open', () => {
      if (destroyed) return;
      setStatus('ready');
      setErrorMessage('');
    });

    peer.on('connection', (conn) => {
      if (destroyed) {
        conn.close();
        return;
      }

      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'PING') {
          if (conn.open) {
            try {
              conn.send({ type: 'PONG', ts: msg.ts });
            } catch {
              // ignore
            }
          }
          return;
        }

        if (msg.type === 'JOIN') {
          const playerId = String(msg.playerId || conn.peer);
          const prevConn = connectionsRef.current.get(playerId);
          if (prevConn && prevConn !== conn) {
            try {
              prevConn.close();
            } catch {
              // ignore
            }
          }
          connectionsRef.current.set(playerId, conn);
          connToPlayerRef.current.set(conn.peer, playerId);

          handlersRef.current?.onPlayerJoin?.(
            {
              playerId,
              name: String(msg.name || 'Speler').trim().slice(0, 18),
              avatar: msg.avatar || '🎅',
            },
            (syncPayload) => {
              if (conn.open) {
                try {
                  conn.send(syncPayload);
                } catch {
                  // ignore
                }
              }
            }
          );
          return;
        }

        const playerId = msg.playerId || connToPlayerRef.current.get(conn.peer);
        if (!playerId) return;

        handlersRef.current?.onPlayerMessage?.(playerId, msg);
      });

      const handleDisconnect = () => {
        const playerId = connToPlayerRef.current.get(conn.peer);
        if (playerId && connectionsRef.current.get(playerId) === conn) {
          connectionsRef.current.delete(playerId);
          handlersRef.current?.onPlayerDisconnect?.(playerId);
        }
        connToPlayerRef.current.delete(conn.peer);
      };

      conn.on('close', handleDisconnect);
      conn.on('error', handleDisconnect);
    });

    peer.on('disconnected', () => {
      if (destroyed) return;
      setStatus('reconnecting');
      reconnectTimer = setTimeout(() => {
        if (!destroyed && peer && !peer.destroyed) {
          try {
            peer.reconnect();
          } catch {
            // ignore
          }
        }
      }, 1500);
    });

    peer.on('error', (err) => {
      if (destroyed) return;
      if (err.type === 'unavailable-id') {
        setErrorMessage('Kamercode is al in gebruik. Maak een nieuwe kamer aan.');
        setStatus('error');
      } else if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') {
        setStatus('reconnecting');
        reconnectTimer = setTimeout(() => {
          if (!destroyed && peer && !peer.destroyed && peer.disconnected) {
            try {
              peer.reconnect();
            } catch {
              // ignore
            }
          }
        }, 2500);
      } else {
        setErrorMessage(`Verbindingsfout (${err.type || 'onbekend'}).`);
        setStatus('error');
      }
    });

    const handleOnline = () => {
      if (!destroyed && peer && !peer.destroyed && peer.disconnected) {
        try {
          peer.reconnect();
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('online', handleOnline);

    return () => {
      destroyed = true;
      window.removeEventListener('online', handleOnline);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      connectionsRef.current.forEach((c) => {
        try {
          c.close();
        } catch {
          // ignore
        }
      });
      connectionsRef.current.clear();
      connToPlayerRef.current.clear();
      try {
        peer.destroy();
      } catch {
        // ignore
      }
      peerRef.current = null;
    };
  }, [roomCode, handlersRef]);

  return { status, errorMessage, sendToPlayer, broadcast };
}
