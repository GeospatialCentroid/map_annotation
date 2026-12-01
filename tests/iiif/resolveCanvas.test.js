/**
 * Tests for src/iiif/resolveCanvas.js
 */

import { resolve_canvases, resolve_default_canvas } from '../../src/iiif/resolveCanvas.js';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const canvas_v3 = (overrides = {}) => ({
  id: 'https://example.org/canvas/1',
  type: 'Canvas',
  label: { en: ['Canvas One'] },
  width: 2000,
  height: 1500,
  items: [],
  ...overrides,
});

const canvas_v2 = (overrides = {}) => ({
  '@id': 'https://example.org/canvas/1',
  '@type': 'sc:Canvas',
  label: 'Canvas One',
  width: 2000,
  height: 1500,
  images: [],
  ...overrides,
});

function parsed_v3(canvases) {
  return {
    api_version: 3,
    raw: {
      '@context': 'http://iiif.io/api/presentation/3/context.json',
      id: 'https://example.org/manifest',
      type: 'Manifest',
      label: { en: ['Test'] },
      items: canvases,
    },
  };
}

function parsed_v2(canvases) {
  return {
    api_version: 2,
    raw: {
      '@context': 'http://iiif.io/api/presentation/2/context.json',
      '@id': 'https://example.org/manifest-v2',
      '@type': 'sc:Manifest',
      label: 'Test',
      sequences: [{ '@type': 'sc:Sequence', canvases }],
    },
  };
}

// ─── resolve_canvases ─────────────────────────────────────────────────────────

describe('resolve_canvases', () => {
  test('returns a single v3 canvas with correct shape', () => {
    const canvases = resolve_canvases(parsed_v3([canvas_v3()]));
    expect(canvases).toHaveLength(1);
    expect(canvases[0]).toMatchObject({
      id: 'https://example.org/canvas/1',
      label: 'Canvas One',
      width: 2000,
      height: 1500,
    });
    expect(canvases[0].raw_canvas).toBeDefined();
  });

  test('returns multiple v3 canvases', () => {
    const canvases = resolve_canvases(
      parsed_v3([
        canvas_v3({ id: 'https://example.org/canvas/1', label: { en: ['First'] } }),
        canvas_v3({ id: 'https://example.org/canvas/2', label: { en: ['Second'] } }),
      ])
    );
    expect(canvases).toHaveLength(2);
    expect(canvases[1].label).toBe('Second');
  });

  test('skips a v3 canvas missing width', () => {
    const canvases = resolve_canvases(
      parsed_v3([
        canvas_v3({ id: 'https://example.org/canvas/good' }),
        canvas_v3({ id: 'https://example.org/canvas/bad', width: undefined }),
      ])
    );
    expect(canvases).toHaveLength(1);
    expect(canvases[0].id).toBe('https://example.org/canvas/good');
  });

  test('skips a v3 canvas missing height', () => {
    const canvases = resolve_canvases(
      parsed_v3([canvas_v3({ id: 'https://example.org/canvas/bad', height: undefined })])
    );
    expect(canvases).toHaveLength(0);
  });

  test('extracts canvases from a v2 manifest sequence', () => {
    const canvases = resolve_canvases(parsed_v2([canvas_v2()]));
    expect(canvases).toHaveLength(1);
    expect(canvases[0]).toMatchObject({
      id: 'https://example.org/canvas/1',
      label: 'Canvas One',
      width: 2000,
      height: 1500,
    });
  });

  test('returns empty array for manifest with empty items', () => {
    const canvases = resolve_canvases(parsed_v3([]));
    expect(canvases).toHaveLength(0);
  });
});

// ─── resolve_default_canvas ───────────────────────────────────────────────────

describe('resolve_default_canvas', () => {
  test('returns first canvas as selected and the full list', () => {
    const parsed = parsed_v3([
      canvas_v3({ id: 'https://example.org/canvas/1', label: { en: ['First'] } }),
      canvas_v3({ id: 'https://example.org/canvas/2', label: { en: ['Second'] } }),
    ]);
    const { selected_canvas, all_canvases } = resolve_default_canvas(parsed);
    expect(selected_canvas.id).toBe('https://example.org/canvas/1');
    expect(all_canvases).toHaveLength(2);
  });

  test('throws ParseError when no usable canvas exists', () => {
    const parsed = parsed_v3([canvas_v3({ width: undefined, height: undefined })]);
    expect(() => resolve_default_canvas(parsed)).toThrow(
      expect.objectContaining({ name: 'ParseError' })
    );
  });

  test('throws ParseError for a manifest with no items array', () => {
    const parsed = {
      api_version: 3,
      raw: {
        '@context': 'http://iiif.io/api/presentation/3/context.json',
        id: 'https://example.org/manifest',
        type: 'Manifest',
        // items intentionally absent
      },
    };
    // No items → empty list → throws
    expect(() => resolve_default_canvas(parsed)).toThrow(
      expect.objectContaining({ name: 'ParseError' })
    );
  });
});
