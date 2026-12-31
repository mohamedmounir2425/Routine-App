/**
 * Arabic + English normalization and fuzzy scoring for Global Command Palette.
 * Pure module — zero external app/db/feature imports.
 */
export function normalizeSearchText(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/[\u064B-\u065F]|\u0670|\u0640/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function stripArabicArticle(word: string): string {
  return word.length > 3 && word.startsWith('ال') ? word.slice(2) : word;
}

/**
 * Returns a positive score when query matches haystack, or 0 when no match.
 */
export function scoreBilingualMatch(query: string, candidates: string[]): number {
  const qRaw = normalizeSearchText(query);
  if (!qRaw) return 1;
  const qTokens = qRaw.split(' ').filter(Boolean);
  if (qTokens.length === 0) return 1;

  let best = 0;

  for (const rawCandidate of candidates) {
    const c = normalizeSearchText(rawCandidate);
    if (!c) continue;
    const cNoAl = c.split(' ').map(stripArabicArticle).join(' ');

    if (c === qRaw || cNoAl === stripArabicArticle(qRaw)) {
      best = Math.max(best, 100);
      continue;
    }
    if (c.startsWith(qRaw) || cNoAl.startsWith(stripArabicArticle(qRaw))) {
      best = Math.max(best, 80);
      continue;
    }
    if (c.includes(qRaw) || cNoAl.includes(stripArabicArticle(qRaw))) {
      best = Math.max(best, 60);
      continue;
    }

    // All-token match (supports partial prefix per word)
    const allTokensMatch = qTokens.every((tok) => {
      const bare = stripArabicArticle(tok);
      return c.includes(tok) || cNoAl.includes(bare);
    });
    if (allTokensMatch) {
      best = Math.max(best, 45);
      continue;
    }

    // Lightweight subsequence fuzzy match
    let qi = 0;
    for (let ci = 0; ci < c.length && qi < qRaw.length; ci++) {
      if (c[ci] === qRaw[qi]) qi++;
    }
    if (qi === qRaw.length && qRaw.length >= 2) {
      best = Math.max(best, 20);
    }
  }

  return best;
}
