// Previous / Next controls under an admin list. Hidden when everything fits on one page.
import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function ListPager({ page, totalPages, totalItems, itemLabel = 'items', onChange, disabled = false }) {
  if (!totalPages || totalPages <= 1) return null;
  return (
    <nav className="list-pager" aria-label="Pages">
      <button type="button" onClick={() => onChange(page - 1)} disabled={disabled || page <= 1}>
        <ChevronLeft size={16} aria-hidden="true" />Previous
      </button>
      <span>Page {page} of {totalPages}{Number.isFinite(totalItems) ? ` · ${totalItems} ${itemLabel}` : ''}</span>
      <button type="button" onClick={() => onChange(page + 1)} disabled={disabled || page >= totalPages}>
        Next<ChevronRight size={16} aria-hidden="true" />
      </button>
    </nav>
  );
}
