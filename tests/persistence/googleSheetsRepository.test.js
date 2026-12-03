/**
 * Tests for src/persistence/googleSheetsRepository.js
 */

import {
  parse_manifest_annotations,
  save_annotations,
  load_annotations_for_manifest,
} from '../../src/persistence/googleSheetsRepository.js';

const MANIFEST_URL = 'https://example.org/manifest.json';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

function make_record(id_suffix = '001') {
  return {
    id: `https://example.org/annotations/${id_suffix}`,
    manifest_url: MANIFEST_URL,
    canvas_id: 'https://example.org/canvas/1',
    type: 'polygon',
    created: '2026-01-15T18:30:00Z',
    modified: '2026-01-15T18:45:00Z',
  };
}

function make_csv(manifest_url, records) {
  const json = JSON.stringify(records).replace(/"/g, '""');
  return `id,date_time,annotation\n${manifest_url},2026-01-15T18:45:00Z,"${json}"`;
}

// ─── parse_manifest_annotations ───────────────────────────────────────────────

describe('parse_manifest_annotations', () => {
  test('returns records for the matching manifest URL', () => {
    const records = [make_record('001'), make_record('002')];
    const csv = make_csv(MANIFEST_URL, records);
    const result = parse_manifest_annotations(csv, MANIFEST_URL);
    expect(result).toHaveLength(2);
    expect(result[0].id).toBe('https://example.org/annotations/001');
  });

  test('returns empty array when manifest URL does not match any row', () => {
    const csv = make_csv(MANIFEST_URL, [make_record()]);
    expect(parse_manifest_annotations(csv, 'https://other.org/manifest.json')).toEqual([]);
  });

  test('returns empty array for header-only CSV', () => {
    expect(parse_manifest_annotations('id,date_time,annotation', MANIFEST_URL)).toEqual([]);
  });

  test('returns empty array when annotation column is empty', () => {
    const csv = `id,date_time,annotation\n${MANIFEST_URL},2026-01-15T18:45:00Z,`;
    expect(parse_manifest_annotations(csv, MANIFEST_URL)).toEqual([]);
  });

  test('returns empty array when annotation column is not a JSON array', () => {
    const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const csv = `id,date_time,annotation\n${MANIFEST_URL},2026-01-15T18:45:00Z,plain text`;
    expect(parse_manifest_annotations(csv, MANIFEST_URL)).toEqual([]);
    spy.mockRestore();
  });

  test('handles annotation JSON containing commas', () => {
    const record = { id: 'https://example.org/annotations/001', tags: 'a,b,c' };
    const csv = make_csv(MANIFEST_URL, [record]);
    const result = parse_manifest_annotations(csv, MANIFEST_URL);
    expect(result[0].tags).toBe('a,b,c');
  });

  test('returns empty array when id or annotation columns are missing', () => {
    const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(parse_manifest_annotations('col_a,col_b\nval1,val2', MANIFEST_URL)).toEqual([]);
    spy.mockRestore();
  });

  test('matches multiple rows correctly and returns the right one', () => {
    const r1 = [make_record('001')];
    const r2 = [make_record('002')];
    const escaped1 = JSON.stringify(r1).replace(/"/g, '""');
    const escaped2 = JSON.stringify(r2).replace(/"/g, '""');
    const csv =
      `id,date_time,annotation\n` +
      `https://other.org/manifest.json,2026-01-15T18:00:00Z,"${escaped1}"\n` +
      `${MANIFEST_URL},2026-01-15T18:45:00Z,"${escaped2}"`;
    const result = parse_manifest_annotations(csv, MANIFEST_URL);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('https://example.org/annotations/002');
  });
});

// ─── save_annotations ─────────────────────────────────────────────────────────

describe('save_annotations', () => {
  const records = [make_record('001'), make_record('002')];

  afterEach(() => { if (global.fetch?.mockReset) global.fetch.mockReset(); });

  test('POSTs with correct content-type', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'success', action: 'created', id: MANIFEST_URL }),
    });

    await save_annotations(MANIFEST_URL, records);

    expect(global.fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      })
    );
  });

  test('sends manifest URL as id and full array as annotationText', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'success', action: 'updated', id: MANIFEST_URL }),
    });

    await save_annotations(MANIFEST_URL, records);

    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.id).toBe(MANIFEST_URL);
    expect(typeof body.date_time).toBe('string');
    const parsed = JSON.parse(body.annotationText);
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed).toHaveLength(2);
  });

  test('throws when endpoint returns error status', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'error', message: 'Sheet not found' }),
    });
    await expect(save_annotations(MANIFEST_URL, records)).rejects.toThrow('Sheet not found');
  });

  test('throws when HTTP response is not ok', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500 });
    await expect(save_annotations(MANIFEST_URL, records)).rejects.toThrow('500');
  });
});

// ─── load_annotations_for_manifest ────────────────────────────────────────────

describe('load_annotations_for_manifest', () => {
  afterEach(() => { if (global.fetch?.mockReset) global.fetch.mockReset(); });

  test('fetches the CSV and returns records for the manifest', async () => {
    const records = [make_record('001')];
    const csv = make_csv(MANIFEST_URL, records);
    global.fetch = jest.fn().mockResolvedValue({ ok: true, text: async () => csv });

    const result = await load_annotations_for_manifest(MANIFEST_URL);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('https://example.org/annotations/001');
  });

  test('throws when CSV fetch fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403 });
    await expect(load_annotations_for_manifest(MANIFEST_URL)).rejects.toThrow('403');
  });
});
