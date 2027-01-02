import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './pagination.css';

/**
 * Client-side pagination helper.
 * `resetKey` should change whenever the filter/search context changes so the
 * list jumps back to page 1. Keep it stable across data refreshes when the
 * current page should be preserved.
 */
export function usePagination(items = [], pageSize = 9, resetKey = '') {
  const [state, setState] = useState({ page: 1, resetKey });
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  let page = state.resetKey === resetKey ? state.page : 1;
  page = Math.min(Math.max(1, page), totalPages);

  function setPage(next) {
    const requested = typeof next === 'function' ? next(page) : next;
    const clamped = Math.min(Math.max(1, requested), totalPages);
    setState({ page: clamped, resetKey });
  }

  const start = (page - 1) * pageSize;
  return {
    page,
    setPage,
    totalPages,
    totalItems,
    pageItems: items.slice(start, start + pageSize),
    startIndex: totalItems ? start + 1 : 0,
    endIndex: Math.min(start + pageSize, totalItems),
  };
}

function buildPageList(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const wanted = new Set([1, total, current - 1, current, current + 1]);
  if (current <= 4) [2, 3, 4, 5].forEach((p) => wanted.add(p));
  if (current >= total - 3) [total - 1, total - 2, total - 3, total - 4].forEach((p) => wanted.add(p));
  const sorted = [...wanted].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const result = [];
  let previous = 0;
  sorted.forEach((p) => {
    if (p - previous > 1) result.push(`gap-${previous}`);
    result.push(p);
    previous = p;
  });
  return result;
}

export default function Pagination({
  page,
  setPage,
  totalPages,
  totalItems,
  startIndex = 0,
  endIndex = 0,
  label = 'Pagination',
  t = value => value,
}) {
  const navRef = useRef(null);

  if (!totalPages || totalPages <= 1) return null;

  function goTo(next) {
    const clamped = Math.min(Math.max(1, next), totalPages);
    if (clamped === page) return;
    setPage(clamped);
    const container = navRef.current?.closest('.panel, .card, section');
    if (container) {
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      container.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
  }

  return (
    <nav ref={navRef} className="pagination" aria-label={label}>
      <span className="pagination-info">
        {t("Showing")} <strong>{startIndex}–{endIndex}</strong> {t("of")} <strong>{totalItems}</strong>
      </span>
      <div className="pagination-controls">
        <button
          type="button"
          className="pagination-btn"
          onClick={() => goTo(page - 1)}
          disabled={page <= 1}
          aria-label={t("Previous page")}
        >
          <ChevronLeft size={15} /> <span>{t("Prev")}</span>
        </button>
        {buildPageList(page, totalPages).map((item) => (
          typeof item === 'number' ? (
            <button
              key={item}
              type="button"
              className={item === page ? 'pagination-btn active' : 'pagination-btn'}
              onClick={() => goTo(item)}
              aria-current={item === page ? 'page' : undefined}
              aria-label={`${t('Page')} ${item}`}
            >
              {item}
            </button>
          ) : (
            <span key={item} className="pagination-ellipsis" aria-hidden="true">…</span>
          )
        ))}
        <button
          type="button"
          className="pagination-btn"
          onClick={() => goTo(page + 1)}
          disabled={page >= totalPages}
          aria-label={t("Next page")}
        >
          <span>{t("Next")}</span> <ChevronRight size={15} />
        </button>
      </div>
    </nav>
  );
}
