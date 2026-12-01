/**
 * ManifestUrlForm
 *
 * URL input + "Open manifest" button in the app header.
 * Validates the URL client-side before calling onSubmit.
 */

import { useState } from 'react';
import { is_valid_manifest_url } from '../iiif/parseManifest.js';

const EXAMPLE_URL = 'https://iiif.io/api/cookbook/recipe/0001-mvm-image/manifest.json';

/**
 * @param {{ on_submit: (url: string) => void, is_loading: boolean, initial_value?: string }} props
 */
export default function ManifestUrlForm({ on_submit, is_loading, initial_value = '' }) {
  const [url_value, set_url_value] = useState(initial_value);
  const [local_error, set_local_error] = useState('');

  function handle_submit(e) {
    e.preventDefault();
    const trimmed = url_value.trim();

    if (!trimmed) {
      set_local_error('Please enter a IIIF manifest URL.');
      return;
    }
    if (!is_valid_manifest_url(trimmed)) {
      set_local_error(
        'That does not look like a valid URL. Enter a full https:// address pointing to a IIIF Presentation manifest.'
      );
      return;
    }

    set_local_error('');
    on_submit(trimmed);
  }

  function handle_change(e) {
    set_url_value(e.target.value);
    if (local_error) set_local_error('');
  }

  const form_id = 'manifest-url-form';
  const input_id = 'manifest-url-input';
  const error_id = 'manifest-url-error';

  return (
    <form
      id={form_id}
      className="manifest-form"
      onSubmit={handle_submit}
      aria-label="Open IIIF manifest"
      noValidate
    >
      <label htmlFor={input_id} className="visually-hidden">
        IIIF Manifest URL
      </label>
      <input
        id={input_id}
        type="url"
        value={url_value}
        onChange={handle_change}
        placeholder={`e.g. ${EXAMPLE_URL}`}
        aria-label="IIIF Manifest URL"
        aria-describedby={local_error ? error_id : undefined}
        aria-invalid={local_error ? 'true' : undefined}
        disabled={is_loading}
        autoComplete="url"
        spellCheck={false}
      />
      <button
        type="submit"
        className="btn-primary"
        disabled={is_loading}
        aria-busy={is_loading ? 'true' : undefined}
      >
        {is_loading ? 'Loading…' : 'Open manifest'}
      </button>
      {local_error && (
        <span id={error_id} role="alert" className="banner banner--error" style={{ fontSize: 12 }}>
          {local_error}
        </span>
      )}
    </form>
  );
}
