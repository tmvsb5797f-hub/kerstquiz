const LAST_SESSION_KEY = 'kerstquiz_last_player_session';
const HOST_SESSION_KEY = 'kerstquiz_host_snapshot';

function roomSessionKey(roomCode) {
  return `kerstquiz_player_${roomCode}`;
}

export function savePlayerSession(session) {
  try {
    const payload = {
      ...session,
      updatedAt: Date.now(),
    };
    localStorage.setItem(roomSessionKey(session.roomCode), JSON.stringify(payload));
    localStorage.setItem(LAST_SESSION_KEY, JSON.stringify(payload));
  } catch {
    // Safari privémodus of volle opslag negeren
  }
}

export function loadPlayerSession(roomCode) {
  try {
    if (roomCode) {
      const raw = localStorage.getItem(roomSessionKey(roomCode));
      if (raw) return JSON.parse(raw);
    }
    return null;
  } catch {
    return null;
  }
}

export function loadLastPlayerSession() {
  try {
    const raw = localStorage.getItem(LAST_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // Verval na 12 uur zodat een oude quizavond niet blijft hangen
    if (Date.now() - (parsed.updatedAt || 0) > 12 * 60 * 60 * 1000) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPlayerSession(roomCode) {
  try {
    if (roomCode) localStorage.removeItem(roomSessionKey(roomCode));
    localStorage.removeItem(LAST_SESSION_KEY);
  } catch {
    // negeren
  }
}

export function saveHostSnapshot(snapshot) {
  try {
    sessionStorage.setItem(
      HOST_SESSION_KEY,
      JSON.stringify({ ...snapshot, savedAt: Date.now() })
    );
  } catch {
    // negeren
  }
}

export function loadHostSnapshot() {
  try {
    const raw = sessionStorage.getItem(HOST_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Date.now() - (parsed.savedAt || 0) > 6 * 60 * 60 * 1000) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearHostSnapshot() {
  try {
    sessionStorage.removeItem(HOST_SESSION_KEY);
  } catch {
    // negeren
  }
}
