/**
 * SaveStatus
 *
 * Footer bar with:
 *   - Autosave toggle  (on = saves automatically; off = manual sync only)
 *   - Offline toggle   (on = localStorage only; off = Google Sheets)
 *   - Current save status text / Sync now button / Retry button
 *
 * status values:
 *   'idle'    — nothing pending
 *   'saving'  — request in flight
 *   'saved'   — confirmed by remote endpoint
 *   'local'   — offline mode active, saved to browser only
 *   'error'   — save failed after retries
 */

const STATUS_CONFIG = {
  idle:   { label: '',                           cls: 'idle'    },
  saving: { label: 'Saving…',                    cls: 'saving'  },
  saved:  { label: 'Saved',                     cls: 'saved'   },
  local:  { label: 'Offline — browser only',    cls: 'warning' },
  error:  { label: 'Save failed',               cls: 'error'   },
};

/**
 * @param {{
 *   status:             'idle'|'saving'|'saved'|'local'|'error',
 *   autosave:           boolean,
 *   offline_mode:       boolean,
 *   has_unsaved:        boolean,
 *   on_toggle_autosave: () => void,
 *   on_toggle_offline:  () => void,
 *   on_sync_now:        () => void,
 *   on_retry?:          () => void,
 * }} props
 */
export default function SaveStatus({
  status = 'idle',
  autosave,
  offline_mode,
  has_unsaved,
  on_toggle_autosave,
  on_toggle_offline,
  on_sync_now,
  on_retry,
}) {
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG.idle;

  return (
    <div className="save-status-bar" aria-live="polite" aria-atomic="true">

      {/* ── Autosave toggle ── */}
      <Toggle
        id="autosave-toggle"
        checked={autosave}
        on_change={on_toggle_autosave}
        label="Autosave"
        aria_label="Autosave — automatically save to Google Sheets"
      />

      {/* ── Offline toggle ── */}
      <Toggle
        id="offline-toggle"
        checked={offline_mode}
        on_change={on_toggle_offline}
        label="Offline"
        aria_label="Offline mode — save to browser only"
        warn_when_on
      />

      {/* ── Status / actions ── */}
      {!autosave && !offline_mode && (
        <button
          className={`btn-sync${has_unsaved ? ' btn-sync--pending' : ''}`}
          onClick={on_sync_now}
          disabled={!has_unsaved}
          title={has_unsaved ? 'Save changes to Google Sheets' : 'No unsaved changes'}
          aria-label="Sync now — save to Google Sheets"
        >
          {has_unsaved ? '↑ Sync now' : 'Synced'}
        </button>
      )}

      {config.label && (
        <span className={`save-status save-status--${config.cls}`}>
          {config.label}
          {status === 'error' && on_retry && (
            <>
              {' '}
              <button onClick={on_retry} className="save-retry-btn" aria-label="Retry save">
                Retry
              </button>
            </>
          )}
        </span>
      )}

    </div>
  );
}

// ─── Toggle sub-component ─────────────────────────────────────────────────────

function Toggle({ id, checked, on_change, label, aria_label, warn_when_on }) {
  const active_color = warn_when_on ? 'var(--color-warning)' : 'var(--color-accent)';
  return (
    <div className="footer-toggle">
      <input
        id={id}
        type="checkbox"
        className="toggle-input"
        checked={checked}
        onChange={on_change}
        aria-label={aria_label}
      />
      <label
        htmlFor={id}
        className="toggle-label"
        style={checked ? { color: warn_when_on ? 'var(--color-warning)' : 'var(--color-accent)' } : {}}
      >
        <span
          className="toggle-track"
          style={checked ? { background: active_color } : {}}
          aria-hidden="true"
        >
          <span className="toggle-thumb" style={checked ? { left: '16px' } : {}} />
        </span>
        {label}
      </label>
    </div>
  );
}
