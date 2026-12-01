/**
 * Tests for src/persistence/localDraftRepository.js
 */

import {
  get_drafts,
  upsert_draft,
  remove_draft,
  clear_drafts,
  get_saved_ids,
  mark_saved,
  unmark_saved,
  clear_saved_ids,
} from '../../src/persistence/localDraftRepository.js';

// jsdom provides localStorage; clear it between tests
beforeEach(() => localStorage.clear());

// ─── Drafts ───────────────────────────────────────────────────────────────────

describe('draft operations', () => {
  const R1 = { id: 'https://example.org/annotations/001', canvas_id: 'c1', type: 'polygon' };
  const R2 = { id: 'https://example.org/annotations/002', canvas_id: 'c1', type: 'point' };

  test('get_drafts returns empty array when nothing stored', () => {
    expect(get_drafts()).toEqual([]);
  });

  test('upsert_draft adds a new record', () => {
    upsert_draft(R1);
    expect(get_drafts()).toHaveLength(1);
    expect(get_drafts()[0].id).toBe(R1.id);
  });

  test('upsert_draft updates an existing record by id', () => {
    upsert_draft(R1);
    const updated = { ...R1, type: 'linestring' };
    upsert_draft(updated);
    const drafts = get_drafts();
    expect(drafts).toHaveLength(1);
    expect(drafts[0].type).toBe('linestring');
  });

  test('upsert_draft stores multiple distinct records', () => {
    upsert_draft(R1);
    upsert_draft(R2);
    expect(get_drafts()).toHaveLength(2);
  });

  test('remove_draft removes a record by id', () => {
    upsert_draft(R1);
    upsert_draft(R2);
    remove_draft(R1.id);
    const drafts = get_drafts();
    expect(drafts).toHaveLength(1);
    expect(drafts[0].id).toBe(R2.id);
  });

  test('remove_draft is a no-op for unknown id', () => {
    upsert_draft(R1);
    remove_draft('https://example.org/annotations/unknown');
    expect(get_drafts()).toHaveLength(1);
  });

  test('clear_drafts removes all records', () => {
    upsert_draft(R1);
    upsert_draft(R2);
    clear_drafts();
    expect(get_drafts()).toHaveLength(0);
  });
});

// ─── Saved ids ────────────────────────────────────────────────────────────────

describe('saved id operations', () => {
  const ID1 = 'https://example.org/annotations/001';
  const ID2 = 'https://example.org/annotations/002';

  test('get_saved_ids returns empty Set when nothing stored', () => {
    expect(get_saved_ids().size).toBe(0);
  });

  test('mark_saved adds an id', () => {
    mark_saved(ID1);
    expect(get_saved_ids().has(ID1)).toBe(true);
  });

  test('mark_saved does not duplicate an id', () => {
    mark_saved(ID1);
    mark_saved(ID1);
    expect([...get_saved_ids()].filter((x) => x === ID1)).toHaveLength(1);
  });

  test('unmark_saved removes an id', () => {
    mark_saved(ID1);
    mark_saved(ID2);
    unmark_saved(ID1);
    const ids = get_saved_ids();
    expect(ids.has(ID1)).toBe(false);
    expect(ids.has(ID2)).toBe(true);
  });

  test('clear_saved_ids removes all ids', () => {
    mark_saved(ID1);
    mark_saved(ID2);
    clear_saved_ids();
    expect(get_saved_ids().size).toBe(0);
  });
});
