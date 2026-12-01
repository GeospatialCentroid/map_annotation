/**
 * Tests for src/annotations/createAnnotation.js
 */

import { record_to_annotation } from '../../src/annotations/createAnnotation.js';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

function base_record(overrides = {}) {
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
    transcription: '',
    description: '',
    category: '',
    tags: '',
    ref_url: '',
    ...overrides,
  };
}

// ─── Structure ────────────────────────────────────────────────────────────────

describe('record_to_annotation — structure', () => {
  test('sets the W3C @context', () => {
    const ann = record_to_annotation(base_record());
    expect(ann['@context']).toBe('http://www.w3.org/ns/anno.jsonld');
  });

  test('type is Annotation', () => {
    expect(record_to_annotation(base_record()).type).toBe('Annotation');
  });

  test('motivation is supplementing', () => {
    expect(record_to_annotation(base_record()).motivation).toBe('supplementing');
  });

  test('preserves annotation id', () => {
    const record = base_record({ id: 'https://example.org/annotations/abc-123' });
    expect(record_to_annotation(record).id).toBe('https://example.org/annotations/abc-123');
  });

  test('preserves created and modified timestamps', () => {
    const ann = record_to_annotation(base_record());
    expect(ann.created).toBe('2026-01-15T18:30:00Z');
    expect(ann.modified).toBe('2026-01-15T18:45:00Z');
  });
});

// ─── Target ───────────────────────────────────────────────────────────────────

describe('record_to_annotation — target', () => {
  test('target is a SpecificResource', () => {
    const ann = record_to_annotation(base_record());
    expect(ann.target.type).toBe('SpecificResource');
  });

  test('target source is the canvas id', () => {
    const ann = record_to_annotation(base_record());
    expect(ann.target.source).toBe('https://example.org/canvas/1');
  });

  test('selector type is SvgSelector', () => {
    const ann = record_to_annotation(base_record());
    expect(ann.target.selector.type).toBe('SvgSelector');
  });

  test('selector value contains the original svg_selector string', () => {
    const record = base_record();
    const ann = record_to_annotation(record);
    expect(ann.target.selector.value).toBe(record.svg_selector);
  });
});

// ─── Bodies ───────────────────────────────────────────────────────────────────

describe('record_to_annotation — body', () => {
  test('body is empty when no text fields are set', () => {
    const ann = record_to_annotation(base_record());
    expect(ann.body).toEqual([]);
  });

  test('transcription produces a transcribing TextualBody in text/plain', () => {
    const ann = record_to_annotation(base_record({ transcription: 'CITY HALL' }));
    const body = ann.body.find((b) => b.purpose === 'transcribing');
    expect(body).toBeDefined();
    expect(body.value).toBe('CITY HALL');
    expect(body.format).toBe('text/plain');
    expect(body.type).toBe('TextualBody');
  });

  test('description produces a describing TextualBody in text/html', () => {
    const html = '<p>Historic building.</p>';
    const ann = record_to_annotation(base_record({ description: html }));
    const html_body = ann.body.find((b) => b.purpose === 'describing' && b.format === 'text/html');
    const plain_body = ann.body.find((b) => b.purpose === 'describing' && b.format === 'text/plain');
    expect(html_body).toBeDefined();
    expect(html_body.value).toBe(html);
    expect(plain_body).toBeDefined();
    expect(plain_body.value).toBe('Historic building.');
  });

  test('transcription and description produce separate bodies', () => {
    const ann = record_to_annotation(
      base_record({ transcription: 'CITY HALL', description: '<p>Historic.</p>' })
    );
    // transcribing + describing (plain) + describing (html) = 3
    expect(ann.body.length).toBeGreaterThanOrEqual(3);
    const purposes = ann.body.map((b) => b.purpose);
    expect(purposes).toContain('transcribing');
    expect(purposes).toContain('describing');
  });

  test('category produces a classifying TextualBody', () => {
    const ann = record_to_annotation(base_record({ category: 'transcribing' }));
    const body = ann.body.find((b) => b.purpose === 'classifying');
    expect(body).toBeDefined();
    expect(body.value).toBe('transcribing');
  });

  test('tags are split by comma into separate tagging bodies', () => {
    const ann = record_to_annotation(base_record({ tags: 'building, civic, 1901' }));
    const tag_bodies = ann.body.filter((b) => b.purpose === 'tagging');
    expect(tag_bodies).toHaveLength(3);
    expect(tag_bodies.map((b) => b.value)).toEqual(['building', 'civic', '1901']);
  });

  test('ref_url produces a linking TextualBody', () => {
    const ann = record_to_annotation(
      base_record({ ref_url: 'https://example.org/catalogue/001' })
    );
    const body = ann.body.find((b) => b.purpose === 'linking');
    expect(body).toBeDefined();
    expect(body.value).toBe('https://example.org/catalogue/001');
  });

  test('annotation with only description and no transcription is valid', () => {
    const ann = record_to_annotation(base_record({ description: '<p>Notes only.</p>' }));
    // plain + html = 2 describing bodies
    expect(ann.body.length).toBeGreaterThanOrEqual(1);
    expect(ann.body.some((b) => b.purpose === 'describing')).toBe(true);
  });

  test('annotation with only transcription and no description is valid', () => {
    const ann = record_to_annotation(base_record({ transcription: 'Main Street' }));
    expect(ann.body).toHaveLength(1);
    expect(ann.body[0].purpose).toBe('transcribing');
  });

  test('empty-ish description tag <p></p> is excluded from body', () => {
    const ann = record_to_annotation(base_record({ description: '<p></p>' }));
    expect(ann.body.find((b) => b.purpose === 'describing')).toBeUndefined();
  });
});

// ─── ID preservation after edit ───────────────────────────────────────────────

describe('record_to_annotation — id preservation', () => {
  test('id does not change when geometry is updated', () => {
    const original_id = 'https://example.org/annotations/stable-001';
    const record = base_record({ id: original_id });

    // Simulate a geometry update (pixels change, id must not)
    const edited = {
      ...record,
      pixels: [{ x: 500, y: 350 }, { x: 700, y: 350 }, { x: 700, y: 500 }, { x: 500, y: 500 }],
      modified: '2026-01-15T19:00:00Z',
    };

    const ann = record_to_annotation(edited);
    expect(ann.id).toBe(original_id);
  });

  test('modified is updated when geometry changes but created is not', () => {
    const record = base_record({
      created: '2026-01-15T18:30:00Z',
      modified: '2026-01-15T19:00:00Z',
    });
    const ann = record_to_annotation(record);
    expect(ann.created).toBe('2026-01-15T18:30:00Z');
    expect(ann.modified).toBe('2026-01-15T19:00:00Z');
    expect(ann.created).not.toBe(ann.modified);
  });
});
