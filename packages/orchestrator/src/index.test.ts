import { describe, expect, it } from 'vitest';

import { packageName } from './index.js';

describe('@sprintforge/orchestrator', () => {
  it('exports its package name', () => {
    expect(packageName).toBe('@sprintforge/orchestrator');
  });
});
