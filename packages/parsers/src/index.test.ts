import { describe, expect, it } from 'vitest';

import { packageName } from './index.js';

describe('@sprintforge/parsers', () => {
  it('exports its package name', () => {
    expect(packageName).toBe('@sprintforge/parsers');
  });
});
