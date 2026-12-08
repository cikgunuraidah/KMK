import assert from 'node:assert';

/**
 * Security test specification for KMK Battle Arena Firestore rules.
 * Designed to verify all 12 Dirty Dozen adversarial payloads against Firestore Emulator.
 */
export const DIRTY_DOZEN_CASES = [
  { name: 'Unauthenticated read on questions', collection: 'questions', op: 'get', expectDenied: true },
  { name: 'Unauthenticated list on matches', collection: 'matches', op: 'list', expectDenied: true },
  { name: 'Cross-teacher PII read on teachers', collection: 'teachers', op: 'get', expectDenied: true },
  { name: 'Cross-teacher read on questions', collection: 'questions', op: 'get', expectDenied: true },
  { name: 'Spoofed ownerUid on question create', collection: 'questions', op: 'create', expectDenied: true },
  { name: 'Shadow field isAdmin on teacher profile', collection: 'teachers', op: 'create', expectDenied: true },
  { name: 'Unverified email write on questions', collection: 'questions', op: 'create', expectDenied: true },
  { name: 'Invalid oversized doc ID on questions', collection: 'questions', op: 'create', expectDenied: true },
  { name: 'Client-forged createdAt timestamp', collection: 'questions', op: 'create', expectDenied: true },
  { name: 'Immutable ownerUid mutation on update', collection: 'questions', op: 'update', expectDenied: true },
  { name: 'Terminal finished match rollback', collection: 'matches', op: 'update', expectDenied: true },
  { name: 'Reflection write into unowned match', collection: 'matches/reflections', op: 'create', expectDenied: true },
];

assert.strictEqual(DIRTY_DOZEN_CASES.length, 12);
