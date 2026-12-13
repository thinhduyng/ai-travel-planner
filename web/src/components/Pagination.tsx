import { useI18n } from '../i18n';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

function getPageItems(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 3) {
    return [1, 2, 3, 'ellipsis', total];
  }
  if (current >= total - 2) {
    return [1, 'ellipsis', total - 2, total - 1, total];
  }
  return [1, 'ellipsis', current - 1, current, current + 1, 'ellipsis', total];
}

export function Pagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
}: PaginationProps) {
  const { t } = useI18n();
  if (totalItems === 0) return null;

  const start = (currentPage - 1) * pageSize + 1;
  const end = Math.min(totalItems, currentPage * pageSize);
  const pages = getPageItems(currentPage, totalPages);

  return (
    <nav
      aria-label={t.paginationAria}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 10,
        marginTop: 24,
      }}
    >
      {totalPages > 1 && (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            type="button"
            aria-label={t.prevPage}
            disabled={currentPage <= 1}
            aria-disabled={currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
            className={`pager-btn ${currentPage <= 1 ? 'pager-btn--disabled' : ''}`}
            style={{ fontSize: 18 }}
          >
            ‹
          </button>

          {pages.map((item, idx) =>
            item === 'ellipsis' ? (
              <span
                key={`el-${idx}`}
                aria-hidden="true"
                style={{ width: 28, textAlign: 'center', color: 'var(--text-muted)' }}
              >
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                aria-current={item === currentPage ? 'page' : undefined}
                onClick={() => onPageChange(item)}
                className={`pager-btn tabular ${item === currentPage ? 'pager-btn--active' : ''}`}
              >
                {item}
              </button>
            ),
          )}

          <button
            type="button"
            aria-label={t.nextPage}
            disabled={currentPage >= totalPages}
            aria-disabled={currentPage >= totalPages}
            onClick={() => onPageChange(currentPage + 1)}
            className={`pager-btn ${currentPage >= totalPages ? 'pager-btn--disabled' : ''}`}
            style={{ fontSize: 18 }}
          >
            ›
          </button>
        </div>
      )}
      <p className="tabular" style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
        {t.showingRangeOf(start, end, totalItems)}
      </p>
    </nav>
  );
}
