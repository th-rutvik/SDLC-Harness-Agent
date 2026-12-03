import { parse } from 'yaml';

import { Badge, Cell, Table } from './ui.js';

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

export interface Operation {
  method: string;
  path: string;
  summary: string;
  responses: string[];
}

interface OpenApiDoc {
  info?: { title?: string; version?: string };
  paths?: Record<
    string,
    Partial<
      Record<
        string,
        { summary?: string; operationId?: string; responses?: Record<string, unknown> }
      >
    >
  >;
}

type PathItem = NonNullable<OpenApiDoc['paths']>[string];

function pathOperations(path: string, item: PathItem): Operation[] {
  return METHODS.flatMap((method) => {
    const op = item[method];
    if (!op) return [];
    return [
      {
        method: method.toUpperCase(),
        path,
        summary: op.summary ?? op.operationId ?? '',
        responses: Object.keys(op.responses ?? {}),
      },
    ];
  });
}

const METHOD_TONE: Record<string, 'info' | 'critical' | 'neutral'> = {
  GET: 'info',
  DELETE: 'critical',
};

/** Endpoints of an OpenAPI 3 document (YAML or JSON). */
export function operations(source: string): { title: string; operations: Operation[] } {
  const doc = parse(source) as OpenApiDoc | null;
  const ops = Object.entries(doc?.paths ?? {}).flatMap(([path, item]) =>
    pathOperations(path, item),
  );
  const title = [doc?.info?.title, doc?.info?.version].filter(Boolean).join(' ');
  return { title, operations: ops };
}

/**
 * A compact API reference for API_CONTRACT.yaml (DECISIONS D-053: no Swagger UI bundle).
 * The raw contract stays one tab away.
 */
export function OpenApiView({ source }: Readonly<{ source: string }>) {
  let result: ReturnType<typeof operations>;
  try {
    result = operations(source);
  } catch (e) {
    return (
      <p className="text-sm text-red-800">
        Could not read the contract: {e instanceof Error ? e.message : String(e)}
      </p>
    );
  }
  return (
    <div>
      {result.title ? <p className="mb-2 text-sm text-slate-600">{result.title}</p> : null}
      <Table head={['Method', 'Path', 'Summary', 'Responses']}>
        {result.operations.map((op) => (
          <tr key={`${op.method} ${op.path}`}>
            <Cell>
              <Badge tone={METHOD_TONE[op.method] ?? 'neutral'}>{op.method}</Badge>
            </Cell>
            <Cell className="font-mono text-xs">{op.path}</Cell>
            <Cell>{op.summary}</Cell>
            <Cell className="text-xs text-slate-600">{op.responses.join(', ')}</Cell>
          </tr>
        ))}
      </Table>
    </div>
  );
}
