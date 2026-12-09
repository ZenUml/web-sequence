import { isPlus, isBasic } from './plan';
import { FILE_LIMITS } from '../config/constants';
import type { Subscription } from './types';

export function limitFor(subscription: Subscription | null | undefined): number {
  if (isPlus(subscription)) return Infinity;
  if (isBasic(subscription)) return FILE_LIMITS.basic;
  return FILE_LIMITS.free;
}

// The cap limits how many diagrams a user can CREATE (2026-12-09 decision). A save
// of a diagram the user already owns is never blocked, however many they own: the
// old legacy rule (block every save once the count was over the cap) left those
// edits local-only, auto-save retried them forever and a reopen showed the stale
// cloud copy. A NEW diagram is blocked once the user already owns `limit` diagrams,
// so a free user can hold at most 10. `ownedIds` is the pre-insert ownership map.
export function isOverFileLimit(input: {
  subscription: Subscription | null | undefined;
  ownedIds: string[];
  itemId: string;
}): boolean {
  const { subscription, ownedIds, itemId } = input;
  if (ownedIds.includes(itemId)) return false;
  return ownedIds.length >= limitFor(subscription);
}

// Imports are an atomic batch, so evaluate the projected distinct ownership set
// before saveItems starts its Firestore batch. Existing IDs are merges, not new
// capacity. Unlike the legacy single-save check above, this uses the declared cap
// for the complete post-import set.
export function isImportOverFileLimit(input: {
  subscription: Subscription | null | undefined;
  ownedIds: string[];
  importedIds: string[];
}): boolean {
  const { subscription, ownedIds, importedIds } = input;
  const projectedIds = new Set(ownedIds);
  for (const id of importedIds) projectedIds.add(id);
  return projectedIds.size > limitFor(subscription);
}
