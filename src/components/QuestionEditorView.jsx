import { useState, useMemo, useRef } from 'react';
import {
  getAllCategories,
  getAllQuestions,
  saveCustomQuestion,
  deleteCustomQuestion,
  saveCustomCategory,
  setBuiltinQuestionDisabled,
  restoreAllBuiltins,
  exportQuestionPack,
  importQuestionPack,
  compressImageFileToDataUrl,
} from '../game/questionStore';

const CATEGORY_ICONS = ['🏡', '🎄', '🎬', '🎵', '🦌', '🍪', '🎁', '📸', '⭐', '☃️', '🍷', '🎯'];

const EMPTY_FORM = () => ({
  id: null,
  type: 'multiple_choice',
  categoryId: 'familie',
  question: '',
  options: ['', '', '', ''],
  correctOptionIndex: 0,
  correctBool: true,
  correctNumber: '',
  unit: '',
  tolerance: '',
  timeLimit: 20,
  image: '',
  imageAlt: '',
  explanation: '',
});

export default function QuestionEditorView({ onBack, backLabel = 'Terug naar start' }) {
  const [categories, setCategories] = useState(() => getAllCategories());
  const [questions, setQuestions] = useState(() =>
    getAllQuestions({ includeDisabled: true })
  );
  const [filterCat, setFilterCat] = useState('all');

  const [form, setForm] = useState(() => EMPTY_FORM());
  const [creatingCat, setCreatingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('🏡');

  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const fileInputRef = useRef(null);
  const importInputRef = useRef(null);

  const refreshData = () => {
    setCategories(getAllCategories());
    setQuestions(getAllQuestions({ includeDisabled: true }));
  };

  const flashNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? '' : prev));
    }, 3500);
  };

  const handleAddCategory = () => {
    const res = saveCustomCategory({ name: newCatName, icon: newCatIcon });
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    refreshData();
    setForm((prev) => ({ ...prev, categoryId: res.category.id }));
    setNewCatName('');
    setCreatingCat(false);
    setFormError('');
    flashNotice(`Categorie "${res.category.icon} ${res.category.name}" toegevoegd!`);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setForm((prev) => ({
        ...prev,
        image: dataUrl,
        imageAlt: prev.imageAlt || file.name.replace(/\.[^.]+$/, ''),
      }));
      setFormError('');
    } catch (err) {
      setFormError(err.message || 'Kon de afbeelding niet laden.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const qText = form.question.trim();
    if (qText.length < 4) {
      setFormError('Typ eerst een duidelijke vraag (minimaal 4 tekens).');
      return;
    }

    let correctAnswer;
    let options;
    let unit;
    let tolerance;

    if (form.type === 'multiple_choice') {
      const cleanedOpts = form.options.map((o) => o.trim());
      if (cleanedOpts.some((o) => !o)) {
        setFormError('Vul alle 4 antwoordopties in voor een meerkeuzevraag.');
        return;
      }
      options = cleanedOpts;
      correctAnswer = Number(form.correctOptionIndex);
    } else if (form.type === 'true_false') {
      correctAnswer = Boolean(form.correctBool);
    } else {
      const parsed = Number(String(form.correctNumber).trim().replace(',', '.'));
      if (String(form.correctNumber).trim() === '' || Number.isNaN(parsed)) {
        setFormError('Vul het juiste getal in voor de schattingsvraag.');
        return;
      }
      correctAnswer = parsed;
      unit = form.unit.trim();
      const parsedTol = Number(String(form.tolerance).trim().replace(',', '.'));
      if (!Number.isNaN(parsedTol) && parsedTol > 0) {
        tolerance = parsedTol;
      }
    }

    const chosenCat = categories.find((c) => c.id === form.categoryId);
    const payload = {
      id: form.id || undefined,
      type: form.type,
      categoryId: form.categoryId,
      category: chosenCat?.name || 'Eigen / Familie',
      question: qText,
      options,
      correctAnswer,
      unit,
      tolerance,
      timeLimit: Math.max(8, Math.min(60, Number(form.timeLimit) || 20)),
      image: form.image.trim() || null,
      imageAlt: form.imageAlt.trim() || '',
      explanation: form.explanation.trim(),
    };

    const res = saveCustomQuestion(payload);
    if (!res.ok) {
      setFormError(res.error);
      return;
    }

    const wasEdit = Boolean(form.id);
    setForm(EMPTY_FORM());
    setFormError('');
    refreshData();
    flashNotice(wasEdit ? 'Vraag bijgewerkt!' : 'Eigen vraag opgeslagen!');
  };

  const handleEdit = (q) => {
    setForm({
      id: q.id,
      type: q.type,
      categoryId: q.categoryId || 'familie',
      question: q.question || '',
      options: q.type === 'multiple_choice' ? [...(q.options || ['', '', '', ''])] : ['', '', '', ''],
      correctOptionIndex: q.type === 'multiple_choice' ? Number(q.correctAnswer) || 0 : 0,
      correctBool: q.type === 'true_false' ? Boolean(q.correctAnswer) : true,
      correctNumber: q.type === 'estimation' ? String(q.correctAnswer ?? '') : '',
      unit: q.unit || '',
      tolerance: q.tolerance ? String(q.tolerance) : '',
      timeLimit: q.timeLimit || 20,
      image: q.image || '',
      imageAlt: q.imageAlt || '',
      explanation: q.explanation || '',
    });
    setFormError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = (id) => {
    deleteCustomQuestion(id);
    if (form.id === id) setForm(EMPTY_FORM());
    refreshData();
    flashNotice('Eigen vraag verwijderd.');
  };

  const handleToggleBuiltin = (q) => {
    setBuiltinQuestionDisabled(q.id, !q.disabled);
    refreshData();
  };

  const handleExport = () => {
    const json = exportQuestionPack();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mijn-kerstquiz-vragen.json';
    a.click();
    URL.revokeObjectURL(url);
    flashNotice('Eigen vragen geëxporteerd als JSON-bestand.');
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = importQuestionPack(text);
      if (!res.ok) {
        setFormError(res.error);
      } else {
        refreshData();
        setFormError('');
        flashNotice(`${res.count} vragen geïmporteerd!`);
      }
    } catch {
      setFormError('Kon het bestand niet lezen.');
    } finally {
      e.target.value = '';
    }
  };

  const countsByCategory = useMemo(() => {
    const map = {};
    for (const q of questions) {
      if (!q.disabled) {
        map[q.categoryId] = (map[q.categoryId] || 0) + 1;
      }
    }
    return map;
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    if (filterCat === 'all') return questions;
    if (filterCat === 'custom_only') return questions.filter((q) => q.isCustom);
    return questions.filter((q) => q.categoryId === filterCat);
  }, [questions, filterCat]);

  const customCount = useMemo(
    () => questions.filter((q) => q.isCustom).length,
    [questions]
  );
  const disabledBuiltinCount = useMemo(
    () => questions.filter((q) => !q.isCustom && q.disabled).length,
    [questions]
  );

  return (
    <div className="editor-shell">
      <header className="editor-header">
        <div className="editor-header-left">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
            ← {backLabel}
          </button>
          <div>
            <h1 className="editor-title">Eigen vragen & categorieën</h1>
            <p className="editor-subtitle">
              Voeg eigen familievragen en foto’s toe — ze worden direct op dit apparaat opgeslagen.
            </p>
          </div>
        </div>

        <div className="editor-header-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={handleExport}
            disabled={customCount === 0}
            title="Download je eigen vragen als JSON-back-up"
          >
            Exporteer (.json)
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => importInputRef.current?.click()}
          >
            Importeer (.json)
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            onChange={handleImportFile}
          />
        </div>
      </header>

      {notice && (
        <div className="editor-notice" role="status" aria-live="polite">
          ✓ {notice}
        </div>
      )}

      <main className="editor-grid">
        {/* LINKERKOLOM: FORMULIER VOOR NIEUWE / BEWERKENDE VRAAG */}
        <section className="editor-form-panel" aria-labelledby="editor-form-heading">
          <div className="editor-panel-top">
            <h2 id="editor-form-heading">
              {form.id ? 'Eigen vraag bewerken' : 'Nieuwe vraag toevoegen'}
            </h2>
            {form.id && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setForm(EMPTY_FORM())}
              >
                Annuleren
              </button>
            )}
          </div>

          <form className="editor-form" onSubmit={handleSubmit} noValidate>
            {/* Categorie kiezen of nieuwe aanmaken */}
            <div className="form-field">
              <div className="field-label-row">
                <label htmlFor="q-category">Categorie</label>
                <button
                  type="button"
                  className="text-action-btn"
                  onClick={() => setCreatingCat((v) => !v)}
                >
                  {creatingCat ? 'Sluiten' : '+ Nieuwe categorie'}
                </button>
              </div>

              <select
                id="q-category"
                name="categoryId"
                className="editor-select"
                value={form.categoryId}
                onChange={(e) => setForm((prev) => ({ ...prev, categoryId: e.target.value }))}
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.icon} {cat.name}
                  </option>
                ))}
              </select>

              {creatingCat && (
                <div className="new-cat-box">
                  <div className="new-cat-icons" role="group" aria-label="Kies een icoon">
                    {CATEGORY_ICONS.map((ic) => (
                      <button
                        key={ic}
                        type="button"
                        className={`cat-icon-btn ${newCatIcon === ic ? 'is-selected' : ''}`}
                        onClick={() => setNewCatIcon(ic)}
                        aria-pressed={newCatIcon === ic}
                      >
                        {ic}
                      </button>
                    ))}
                  </div>
                  <div className="new-cat-row">
                    <input
                      type="text"
                      placeholder="Naam, bijv. Familie Pons"
                      maxLength={28}
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-gold btn-sm"
                      onClick={handleAddCategory}
                    >
                      Voeg toe
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Vraagtype kiezen */}
            <fieldset className="editor-fieldset">
              <legend>Vraagtype</legend>
              <div className="type-toggle-grid">
                {[
                  { id: 'multiple_choice', label: 'Meerkeuze (4)' },
                  { id: 'true_false', label: 'Waar / Niet waar' },
                  { id: 'estimation', label: 'Schatting' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`type-pill-btn ${form.type === t.id ? 'is-active' : ''}`}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        type: t.id,
                        timeLimit:
                          t.id === 'true_false' ? 16 : t.id === 'estimation' ? 25 : 20,
                      }))
                    }
                    aria-pressed={form.type === t.id}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </fieldset>

            {/* Vraagtekst */}
            <div className="form-field">
              <label htmlFor="q-text">De vraag</label>
              <textarea
                id="q-text"
                name="question"
                rows={3}
                className="editor-textarea"
                placeholder="Bijv. In welk jaar gingen we voor het eerst samen op wintersport?"
                value={form.question}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, question: e.target.value }));
                  setFormError('');
                }}
                required
              />
            </div>

            {/* Antwoorden per vraagtype */}
            {form.type === 'multiple_choice' && (
              <fieldset className="editor-fieldset">
                <legend>4 antwoordopties (vink het juiste antwoord aan)</legend>
                <div className="mc-editor-list">
                  {['A', 'B', 'C', 'D'].map((letter, idx) => {
                    const isCorrect = form.correctOptionIndex === idx;
                    return (
                      <div key={letter} className="mc-editor-row">
                        <button
                          type="button"
                          className={`mc-correct-pick ${isCorrect ? 'is-correct' : ''}`}
                          onClick={() =>
                            setForm((prev) => ({ ...prev, correctOptionIndex: idx }))
                          }
                          aria-pressed={isCorrect}
                          title={`Markeer optie ${letter} als juist`}
                        >
                          {isCorrect ? '✓' : letter}
                        </button>
                        <input
                          type="text"
                          placeholder={`Optie ${letter}`}
                          value={form.options[idx]}
                          onChange={(e) => {
                            const nextOpts = [...form.options];
                            nextOpts[idx] = e.target.value;
                            setForm((prev) => ({ ...prev, options: nextOpts }));
                            setFormError('');
                          }}
                          required
                        />
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {form.type === 'true_false' && (
              <fieldset className="editor-fieldset">
                <legend>Juiste antwoord</legend>
                <div className="tf-editor-row">
                  <button
                    type="button"
                    className={`type-pill-btn ${form.correctBool === true ? 'is-active' : ''}`}
                    onClick={() => setForm((prev) => ({ ...prev, correctBool: true }))}
                    aria-pressed={form.correctBool === true}
                  >
                    ✓ Waar
                  </button>
                  <button
                    type="button"
                    className={`type-pill-btn ${form.correctBool === false ? 'is-active' : ''}`}
                    onClick={() => setForm((prev) => ({ ...prev, correctBool: false }))}
                    aria-pressed={form.correctBool === false}
                  >
                    ✗ Niet waar
                  </button>
                </div>
              </fieldset>
            )}

            {form.type === 'estimation' && (
              <div className="est-editor-grid">
                <div className="form-field">
                  <label htmlFor="q-number">Juiste getal</label>
                  <input
                    id="q-number"
                    type="text"
                    inputMode="decimal"
                    placeholder="Bijv. 1998"
                    value={form.correctNumber}
                    onChange={(e) => {
                      setForm((prev) => ({
                        ...prev,
                        correctNumber: e.target.value.replace(/[^0-9.,-]/g, ''),
                      }));
                      setFormError('');
                    }}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="q-unit">Eenheid (optioneel)</label>
                  <input
                    id="q-unit"
                    type="text"
                    placeholder="Bijv. jaar, meter, stuks"
                    value={form.unit}
                    onChange={(e) => setForm((prev) => ({ ...prev, unit: e.target.value }))}
                  />
                </div>
              </div>
            )}

            {/* Optionele foto (URL of uploaden vanaf apparaat) */}
            <div className="form-field">
              <div className="field-label-row">
                <label htmlFor="q-image">Afbeelding (optioneel)</label>
                <button
                  type="button"
                  className="text-action-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  📷 Upload foto
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="visually-hidden"
                  onChange={handleImageUpload}
                />
              </div>
              <input
                id="q-image"
                type="url"
                placeholder="Plak afbeelding-URL of upload hierboven een foto"
                value={form.image.startsWith('data:') ? '' : form.image}
                onChange={(e) => setForm((prev) => ({ ...prev, image: e.target.value }))}
              />
              {form.image && (
                <div className="editor-image-preview">
                  <img src={form.image} alt="Voorbeeld van afbeelding bij vraag" />
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    onClick={() => setForm((prev) => ({ ...prev, image: '', imageAlt: '' }))}
                  >
                    Verwijder foto
                  </button>
                </div>
              )}
            </div>

            {/* Tijdslimiet en kerstweetje */}
            <div className="est-editor-grid">
              <div className="form-field">
                <label htmlFor="q-time">Tijdslimiet (seconden)</label>
                <input
                  id="q-time"
                  type="number"
                  min={8}
                  max={60}
                  value={form.timeLimit}
                  onChange={(e) => setForm((prev) => ({ ...prev, timeLimit: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label htmlFor="q-explanation">Kerstweetje na afloop (optioneel)</label>
                <input
                  id="q-explanation"
                  type="text"
                  placeholder="Korte uitleg op het TV-scherm"
                  value={form.explanation}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, explanation: e.target.value }))
                  }
                />
              </div>
            </div>

            {formError && (
              <p className="form-error" role="alert">
                {formError}
              </p>
            )}

            <button type="submit" className="btn btn-gold btn-full btn-lg">
              {form.id ? 'Wijzigingen opslaan' : 'Vraag toevoegen aan quiz'}
            </button>
          </form>
        </section>

        {/* RECHTERKOLOM: OVERZICHT PER CATEGORIE */}
        <section className="editor-list-panel" aria-label="Overzicht van alle vragen">
          <div className="editor-list-top">
            <h2>
              Alle vragen{' '}
              <span className="player-count-badge">
                {questions.filter((q) => !q.disabled).length}
              </span>
            </h2>
            {disabledBuiltinCount > 0 && (
              <button
                type="button"
                className="text-action-btn"
                onClick={() => {
                  restoreAllBuiltins();
                  refreshData();
                  flashNotice('Alle standaardvragen zijn weer ingeschakeld.');
                }}
              >
                Herstel standaardvragen ({disabledBuiltinCount})
              </button>
            )}
          </div>

          {/* Categorie-filterpills */}
          <div className="cat-filter-bar" role="tablist" aria-label="Filter op categorie">
            <button
              type="button"
              className={`cat-chip ${filterCat === 'all' ? 'is-selected' : ''}`}
              onClick={() => setFilterCat('all')}
            >
              Alle ({questions.filter((q) => !q.disabled).length})
            </button>
            <button
              type="button"
              className={`cat-chip ${filterCat === 'custom_only' ? 'is-selected' : ''}`}
              onClick={() => setFilterCat('custom_only')}
            >
              ✏️ Eigen ({customCount})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`cat-chip ${filterCat === cat.id ? 'is-selected' : ''}`}
                onClick={() => setFilterCat(cat.id)}
              >
                <span aria-hidden="true">{cat.icon}</span> {cat.name} (
                {countsByCategory[cat.id] || 0})
              </button>
            ))}
          </div>

          {filteredQuestions.length === 0 ? (
            <div className="editor-empty">
              <p>Nog geen vragen in deze categorie.</p>
              <p className="editor-empty-sub">
                Voeg links je eerste eigen kerst- of familievraag toe!
              </p>
            </div>
          ) : (
            <ul className="editor-q-list">
              {filteredQuestions.map((q) => (
                <li
                  key={q.id}
                  className={`editor-q-card ${q.disabled ? 'is-disabled' : ''}`}
                >
                  <div className="editor-q-meta">
                    <span className="editor-cat-pill">
                      {q.categoryIcon} {q.category}
                    </span>
                    <span className="editor-type-pill">
                      {q.type === 'multiple_choice' && 'Meerkeuze'}
                      {q.type === 'true_false' && 'Waar / Niet waar'}
                      {q.type === 'estimation' && 'Schatting'}
                    </span>
                    {q.isCustom && <span className="editor-custom-pill">Eigen vraag</span>}
                    {q.image && <span className="editor-media-pill">🖼️ Foto</span>}
                  </div>

                  <p className="editor-q-title">{q.question}</p>

                  <p className="editor-q-answer">
                    <strong>Antwoord:</strong>{' '}
                    {q.type === 'multiple_choice' && q.options?.[q.correctAnswer]}
                    {q.type === 'true_false' && (q.correctAnswer ? 'Waar' : 'Niet waar')}
                    {q.type === 'estimation' &&
                      `${q.correctAnswer}${q.unit ? ` ${q.unit}` : ''}`}
                  </p>

                  <div className="editor-q-actions">
                    {q.isCustom ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => handleEdit(q)}
                        >
                          Bewerk
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => handleDelete(q.id)}
                        >
                          Verwijder
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => handleToggleBuiltin(q)}
                      >
                        {q.disabled ? 'Weer aanzetten' : 'Uitschakelen'}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
