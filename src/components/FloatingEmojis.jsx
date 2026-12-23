/**
 * Zwevende live emoji-reacties over het Apple TV hoofdscherm.
 */
export default function FloatingEmojis({ reactions }) {
  if (!reactions || reactions.length === 0) return null;

  return (
    <div className="floating-emojis-layer" aria-hidden="true">
      {reactions.map((item) => (
        <div
          key={item.id}
          className="floating-emoji-bubble"
          style={{
            '--x': `${item.x}%`,
            '--drift': `${item.drift}px`,
            '--scale': item.scale,
          }}
        >
          <span className="floating-emoji-char">{item.emoji}</span>
          {item.senderName && (
            <span className="floating-emoji-sender">
              {item.senderAvatar} {item.senderName}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
