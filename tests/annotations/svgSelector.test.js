/**
 * Tests for src/annotations/svgSelector.js
 */

import {
  point_to_svg_selector,
  line_to_svg_selector,
  polygon_to_svg_selector,
  parse_svg_selector,
  remove_closing_point,
  validate_svg_safety,
} from '../../src/annotations/svgSelector.js';

const W = 2000;
const H = 1500;

// ─── Serialisation ────────────────────────────────────────────────────────────

describe('point_to_svg_selector', () => {
  test('produces valid SVG with correct circle attributes', () => {
    const svg = point_to_svg_selector({ x: 450, y: 300 }, W, H);
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain(`viewBox="0 0 ${W} ${H}"`);
    expect(svg).toContain('cx="450"');
    expect(svg).toContain('cy="300"');
    expect(svg).toContain('<circle');
  });

  test('rounds fractional coordinates', () => {
    const svg = point_to_svg_selector({ x: 450.6, y: 300.4 }, W, H);
    expect(svg).toContain('cx="451"');
    expect(svg).toContain('cy="300"');
  });
});

describe('line_to_svg_selector', () => {
  const pixels = [{ x: 100, y: 200 }, { x: 300, y: 400 }, { x: 500, y: 600 }];

  test('produces a polyline with correct points', () => {
    const svg = line_to_svg_selector(pixels, W, H);
    expect(svg).toContain('<polyline');
    expect(svg).toContain('100,200 300,400 500,600');
    expect(svg).toContain(`viewBox="0 0 ${W} ${H}"`);
  });
});

describe('polygon_to_svg_selector', () => {
  const pixels = [
    { x: 450, y: 300 },
    { x: 650, y: 300 },
    { x: 650, y: 450 },
    { x: 450, y: 450 },
  ];

  test('produces a polygon with correct points', () => {
    const svg = polygon_to_svg_selector(pixels, W, H);
    expect(svg).toContain('<polygon');
    expect(svg).toContain('450,300 650,300 650,450 450,450');
  });

  test('strips a repeated closing point from Leaflet', () => {
    const closed = [...pixels, { x: 450, y: 300 }]; // Leaflet closes ring
    const svg = polygon_to_svg_selector(closed, W, H);
    // The first point should not appear twice
    const count = (svg.match(/450,300/g) ?? []).length;
    expect(count).toBe(1);
  });
});

describe('remove_closing_point', () => {
  test('removes duplicate closing point', () => {
    const pts = [{ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 1, y: 2 }];
    expect(remove_closing_point(pts)).toHaveLength(2);
  });

  test('leaves ring unchanged when last !== first', () => {
    const pts = [{ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 5, y: 6 }];
    expect(remove_closing_point(pts)).toHaveLength(3);
  });

  test('handles single point', () => {
    expect(remove_closing_point([{ x: 1, y: 2 }])).toHaveLength(1);
  });
});

// ─── Parsing ──────────────────────────────────────────────────────────────────

describe('parse_svg_selector — point', () => {
  test('parses a circle selector', () => {
    const svg = point_to_svg_selector({ x: 450, y: 300 }, W, H);
    const result = parse_svg_selector(svg);
    expect(result.type).toBe('point');
    expect(result.pixels).toHaveLength(1);
    expect(result.pixels[0]).toEqual({ x: 450, y: 300 });
  });
});

describe('parse_svg_selector — linestring', () => {
  test('parses a polyline selector', () => {
    const pixels = [{ x: 100, y: 200 }, { x: 300, y: 400 }];
    const svg = line_to_svg_selector(pixels, W, H);
    const result = parse_svg_selector(svg);
    expect(result.type).toBe('linestring');
    expect(result.pixels).toEqual(pixels);
  });
});

describe('parse_svg_selector — polygon', () => {
  test('parses a polygon selector', () => {
    const pixels = [
      { x: 450, y: 300 },
      { x: 650, y: 300 },
      { x: 650, y: 450 },
      { x: 450, y: 450 },
    ];
    const svg = polygon_to_svg_selector(pixels, W, H);
    const result = parse_svg_selector(svg);
    expect(result.type).toBe('polygon');
    expect(result.pixels).toEqual(pixels);
  });
});

describe('parse_svg_selector — round-trip', () => {
  test('point serialise → parse returns original coords', () => {
    const original = { x: 723, y: 841 };
    const { pixels } = parse_svg_selector(point_to_svg_selector(original, W, H));
    expect(pixels[0]).toEqual(original);
  });

  test('linestring serialise → parse returns original coords', () => {
    const original = [{ x: 10, y: 20 }, { x: 30, y: 40 }, { x: 50, y: 60 }];
    const { pixels } = parse_svg_selector(line_to_svg_selector(original, W, H));
    expect(pixels).toEqual(original);
  });

  test('polygon serialise → parse returns original coords (no closing point)', () => {
    const original = [
      { x: 450, y: 300 },
      { x: 650, y: 300 },
      { x: 650, y: 450 },
      { x: 450, y: 450 },
    ];
    const { pixels } = parse_svg_selector(polygon_to_svg_selector(original, W, H));
    expect(pixels).toEqual(original);
  });
});

describe('parse_svg_selector — errors', () => {
  test('throws on empty string', () => {
    expect(() => parse_svg_selector('')).toThrow();
  });

  test('throws on malformed XML', () => {
    expect(() => parse_svg_selector('<svg><unclosed')).toThrow();
  });

  test('throws when no recognised geometry element is present', () => {
    expect(() =>
      parse_svg_selector('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>')
    ).toThrow();
  });

  test('throws on SVG with script element', () => {
    expect(() =>
      parse_svg_selector('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')
    ).toThrow();
  });

  test('throws on SVG with event handler attribute', () => {
    expect(() =>
      parse_svg_selector('<svg xmlns="http://www.w3.org/2000/svg"><circle onclick="alert(1)" cx="10" cy="10" r="5"/></svg>')
    ).toThrow();
  });
});

// ─── validate_svg_safety ─────────────────────────────────────────────────────

describe('validate_svg_safety', () => {
  test('passes clean SVG', () => {
    expect(() =>
      validate_svg_safety('<svg xmlns="http://www.w3.org/2000/svg"><circle cx="10" cy="10" r="5"/></svg>')
    ).not.toThrow();
  });

  test('rejects javascript: href', () => {
    expect(() => validate_svg_safety('<svg><a href="javascript:void(0)"/></svg>')).toThrow();
  });

  test('rejects foreignObject', () => {
    expect(() => validate_svg_safety('<svg><foreignObject/></svg>')).toThrow();
  });
});
