/**
 * Tests for src/iiif/parseManifest.js
 */

import {
  is_valid_manifest_url,
  detect_api_version,
  extract_label,
  parse_manifest,
} from '../../src/iiif/parseManifest.js';

// ─── is_valid_manifest_url ────────────────────────────────────────────────────

describe('is_valid_manifest_url', () => {
  test('accepts a valid https URL', () => {
    expect(is_valid_manifest_url('https://example.org/manifest.json')).toBe(true);
  });

  test('accepts http for local development', () => {
    expect(is_valid_manifest_url('http://localhost:3000/manifest.json')).toBe(true);
  });

  test('rejects an empty string', () => {
    expect(is_valid_manifest_url('')).toBe(false);
  });

  test('rejects a bare hostname', () => {
    expect(is_valid_manifest_url('example.org/manifest.json')).toBe(false);
  });

  test('rejects a javascript: URL', () => {
    expect(is_valid_manifest_url('javascript:alert(1)')).toBe(false);
  });

  test('rejects null', () => {
    expect(is_valid_manifest_url(null)).toBe(false);
  });

  test('rejects a file:// URL', () => {
    expect(is_valid_manifest_url('file:///tmp/manifest.json')).toBe(false);
  });
});

// ─── detect_api_version ───────────────────────────────────────────────────────

describe('detect_api_version', () => {
  test('detects version 3 from presentation/3 context', () => {
    expect(
      detect_api_version({
        '@context': 'http://iiif.io/api/presentation/3/context.json',
      })
    ).toBe(3);
  });

  test('detects version 2 from presentation/2 context', () => {
    expect(
      detect_api_version({
        '@context': 'http://iiif.io/api/presentation/2/context.json',
      })
    ).toBe(2);
  });

  test('detects version 3 when context is an array containing the v3 string', () => {
    expect(
      detect_api_version({
        '@context': [
          'http://www.w3.org/ns/anno.jsonld',
          'http://iiif.io/api/presentation/3/context.json',
        ],
      })
    ).toBe(3);
  });

  test('returns null when @context is missing', () => {
    expect(detect_api_version({})).toBeNull();
  });

  test('returns null for an unrecognised context string', () => {
    expect(detect_api_version({ '@context': 'https://schema.org/' })).toBeNull();
  });
});

// ─── extract_label ────────────────────────────────────────────────────────────

describe('extract_label', () => {
  test('returns a plain string unchanged', () => {
    expect(extract_label('Fort Collins 1901')).toBe('Fort Collins 1901');
  });

  test('extracts from a v3 LanguageMap with English key', () => {
    expect(extract_label({ en: ['Fort Collins 1901'] })).toBe('Fort Collins 1901');
  });

  test('falls back to any language if en is absent', () => {
    expect(extract_label({ fr: ['Paris 1900'] })).toBe('Paris 1900');
  });

  test('returns empty string for null', () => {
    expect(extract_label(null)).toBe('');
  });

  test('returns empty string for undefined', () => {
    expect(extract_label(undefined)).toBe('');
  });

  test('returns empty string for empty LanguageMap', () => {
    expect(extract_label({})).toBe('');
  });
});

// ─── parse_manifest (integration with fetch mock) ────────────────────────────

const VALID_V3_MANIFEST = {
  '@context': 'http://iiif.io/api/presentation/3/context.json',
  id: 'https://example.org/manifest',
  type: 'Manifest',
  label: { en: ['Test v3 Manifest'] },
  items: [],
};

const VALID_V2_MANIFEST = {
  '@context': 'http://iiif.io/api/presentation/2/context.json',
  '@id': 'https://example.org/manifest-v2',
  '@type': 'sc:Manifest',
  label: 'Test v2 Manifest',
  sequences: [],
};

function make_fetch_mock(body, options = {}) {
  return jest.fn().mockResolvedValue({
    ok: options.ok ?? true,
    status: options.status ?? 200,
    statusText: options.statusText ?? 'OK',
    json: jest.fn().mockResolvedValue(body),
  });
}

describe('parse_manifest', () => {
  afterEach(() => {
    if (global.fetch && global.fetch.mockRestore) {
      global.fetch.mockRestore();
    }
  });

  test('rejects an invalid URL', async () => {
    await expect(parse_manifest('not-a-url')).rejects.toMatchObject({
      name: 'ValidationError',
    });
  });

  test('rejects a javascript: URL', async () => {
    await expect(parse_manifest('javascript:void(0)')).rejects.toMatchObject({
      name: 'ValidationError',
    });
  });

  test('parses a valid v3 manifest', async () => {
    global.fetch = make_fetch_mock(VALID_V3_MANIFEST);
    const result = await parse_manifest('https://example.org/manifest.json');
    expect(result.api_version).toBe(3);
    expect(result.label).toBe('Test v3 Manifest');
    expect(result.manifest_id).toBe('https://example.org/manifest');
    expect(result.raw).toEqual(VALID_V3_MANIFEST);
  });

  test('parses a valid v2 manifest', async () => {
    global.fetch = make_fetch_mock(VALID_V2_MANIFEST);
    const result = await parse_manifest('https://example.org/manifest-v2.json');
    expect(result.api_version).toBe(2);
    expect(result.label).toBe('Test v2 Manifest');
    expect(result.manifest_id).toBe('https://example.org/manifest-v2');
  });

  test('throws NetworkError on HTTP 404', async () => {
    global.fetch = make_fetch_mock(null, { ok: false, status: 404, statusText: 'Not Found' });
    await expect(parse_manifest('https://example.org/missing.json')).rejects.toMatchObject({
      name: 'NetworkError',
      status: 404,
    });
  });

  test('throws CorsError when fetch rejects with TypeError', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(parse_manifest('https://example.org/cors-blocked.json')).rejects.toMatchObject({
      name: 'CorsError',
    });
  });

  test('throws ParseError when response is not valid JSON', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: jest.fn().mockRejectedValue(new SyntaxError('Unexpected token')),
    });
    await expect(parse_manifest('https://example.org/not-json.txt')).rejects.toMatchObject({
      name: 'ParseError',
    });
  });

  test('throws UnsupportedManifestError for unknown @context', async () => {
    global.fetch = make_fetch_mock({
      '@context': 'https://schema.org/',
      type: 'Manifest',
    });
    await expect(parse_manifest('https://example.org/schema.json')).rejects.toMatchObject({
      name: 'UnsupportedManifestError',
    });
  });

  test('throws ParseError when resource type is Collection not Manifest', async () => {
    global.fetch = make_fetch_mock({
      '@context': 'http://iiif.io/api/presentation/3/context.json',
      type: 'Collection',
      id: 'https://example.org/collection',
    });
    await expect(parse_manifest('https://example.org/collection.json')).rejects.toMatchObject({
      name: 'ParseError',
    });
  });
});
