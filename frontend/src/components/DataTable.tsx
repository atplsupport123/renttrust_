import { ReactNode } from 'react';
import { Column, RowAction } from '../config/portal';
import { ago, inr, lakh, shortDate } from '../lib/format';
import { fileLink } from '../lib/api';
import { Badge, Empty } from './ui';

/** Open a stored file in a new tab. The tab is opened first so pop-up blockers allow it. */
function openFile(url: string) {
  const tab = window.open('', '_blank');
  if (url.startsWith('data:')) {
    // Older records keep the image inline. Only show real base64 images, built as a DOM node, never as HTML text.
    if (tab && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) {
      const img = tab.document.createElement('img');
      img.src = url; img.style.maxWidth = '100%';
      tab.document.body.appendChild(img);
    } else tab?.close();
    return;
  }
  fileLink(url).then((link) => { if (tab) tab.location.href = link; else window.open(link, '_blank'); }).catch(() => tab?.close());
}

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
    case 'file': return String(v).startsWith('/api/uploads/') || String(v).startsWith('data:')
      ? <button type="button" className="btn-soft !px-3 !py-1.5 !text-xs" onClick={() => openFile(String(v))}>View</button>
      : String(v);
    case 'image': return Array.isArray(v) && v[0]
      ? <img src={v[0]} alt={`${row.property ?? 'Property'} photo`} className="h-14 w-20 rounded-lg object-cover" />
      : <span className="grid h-14 w-20 place-items-center rounded-lg bg-brand-100 text-2xl" aria-label="No property photo">{row.type === 'Apartment' ? '🏢' : row.type === 'Hostel' ? '🏨' : '🏠'}</span>;
    default: return String(v);
  }
}

interface Props {
  columns: Column[];
  rows: any[];
  action?: RowAction;
  secondaryAction?: RowAction;
  busyId?: string | null;
  onAction?: (row: any, action: RowAction) => void;
  onDetails?: (row: any) => void;
  onEdit?: (row: any) => void;
  editWhen?: (row: any) => boolean;
  editLabel?: string;
  onDelete?: (row: any) => void;
  onLockToggle?: (row: any) => void;
  onDownload?: (row: any) => void;
  lockedActions?: boolean;
  unlockedIds?: Set<string>;
  onUnlock?: (row: any) => void;
  detailsLabel?: string;
}

export function DataTable({ columns, rows, action, secondaryAction, busyId, onAction, onDetails, onEdit, editWhen, editLabel, onDelete, onLockToggle, onDownload, lockedActions, unlockedIds, onUnlock, detailsLabel }: Props) {
  if (!rows.length) return <Empty title="Nothing here yet" hint="New records will show up as soon as they are added." />;
  const actions = [action, secondaryAction].filter((item): item is RowAction => Boolean(item));
  const separateRecordActions = Boolean(onDetails && onEdit && onDelete);
  const separateReviewActions = Boolean(action && secondaryAction);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-ink-soft">
            {columns.map((c) => <th key={c.key} className="px-3 py-3">{c.label}</th>)}
            {editLabel && onEdit && <th className="px-3 py-3">{editLabel}</th>}
            {separateRecordActions && <><th className="px-3 py-3">View</th><th className="px-3 py-3">Edit</th><th className="px-3 py-3">Delete</th></>}
            {onLockToggle && <th className="px-3 py-3">Coupon access</th>}
            {separateReviewActions ? <><th className="px-3 py-3">Approve</th><th className="px-3 py-3">Cancel</th></>
              : !separateRecordActions && (actions.length > 0 || onDetails || onDelete) && <th className="px-3 py-3">Action</th>}
            {onDownload && <th className="px-3 py-3">Download</th>}
            {lockedActions && <th className="px-3 py-3">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.id ?? i} className="border-b border-slate-100 last:border-0">
              {columns.map((c) => <td key={c.key} className="px-3 py-3.5">{cell(c, row)}</td>)}
              {editLabel && onEdit && <td className="px-3 py-2">{(!editWhen || editWhen(row)) && <button className="btn-primary !px-3 !py-1.5 !text-xs" disabled={busyId===row.id} onClick={() => onEdit(row)}>{editLabel}</button>}</td>}
              {separateRecordActions && <>
                <td className="px-3 py-2"><button className="btn-primary !px-3 !py-1.5 !text-xs" onClick={() => onDetails?.(row)}>View</button></td>
                <td className="px-3 py-2"><button className="btn-soft !px-3 !py-1.5 !text-xs" onClick={() => onEdit?.(row)}>Edit</button></td>
                <td className="px-3 py-2"><button className="rounded-xl bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100" disabled={busyId === row.id} onClick={() => onDelete?.(row)}>Delete</button></td>
              </>}
              {onLockToggle && <td className="px-3 py-2"><button type="button" className={`${row.active ? 'btn-soft' : 'btn-primary'} !px-3 !py-1.5 !text-xs`} disabled={busyId === row.id} onClick={() => onLockToggle(row)}>{busyId === row.id ? 'Saving…' : row.active ? 'Lock' : 'Unlock'}</button></td>}
              {separateReviewActions ? <>
                {[action, secondaryAction].map((item) => <td key={item!.label} className="px-3 py-2">{(!item!.when || item!.when(row)) && <button className={`${item!.label === 'Cancel' ? 'btn-soft' : 'btn-primary'} !px-3 !py-1.5 !text-xs`} disabled={busyId === row.id} onClick={() => onAction?.(row, item!)}>{item!.label}</button>}</td>)}
              </> : !separateRecordActions && (actions.length > 0 || onDetails || onDelete) && (
                <td className="px-3 py-2">
                  {onDetails && <button className={`${detailsLabel === 'View' ? 'btn-primary' : 'btn-soft'} !px-3 !py-1.5 !text-xs`} onClick={() => onDetails(row)}>{detailsLabel ?? 'View all details'}</button>}
                  {onEdit && !editLabel && (!editWhen || editWhen(row)) && <button className="btn-soft ml-1 !px-3 !py-1.5 !text-xs" onClick={() => onEdit(row)}>{'Edit'}</button>}
                  {onDelete && <button className="ml-1 rounded-xl bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100" disabled={busyId === row.id} onClick={() => onDelete(row)}>Remove</button>}
                  {actions.map((item) => (!item.when || item.when(row)) && <button key={item.label} className={`${item.label === 'Cancel' ? 'btn-soft' : 'btn-primary'} ml-1 !px-3 !py-1.5 !text-xs`} disabled={busyId === row.id} onClick={() => onAction?.(row, item)}>
                    {item.label}
                  </button>)}
                </td>
              )}
              {onDownload && <td className="px-3 py-2"><button className="btn-primary !px-3 !py-1.5 !text-xs" onClick={() => onDownload(row)}>↓ Download</button></td>}
              {lockedActions && <td className="px-3 py-2">{unlockedIds?.has(String(row.id)) ? <button type="button" className="btn-primary !px-3 !py-1.5 !text-xs" onClick={() => onEdit?.(row)}>✎ Edit</button> : <button type="button" className="btn-soft !px-3 !py-1.5 !text-xs" disabled={busyId === row.id} onClick={() => onUnlock?.(row)}>🔓 Unlock</button>}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
