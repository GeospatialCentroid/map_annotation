/**
 * Tests for src/annotations/serializeAnnotationPage.js
 */

import {
  build_annotation_page,
  safe_filename,
} from '../../src/annotations/serializeAnnotationPage.js';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

function make_record(overrides = {}) {
  return {
    id: 'https://example.org/annotations/test-001',
    type: 'polygon',
    pixels: [{ x: 450, y: 300 }, { x: 650, y: 300 }, { x: 650, y: 450 }, { x: 450, y: 450 }],
    svg_selector:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2000 1500">' +
      '<polygon points="450,300 650,300 650,450 450,450" /></svg>',
    canvas_id: 'https://example.org/canvas/1',
    canvas_width: 2000,
    canvas_height: 1500,
    created: '2026-01-15T18:30:00Z',
    modified: '2026-01-15T18:45:00Z',
    transcription: 'CITY HALL',
    description: '<p>Historic building.</p>',
    category: 'transcribing',
    tags: 'building',
    ref_url: '',
    ...overrides,
  };
}

const CANVAS_ID   = 'https://example.org/canvas/1';
const MANIFEST_ID = 'https://example.org/manifest';

// ─── build_annotation_page ────────────────────────────────────────────────────

describe('build_annotation_page', () => {
  test('type is AnnotationPage', () => {
    const page = build_annotation_page([make_record()], CANVAS_ID);
    expect(page.type).toBe('AnnotationPage');
  });

  test('@context is the W3C annotation context', () => {
    const page = build_annotation_page([make_record()], CANVAS_ID);
    expect(page['@context']).toBe('http://www.w3.org/ns/anno.jsonld');
  });

  test('items array contains one Annotation per record', () => {
    const page = build_annotation_page([make_record(), make_record({ id: 'https://example.org/annotations/test-002' })], CANVAS_ID);
    expect(page.items).toHaveLength(2);
  });

  test('each item is a full W3C Annotation', () => {
    const page = build_annotation_page([make_record()], CANVAS_ID);
    const item = page.items[0];
    expect(item.type).toBe('Annotation');
    expect(item['@context']).toBe('http://www.w3.org/ns/anno.jsonld');
    expect(item.target.selector.type).toBe('SvgSelector');
  });

  test('includes partOf when manifest_id is supplied', () => {
    const page = build_annotation_page([make_record()], CANVAS_ID, MANIFEST_ID);
    expect(page.partOf).toBeDefined();
    expect(page.partOf[0].id).toBe(MANIFEST_ID);
    expect(page.partOf[0].type).toBe('Manifest');
  });

  test('no partOf when manifest_id is omitted', () => {
    const page = build_annotation_page([make_record()], CANVAS_ID);
    expect(page.partOf).toBeUndefined();
  });

  test('excludes deleted records', () => {
    const records = [
      make_record({ id: 'https://example.org/annotations/live' }),
      make_record({ id: 'https://example.org/annotations/dead', deleted: true }),
    ];
    const page = build_annotation_page(records, CANVAS_ID);
    expect(page.items).toHaveLength(1);
    expect(page.items[0].id).toBe('https://example.org/annotations/live');
  });

  test('returns empty items array when no records supplied', () => {
    const page = build_annotation_page([], CANVAS_ID);
    expect(page.items).toEqual([]);
  });

  test('annotation bodies are present in exported items', () => {
    const page = build_annotation_page([make_record()], CANVAS_ID);
    const item = page.items[0];
    const purposes = item.body.map((b) => b.purpose);
    expect(purposes).toContain('transcribing');
    expect(purposes).toContain('describing');
  });

  test('SVG selector value is preserved verbatim', () => {
    const record = make_record();
    const page = build_annotation_page([record], CANVAS_ID);
    expect(page.items[0].target.selector.value).toBe(record.svg_selector);
  });

  test('page id is a string URI', () => {
    const page = build_annotation_page([make_record()], CANVAS_ID);
    expect(typeof page.id).toBe('string');
    expect(page.id.length).toBeGreaterThan(0);
  });
});

// ─── safe_filename ────────────────────────────────────────────────────────────

describe('safe_filename', () => {
  test('converts spaces and special chars to dashes', () => {
    expect(safe_filename('Fort Collins 1901!')).toBe('fort-collins-1901');
  });

  test('strips URL origin', () => {
    expect(safe_filename('https://example.org/canvas/fort-collins')).toBe('canvas-fort-collins');
  });

  test('lowercases the result', () => {
    expect(safe_filename('City Hall')).toBe('city-hall');
  });

  test('falls back to "annotations" for empty input', () => {
    expect(safe_filename('')).toBe('annotations');
    expect(safe_filename(null)).toBe('annotations');
  });

  test('truncates very long labels', () => {
    const long = 'a'.repeat(200);
    expect(safe_filename(long).length).toBeLessThanOrEqual(80);
  });
});
