/**
 * Tests for src/iiif/resolveImageService.js
 */

import {
  resolve_image_service,
  resolve_image_service_from_manifest,
  info_json_url,
} from '../../src/iiif/resolveImageService.js';

// ─── info_json_url helper ─────────────────────────────────────────────────────

describe('info_json_url', () => {
  test('appends /info.json to a bare service URL', () => {
    expect(info_json_url('https://example.org/image-service/1')).toBe(
      'https://example.org/image-service/1/info.json'
    );
  });

  test('does not double-append /info.json', () => {
    expect(info_json_url('https://example.org/image-service/1/info.json')).toBe(
      'https://example.org/image-service/1/info.json'
    );
  });

  test('strips a trailing slash before appending', () => {
    expect(info_json_url('https://example.org/image-service/1/')).toBe(
      'https://example.org/image-service/1/info.json'
    );
  });
});

// ─── Fixtures ─────────────────────────────────────────────────────────────────

function make_v3_canvas(service_obj) {
  return {
    id: 'https://example.org/canvas/1',
    label: 'Test Canvas',
    width: 2000,
    height: 1500,
    raw_canvas: {
      id: 'https://example.org/canvas/1',
      type: 'Canvas',
      width: 2000,
      height: 1500,
      items: [
        {
          id: 'https://example.org/page/1',
          type: 'AnnotationPage',
          items: [
            {
              id: 'https://example.org/anno/1',
              type: 'Annotation',
              motivation: 'painting',
              body: {
                id: 'https://example.org/image1.jpg',
                type: 'Image',
                format: 'image/jpeg',
                service: service_obj ? [service_obj] : [],
              },
              target: 'https://example.org/canvas/1',
            },
          ],
        },
      ],
    },
  };
}

const V3_IMAGE_SERVICE = {
  id: 'https://example.org/image-service/1',
  type: 'ImageService3',
  profile: 'level2',
};

const V2_IMAGE_SERVICE = {
  '@id': 'https://example.org/image-service/v2',
  '@context': 'http://iiif.io/api/image/2/context.json',
  profile: ['http://iiif.io/api/image/2/level2.json'],
};

// ─── resolve_image_service ────────────────────────────────────────────────────

describe('resolve_image_service', () => {
  test('extracts info.json URL from a v3 ImageService3 body', () => {
    const canvas_info = make_v3_canvas(V3_IMAGE_SERVICE);
    const result = resolve_image_service(canvas_info);
    expect(result).toBe('https://example.org/image-service/1/info.json');
  });

  test('extracts info.json URL from a v2 image service by @context', () => {
    const canvas_info = make_v3_canvas(V2_IMAGE_SERVICE);
    const result = resolve_image_service(canvas_info);
    expect(result).toBe('https://example.org/image-service/v2/info.json');
  });

  test('throws MissingImageServiceError when body has no service', () => {
    const canvas_info = make_v3_canvas(null);
    expect(() => resolve_image_service(canvas_info)).toThrow(
      expect.objectContaining({ name: 'MissingImageServiceError' })
    );
  });

  test('throws MissingImageServiceError when annotation pages are empty', () => {
    const canvas_info = {
      id: 'https://example.org/canvas/empty',
      label: 'Empty',
      width: 100,
      height: 100,
      raw_canvas: {
        id: 'https://example.org/canvas/empty',
        type: 'Canvas',
        width: 100,
        height: 100,
        items: [],
      },
    };
    expect(() => resolve_image_service(canvas_info)).toThrow(
      expect.objectContaining({ name: 'MissingImageServiceError' })
    );
  });
});

// ─── resolve_image_service_from_manifest ──────────────────────────────────────

describe('resolve_image_service_from_manifest', () => {
  test('resolves from a v3 canvas with inline service', () => {
    const canvas_info = make_v3_canvas(V3_IMAGE_SERVICE);
    const result = resolve_image_service_from_manifest(canvas_info, 3);
    expect(result).toBe('https://example.org/image-service/1/info.json');
  });

  test('resolves from a v2 canvas using the images[] path', () => {
    const canvas_info = {
      id: 'https://example.org/canvas/v2',
      label: 'V2 Canvas',
      width: 2000,
      height: 1500,
      raw_canvas: {
        '@id': 'https://example.org/canvas/v2',
        '@type': 'sc:Canvas',
        width: 2000,
        height: 1500,
        // v3-style items intentionally absent
        items: [],
        // v2-style images array
        images: [
          {
            '@type': 'oa:Annotation',
            motivation: 'sc:painting',
            resource: {
              '@id': 'https://example.org/image-v2.jpg',
              '@type': 'dctypes:Image',
              service: {
                '@id': 'https://example.org/image-service/v2-only',
                '@context': 'http://iiif.io/api/image/2/context.json',
                profile: ['http://iiif.io/api/image/2/level2.json'],
              },
            },
          },
        ],
      },
    };
    const result = resolve_image_service_from_manifest(canvas_info, 2);
    expect(result).toBe('https://example.org/image-service/v2-only/info.json');
  });

  test('throws MissingImageServiceError when neither v3 nor v2 path yields a service', () => {
    const canvas_info = {
      id: 'https://example.org/canvas/no-service',
      label: 'No Service',
      width: 100,
      height: 100,
      raw_canvas: {
        id: 'https://example.org/canvas/no-service',
        type: 'Canvas',
        width: 100,
        height: 100,
        items: [],
        images: [],
      },
    };
    expect(() => resolve_image_service_from_manifest(canvas_info, 2)).toThrow(
      expect.objectContaining({ name: 'MissingImageServiceError' })
    );
  });
});
