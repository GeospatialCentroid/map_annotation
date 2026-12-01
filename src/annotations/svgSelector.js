/**
 * svgSelector.js
 *
 * Serialises Leaflet draw geometry (in image-pixel coordinates) to a W3C
 * Web Annotation SvgSelector string, and parses SvgSelector strings back to
 * pixel coordinate arrays.
 *
 * Coordinate convention
 * ─────────────────────
 * All coordinates stored in selectors are in the original IIIF Canvas pixel
 * space (x right, y down). Conversion from Leaflet LatLng happens before
 * calling these functions; conversion back to LatLng happens after parsing.
 *
 * SVG element mapping
 *   point      → <circle cx="{x}" cy="{y}" r="10" />
 *   linestring → <polyline points="{x1,y1 x2,y2 …}" />
 *   polygon    → <polygon  points="{x1,y1 x2,y2 …}" />
 *
 * The r="10" radius for points is expressed in Canvas pixel units. It is a
 * marker convention only — it does not represent a geographic area.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const POINT_RADIUS = 10;

// ─── Serialisation ────────────────────────────────────────────────────────────

/**
 * Format a pixel points array as an SVG points attribute string.
 * @param {Array<{x: number, y: number}>} pixels
 * @returns {string}  e.g. "450,300 650,300 650,450"
 */
function points_attr(pixels) {
  return pixels.map(({ x, y }) => `${Math.round(x)},${Math.round(y)}`).join(' ');
}

/**
 * Build a complete SvgSelector value string for a point.
 * @param {{x: number, y: number}} pixel
 * @param {number} canvas_width
 * @param {number} canvas_height
 * @returns {string}
 */
export function point_to_svg_selector(pixel, canvas_width, canvas_height) {
  const { x, y } = pixel;
  return (
    `<svg xmlns="${SVG_NS}" viewBox="0 0 ${canvas_width} ${canvas_height}">` +
    `<circle cx="${Math.round(x)}" cy="${Math.round(y)}" r="${POINT_RADIUS}" />` +
    `</svg>`
  );
}

/**
 * Build a complete SvgSelector value string for a linestring.
 * @param {Array<{x: number, y: number}>} pixels
 * @param {number} canvas_width
 * @param {number} canvas_height
 * @returns {string}
 */
export function line_to_svg_selector(pixels, canvas_width, canvas_height) {
  return (
    `<svg xmlns="${SVG_NS}" viewBox="0 0 ${canvas_width} ${canvas_height}">` +
    `<polyline points="${points_attr(pixels)}" />` +
    `</svg>`
  );
}

/**
 * Build a complete SvgSelector value string for a polygon.
 * The closing vertex is NOT repeated — SVG polygon closes automatically.
 * @param {Array<{x: number, y: number}>} pixels
 * @param {number} canvas_width
 * @param {number} canvas_height
 * @returns {string}
 */
export function polygon_to_svg_selector(pixels, canvas_width, canvas_height) {
  // Leaflet.draw closes polygons by repeating the first point; strip it.
  const open = remove_closing_point(pixels);
  return (
    `<svg xmlns="${SVG_NS}" viewBox="0 0 ${canvas_width} ${canvas_height}">` +
    `<polygon points="${points_attr(open)}" />` +
    `</svg>`
  );
}

/**
 * If the last point equals the first (Leaflet closes rings), remove it.
 * @param {Array<{x: number, y: number}>} pixels
 * @returns {Array<{x: number, y: number}>}
 */
export function remove_closing_point(pixels) {
  if (pixels.length < 2) return pixels;
  const first = pixels[0];
  const last = pixels[pixels.length - 1];
  if (Math.round(first.x) === Math.round(last.x) && Math.round(first.y) === Math.round(last.y)) {
    return pixels.slice(0, -1);
  }
  return pixels;
}

// ─── Parsing ──────────────────────────────────────────────────────────────────

/**
 * Parse an SVG points attribute string into pixel coordinate objects.
 * Handles both "x,y" and "x y" pair formats.
 * @param {string} attr
 * @returns {Array<{x: number, y: number}>}
 */
function parse_points_attr(attr) {
  // Normalise separators: treat commas and whitespace uniformly
  const numbers = attr.trim().split(/[\s,]+/).map(Number);
  const result = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    result.push({ x: numbers[i], y: numbers[i + 1] });
  }
  return result;
}

/**
 * Parsed selector result.
 * @typedef {{ type: 'point'|'linestring'|'polygon', pixels: Array<{x:number,y:number}> }} ParsedSelector
 */

/**
 * Parse an SvgSelector value string and return geometry type + pixel coords.
 *
 * @param {string} svg_string
 * @returns {ParsedSelector}
 * @throws {Error} if the SVG is malformed or contains no recognised geometry
 */
export function parse_svg_selector(svg_string) {
  if (typeof svg_string !== 'string' || !svg_string.trim()) {
    throw new Error('SVG selector value is empty or not a string.');
  }

  // Reject unsafe SVG content before parsing.
  validate_svg_safety(svg_string);

  const parser = new DOMParser();
  const doc = parser.parseFromString(svg_string, 'image/svg+xml');

  // DOMParser signals parse errors via a <parsererror> element.
  const parse_error_el = doc.querySelector('parsererror');
  if (parse_error_el) {
    throw new Error(`SVG selector is not valid XML: ${parse_error_el.textContent.trim()}`);
  }

  const circle = doc.querySelector('circle');
  if (circle) {
    const cx = parseFloat(circle.getAttribute('cx') ?? '0');
    const cy = parseFloat(circle.getAttribute('cy') ?? '0');
    return { type: 'point', pixels: [{ x: cx, y: cy }] };
  }

  const polyline = doc.querySelector('polyline');
  if (polyline) {
    const pts = parse_points_attr(polyline.getAttribute('points') ?? '');
    if (pts.length < 2) throw new Error('SVG polyline has fewer than 2 points.');
    return { type: 'linestring', pixels: pts };
  }

  const polygon = doc.querySelector('polygon');
  if (polygon) {
    const pts = parse_points_attr(polygon.getAttribute('points') ?? '');
    if (pts.length < 3) throw new Error('SVG polygon has fewer than 3 points.');
    return { type: 'polygon', pixels: pts };
  }

  throw new Error('SVG selector contains no recognised geometry element (circle, polyline, polygon).');
}

// ─── Safety validation ────────────────────────────────────────────────────────

// Patterns that must not appear in SVG selector content.
const UNSAFE_PATTERNS = [
  /<script/i,
  /javascript:/i,
  /on\w+\s*=/i,          // event handler attributes like onclick=
  /<foreignObject/i,
  /<use\s/i,             // <use> can reference external content
  /xlink:href/i,
  /href\s*=\s*["'](?!#)/i, // href to anything other than a local fragment
];

/**
 * Throws if the SVG string contains content that must not be rendered.
 * This is a belt-and-suspenders check; the application also sanitises
 * before rendering user HTML elsewhere.
 * @param {string} svg_string
 */
export function validate_svg_safety(svg_string) {
  for (const pattern of UNSAFE_PATTERNS) {
    if (pattern.test(svg_string)) {
      throw new Error(
        `SVG selector contains disallowed content matching ${pattern}. ` +
          'Scripts, event handlers, foreign objects, and external references are not permitted.'
      );
    }
  }
}
