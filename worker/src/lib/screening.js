// Five-word windows keep the comparison local and give editors verifiable evidence.
const WINDOW = 5;
function tokenize(text) {
  const result = [];
  for (const match of text.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu)) {
    result.push({ key: match[0].normalize('NFKC').toLowerCase(), start: match.index, end: match.index + match[0].length });
  }
  return result;
}

function windows(tokens) {
  const keys = [];
  for (let i = 0; i <= tokens.length - WINDOW; i++) {
    keys.push(tokens.slice(i, i + WINDOW).map(t => t.key).join(' '));
  }
  return keys;
}

export function createScreening(text) {
  const tokens = tokenize(text);
  const keys = windows(tokens);
  const covered = new Uint8Array(tokens.length);
  const matches = [];
  let sourceCount = 0;
  const eligible = tokens.length >= 40;

  function compare(article) {
    if (!eligible) return;
    sourceCount++;
    const sourceText = article.fullText?.trim() || article.abstract || '';
    const sourceTokens = tokenize(sourceText);
    const sourceKeys = windows(sourceTokens);
    const locations = new Map();
    sourceKeys.forEach((key, i) => { if (!locations.has(key)) locations.set(key, i); });
    const evidence = [];
    let matchedWords = 0;
    let lastEnd = 0;
    let lastExcerptEnd = 0;
    for (let i = 0; i < keys.length; i++) {
      const location = locations.get(keys[i]);
      if (location === undefined) continue;
      const end = i + WINDOW;
      matchedWords += end - Math.max(lastEnd, i);
      lastEnd = end;
      covered.fill(1, i, end);
      if (evidence.length >= 3 || i < lastExcerptEnd) continue;
      let length = WINDOW;
      while (length < 24 && i + length < tokens.length &&
        tokens[i + length].key === sourceTokens[location + length]?.key) length++;
      evidence.push({
        manuscript: text.slice(tokens[i].start, tokens[i + length - 1].end).slice(0, 800),
        source: sourceText.slice(sourceTokens[location].start, sourceTokens[location + length - 1].end).slice(0, 800),
        word: i + 1,
      });
      lastExcerptEnd = i + length;
    }
    if (!matchedWords) return;
    matches.push({ articleId: String(article._id), title: article.title, slug: article.slug,
      sourceField: article.fullText?.trim() ? 'Full text' : 'Abstract', matchedWords,
      similarityPercent: Math.round(1000 * matchedWords / tokens.length) / 10, evidence });
    matches.sort((a, b) => b.matchedWords - a.matchedWords || a.articleId.localeCompare(b.articleId));
    if (matches.length > 10) matches.pop();
  }

  function report() {
    const matchedWords = covered.reduce((a, b) => a + b, 0);
    return { eligible, wordCount: tokens.length, checkedAt: new Date().toISOString(), sourceCount, matchedWords,
      coveragePercent: tokens.length ? Math.round(1000 * matchedWords / tokens.length) / 10 : 0,
      internalMatches: matches,
      message: eligible ? '' : 'Enter at least 40 words for a manuscript comparison.',
      scope: 'Compared with up to 5,000 published articles from this journal archive.',
      interpretation: 'Coverage counts manuscript words in matching five-word sequences once. Quotations and common phrases can match. An editor should review the evidence.' };
  }
  return { eligible, compare, report };
}

export function screenText(text, corpus) {
  const screening = createScreening(text);
  for (const article of corpus) screening.compare(article);
  return screening.report();
}
