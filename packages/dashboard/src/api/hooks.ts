import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getJson, getText, sendJson } from './client.js';
import type {
  Artifact,
  ArtifactSummary,
  Baseline,
  Change,
  ChangeMeta,
  ForgeEvent,
  GateId,
  Mode,
  PendingGate,
  RunStatus,
  Settings,
  Sprint,
  Ticket,
  TraceReport,
  UsageReport,
} from './types.js';

/** Every query key starts with 'forge', so one invalidation refreshes the whole dashboard. */
const key = (...parts: (string | number)[]) => ['forge', ...parts];

export const useStatus = () =>
  useQuery({ queryKey: key('status'), queryFn: () => getJson<RunStatus>('/status') });
export const useApprovals = () =>
  useQuery({ queryKey: key('approvals'), queryFn: () => getJson<PendingGate[]>('/approvals') });
export const useArtifacts = () =>
  useQuery({ queryKey: key('artifacts'), queryFn: () => getJson<ArtifactSummary[]>('/artifacts') });
export const useArtifact = (path: string) =>
  useQuery({
    queryKey: key('artifact', path),
    queryFn: () => getJson<Artifact>('/artifact', { path }),
    enabled: path !== '',
  });
export const useArtifactVersion = (path: string, version: string) =>
  useQuery({
    queryKey: key('artifact', path, version),
    queryFn: () => getJson<{ text: string }>('/artifact/version', { path, version }),
    enabled: path !== '' && version !== '',
    staleTime: Infinity,
  });
export const useBaselines = () =>
  useQuery({ queryKey: key('baselines'), queryFn: () => getJson<Baseline[]>('/baselines') });
export const useTickets = () =>
  useQuery({ queryKey: key('tickets'), queryFn: () => getJson<Ticket[]>('/tickets') });
export const useSprints = () =>
  useQuery({ queryKey: key('sprints'), queryFn: () => getJson<Sprint[]>('/sprints') });
export const useChanges = () =>
  useQuery({ queryKey: key('changes'), queryFn: () => getJson<ChangeMeta[]>('/changes') });
export const useChange = (id: string) =>
  useQuery({ queryKey: key('change', id), queryFn: () => getJson<Change>(`/changes/${id}`) });
export const useTrace = () =>
  useQuery({ queryKey: key('trace'), queryFn: () => getJson<TraceReport>('/traceability') });
export const useUsage = () =>
  useQuery({ queryKey: key('usage'), queryFn: () => getJson<UsageReport>('/usage') });
export const useEvents = () =>
  useQuery({ queryKey: key('events'), queryFn: () => getJson<ForgeEvent[]>('/events') });
export const useFileText = (path: string) =>
  useQuery({ queryKey: key('file', path), queryFn: () => getText(path), enabled: path !== '' });
export const useSettings = () =>
  useQuery({ queryKey: key('settings'), queryFn: () => getJson<Settings>('/settings') });

/** A mutation that refreshes everything afterwards (the server's state moved). */
function useAction<TArgs>(run: (args: TArgs) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: () => client.invalidateQueries({ queryKey: ['forge'] }),
  });
}

export type GateDecision =
  { decision: 'approve' } | { decision: 'request_changes'; feedback: string };

export const useDecideGate = () =>
  useAction(({ gate, body }: { gate: GateId; body: GateDecision }) =>
    sendJson('POST', `/approvals/${gate}`, body),
  );
export const useRunAction = () =>
  useAction((action: 'resume' | 'pause') => sendJson('POST', `/run/${action}`, {}));
export const useStart = () => useAction((body: StartBody) => sendJson('POST', '/run/start', body));
export const useSetMode = () => useAction((mode: Mode) => sendJson('PUT', '/mode', { mode }));
export const useSetBudget = () =>
  useAction((budgetUsd: number | null) => sendJson('PUT', '/budget', { budgetUsd }));
export const useNewChange = () =>
  useAction((request: string) => sendJson('POST', '/changes', { request }));
export const useDecideChange = () =>
  useAction(
    ({ id, decision }: { id: string; decision: 'approve_now' | 'approve_later' | 'reject' }) =>
      sendJson('POST', `/changes/${id}/decision`, { decision }),
  );
export const useSaveSettings = () =>
  useAction((patch: Partial<Settings['config']>) => sendJson('PUT', '/settings', patch));

export interface StartBody {
  idea?: string;
  docs?: string[];
  existingRepo?: string;
  mode?: Mode;
  aiBudgetUsd?: number;
  sprintCapacity?: number;
}
