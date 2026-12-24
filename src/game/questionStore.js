import { BUILTIN_CATEGORIES, QUESTIONS as BUILTIN_QUESTIONS } from '../data/questions';

const CUSTOM_QUESTIONS_KEY = 'kerstquiz_custom_questions_v1';
const CUSTOM_CATEGORIES_KEY = 'kerstquiz_custom_categories_v1';
const DISABLED_BUILTINS_KEY = 'kerstquiz_disabled_builtins_v1';

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        'Opslagruimte in de browser is vol (mogelijk door te veel grote foto’s). Gebruik kleinere afbeeldingen of een foto-URL.',
    };
  }
}

export function slugifyCategory(name) {
  return (
    String(name || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `cat-${Date.now()}`
  );
}

export function loadCustomCategories() {
  const list = readJson(CUSTOM_CATEGORIES_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function getAllCategories() {
  const custom = loadCustomCategories();
  const seen = new Set(BUILTIN_CATEGORIES.map((c) => c.id));
  const merged = [...BUILTIN_CATEGORIES];
  for (const cat of custom) {
    if (cat?.id && cat?.name && !seen.has(cat.id)) {
      seen.add(cat.id);
      merged.push({
        id: cat.id,
        name: cat.name,
        icon: cat.icon || '✨',
        isCustom: true,
      });
    }
  }
  return merged;
}

export function saveCustomCategory({ name, icon = '✨' }) {
  const trimmed = String(name || '').trim().slice(0, 28);
  if (!trimmed) return { ok: false, error: 'Geef de categorie een naam.' };

  const all = getAllCategories();
  const existing = all.find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
  if (existing) {
    return { ok: true, category: existing };
  }

  const newCat = {
    id: `custom-${slugifyCategory(trimmed)}`,
    name: trimmed,
    icon: icon || '✨',
    isCustom: true,
  };

  const current = loadCustomCategories();
  const res = writeJson(CUSTOM_CATEGORIES_KEY, [...current, newCat]);
  if (!res.ok) return res;
  return { ok: true, category: newCat };
}

export function loadCustomQuestions() {
  const list = readJson(CUSTOM_QUESTIONS_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function loadDisabledBuiltinIds() {
  const list = readJson(DISABLED_BUILTINS_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function getAllQuestions({ includeDisabled = false } = {}) {
  const categories = getAllCategories();
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const disabledSet = new Set(loadDisabledBuiltinIds());

  const builtins = BUILTIN_QUESTIONS.map((q) => {
    const catObj = catMap.get(q.categoryId);
    return {
      ...q,
      category: catObj?.name || q.category,
      categoryIcon: catObj?.icon || '🎄',
      isCustom: false,
      disabled: disabledSet.has(q.id),
    };
  });

  const customs = loadCustomQuestions().map((q) => {
    const catObj = catMap.get(q.categoryId);
    return {
      ...q,
      category: catObj?.name || q.category || 'Eigen / Familie',
      categoryIcon: catObj?.icon || '🏡',
      isCustom: true,
      disabled: false,
    };
  });

  // Eigen vragen bovenaan of gecombineerd zodat de gebruiker ze direct ziet
  const combined = [...customs, ...builtins];
  return includeDisabled ? combined : combined.filter((q) => !q.disabled);
}

export function saveCustomQuestion(questionData) {
  const current = loadCustomQuestions();
  const id = questionData.id || `custom-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const normalized = {
    ...questionData,
    id,
    isCustom: true,
    updatedAt: Date.now(),
  };

  const existsIdx = current.findIndex((q) => q.id === id);
  const next =
    existsIdx !== -1
      ? current.map((q, idx) => (idx === existsIdx ? normalized : q))
      : [normalized, ...current];

  const res = writeJson(CUSTOM_QUESTIONS_KEY, next);
  if (!res.ok) return res;
  return { ok: true, question: normalized };
}

export function deleteCustomQuestion(questionId) {
  const current = loadCustomQuestions();
  const next = current.filter((q) => q.id !== questionId);
  return writeJson(CUSTOM_QUESTIONS_KEY, next);
}

export function setBuiltinQuestionDisabled(questionId, disabled) {
  const current = new Set(loadDisabledBuiltinIds());
  if (disabled) {
    current.add(questionId);
  } else {
    current.delete(questionId);
  }
  return writeJson(DISABLED_BUILTINS_KEY, [...current]);
}

export function restoreAllBuiltins() {
  return writeJson(DISABLED_BUILTINS_KEY, []);
}

export function exportQuestionPack() {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      categories: loadCustomCategories(),
      questions: loadCustomQuestions(),
    },
    null,
    2
  );
}

export function importQuestionPack(jsonString) {
  try {
    const parsed = JSON.parse(jsonString);
    const incomingQuestions = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.questions)
      ? parsed.questions
      : null;

    if (!incomingQuestions) {
      return { ok: false, error: 'Ongeldig JSON-bestand: geen vragenlijst gevonden.' };
    }

    const incomingCategories = Array.isArray(parsed?.categories) ? parsed.categories : [];
    for (const cat of incomingCategories) {
      if (cat?.name) {
        saveCustomCategory({ name: cat.name, icon: cat.icon || '✨' });
      }
    }

    const validTypes = new Set([
      'multiple_choice',
      'true_false',
      'estimation',
      'family_vote',
      'emoji_riddle',
      'ordering',
    ]);
    const existing = loadCustomQuestions();
    const existingIds = new Set(existing.map((q) => q.id));
    let addedCount = 0;

    const merged = [...existing];
    for (const q of incomingQuestions) {
      if (!q?.question || !validTypes.has(q.type)) continue;
      const newId =
        q.id && !existingIds.has(q.id)
          ? q.id
          : `custom-q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      existingIds.add(newId);
      merged.unshift({
        id: newId,
        type: q.type,
        categoryId: q.categoryId || 'familie',
        category: q.category || 'Eigen / Familie',
        question: String(q.question).trim(),
        options:
          q.type === 'multiple_choice' || q.type === 'emoji_riddle'
            ? (q.options || []).slice(0, 4)
            : undefined,
        emojis: q.type === 'emoji_riddle' ? (q.emojis || []).slice(0, 4) : undefined,
        items: q.type === 'ordering' ? (q.items || []).slice(0, 4) : undefined,
        orderHint: q.type === 'ordering' ? q.orderHint || '' : undefined,
        correctAnswer: q.correctAnswer,
        unit: q.type === 'estimation' ? q.unit || '' : undefined,
        tolerance: q.type === 'estimation' ? Number(q.tolerance) || undefined : undefined,
        timeLimit: Number(q.timeLimit) || 20,
        image: q.image || null,
        imageAlt: q.imageAlt || '',
        explanation: q.explanation || '',
        isCustom: true,
      });
      addedCount += 1;
    }

    if (addedCount === 0) {
      return { ok: false, error: 'Geen geldige vragen gevonden in dit bestand.' };
    }

    const res = writeJson(CUSTOM_QUESTIONS_KEY, merged);
    if (!res.ok) return res;
    return { ok: true, count: addedCount };
  } catch {
    return { ok: false, error: 'Kon het JSON-bestand niet lezen. Controleer de indeling.' };
  }
}

/**
 * Verkleint een geüploade foto netjes naar max 960px breed (JPEG)
 * zodat deze licht blijft en probleemloos in localStorage past.
 */
export function compressImageFileToDataUrl(file, maxWidth = 960, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Kon de afbeelding niet openen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Ongeldig afbeeldingsbestand.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          resolve(reader.result);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function shuffleQuestions(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
