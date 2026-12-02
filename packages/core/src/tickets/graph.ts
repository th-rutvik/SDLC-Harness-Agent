import type { Ticket } from '../schemas/ticket.js';

export class DependencyCycleError extends Error {
  readonly cycle: readonly string[];

  constructor(cycle: readonly string[]) {
    super(`Dependency cycle: ${cycle.join(' → ')}`);
    this.cycle = cycle;
  }
}

type Graph = ReadonlyMap<string, readonly string[]>;

const PRIORITY_RANK: Readonly<Record<Ticket['priority'], number>> = { P0: 0, P1: 1, P2: 2 };

/** Dependencies that point at tickets which don't exist. */
export function missingDependencies(
  tickets: readonly Ticket[],
): { ticket: string; missing: string }[] {
  const ids = new Set(tickets.map((t) => t.id));
  return tickets.flatMap((t) =>
    t.dependsOn.filter((d) => !ids.has(d)).map((missing) => ({ ticket: t.id, missing })),
  );
}

/** Returns one cycle (as a closed path) if the graph has any, otherwise null. */
export function findCycle(tickets: readonly Ticket[]): string[] | null {
  const graph: Graph = new Map(tickets.map((t) => [t.id, t.dependsOn]));
  const state = new Map<string, 'visiting' | 'done'>();
  const stack: string[] = [];

  const visit = (id: string): string[] | null => {
    if (state.get(id) === 'done' || !graph.has(id)) return null;
    if (state.get(id) === 'visiting') return [...stack.slice(stack.indexOf(id)), id];
    state.set(id, 'visiting');
    stack.push(id);
    for (const dep of graph.get(id) ?? []) {
      const cycle = visit(dep);
      if (cycle) return cycle;
    }
    stack.pop();
    state.set(id, 'done');
    return null;
  };

  for (const id of graph.keys()) {
    const cycle = visit(id);
    if (cycle) return cycle;
  }
  return null;
}

/**
 * Orders tickets so every ticket comes after its dependencies (Kahn's algorithm).
 * Among tickets that are ready at the same time: higher priority first, then those
 * that unblock the most others, then by id (stable). Throws on cycles.
 */
export function planOrder(tickets: readonly Ticket[]): string[] {
  const cycle = findCycle(tickets);
  if (cycle) throw new DependencyCycleError(cycle);

  const byId = new Map(tickets.map((t) => [t.id, t]));
  const remaining = new Map(
    tickets.map((t) => [t.id, t.dependsOn.filter((d) => byId.has(d)).length]),
  );
  const dependents = dependentsOf(tickets);

  const order: string[] = [];
  let ready = tickets.filter((t) => remaining.get(t.id) === 0);
  while (ready.length > 0) {
    ready.sort((a, b) => compareReady(a, b, dependents));
    const [next, ...rest] = ready;
    if (!next) break;
    order.push(next.id);
    ready = [...rest, ...release(next.id, dependents, remaining, byId)];
  }
  return order;
}

function dependentsOf(tickets: readonly Ticket[]): Map<string, string[]> {
  const dependents = new Map<string, string[]>();
  for (const t of tickets) {
    for (const d of t.dependsOn) dependents.set(d, [...(dependents.get(d) ?? []), t.id]);
  }
  return dependents;
}

/** Decrements the open-dependency count of each child; returns children that became ready. */
function release(
  id: string,
  dependents: ReadonlyMap<string, readonly string[]>,
  remaining: Map<string, number>,
  byId: ReadonlyMap<string, Ticket>,
): Ticket[] {
  const nowReady: Ticket[] = [];
  for (const child of dependents.get(id) ?? []) {
    const left = (remaining.get(child) ?? 0) - 1;
    remaining.set(child, left);
    const ticket = byId.get(child);
    if (left === 0 && ticket) nowReady.push(ticket);
  }
  return nowReady;
}

function compareReady(
  a: Ticket,
  b: Ticket,
  dependents: ReadonlyMap<string, readonly string[]>,
): number {
  const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (byPriority !== 0) return byPriority;
  const byUnblocks = (dependents.get(b.id)?.length ?? 0) - (dependents.get(a.id)?.length ?? 0);
  return byUnblocks !== 0 ? byUnblocks : a.id.localeCompare(b.id);
}
