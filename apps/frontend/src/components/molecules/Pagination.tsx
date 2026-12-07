import { ChevronLeft, ChevronRight } from "lucide-react";

export interface PaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
}

function getVisiblePages(currentPage: number, totalPages: number): (number | "...")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages: (number | "...")[] = [1];

  if (currentPage > 3) {
    pages.push("...");
  }

  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  for (let page = start; page <= end; page += 1) {
    pages.push(page);
  }

  if (currentPage < totalPages - 2) {
    pages.push("...");
  }

  pages.push(totalPages);
  return pages;
}

export function Pagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  itemLabel = "registros",
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems === 0 || totalPages <= 1) {
    return null;
  }

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalItems);
  const visiblePages = getVisiblePages(safePage, totalPages);

  return (
    <nav
      aria-label="Paginación"
      className="mt-6 flex flex-col items-center justify-between gap-4 border-t border-eventos-divider pt-4 sm:flex-row"
    >
      <p className="text-sm text-eventos-muted-text">
        Mostrando <strong className="text-eventos-ink">{startItem}</strong>–
        <strong className="text-eventos-ink">{endItem}</strong> de{" "}
        <strong className="text-eventos-ink">{totalItems}</strong> {itemLabel}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          aria-label="Página anterior"
          className="inline-flex min-h-11 items-center gap-1 rounded-md border border-eventos-panel-border bg-white px-3 text-sm font-semibold text-eventos-ink transition-colors hover:bg-eventos-panel-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10 cursor-pointer"
        >
          <ChevronLeft size={18} aria-hidden="true" />
          <span>Anterior</span>
        </button>

        {visiblePages.map((page, index) =>
          page === "..." ? (
            <span
              key={`ellipsis-${index}`}
              aria-hidden="true"
              className="px-2 text-sm text-eventos-muted-text"
            >
              ...
            </span>
          ) : (
            <button
              key={page}
              type="button"
              onClick={() => onPageChange(page)}
              aria-label={`Página ${page}`}
              aria-current={page === safePage ? "page" : undefined}
              className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md border px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary sm:min-h-10 sm:min-w-10 ${
                page === safePage
                  ? "border-eventos-primary bg-eventos-primary text-eventos-on-primary"
                  : "border-eventos-panel-border bg-white text-eventos-ink hover:bg-eventos-panel-surface"
              }`}
            >
              {page}
            </button>
          ),
        )}

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label="Página siguiente"
          className="inline-flex min-h-11 items-center gap-1 rounded-md border border-eventos-panel-border bg-white px-3 text-sm font-semibold text-eventos-ink transition-colors hover:bg-eventos-panel-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10 cursor-pointer"
        >
          <span>Siguiente</span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

export default Pagination;
