import { useNavigate } from '@tanstack/react-router';
import { useState, type SyntheticEvent } from 'react';

import { upload } from '../api/client.js';
import { useStart } from '../api/hooks.js';
import type { Mode } from '../api/types.js';
import { Button, Card, ErrorNote, PageHeader } from '../components/ui.js';

const MODES: { value: Mode; label: string; help: string }[] = [
  {
    value: 'supervised',
    label: 'Supervised',
    help: 'Stops at every gate (G1–G6) for your approval.',
  },
  {
    value: 'checkpoint',
    label: 'Checkpoint',
    help: 'Stops at the PRD, architecture, roadmap and release gates.',
  },
  {
    value: 'autopilot',
    label: 'Autopilot',
    help: 'Only the release gate (G6) always waits for a person.',
  },
];

const field = 'mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm';

/** Screen 1: intake, document upload, mode and budget. */
export function NewProject() {
  const navigate = useNavigate();
  const start = useStart();
  const [idea, setIdea] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<Mode>('supervised');
  const [budget, setBudget] = useState('50');
  const [capacity, setCapacity] = useState('20');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: SyntheticEvent) => {
    e.preventDefault();
    setError(null);
    if (idea.trim() === '' && files.length === 0) {
      setError('Describe the idea or upload at least one requirement document.');
      return;
    }
    try {
      const docs = files.length > 0 ? (await upload(files)).files : [];
      await start.mutateAsync({
        ...(idea.trim() ? { idea: idea.trim() } : {}),
        ...(docs.length > 0 ? { docs } : {}),
        mode,
        ...(Number(budget) > 0 ? { aiBudgetUsd: Number(budget) } : {}),
        ...(Number(capacity) > 0 ? { sprintCapacity: Number(capacity) } : {}),
      });
      await navigate({ to: '/' });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="max-w-2xl">
      <PageHeader title="New project" />
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <Card title="What are we building?">
          <label className="block text-sm font-medium" htmlFor="idea">
            Idea
          </label>
          <textarea
            id="idea"
            className={field}
            rows={4}
            value={idea}
            onChange={(e) => {
              setIdea(e.target.value);
            }}
            placeholder="An online store for handmade ceramics, with an admin area…"
          />
          <label className="mt-4 block text-sm font-medium" htmlFor="docs">
            Requirement documents (PDF, DOCX, XLSX, PPTX, CSV, images, Markdown)
          </label>
          <input
            id="docs"
            type="file"
            multiple
            className="mt-1 text-sm"
            onChange={(e) => {
              setFiles([...(e.target.files ?? [])]);
            }}
          />
          {files.length > 0 ? (
            <p className="mt-1 text-xs text-slate-600">{files.map((f) => f.name).join(', ')}</p>
          ) : null}
        </Card>
        <Card title="How involved do you want to be?">
          <fieldset className="space-y-2">
            <legend className="sr-only">Delivery mode</legend>
            {MODES.map((m) => (
              <label key={m.value} className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="mode"
                  value={m.value}
                  checked={mode === m.value}
                  onChange={() => {
                    setMode(m.value);
                  }}
                  className="mt-1"
                />
                <span>
                  <span className="font-medium">{m.label}</span> —{' '}
                  <span className="text-slate-600">{m.help}</span>
                </span>
              </label>
            ))}
          </fieldset>
        </Card>
        <Card title="Limits">
          <div className="grid grid-cols-2 gap-4">
            <label className="text-sm font-medium">
              AI budget for the run (USD)
              <input
                className={field}
                type="number"
                min="1"
                value={budget}
                onChange={(e) => {
                  setBudget(e.target.value);
                }}
              />
            </label>
            <label className="text-sm font-medium">
              Sprint capacity (story points)
              <input
                className={field}
                type="number"
                min="1"
                value={capacity}
                onChange={(e) => {
                  setCapacity(e.target.value);
                }}
              />
            </label>
          </div>
        </Card>
        {error ? <ErrorNote error={error} /> : null}
        <Button type="submit" disabled={start.isPending}>
          {start.isPending ? 'Starting…' : 'Start project'}
        </Button>
      </form>
    </div>
  );
}
