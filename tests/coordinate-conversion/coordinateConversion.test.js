/**
 * Tests for src/annotations/coordinateConversion.js
 *
 * Verifies the round-trip between image-pixel coordinates and
 * Leaflet CRS.Simple LatLng values, and covers all four conversion functions.
 */

import {
  pixel_to_latlng,
  latlng_to_pixel,
  latlngs_to_pixels,
  pixels_to_latlngs,
} from '../../src/annotations/coordinateConversion.js';

const CANVAS_HEIGHT = 1500;
const CANVAS_WIDTH = 2000;

// ─── pixel_to_latlng ──────────────────────────────────────────────────────────

describe('pixel_to_latlng', () => {
  test('top-left pixel (0,0) maps to lat=canvas_height, lng=0', () => {
    const result = pixel_to_latlng(0, 0, CANVAS_HEIGHT);
    expect(result).toEqual({ lat: CANVAS_HEIGHT, lng: 0 });
  });

  test('bottom-right pixel maps to lat=0, lng=canvas_width', () => {
    const result = pixel_to_latlng(CANVAS_WIDTH, CANVAS_HEIGHT, CANVAS_HEIGHT);
    expect(result).toEqual({ lat: 0, lng: CANVAS_WIDTH });
  });

  test('centre pixel maps correctly', () => {
    const result = pixel_to_latlng(1000, 750, CANVAS_HEIGHT);
    expect(result).toEqual({ lat: 750, lng: 1000 });
  });

  test('arbitrary pixel (450, 300)', () => {
    const result = pixel_to_latlng(450, 300, CANVAS_HEIGHT);
    expect(result).toEqual({ lat: 1200, lng: 450 });
  });
});

// ─── latlng_to_pixel ──────────────────────────────────────────────────────────

describe('latlng_to_pixel', () => {
  test('lat=canvas_height, lng=0 maps to top-left pixel (0,0)', () => {
    const result = latlng_to_pixel({ lat: CANVAS_HEIGHT, lng: 0 }, CANVAS_HEIGHT);
    expect(result).toEqual({ x: 0, y: 0 });
  });

  test('lat=0, lng=canvas_width maps to bottom-right pixel', () => {
    const result = latlng_to_pixel({ lat: 0, lng: CANVAS_WIDTH }, CANVAS_HEIGHT);
    expect(result).toEqual({ x: CANVAS_WIDTH, y: CANVAS_HEIGHT });
  });

  test('centre latlng maps to centre pixel', () => {
    const result = latlng_to_pixel({ lat: 750, lng: 1000 }, CANVAS_HEIGHT);
    expect(result).toEqual({ x: 1000, y: 750 });
  });
});

// ─── Round-trip ───────────────────────────────────────────────────────────────

describe('coordinate round-trip', () => {
  const test_points = [
    { x: 0, y: 0 },
    { x: CANVAS_WIDTH, y: CANVAS_HEIGHT },
    { x: 450, y: 300 },
    { x: 650, y: 450 },
    { x: 1, y: 1 },
    { x: 1999, y: 1499 },
  ];

  test.each(test_points)(
    'pixel (%o) round-trips through latlng without loss',
    ({ x, y }) => {
      const latlng = pixel_to_latlng(x, y, CANVAS_HEIGHT);
      const result = latlng_to_pixel(latlng, CANVAS_HEIGHT);
      expect(result).toEqual({ x, y });
    }
  );
});

// ─── Array helpers ────────────────────────────────────────────────────────────

describe('pixels_to_latlngs and latlngs_to_pixels', () => {
  const pixels = [
    { x: 0, y: 0 },
    { x: 450, y: 300 },
    { x: 650, y: 450 },
  ];

  test('pixels_to_latlngs converts every point', () => {
    const result = pixels_to_latlngs(pixels, CANVAS_HEIGHT);
    expect(result).toHaveLength(3);
    expect(result[0]).toEqual({ lat: CANVAS_HEIGHT, lng: 0 });
    expect(result[1]).toEqual({ lat: 1200, lng: 450 });
  });

  test('latlngs_to_pixels is the inverse of pixels_to_latlngs', () => {
    const latlngs = pixels_to_latlngs(pixels, CANVAS_HEIGHT);
    const recovered = latlngs_to_pixels(latlngs, CANVAS_HEIGHT);
    expect(recovered).toEqual(pixels);
  });

  test('round-trips a polygon ring correctly', () => {
    const polygon_pixels = [
      { x: 450, y: 300 },
      { x: 650, y: 300 },
      { x: 650, y: 450 },
      { x: 450, y: 450 },
    ];
    const latlngs = pixels_to_latlngs(polygon_pixels, CANVAS_HEIGHT);
    const recovered = latlngs_to_pixels(latlngs, CANVAS_HEIGHT);
    expect(recovered).toEqual(polygon_pixels);
  });
});

// ─── Coordinate convention: Leaflet y-axis is inverted ───────────────────────

describe('Leaflet y-axis inversion', () => {
  test('a pixel lower on the image has a smaller lat value', () => {
    // pixel (0, 100) is lower than (0, 50) on the image
    const upper = pixel_to_latlng(0, 50, CANVAS_HEIGHT);
    const lower = pixel_to_latlng(0, 100, CANVAS_HEIGHT);
    expect(upper.lat).toBeGreaterThan(lower.lat);
  });

  test('a pixel further right has a larger lng value', () => {
    const left = pixel_to_latlng(100, 0, CANVAS_HEIGHT);
    const right = pixel_to_latlng(200, 0, CANVAS_HEIGHT);
    expect(right.lng).toBeGreaterThan(left.lng);
  });
});
