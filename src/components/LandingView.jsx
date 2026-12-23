import { QUIZ_TITLE } from '../data/questions';

export default function LandingView({
  onSelectHost,
  onSelectPlayer,
  onOpenEditor,
  customQuestionCount = 0,
  savedSession,
  onResumeSession,
}) {
  return (
    <main className="landing-shell">
      <div className="landing-card">
        <div className="landing-crest" aria-hidden="true">
          <span className="crest-star">★</span>
        </div>

        <h1 className="landing-title">{QUIZ_TITLE}</h1>
        <p className="landing-subtitle">
          Speel samen op de bank: zet het hoofdscherm op de TV en doe mee met je telefoon.
          Kies je favoriete categorieën of voeg je eigen familievragen toe.
        </p>

        {savedSession && (
          <div className="resume-banner">
            <div className="resume-info">
              <span className="resume-avatar" aria-hidden="true">
                {savedSession.avatar}
              </span>
              <div>
                <strong>Sessie gevonden in kamer {savedSession.roomCode}</strong>
                <span>Verder spelen als {savedSession.name} zonder punten te verliezen</span>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-gold"
              onClick={() => onResumeSession(savedSession)}
            >
              Verder spelen
            </button>
          </div>
        )}

        <div className="role-grid">
          <button
            type="button"
            className="role-card role-card--host"
            onClick={onSelectHost}
          >
            <span className="role-icon" aria-hidden="true">📺</span>
            <span className="role-heading">Start als Hoofdscherm (TV)</span>
            <span className="role-desc">
              Voor op de laptop of via AirPlay op de Apple TV. Kies categorieën, toon de
              QR-code en leid de quiz.
            </span>
          </button>

          <button
            type="button"
            className="role-card role-card--player"
            onClick={onSelectPlayer}
          >
            <span className="role-icon" aria-hidden="true">📱</span>
            <span className="role-heading">Meedoen als Speler</span>
            <span className="role-desc">
              Voor op je telefoon. Vul de 4-lettercode in, kies je kerst-avatar en druk op
              de knoppen.
            </span>
          </button>
        </div>

        <div className="landing-editor-row">
          <button
            type="button"
            className="btn btn-ghost landing-editor-btn"
            onClick={onOpenEditor}
          >
            <span aria-hidden="true">✏️</span>
            <span>
              Eigen vragen & categorieën beheren
              {customQuestionCount > 0 ? ` (${customQuestionCount} eigen)` : ''}
            </span>
          </button>
        </div>

        <p className="landing-footnote">
          Geen account of app-download nodig — werkt direct via Wi-Fi en 4G/5G.
        </p>
      </div>
    </main>
  );
}
