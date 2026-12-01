/**
 * Tests for src/persistence/googleSheetsRepository.js
 * Focuses on parse_csv_annotations and the fetch-based functions.
 */

import {
  parse_csv_annotations,
  save_annotation,
  delete_annotation,
  load_all_annotations,
} from '../../src/persistence/googleSheetsRepository.js';

// ─── parse_csv_annotations ────────────────────────────────────────────────────

describe('parse_csv_annotations', () => {
  const HEADERS = 'id,annotation_id,annotation\n';

  function make_row(manifest_url, annotation_id, json, deleted = '') {
    const escaped = json.replace(/"/g, '""');
    return `${manifest_url},${annotation_id},"${escaped}"${deleted ? ',' + deleted : ''}`;
  }

  const RECORD = {
    id: 'https://example.org/annotations/001',
    manifest_url: 'https://example.org/manifest.json',
    canvas_id: 'https://example.org/canvas/1',
    type: 'polygon',
  };

  test('returns empty array for header-only CSV', () => {
    expect(parse_csv_annotations(HEADERS.trim())).toEqual([]);
  });

  test('parses a valid row into a record', () => {
    const csv = HEADERS + make_row(RECORD.manifest_url, RECORD.id, JSON.stringify(RECORD));
    const result = parse_csv_annotations(csv);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(RECORD.id);
    expect(result[0].canvas_id).toBe(RECORD.canvas_id);
  });

  test('skips rows where deleted is true', () => {
    const headers_with_deleted = 'id,annotation_id,annotation,deleted\n';
    const r1 = { id: 'live' };
    const r2 = { id: 'dead' };
    const csv =
      headers_with_deleted +
      make_row('https://example.org/m', r1.id, JSON.stringify(r1), '') +
      '\n' +
      make_row('https://example.org/m', r2.id, JSON.stringify(r2), 'true');
    const result = parse_csv_annotations(csv);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('live');
  });

  test('skips rows with empty annotation column', () => {
    const csv = HEADERS + 'https://example.org/m,https://example.org/annotations/empty,,';
    expect(parse_csv_annotations(csv)).toHaveLength(0);
  });

  test('skips rows with malformed JSON and logs a warning', () => {
    const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const csv = HEADERS + 'https://example.org/m,https://example.org/annotations/bad,"not-json"';
    const result = parse_csv_annotations(csv);
    expect(result).toHaveLength(0);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  test('returns empty array when id or annotation columns are missing', () => {
    const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const csv = 'col_a,col_b\nval1,val2';
    expect(parse_csv_annotations(csv)).toHaveLength(0);
    spy.mockRestore();
  });

  test('handles annotation JSON containing commas', () => {
    const record = { id: 'https://example.org/annotations/001', tags: 'a,b,c' };
    const csv = HEADERS + make_row('https://example.org/m', record.id, JSON.stringify(record));
    const result = parse_csv_annotations(csv);
    expect(result[0].tags).toBe('a,b,c');
  });

  test('skips rows where annotation value is plain text (not JSON)', () => {
    const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const csv = HEADERS + 'https://example.org/m,ID-001,Updated annotation text 2';
    expect(parse_csv_annotations(csv)).toHaveLength(0);
    spy.mockRestore();
  });

  test('parses multiple rows', () => {
    const r1 = { id: 'https://example.org/annotations/001' };
    const r2 = { id: 'https://example.org/annotations/002' };
    const csv =
      HEADERS +
      make_row('https://example.org/m', r1.id, JSON.stringify(r1)) +
      '\n' +
      make_row('https://example.org/m', r2.id, JSON.stringify(r2));
    expect(parse_csv_annotations(csv)).toHaveLength(2);
  });
});

// ─── save_annotation ──────────────────────────────────────────────────────────

describe('save_annotation', () => {
  const RECORD = {
    id: 'https://example.org/annotations/001',
    canvas_id: 'https://example.org/canvas/1',
  };

  afterEach(() => { if (global.fetch?.mockReset) global.fetch.mockReset(); });

  test('POSTs with correct content-type and body shape', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'success', action: 'created', id: RECORD.id }),
    });

    await save_annotation(RECORD);

    expect(global.fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      })
    );

    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    // id column holds the manifest URL (falls back to canvas_id)
    expect(body.id).toBe(RECORD.canvas_id);
    // annotation_id holds the annotation UUID
    expect(body.annotation_id).toBe(RECORD.id);
    // annotationText holds the full record JSON
    expect(typeof body.annotationText).toBe('string');
    expect(JSON.parse(body.annotationText).id).toBe(RECORD.id);
  });

  test('returns the success result', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'success', action: 'updated', id: RECORD.id }),
    });
    const result = await save_annotation(RECORD);
    expect(result.action).toBe('updated');
  });

  test('throws when endpoint returns error status', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'error', message: 'Sheet not found' }),
    });
    await expect(save_annotation(RECORD)).rejects.toThrow('Sheet not found');
  });

  test('throws when HTTP response is not ok', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500 });
    await expect(save_annotation(RECORD)).rejects.toThrow('500');
  });
});

// ─── delete_annotation ────────────────────────────────────────────────────────

describe('delete_annotation', () => {
  afterEach(() => { if (global.fetch?.mockReset) global.fetch.mockReset(); });

  test('sends action: delete and annotation_id in the body', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'success', action: 'deleted', id: 'x' }),
    });

    await delete_annotation('https://example.org/annotations/001', 'https://example.org/manifest.json');

    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.action).toBe('delete');
    expect(body.annotation_id).toBe('https://example.org/annotations/001');
    expect(body.id).toBe('https://example.org/manifest.json');
  });
});

// ─── load_all_annotations ─────────────────────────────────────────────────────

describe('load_all_annotations', () => {
  afterEach(() => { if (global.fetch?.mockReset) global.fetch.mockReset(); });

  test('fetches the CSV URL and returns parsed records', async () => {
    const record = {
      id: 'https://example.org/annotations/001',
      manifest_url: 'https://example.org/manifest.json',
      canvas_id: 'https://example.org/canvas/1',
    };
    const escaped = JSON.stringify(record).replace(/"/g, '""');
    const csv = `id,annotation_id,annotation\n${record.manifest_url},${record.id},"${escaped}"`;

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: async () => csv,
    });

    const result = await load_all_annotations();
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(record.id);
  });

  test('throws when CSV fetch fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403 });
    await expect(load_all_annotations()).rejects.toThrow('403');
  });
});
