import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface Column<T> {
  key: keyof T | string;
  header: string;
  align?: 'left' | 'center' | 'right';
  sortable?: boolean;
  render?: (value: unknown, row: T) => React.ReactNode;
  highlight?: (value: unknown, row: T) => 'highest' | 'lowest' | null;
}

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  keyField?: keyof T;
}

export function DataTable<T>({ data, columns, keyField }: DataTableProps<T>) {
  const getValue = (row: T, key: string | keyof T): unknown => {
    const keys = String(key).split('.');
    let value: unknown = row;
    for (const k of keys) {
      value = (value as Record<string, unknown>)?.[k];
    }
    return value;
  };

  return (
    <div className="table-glass overflow-x-auto">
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
                  col.align !== 'right' && col.align !== 'center' && 'text-left'
                )}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, idx) => (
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
                      highlight === 'lowest' && 'bg-destructive/10 text-destructive font-semibold'
                    )}
                  >
                    {col.render ? col.render(value, row) : String(value ?? '')}
                  </td>
                );
              })}
            </motion.tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
