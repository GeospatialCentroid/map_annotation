/**
 * LoadConfirmDialog
 *
 * Modal shown when saved annotations are found for the current manifest.
 * The user must explicitly choose to load them or start fresh before
 * any annotations appear on the map or autosave fires.
 *
 * Props
 * ─────
 *   count:        number   — how many saved annotations were found
 *   manifest_url: string   — shown so the user can confirm it's the right manifest
 *   on_load:      () => void  — user chose to load saved annotations
 *   on_discard:   () => void  — user chose to start fresh (saved data untouched)
 */

export default function LoadConfirmDialog({ count, manifest_url, on_load, on_discard }) {
  return (
    <div
      className="dialog-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lcd-title"
      aria-describedby="lcd-desc"
    >
      <div className="dialog-box">
        <h2 className="dialog-title" id="lcd-title">
          Saved annotations found
        </h2>

        <p className="dialog-body" id="lcd-desc">
          <strong>{count}</strong> saved annotation{count !== 1 ? 's' : ''} exist for this manifest:
        </p>
        <p className="dialog-url">{manifest_url}</p>
        <p className="dialog-body">
          Would you like to load them, or start with a blank canvas?
        </p>
        <p className="dialog-hint">
          Starting fresh does <em>not</em> delete the saved data — you can always reload the
          manifest to retrieve it.
        </p>

        <div className="dialog-actions">
          <button
            className="btn-primary"
            onClick={on_load}
            autoFocus
          >
            Load {count} annotation{count !== 1 ? 's' : ''}
          </button>
          <button
            className="btn-secondary"
            onClick={on_discard}
          >
            Start fresh
          </button>
        </div>
      </div>
    </div>
  );
}
