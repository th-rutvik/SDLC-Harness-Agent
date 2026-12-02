import { join } from 'node:path';

import { forgePaths } from '@sprintforge/core';

/** Artifact paths the pre-sprint steps write (relative to the project root). */
export const docs = {
  extract: join(forgePaths.docs, 'REQUIREMENTS_EXTRACT.json'),
  gapReport: join(forgePaths.docs, 'GAP_REPORT.md'),
  prd: join(forgePaths.docs, 'PRD.md'),
  techStack: join(forgePaths.docs, 'TECH_STACK.md'),
  adrDir: join(forgePaths.docs, 'adr'),
  asIs: join(forgePaths.docs, 'as-is'),
  design: join(forgePaths.docs, 'design'),
  hld: join(forgePaths.docs, 'design', 'HLD.md'),
  apiContract: join(forgePaths.docs, 'design', 'API_CONTRACT.yaml'),
  erd: join(forgePaths.docs, 'design', 'ERD.md'),
  dbSchema: join(forgePaths.docs, 'design', 'DB_SCHEMA.md'),
  ui: join(forgePaths.docs, 'design', 'ui'),
  roadmap: join(forgePaths.sprints, 'ROADMAP.md'),
} as const;

export const template = (pluginDir: string, name: string): string =>
  join(pluginDir, 'templates', name);
