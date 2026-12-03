import { describe, expect, it } from 'vitest';

import { prdRequirements } from './trace.js';

describe('prdRequirements', () => {
  it('reads FR and NFR rows with their MoSCoW priority', () => {
    const prd = [
      '| ID | Requirement | Priority |',
      '| --- | --- | --- |',
      '| FR-001 | Checkout | Must |',
      '| FR-002 | Wishlist | Won’t |',
      '| NFR-001 | Performance | p95 < 300 ms |',
      'FR-003 mentioned in prose is not a row',
    ].join('\n');
    expect(prdRequirements(prd)).toEqual([
      { id: 'FR-001', priority: 'must' },
      { id: 'FR-002', priority: 'wont' },
      { id: 'NFR-001', priority: 'should' },
    ]);
  });
});
