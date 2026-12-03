import type { Ticket } from '../api/types.js';
import type { Point } from './charts.js';

const day = (iso: string) => iso.slice(0, 10);

/** Remaining story points per day for one sprint's tickets, with the ideal line. */
export function burndown(tickets: readonly Ticket[]): Point[] {
  const total = tickets.reduce((sum, t) => sum + t.storyPoints, 0);
  const doneOn = new Map<string, number>();
  const days = new Set<string>();
  for (const t of tickets) {
    for (const h of t.history) days.add(day(h.at));
    const done = t.history.findLast((h) => h.event === 'done');
    if (done) doneOn.set(t.id, Date.parse(done.at));
  }
  const sorted = [...days].toSorted((a, b) => a.localeCompare(b));
  return sorted.map((d, i) => {
    const end = Date.parse(`${d}T23:59:59.999Z`);
    const burned = tickets
      .filter((t) => (doneOn.get(t.id) ?? Infinity) <= end)
      .reduce((sum, t) => sum + t.storyPoints, 0);
    const ideal = sorted.length > 1 ? total - (total * i) / (sorted.length - 1) : total;
    return { label: d.slice(5), value: total - burned, reference: ideal };
  });
}

/** Completed points per sprint (planned points in the tooltip and table note). */
export function velocity(tickets: readonly Ticket[]): Point[] {
  const sprints = [
    ...new Set(tickets.map((t) => t.sprint).filter((s): s is number => s !== null)),
  ].toSorted((a, b) => a - b);
  return sprints.map((sprint) => {
    const inSprint = tickets.filter((t) => t.sprint === sprint);
    const planned = inSprint.reduce((sum, t) => sum + t.storyPoints, 0);
    const done = inSprint
      // Counts once it reached done, even if a later CR marked it stale.
      .filter((t) => t.status === 'done' || t.history.some((h) => h.event === 'done'))
      .reduce((sum, t) => sum + t.storyPoints, 0);
    return { label: `Sprint ${String(sprint)}`, value: done, note: `${String(planned)} planned` };
  });
}
