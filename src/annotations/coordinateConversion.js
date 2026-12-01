/**
 * coordinateConversion.js
 *
 * Converts between IIIF Canvas image-pixel coordinates and Leaflet LatLng
 * coordinates when the map is configured with L.CRS.Simple.
 *
 * Coordinate conventions
 * ──────────────────────
 * SVG / Canvas pixels:
 *   - x increases to the right  (0 at left edge)
 *   - y increases downward      (0 at top edge)
 *   - Range: x ∈ [0, canvas_width], y ∈ [0, canvas_height]
 *
 * Leaflet CRS.Simple LatLng:
 *   - lat (first coordinate) maps to the VERTICAL axis.
 *     Leaflet's y-axis increases upward, so lat = canvas_height - pixel_y.
 *   - lng (second coordinate) maps to the HORIZONTAL axis → lng = pixel_x.
 *
 * These two functions are exact inverses of each other. Unit tests in
 * tests/coordinate-conversion/ verify the round-trip.
 */

/**
 * Convert an image-pixel (x, y) coordinate to a Leaflet LatLng-like object.
 *
 * @param {number} pixel_x       Horizontal pixel position from canvas left edge
 * @param {number} pixel_y       Vertical pixel position from canvas top edge
 * @param {number} canvas_height Original canvas height in pixels
 * @returns {{ lat: number, lng: number }}
 */
export function pixel_to_latlng(pixel_x, pixel_y, canvas_height) {
  return {
    lat: canvas_height - pixel_y,
    lng: pixel_x,
  };
}

/**
 * Convert a Leaflet LatLng-like object back to an image-pixel (x, y) coordinate.
 *
 * @param {{ lat: number, lng: number }} latlng
 * @param {number} canvas_height Original canvas height in pixels
 * @returns {{ x: number, y: number }}
 */
export function latlng_to_pixel(latlng, canvas_height) {
  return {
    x: latlng.lng,
    y: canvas_height - latlng.lat,
  };
}

/**
 * Convert an array of Leaflet LatLng objects to an array of pixel points.
 *
 * @param {Array<{ lat: number, lng: number }>} latlngs
 * @param {number} canvas_height
 * @returns {Array<{ x: number, y: number }>}
 */
export function latlngs_to_pixels(latlngs, canvas_height) {
  return latlngs.map((ll) => latlng_to_pixel(ll, canvas_height));
}

/**
 * Convert an array of pixel points to an array of Leaflet LatLng objects.
 *
 * @param {Array<{ x: number, y: number }>} pixels
 * @param {number} canvas_height
 * @returns {Array<{ lat: number, lng: number }>}
 */
export function pixels_to_latlngs(pixels, canvas_height) {
  return pixels.map(({ x, y }) => pixel_to_latlng(x, y, canvas_height));
}
