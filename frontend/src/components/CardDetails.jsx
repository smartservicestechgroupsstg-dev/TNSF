import React, { useId, useMemo, useState } from 'react';

const limit = 140;
const letters = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

function preview(text) {
  if (text.length <= limit && !text.includes('\n')) return text;

  // Don't split a Tamil letter or emoji at the preview boundary.
  let end = 0;
  let lines = 1;
  for (const part of letters ? letters.segment(text) : text) {
    const value = letters ? part.segment : part;
    if (end + value.length > limit || (value.includes('\n') && ++lines > 4)) break;
    end += value.length;
  }
  if (end === text.length) return text;
  const word = text.lastIndexOf(' ', end);
  if (word > end - 24 && word > 0 && !/\s/.test(text[end])) end = word;
  return text.slice(0, end).trimEnd() + '…';
}

export default function CardDetails({ text, details, tamil = false }) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const full = [text, details].map(value => String(value ?? '').trim())
    .filter((value, index, all) => value && all.indexOf(value) === index).join('\n\n');
  const short = useMemo(() => preview(full), [full]);
  if (!full) return null;
  const long = short !== full;

  return (
    <div className="card-details">
      <p id={id}>{expanded ? full : short}</p>
      {long && (
        <button type="button" className="more-btn" aria-expanded={expanded}
          aria-controls={id} onClick={() => setExpanded(value => !value)}>
          {expanded ? (tamil ? 'சுருக்குக' : 'Less') : (tamil ? 'மேலும்' : 'More')}
        </button>
      )}
    </div>
  );
}
