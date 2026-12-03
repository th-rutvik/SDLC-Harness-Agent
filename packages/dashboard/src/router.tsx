import {
  createRootRoute,
  createRoute,
  createRouter,
  type RouterHistory,
} from '@tanstack/react-router';
import { z } from 'zod';

import { Shell } from './layout/Shell.js';
import { Approvals } from './screens/Approvals.js';
import { ArtifactList, ArtifactView } from './screens/Artifacts.js';
import { Board } from './screens/Board.js';
import { ChangeDetail, ChangeList } from './screens/Changes.js';
import { Logs } from './screens/Logs.js';
import { NewProject } from './screens/NewProject.js';
import { Pipeline } from './screens/Pipeline.js';
import { Settings } from './screens/Settings.js';
import { SprintList, SprintPage } from './screens/Sprints.js';
import { Trace } from './screens/Trace.js';

const rootRoute = createRootRoute({ component: Shell });

const parent = { getParentRoute: () => rootRoute };
const pipelineRoute = createRoute({ ...parent, path: '/', component: Pipeline });
const newRoute = createRoute({ ...parent, path: '/new', component: NewProject });
const approvalsRoute = createRoute({ ...parent, path: '/approvals', component: Approvals });
const artifactsRoute = createRoute({ ...parent, path: '/artifacts', component: ArtifactList });
const boardRoute = createRoute({ ...parent, path: '/board', component: Board });
const sprintsRoute = createRoute({ ...parent, path: '/sprints', component: SprintList });
const changesRoute = createRoute({ ...parent, path: '/changes', component: ChangeList });
const traceRoute = createRoute({ ...parent, path: '/trace', component: Trace });
const settingsRoute = createRoute({ ...parent, path: '/settings', component: Settings });
const logsRoute = createRoute({ ...parent, path: '/logs', component: Logs });

const artifactRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/artifacts/view',
  validateSearch: z.object({ path: z.string().default('') }),
  component: function ArtifactRoute() {
    return <ArtifactView path={artifactRoute.useSearch().path} />;
  },
});

const sprintRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sprints/$sprint',
  component: function SprintRoute() {
    return <SprintPage sprint={Number(sprintRoute.useParams().sprint)} />;
  },
});

const changeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/changes/$id',
  component: function ChangeRoute() {
    return <ChangeDetail id={changeRoute.useParams().id} />;
  },
});

const routeTree = rootRoute.addChildren([
  pipelineRoute,
  newRoute,
  approvalsRoute,
  artifactsRoute,
  artifactRoute,
  boardRoute,
  sprintsRoute,
  sprintRoute,
  changesRoute,
  changeRoute,
  traceRoute,
  settingsRoute,
  logsRoute,
]);

export function createAppRouter(history?: RouterHistory) {
  return createRouter({ routeTree, ...(history ? { history } : {}) });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
