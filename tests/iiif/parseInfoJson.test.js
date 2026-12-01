/**
 * Tests for the info.json direct path in src/iiif/parseManifest.js:
 *   - looks_like_info_json_url
 *   - is_info_json
 *   - parse_info_json
 */

import {
  looks_like_info_json_url,
  is_info_json,
  parse_info_json,
} from '../../src/iiif/parseManifest.js';

// ─── looks_like_info_json_url ─────────────────────────────────────────────────

describe('looks_like_info_json_url', () => {
  test('returns true for a URL ending with /info.json', () => {
    expect(
      looks_like_info_json_url('https://archives.mountainscholar.org/iiif/2/p17393coll70:86/info.json')
    ).toBe(true);
  });

  test('returns true for a bare info.json path', () => {
    expect(looks_like_info_json_url('https://example.org/image-service/info.json')).toBe(true);
  });

  test('returns false for a manifest URL', () => {
    expect(
      looks_like_info_json_url('https://iiif.io/api/cookbook/recipe/0001-mvm-image/manifest.json')
    ).toBe(false);
  });

  test('returns false for a plain image URL', () => {
    expect(looks_like_info_json_url('https://example.org/images/photo.jpg')).toBe(false);
  });

  test('returns false for an invalid URL', () => {
    expect(looks_like_info_json_url('not-a-url')).toBe(false);
  });
});

// ─── is_info_json ─────────────────────────────────────────────────────────────

describe('is_info_json', () => {
  test('returns true for Image API 2 @context', () => {
    expect(
      is_info_json({ '@context': 'http://iiif.io/api/image/2/context.json', width: 2000, height: 1500 })
    ).toBe(true);
  });

  test('returns true for Image API 3 @context', () => {
    expect(
      is_info_json({ '@context': 'http://iiif.io/api/image/3/context.json', width: 2000, height: 1500 })
    ).toBe(true);
  });

  test('returns true for ImageService3 type with dimensions', () => {
    expect(is_info_json({ type: 'ImageService3', width: 2000, height: 1500 })).toBe(true);
  });

  test('returns false for a Presentation API 3 manifest context', () => {
    expect(
      is_info_json({ '@context': 'http://iiif.io/api/presentation/3/context.json', type: 'Manifest' })
    ).toBe(false);
  });

  test('returns false for an empty object', () => {
    expect(is_info_json({})).toBe(false);
  });
});

// ─── parse_info_json ──────────────────────────────────────────────────────────

const VALID_INFO_JSON_V2 = {
  '@context': 'http://iiif.io/api/image/2/context.json',
  '@id': 'https://example.org/iiif/2/image1',
  'type': 'iiif:Image',
  'width': 3000,
  'height': 2000,
  'profile': ['http://iiif.io/api/image/2/level2.json'],
};

const VALID_INFO_JSON_V3 = {
  '@context': 'http://iiif.io/api/image/3/context.json',
  'id': 'https://example.org/iiif/3/image1',
  'type': 'ImageService3',
  'width': 4000,
  'height': 3000,
  'profile': 'level2',
};

function make_fetch_ok(body) {
  return jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: jest.fn().mockResolvedValue(body),
  });
}

describe('parse_info_json', () => {
  afterEach(() => {
    if (global.fetch?.mockReset) global.fetch.mockReset();
  });

  test('parses a v2 info.json and returns correct canvas dimensions', async () => {
    global.fetch = make_fetch_ok(VALID_INFO_JSON_V2);
    const result = await parse_info_json('https://example.org/iiif/2/image1/info.json');

    expect(result.is_direct_image).toBe(true);
    expect(result.canvas_info.width).toBe(3000);
    expect(result.canvas_info.height).toBe(2000);
    expect(result.canvas_info.label).toBe('');
    expect(result.label).toBe('');
  });

  test('parses a v3 info.json and returns correct canvas dimensions', async () => {
    global.fetch = make_fetch_ok(VALID_INFO_JSON_V3);
    const result = await parse_info_json('https://example.org/iiif/3/image1/info.json');

    expect(result.is_direct_image).toBe(true);
    expect(result.canvas_info.width).toBe(4000);
    expect(result.canvas_info.height).toBe(3000);
  });

  test('info_json_url is derived from the service id, not the input URL', async () => {
    global.fetch = make_fetch_ok(VALID_INFO_JSON_V2);
    const result = await parse_info_json('https://example.org/iiif/2/image1/info.json');
    // @id in VALID_INFO_JSON_V2 is 'https://example.org/iiif/2/image1' (no /info.json)
    expect(result.info_json_url).toBe('https://example.org/iiif/2/image1/info.json');
  });

  test('manifest_id equals the info_json_url', async () => {
    global.fetch = make_fetch_ok(VALID_INFO_JSON_V2);
    const result = await parse_info_json('https://example.org/iiif/2/image1/info.json');
    expect(result.manifest_id).toBe(result.info_json_url);
  });

  test('throws ParseError when response is not an info.json', async () => {
    global.fetch = make_fetch_ok({
      '@context': 'http://iiif.io/api/presentation/3/context.json',
      type: 'Manifest',
    });
    await expect(
      parse_info_json('https://example.org/something/info.json')
    ).rejects.toMatchObject({ name: 'ParseError' });
  });

  test('throws MissingImageServiceError when info.json has no width/height', async () => {
    global.fetch = make_fetch_ok({
      '@context': 'http://iiif.io/api/image/2/context.json',
      '@id': 'https://example.org/iiif/2/image1',
    });
    await expect(
      parse_info_json('https://example.org/iiif/2/image1/info.json')
    ).rejects.toMatchObject({ name: 'MissingImageServiceError' });
  });

  test('throws CorsError when fetch rejects with TypeError', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(
      parse_info_json('https://example.org/cors-blocked/info.json')
    ).rejects.toMatchObject({ name: 'CorsError' });
  });
});
