import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { TablePagination } from '../ui/table-pagination';

interface Column<T> {
  key: keyof T | string;
  header: string;
  align?: 'left' | 'center' | 'right';
  sortable?: boolean;
  render?: (value: unknown, row: T, index: number) => React.ReactNode;
  highlight?: (value: unknown, row: T) => 'highest' | 'lowest' | null;
  className?: string;
}

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  keyField?: keyof T;
  pageSize?: number;
  className?: string;
  renderFooter?: () => React.ReactNode;
  message?: string;
}

export function DataTable<T>({ data, columns, keyField, pageSize: defaultPageSize = 10, className, renderFooter, message }: DataTableProps<T>) {
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(defaultPageSize);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Reset to first page when data changes (e.g. filters applied)
  useEffect(() => {
    setCurrentPage(1);
  }, [data.length]);

  const getValue = (row: T, key: string | keyof T): unknown => {
    const keys = String(key).split('.');
    let value: unknown = row;
    for (const k of keys) {
      value = (value as Record<string, unknown>)?.[k];
    }
    return value;
  };

  // Sorted data (stable sort)
  const sortedData = useMemo(() => {
    if (!sortKey) return data;
    return [...data].sort((a, b) => {
      const aVal = getValue(a, sortKey);
      const bVal = getValue(b, sortKey);
      if (aVal == null) return 1;
      if (bVal == null) return -1;
      // Numeric comparison if both are numbers
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
      }
      const cmp = String(aVal).localeCompare(String(bVal), undefined, { numeric: true });
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [data, sortKey, sortDirection]);

  const totalPages = Math.ceil(sortedData.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedData = sortedData.slice(startIndex, startIndex + itemsPerPage);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  return (
    <div className={cn("space-y-4", className)}>
      {/* Web View - Paginated */}
      <div className="table-glass overflow-x-auto print:hidden">
        <table className="w-full">
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={String(col.key)}
                  className={cn(
                    'px-4 py-3 text-sm font-semibold text-foreground',
                    col.align === 'right' && 'text-right',
                    col.align === 'center' && 'text-center',
                    col.align !== 'right' && col.align !== 'center' && 'text-left',
                    col.sortable && 'cursor-pointer select-none hover:text-primary transition-colors',
                    col.className
                  )}
                  onClick={col.sortable ? () => handleSort(String(col.key)) : undefined}
                >
                  <span className="inline-flex items-center gap-1">
                    {col.header}
                    {col.sortable && sortKey === String(col.key) && (
                      <span className="text-primary text-xs">
                        {sortDirection === 'asc' ? '▲' : '▼'}
                      </span>
                    )}
                    {col.sortable && sortKey !== String(col.key) && (
                      <span className="text-muted-foreground/40 text-xs">⇅</span>
                    )}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paginatedData.length > 0 ? (
              paginatedData.map((row, idx) => (
                <motion.tr
                  key={keyField ? String(row[keyField]) : idx}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.2, delay: idx * 0.02 }}
                  className="border-t border-border/50 hover:bg-accent/50 transition-colors"
                >
                  {columns.map((col) => {
                    const value = getValue(row, col.key);
                    const highlight = col.highlight?.(value, row);

                    return (
                      <td
                        key={String(col.key)}
                        className={cn(
                          'px-4 py-3 text-sm',
                          col.align === 'right' && 'text-right',
                          col.align === 'center' && 'text-center',
                          highlight === 'highest' && 'bg-success/10 text-success font-semibold',
                          highlight === 'lowest' && 'bg-destructive/10 text-destructive font-semibold',
                          col.className
                        )}
                      >
                        {col.render ? col.render(value, row, idx) : String(value ?? '')}
                      </td>
                    );
                  })}
                </motion.tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length} className="px-4 py-8 text-center">
                  <div className="flex flex-col items-center justify-center space-y-2">
                    <p className={cn("text-muted-foreground", message && "text-destructive font-medium")}>
                      {message || "No records found"}
                    </p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
          {renderFooter && (
            <tfoot className="border-t-2 border-border/60 bg-muted/20 font-bold">
              {renderFooter()}
            </tfoot>
          )}
        </table>
      </div>

      {/* Print View - All Data with Maximum Density */}
      <div className="hidden print:block print-max-density">
        <table className="w-full border-collapse border border-black">
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={String(col.key)}
                  className={cn(
                    'border border-black bg-gray-100 font-bold',
                    col.align === 'right' && 'text-right',
                    col.align === 'center' && 'text-center',
                    col.align !== 'right' && col.align !== 'center' && 'text-left',
                    col.className
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedData.length > 0 ? (
              sortedData.map((row, idx) => (
                <tr key={keyField ? String(row[keyField]) : idx}>
                  {columns.map((col) => {
                    const value = getValue(row, col.key);
                    return (
                      <td
                        key={String(col.key)}
                        className={cn(
                          'border border-black',
                          col.align === 'right' && 'text-right',
                          col.align === 'center' && 'text-center',
                          col.align !== 'right' && col.align !== 'center' && 'text-left',
                          col.className
                        )}
                      >
                        {col.render ? col.render(value, row, idx) : String(value ?? '')}
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length} className="border border-black text-center">
                  No records found
                </td>
              </tr>
            )}
          </tbody>
          {renderFooter && (
            <tfoot className="border-t-2 border-black font-bold bg-gray-100">
              {renderFooter()}
            </tfoot>
          )}
        </table>
      </div>

      {sortedData.length > 0 && (
        <div className="print:hidden">
          <TablePagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={sortedData.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(newSize) => {
              setItemsPerPage(newSize);
              setCurrentPage(1);
            }}
          />
        </div>
      )}
    </div>
  );
}
