/**
 * parseManifest.js
 *
 * Fetches and normalises a IIIF Presentation API 2.x or 3.x manifest into a
 * stable internal shape that the rest of the application consumes.
 *
 * Returns:
 *   {
 *     label: string,
 *     manifest_id: string,
 *     api_version: 2 | 3,
 *     raw: object          // original parsed JSON, kept for diagnostics
 *   }
 *
 * Throws typed errors from utils/errors.js for every recoverable failure.
 */

import {
  network_error,
  cors_error,
  parse_error,
  unsupported_manifest_error,
  validation_error,
  missing_image_service_error,
} from '../utils/errors.js';

// Image API context strings — used to detect info.json URLs
const IMAGE_API_CONTEXTS = [
  'http://iiif.io/api/image/1/context.json',
  'http://iiif.io/api/image/2/context.json',
  'http://iiif.io/api/image/3/context.json',
  'http://library.stanford.edu/iiif/image-api/1.1/context.json',
];

// ─── URL validation ──────────────────────────────────────────────────────────

/**
 * Returns true if the value is a syntactically valid HTTP(S) URL.
 * HTTP is accepted for local development; production manifests should use HTTPS.
 */
export function is_valid_manifest_url(value) {
  if (typeof value !== 'string' || value.trim() === '') return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

// ─── Version detection ────────────────────────────────────────────────────────

/**
 * Returns 2, 3, or null from the raw parsed manifest object.
 */
export function detect_api_version(raw) {
  const ctx = raw['@context'];
  if (!ctx) return null;

  const contexts = Array.isArray(ctx) ? ctx : [ctx];

  for (const c of contexts) {
    if (typeof c !== 'string') continue;
    if (c.includes('presentation/3')) return 3;
    if (c.includes('presentation/2')) return 2;
    // Presentation 2.0 used the shared context
    if (c === 'http://iiif.io/api/shared/context.json') return 2;
  }
  return null;
}

// ─── Label extraction ─────────────────────────────────────────────────────────

/**
 * Extracts a plain string label from either a v2 string/object or a
 * v3 LanguageMap ({ en: ['...'] }).
 */
export function extract_label(label_value) {
  if (!label_value) return '';
  if (typeof label_value === 'string') return label_value;
  if (typeof label_value === 'object') {
    // v3 LanguageMap: take the first value from any language key
    for (const lang of ['en', 'none', ...Object.keys(label_value)]) {
      const values = label_value[lang];
      if (Array.isArray(values) && values.length > 0) return String(values[0]);
    }
  }
  return '';
}

// ─── Fetch ────────────────────────────────────────────────────────────────────

/**
 * Fetches a manifest URL and returns the parsed JSON.
 * Distinguishes CORS failures, non-OK HTTP responses, and JSON parse errors.
 */
async function fetch_manifest_json(url) {
  let response;
  try {
    response = await fetch(url);
  } catch (err) {
    // fetch() rejects on network failure and CORS errors; we can't distinguish
    // them reliably in all browsers, so we surface a cors_error which carries
    // an actionable message.
    if (err instanceof TypeError) {
      throw new cors_error(url);
    }
    throw new network_error(`Network request failed: ${err.message}`);
  }

  if (!response.ok) {
    throw new network_error(
      `Manifest server returned ${response.status} ${response.statusText} for ${url}.`,
      response.status
    );
  }

  let json;
  try {
    json = await response.json();
  } catch {
    throw new parse_error(
      `The URL returned content that is not valid JSON. ` +
        `Make sure the URL points to a IIIF Presentation manifest, not an HTML page or image.`
    );
  }
  return json;
}

// ─── URL classification ───────────────────────────────────────────────────────

/**
 * Returns true if the URL path ends with /info.json.
 * This is a heuristic — the fetch may still return a manifest or error.
 */
export function looks_like_info_json_url(url) {
  try {
    const { pathname } = new URL(url);
    return pathname.endsWith('/info.json');
  } catch {
    return false;
  }
}

/**
 * Returns true if the fetched JSON is a IIIF Image API info.json response
 * (identified by an Image API @context, or presence of width + height without
 * a Presentation API @context).
 */
export function is_info_json(raw) {
  const ctx = raw['@context'] ?? '';
  const contexts = Array.isArray(ctx) ? ctx : [ctx];
  if (contexts.some((c) => IMAGE_API_CONTEXTS.includes(c))) return true;
  // Image API 3 uses `type` instead of @context in some responses
  if (raw.type === 'ImageService3' && raw.width && raw.height) return true;
  return false;
}

// ─── info.json direct path ────────────────────────────────────────────────────

/**
 * Fetches a IIIF Image API info.json URL and returns a synthetic result that
 * matches the shape App.jsx expects, bypassing Presentation manifest parsing.
 *
 * Returns:
 *   {
 *     label: '',
 *     manifest_id: string,   // the info.json URL itself, used as a stable ID
 *     api_version: null,     // no Presentation API version — caller must handle
 *     raw: object,           // the info.json body
 *     is_direct_image: true, // flag for callers to skip canvas resolution
 *     canvas_info: {
 *       id: string,
 *       label: '',
 *       width: number,
 *       height: number,
 *       raw_canvas: null,
 *     },
 *     info_json_url: string,
 *   }
 *
 * @param {string} url  A validated info.json URL
 */
export async function parse_info_json(url) {
  const raw = await fetch_manifest_json(url.trim());

  if (!is_info_json(raw)) {
    // The URL path looked like info.json but the body is something else.
    // Fall through to normal manifest parsing by throwing a recognisable error.
    throw new parse_error(
      `The URL path ends with /info.json but the response does not look like a IIIF Image API ` +
        `info.json. Try pasting a IIIF Presentation manifest URL instead.`
    );
  }

  const width = raw.width;
  const height = raw.height;

  if (!width || !height) {
    throw new missing_image_service_error(url);
  }

  const service_id = raw.id ?? raw['@id'] ?? url;
  // Canonical info.json URL derived from the service id
  const info_url = service_id.replace(/\/info\.json$/, '').replace(/\/$/, '') + '/info.json';

  return {
    label: '',
    manifest_id: info_url,
    api_version: null,
    raw,
    is_direct_image: true,
    canvas_info: {
      id: info_url,
      label: '',
      width,
      height,
      raw_canvas: null,
    },
    info_json_url: info_url,
  };
}

// ─── Main export ─────────────────────────────────────────────────────────────

/**
 * Fetches and parses a IIIF manifest URL.
 *
 * @param {string} url
 * @returns {Promise<{ label: string, manifest_id: string, api_version: 2|3, raw: object }>}
 */
export async function parse_manifest(url) {
  if (!is_valid_manifest_url(url)) {
    throw new validation_error(
      `"${url}" is not a valid URL. ` +
        'Please paste a full HTTPS manifest URL, for example: ' +
        'https://iiif.io/api/cookbook/recipe/0001-mvm-image/manifest.json'
    );
  }

  const raw = await fetch_manifest_json(url.trim());

  const api_version = detect_api_version(raw);
  if (!api_version) {
    throw new unsupported_manifest_error(raw['@context'] ?? null);
  }

  // Reject anything that is clearly not a manifest (e.g. a Collection)
  const resource_type = raw.type ?? raw['@type'];
  const normalised_type = typeof resource_type === 'string' ? resource_type.toLowerCase() : '';
  if (normalised_type && normalised_type !== 'manifest' && normalised_type !== 'sc:manifest') {
    throw new parse_error(
      `The URL returned a IIIF resource of type "${resource_type}", not a Manifest. ` +
        'Please supply a Presentation API Manifest URL.'
    );
  }

  const manifest_id = raw.id ?? raw['@id'] ?? url;
  const label = extract_label(raw.label);

  return { label, manifest_id, api_version, raw };
}
