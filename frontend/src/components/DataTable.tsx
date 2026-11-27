import { ReactNode } from 'react';
import { Column, RowAction } from '../config/portal';
import { ago, inr, lakh, shortDate } from '../lib/format';
import { Badge, Empty } from './ui';

function cell(col: Column, row: any): ReactNode {
  const v = row[col.key];
  if (v === null || v === undefined || v === '') return '—';
  switch (col.type) {
    case 'money': return Number(v) >= 100000 ? lakh(Number(v)) : inr(Number(v));
    case 'percent': return `${v}%`;
    case 'date': return shortDate(v);
    case 'ago': return ago(v);
    case 'stars': return `${v}★`;
    case 'badge': return <Badge value={v} />;
    case 'number': return Number(v).toLocaleString('en-IN');
    default: return String(v);
  }
}

interface Props {
  columns: Column[];
  rows: any[];
  action?: RowAction;
  busyId?: string | null;
  onAction?: (row: any) => void;
}

export function DataTable({ columns, rows, action, busyId, onAction }: Props) {
  if (!rows.length) return <Empty title="Nothing here yet" hint="New records will show up as soon as they are added." />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-ink-soft">
            {columns.map((c) => <th key={c.key} className="px-3 py-3">{c.label}</th>)}
            {action && <th className="px-3 py-3">Action</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.id ?? i} className="border-b border-slate-100 last:border-0">
              {columns.map((c) => <td key={c.key} className="px-3 py-3.5">{cell(c, row)}</td>)}
              {action && (
                <td className="px-3 py-2">
                  {(!action.when || action.when(row)) && (
                    <button className="btn-primary !px-3 !py-1.5 !text-xs" disabled={busyId === row.id} onClick={() => onAction?.(row)}>
                      {action.label}
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
