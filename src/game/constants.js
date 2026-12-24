export const PEER_PREFIX = 'grote-kerstquiz-2025-';

export const PEER_CONFIG = {
  debug: 1,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
    ],
  },
};

export const PHASES = {
  LOBBY: 'LOBBY',
  COUNTDOWN: 'COUNTDOWN',
  QUESTION: 'QUESTION',
  REVEAL: 'REVEAL',
  LEADERBOARD: 'LEADERBOARD',
  MYSTERY_GIFT: 'MYSTERY_GIFT',
  FINAL_WAGER: 'FINAL_WAGER',
  PODIUM: 'PODIUM',
};

export const QUESTION_TYPES = {
  MULTIPLE_CHOICE: 'multiple_choice',
  TRUE_FALSE: 'true_false',
  ESTIMATION: 'estimation',
  FAMILY_VOTE: 'family_vote',
  EMOJI_RIDDLE: 'emoji_riddle',
  ORDERING: 'ordering',
};

export const QUESTION_TYPE_LABELS = {
  multiple_choice: 'Meerkeuze',
  true_false: 'Waar of niet waar',
  estimation: 'Schattingsvraag',
  family_vote: '🎭 Wie van de familie…?',
  emoji_riddle: '🧩 Emoji-raadsel',
  ordering: '📊 Op volgorde zetten',
};

export const ATTACK_TYPES = {
  SNOWBALL: 'snowball',
  BLACKOUT: 'blackout',
  SCRAMBLE: 'scramble',
  UPSIDE_DOWN: 'upside_down',
};

export const AVATARS = [
  { id: 'santa', emoji: '🎅', label: 'Kerstman' },
  { id: 'mrs-claus', emoji: '🤶', label: 'Kerstvrouw' },
  { id: 'reindeer', emoji: '🦌', label: 'Rendier' },
  { id: 'snowman', emoji: '⛄', label: 'Sneeuwpop' },
  { id: 'elf', emoji: '🧝', label: 'Kerstelf' },
  { id: 'cookie', emoji: '🍪', label: 'Koekje' },
  { id: 'tree', emoji: '🎄', label: 'Kerstboom' },
  { id: 'angel', emoji: '👼', label: 'Engel' },
];

export const REACTION_EMOJIS = [
  { emoji: '🎄', label: 'Kerstboom' },
  { emoji: '😂', label: 'Lachen' },
  { emoji: '❄️', label: 'Sneeuw' },
  { emoji: '🔥', label: 'Vuur' },
  { emoji: '👏', label: 'Applaus' },
];

export const OPTION_STYLES = [
  { key: 'A', shape: '▲', colorVar: '--opt-a', bg: '#A82431', border: '#E86B77' },
  { key: 'B', shape: '◆', colorVar: '--opt-b', bg: '#1C6373', border: '#5FB8CC' },
  { key: 'C', shape: '●', colorVar: '--opt-c', bg: '#B06E12', border: '#F0B85A' },
  { key: 'D', shape: '■', colorVar: '--opt-d', bg: '#1E6B42', border: '#5AC48A' },
];

export const MYSTERY_BOXES = [
  { id: 0, label: 'Rood lint', color: '#A82431', ribbon: '#E6B85C', icon: '🎁' },
  { id: 1, label: 'Dennen-groen', color: '#1E6B42', ribbon: '#F6D586', icon: '🎄' },
  { id: 2, label: 'Winternacht', color: '#1C6373', ribbon: '#8ED1E6', icon: '❄️' },
];

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ';

export function generateRoomCode(length = 4) {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function normalizeRoomCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
}

export function createPlayerId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `speler-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function getJoinUrl(roomCode) {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', roomCode);
  return url.toString();
}
