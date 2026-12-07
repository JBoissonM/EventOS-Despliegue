import { useEffect, useState } from "react";

export interface UsePaginationResult<T> {
  currentPage: number;
  setCurrentPage: (page: number) => void;
  pageSize: number;
  totalItems: number;
  paginatedItems: T[];
}

/**
 * Slices a list for client-side pagination, clamps the current page when items
 * shrink, and resets back to page 1 whenever `resetKey` changes.
 */
export function usePagination<T>(
  items: readonly T[],
  pageSize = 10,
  resetKey?: string | number,
): UsePaginationResult<T> {
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [resetKey]);

  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedItems = items.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  return {
    currentPage: safePage,
    setCurrentPage,
    pageSize,
    totalItems: items.length,
    paginatedItems,
  };
}
