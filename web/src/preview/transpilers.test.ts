import { describe, it, expect } from 'vitest';
import { computeJs } from './transpilers';

describe('computeJs', () => {
  it('passes plain JS/DSL through (no transpile for js mode)', async () => {
    expect(await computeJs('A.b', 'js')).toEqual({ code: 'A.b' });
  });
});
