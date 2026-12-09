import { describe, it, expect } from 'vitest';
import { isOverFileLimit, isImportOverFileLimit, limitFor } from './planLimit';
import type { Subscription } from './types';

const plus: Subscription = { status: 'active', passthrough: '{"planType":"plus-monthly"}' };
const basic: Subscription = { status: 'active', passthrough: '{"planType":"basic-monthly"}' };

describe('limitFor', () => {
  it('free=10, basic=20, plus=Infinity', () => {
    expect(limitFor(null)).toBe(10);
    expect(limitFor(basic)).toBe(20);
    expect(limitFor(plus)).toBe(Infinity);
  });
});

const ids = (n: number) => Array.from({ length: n }, (_, i) => `i${i}`);

// The cap limits how many diagrams a user can CREATE. A diagram the user already
// owns can always be saved, however many they own (2026-12-09 decision).
describe('isOverFileLimit', () => {
  it('free user at 9 owned can save a NEW 10th diagram', () => {
    expect(isOverFileLimit({ subscription: null, ownedIds: ids(9), itemId: 'new' })).toBe(false);
  });
  it('free user at 10 owned cannot save a NEW 11th diagram', () => {
    expect(isOverFileLimit({ subscription: null, ownedIds: ids(10), itemId: 'new' })).toBe(true);
  });
  it('free user owning 11+ can always re-save a diagram they already own', () => {
    expect(isOverFileLimit({ subscription: null, ownedIds: ids(11), itemId: 'i3' })).toBe(false);
    expect(isOverFileLimit({ subscription: null, ownedIds: ids(40), itemId: 'i39' })).toBe(false);
  });
  it('basic user: new 20th allowed, new 21st blocked, owned re-save at 25 allowed', () => {
    expect(isOverFileLimit({ subscription: basic, ownedIds: ids(19), itemId: 'new' })).toBe(false);
    expect(isOverFileLimit({ subscription: basic, ownedIds: ids(20), itemId: 'new' })).toBe(true);
    expect(isOverFileLimit({ subscription: basic, ownedIds: ids(25), itemId: 'i0' })).toBe(false);
  });
  it('plus user never over the limit', () => {
    expect(isOverFileLimit({ subscription: plus, ownedIds: ids(9999), itemId: 'new' })).toBe(false);
  });
});

describe('isImportOverFileLimit', () => {
  it('checks the projected distinct ownership set against the exact free/basic cap', () => {
    expect(isImportOverFileLimit({ subscription: null, ownedIds: ids(9), importedIds: ['c'] })).toBe(false);
    expect(isImportOverFileLimit({ subscription: null, ownedIds: ids(9), importedIds: ['c', 'd'] })).toBe(true);
    const basic: Subscription = { status: 'active', passthrough: '{"planType":"basic-monthly"}' };
    expect(isImportOverFileLimit({ subscription: basic, ownedIds: Array.from({ length: 19 }, (_, i) => `i${i}`), importedIds: ['new'] })).toBe(false);
    expect(isImportOverFileLimit({ subscription: basic, ownedIds: Array.from({ length: 20 }, (_, i) => `i${i}`), importedIds: ['new'] })).toBe(true);
  });

  it('does not charge capacity for imported IDs already owned, and active Plus stays unlimited', () => {
    const ownedIds = ids(10);
    expect(isImportOverFileLimit({ subscription: null, ownedIds, importedIds: ['i0', 'i1'] })).toBe(false);
    const plus: Subscription = { status: 'active', passthrough: '{"planType":"plus-monthly"}' };
    expect(isImportOverFileLimit({ subscription: plus, ownedIds: Array.from({ length: 500 }, (_, i) => `i${i}`), importedIds: ['new'] })).toBe(false);
    const expiredPlus: Subscription = { status: 'cancelled', passthrough: '{"planType":"plus-monthly"}' };
    expect(isImportOverFileLimit({ subscription: expiredPlus, ownedIds, importedIds: ['new'] })).toBe(true);
  });
});
