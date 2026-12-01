/**
 * Typed error classes used throughout the application.
 * Keeping them in one place makes catch blocks precise without
 * checking error message strings.
 */

export class validation_error extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class network_error extends Error {
  /**
   * @param {string} message
   * @param {number|null} status  HTTP status code if available
   */
  constructor(message, status = null) {
    super(message);
    this.name = 'NetworkError';
    this.status = status;
  }
}

export class parse_error extends Error {
  constructor(message) {
    super(message);
    this.name = 'ParseError';
  }
}

export class cors_error extends network_error {
  constructor(url) {
    super(
      `Could not fetch ${url}. ` +
        'The IIIF host must include an Access-Control-Allow-Origin header that permits browser access. ' +
        'If you control the manifest server, add CORS headers. ' +
        'If you do not, contact the host or use a trusted CORS proxy configured in VITE_PROXY_URL.'
    );
    this.name = 'CorsError';
    this.url = url;
  }
}

export class unsupported_manifest_error extends parse_error {
  constructor(version) {
    super(
      version
        ? `Unsupported IIIF Presentation API version: "${version}". ` +
            'This application supports Presentation API 2.x and 3.x.'
        : 'Could not detect IIIF Presentation API version. ' +
            'Make sure the URL points to a IIIF Presentation manifest, not an individual image URL.'
    );
    this.name = 'UnsupportedManifestError';
  }
}

export class missing_image_service_error extends parse_error {
  constructor(canvas_id) {
    super(
      `Canvas "${canvas_id}" does not have a usable IIIF Image API service. ` +
        'The manifest must reference a IIIF Image API service so the image can be tiled. ' +
        'This application cannot invent image service URLs from incomplete manifests.'
    );
    this.name = 'MissingImageServiceError';
    this.canvas_id = canvas_id;
  }
}
