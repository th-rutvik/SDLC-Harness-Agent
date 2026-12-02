/** Escapes a value for a Markdown table cell. */
export function escapeCell(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>').trim();
}

/** Renders rows as a GitHub-flavoured Markdown table; the first row is the header. */
export function markdownTable(rows: readonly (readonly string[])[]): string {
  const width = Math.max(0, ...rows.map((r) => r.length));
  if (rows.length === 0 || width === 0) return '';
  const pad = (row: readonly string[]) =>
    Array.from({ length: width }, (_, i) => escapeCell(row[i] ?? ''));
  const [header = [], ...body] = rows;
  const lines = [
    `| ${pad(header).join(' | ')} |`,
    `| ${Array.from({ length: width }, () => '---').join(' | ')} |`,
    ...body.map((row) => `| ${pad(row).join(' | ')} |`),
  ];
  return lines.join('\n');
}

/** Collapses 3+ blank lines and trims trailing spaces, so output is stable to compare. */
export function tidy(markdown: string): string {
  return `${markdown
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()}\n`;
}
