import React, { useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Inbox } from 'lucide-react';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  width?: string;
}

interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  visibleColumnKeys?: string[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
}

export function DataTable<T>({
  data,
  columns,
  visibleColumnKeys,
  rowKey,
  onRowClick,
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'Adjust your search or filters, or create a new item.',
  emptyAction,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const activeColumns = visibleColumnKeys
    ? columns.filter((c) => visibleColumnKeys.includes(c.key))
    : columns;

  const sortedData = React.useMemo(() => {
    if (!sortKey) return data;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return data;
    return [...data].sort((a, b) => {
      const va = col.sortValue!(a);
      const vb = col.sortValue!(b);
      if (va < vb) return sortDir === 'asc' ? -1 : 1;
      if (va > vb) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [columns, data, sortDir, sortKey]);

  const handleSort = (col: DataTableColumn<T>) => {
    if (!col.sortable || !col.sortValue) return;
    if (sortKey === col.key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(col.key);
      setSortDir('asc');
    }
  };

  if (loading) {
    return (
      <div className="rounded-lg border border-[#232836] bg-[#13161F] overflow-hidden">
        <div className="divide-y divide-[#1E2330]">
          {[...Array(5)].map((_, idx) => (
            <div key={idx} className="h-12 px-4 flex items-center gap-4 animate-pulse">
              <div className="h-3.5 w-44 rounded bg-[#1F2534]" />
              <div className="h-3.5 w-64 rounded bg-[#1B202D]" />
              <div className="h-3.5 w-24 rounded bg-[#1B202D] ml-auto" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (sortedData.length === 0) {
    return (
      <div className="rounded-lg border border-[#232836] bg-[#13161F] py-14 px-6 text-center">
        <div className="mx-auto w-10 h-10 rounded-lg bg-[#1A1F2C] border border-[#272E40] flex items-center justify-center mb-3">
          <Inbox className="w-5 h-5 text-[#6D7891]" />
        </div>
        <h3 className="text-sm font-semibold text-[#E6E9F0]">{emptyTitle}</h3>
        <p className="text-xs text-[#8C96AA] mt-1 max-w-md mx-auto">{emptyDescription}</p>
        {emptyAction && <div className="mt-4">{emptyAction}</div>}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[#232836] bg-[#13161F] overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-[#232836] bg-[#10131B]">
            {activeColumns.map((col) => (
              <th
                key={col.key}
                style={col.width ? { width: col.width } : undefined}
                className={`px-4 py-2.5 text-xs font-medium text-[#8C96AA] whitespace-nowrap ${
                  col.align === 'right' ? 'text-right' : 'text-left'
                }`}
              >
                {col.sortable ? (
                  <button
                    type="button"
                    onClick={() => handleSort(col)}
                    className="inline-flex items-center gap-1 hover:text-[#E6E9F0] transition-colors"
                  >
                    <span>{col.header}</span>
                    {sortKey === col.key ? (
                      sortDir === 'asc' ? (
                        <ArrowUp className="w-3 h-3 text-[#00ADE4]" />
                      ) : (
                        <ArrowDown className="w-3 h-3 text-[#00ADE4]" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-[#4B5468]" />
                    )}
                  </button>
                ) : (
                  col.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#1D2230]">
          {sortedData.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`h-11 transition-colors ${
                onRowClick ? 'cursor-pointer hover:bg-[#191E2B]' : 'hover:bg-[#171B26]'
              }`}
            >
              {activeColumns.map((col) => (
                <td
                  key={col.key}
                  className={`px-4 py-2.5 text-xs text-[#D5DAE6] align-middle ${
                    col.align === 'right' ? 'text-right tabular-nums' : 'text-left'
                  }`}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
