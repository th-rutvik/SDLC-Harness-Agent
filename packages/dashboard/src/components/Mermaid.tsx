import { useEffect, useId, useState } from 'react';

/** Renders a Mermaid diagram. Mermaid is loaded only when a diagram is shown. */
export function Mermaid({ source }: Readonly<{ source: string }>) {
  const id = `mermaid-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import('mermaid')
      .then(async ({ default: mermaid }) => {
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral' });
        const result = await mermaid.render(id, source);
        if (!cancelled) setSvg(result.svg);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [id, source]);

  if (error)
    return (
      <pre
        className="overflow-x-auto rounded bg-slate-100 p-3 text-xs"
        title={`Mermaid error: ${error}`}
      >
        {source}
      </pre>
    );
  if (!svg) return <p className="text-sm text-slate-500">Drawing diagram…</p>;
  // securityLevel 'strict' makes Mermaid sanitize the SVG it returns.
  return <div className="my-4 overflow-x-auto" dangerouslySetInnerHTML={{ __html: svg }} />;
}
