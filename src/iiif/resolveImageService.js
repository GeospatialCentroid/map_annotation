/**
 * resolveImageService.js
 *
 * Extracts the IIIF Image API service info.json URL from a canvas body.
 * The leaflet-iiif plugin requires a direct info.json URL.
 *
 * Supports Image API 1.1, 2.x, and 3.x service objects from both
 * Presentation API 2 and 3 manifests.
 */

import { missing_image_service_error } from '../utils/errors.js';

// Known IIIF Image API context/profile strings we recognise.
const IMAGE_API_CONTEXTS = [
  'http://iiif.io/api/image/1/context.json',
  'http://iiif.io/api/image/2/context.json',
  'http://library.stanford.edu/iiif/image-api/1.1/context.json',
  'http://iiif.io/api/image/3/context.json',
];

const IMAGE_API_TYPES = ['ImageService1', 'ImageService2', 'ImageService3', 'iiif:ImageApiService'];

const IMAGE_API_PROFILES = [
  'http://iiif.io/api/image/1/',
  'http://iiif.io/api/image/2/',
  'http://iiif.io/api/image/3/',
  'http://library.stanford.edu/iiif/image-api/1.1',
];

/**
 * Returns true if the service object looks like a IIIF Image API service.
 */
function is_image_service(svc) {
  if (!svc || typeof svc !== 'object') return false;

  const type = svc.type ?? svc['@type'] ?? '';
  if (IMAGE_API_TYPES.some((t) => type === t || type.includes(t))) return true;

  const ctx = svc['@context'] ?? '';
  if (IMAGE_API_CONTEXTS.some((c) => ctx === c)) return true;

  const profile = Array.isArray(svc.profile) ? svc.profile[0] : (svc.profile ?? '');
  if (typeof profile === 'string' && IMAGE_API_PROFILES.some((p) => profile.startsWith(p))) {
    return true;
  }

  return false;
}

/**
 * Given a service object, return its base URL (without /info.json).
 */
function service_base_url(svc) {
  return (svc.id ?? svc['@id'] ?? '').replace(/\/info\.json$/, '');
}

/**
 * Given a service base URL (with or without a trailing /info.json), return
 * the canonical info.json URL.
 */
export function info_json_url(base_url) {
  const stripped = base_url.replace(/\/info\.json$/, '').replace(/\/$/, '');
  return stripped + '/info.json';
}

/**
 * Walks a service value (object, array, or nested) and returns the first
 * recognised IIIF Image API service object found.
 */
function find_image_service(service_value) {
  if (!service_value) return null;

  const candidates = Array.isArray(service_value) ? service_value : [service_value];

  for (const svc of candidates) {
    if (is_image_service(svc)) return svc;

    // Some manifests nest services under a `service` key
    if (svc && typeof svc === 'object') {
      const nested = find_image_service(svc.service);
      if (nested) return nested;
    }
  }
  return null;
}

/**
 * Extracts the painting annotation body from a canvas body value.
 * Handles both single-object and array forms.
 */
function painting_bodies(body_value) {
  if (!body_value) return [];
  const items = Array.isArray(body_value) ? body_value : [body_value];
  return items.filter((b) => b && b.type !== 'Choice');
}

/**
 * Resolves the IIIF Image API info.json URL from a normalised canvas object.
 *
 * The canvas_info shape is what resolveCanvas.js produces:
 *   { id, label, width, height, raw_canvas }
 *
 * Returns the info.json URL string.
 * Throws missing_image_service_error if no usable service is found.
 */
export function resolve_image_service(canvas_info) {
  const { id: canvas_id, raw_canvas } = canvas_info;

  // Walk painting annotations to find a body with a service
  const annotation_pages = raw_canvas.items ?? [];

  for (const page of annotation_pages) {
    const annotations = page.items ?? [];
    for (const anno of annotations) {
      const motivation = anno.motivation ?? '';
      if (motivation !== 'painting' && motivation !== 'sc:painting') continue;

      const bodies = painting_bodies(anno.body);
      for (const body of bodies) {
        if (!body.service) continue;
        const svc = find_image_service(body.service);
        if (svc) {
          const base = service_base_url(svc);
          if (base) return info_json_url(base);
        }
      }
    }
  }

  throw new missing_image_service_error(canvas_id);
}

/**
 * Convenience: given the raw manifest and canvas_info, resolve the info.json URL.
 * This variant also handles v2 manifests where the resource lives under
 * canvas.images[].resource.service.
 */
export function resolve_image_service_from_manifest(canvas_info, _api_version) {
  const { id: canvas_id, raw_canvas } = canvas_info;

  // Try v3 path first
  try {
    return resolve_image_service(canvas_info);
  } catch {
    // Fall through to v2 path
  }

  // v2: canvas.images[] array
  const images = raw_canvas.images ?? [];
  for (const img of images) {
    const resource = img.resource ?? img['@resource'];
    if (!resource) continue;
    const svc = find_image_service(resource.service ?? resource['@service']);
    if (svc) {
      const base = service_base_url(svc);
      if (base) return info_json_url(base);
    }
  }

  throw new missing_image_service_error(canvas_id);
}
