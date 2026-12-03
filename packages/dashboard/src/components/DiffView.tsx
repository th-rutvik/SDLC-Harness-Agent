import { diffLines } from 'diff';

export interface DiffRow {
  left: string | null;
  right: string | null;
  kind: 'same' | 'removed' | 'added' | 'changed';
}

function rowKind(left: string | null, right: string | null): DiffRow['kind'] {
  if (left !== null && right !== null) return 'changed';
  return left === null ? 'added' : 'removed';
}

/** Pairs removed and added lines so a change shows side by side. */
export function sideBySide(before: string, after: string): DiffRow[] {
  const rows: DiffRow[] = [];
  let removed: string[] = [];
  const flush = (added: string[]) => {
    const n = Math.max(removed.length, added.length);
    for (let i = 0; i < n; i++) {
      const left = removed[i] ?? null;
      const right = added[i] ?? null;
      rows.push({
        left,
        right,
        kind: rowKind(left, right),
      });
    }
    removed = [];
  };
  for (const part of diffLines(before, after)) {
    const lines = part.value.replace(/\n$/, '').split('\n');
    if (part.removed) removed = lines;
    else if (part.added) flush(lines);
    else {
      flush([]);
      for (const line of lines) rows.push({ left: line, right: line, kind: 'same' });
    }
  }
  flush([]);
  return rows;
}

const LEFT: Record<DiffRow['kind'], string> = {
  same: '',
  removed: 'bg-red-50',
  changed: 'bg-red-50',
  added: 'bg-slate-50',
};
const RIGHT: Record<DiffRow['kind'], string> = {
  same: '',
  removed: 'bg-slate-50',
  changed: 'bg-green-50',
  added: 'bg-green-50',
};
const MARK: Record<DiffRow['kind'], [string, string]> = {
  same: [' ', ' '],
  removed: ['−', ' '],
  changed: ['−', '+'],
  added: [' ', '+'],
};

export function DiffView({
  before,
  after,
  leftLabel,
  rightLabel,
}: Readonly<{
  before: string;
  after: string;
  leftLabel: string;
  rightLabel: string;
}>) {
  const rows = sideBySide(before, after);
  const changes = rows.filter((r) => r.kind !== 'same').length;
  return (
    <div>
      <p className="mb-2 text-sm text-slate-600">
        {changes === 0 ? 'No differences.' : `${String(changes)} changed line(s).`} Removed lines
        are marked −, added lines +.
      </p>
      <div className="overflow-x-auto rounded border border-slate-200">
        <table className="w-full table-fixed border-collapse font-mono text-xs">
          <thead>
            <tr className="bg-slate-100 text-left">
              <th className="w-1/2 px-2 py-1 font-medium">{leftLabel}</th>
              <th className="w-1/2 px-2 py-1 font-medium">{rightLabel}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} data-kind={row.kind}>
                <td className={`whitespace-pre-wrap break-words px-2 align-top ${LEFT[row.kind]}`}>
                  {row.left === null ? '' : `${MARK[row.kind][0]} ${row.left}`}
                </td>
                <td
                  className={`whitespace-pre-wrap break-words border-l border-slate-200 px-2 align-top ${RIGHT[row.kind]}`}
                >
                  {row.right === null ? '' : `${MARK[row.kind][1]} ${row.right}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
