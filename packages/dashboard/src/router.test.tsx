import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAppRouter } from './router.js';

// jsdom has no scrollTo; the router calls it on navigation.
window.scrollTo = () => undefined;

type Handler = (url: URL, init?: RequestInit) => unknown;
let routes: Record<string, Handler>;
let calls: { method: string; path: string; body: unknown }[];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

beforeEach(() => {
  calls = [];
  routes = {};
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string, init?: RequestInit) => {
      const url = new URL(input, 'http://localhost');
      const method = init?.method ?? 'GET';
      calls.push({
        method,
        path: url.pathname,
        body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : null,
      });
      const handler = routes[`${method} ${url.pathname}`];
      return Promise.resolve(
        handler ? json(handler(url, init)) : json({ error: 'Not found' }, 404),
      );
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderAt(path: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const status = (over: object = {}) => ({
  project: true,
  running: false,
  state: {
    state: 'PRD_REVIEW',
    sprintPhase: null,
    sprint: null,
    status: 'RUNNING',
    pendingGate: 'G1',
  },
  mode: 'supervised',
  spentUsd: 1.25,
  lastOutcome: null,
  lastError: null,
  ...over,
});

describe('dashboard', () => {
  it('sends a new folder to the wizard, which uploads nothing for an idea and starts the run', async () => {
    routes['GET /api/status'] = () => status({ project: false, state: null, mode: null });
    routes['GET /api/approvals'] = () => [];
    routes['POST /api/run/start'] = () => ({ accepted: true });
    renderAt('/');

    expect(await screen.findByRole('heading', { name: 'New project' })).toBeDefined();
    fireEvent.change(screen.getByLabelText('Idea'), { target: { value: 'A habit tracker' } });
    fireEvent.click(screen.getByLabelText(/Autopilot/));
    fireEvent.click(screen.getByRole('button', { name: 'Start project' }));

    await waitFor(() => {
      expect(calls.find((c) => c.method === 'POST')).toEqual({
        method: 'POST',
        path: '/api/run/start',
        body: { idea: 'A habit tracker', mode: 'autopilot', aiBudgetUsd: 50, sprintCapacity: 20 },
      });
    });
  });

  it('shows the pending gate and approves it from the inbox', async () => {
    routes['GET /api/status'] = () => status();
    routes['GET /api/approvals'] = () => [{ gate: 'G1', summary: 'Gate G1 — PRD approval' }];
    routes['POST /api/approvals/G1'] = () => ({ accepted: true });
    renderAt('/approvals');

    expect(await screen.findByText(/Gate G1 — PRD approval/)).toBeDefined();
    expect(screen.getByText('Waiting at G1')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Approve G1' }));
    await waitFor(() => {
      expect(calls).toContainEqual({
        method: 'POST',
        path: '/api/approvals/G1',
        body: { decision: 'approve' },
      });
    });
  });

  it('turns "Request changes" into feedback for a change request', async () => {
    routes['GET /api/status'] = () => status();
    routes['GET /api/approvals'] = () => [{ gate: 'G1', summary: 'Gate G1' }];
    routes['POST /api/approvals/G1'] = () => ({ accepted: true });
    renderAt('/approvals');

    fireEvent.click(await screen.findByRole('button', { name: 'Request changes' }));
    const send = screen.getByRole('button', { name: 'Send change request' });
    expect((send as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/What should change/), {
      target: { value: 'Add guest checkout' },
    });
    fireEvent.click(send);
    await waitFor(() => {
      expect(calls).toContainEqual({
        method: 'POST',
        path: '/api/approvals/G1',
        body: { decision: 'request_changes', feedback: 'Add guest checkout' },
      });
    });
  });

  it('highlights stale tickets on the board', async () => {
    routes['GET /api/status'] = () => status();
    routes['GET /api/approvals'] = () => [];
    routes['GET /api/tickets'] = () => [
      {
        id: 'BE-001',
        title: 'Checkout API',
        status: 'stale',
        sprint: 1,
        assignee: 'backend-developer',
        repo: 'app',
        service: 'app',
        storyPoints: 3,
        priority: 'P1',
        changeRequest: null,
        history: [],
      },
    ];
    renderAt('/board');
    expect(await screen.findByText('Checkout API')).toBeDefined();
    expect(screen.getByText('stale')).toBeDefined();
    expect(screen.getByRole('heading', { name: /Sprint 1/ })).toBeDefined();
  });
});
