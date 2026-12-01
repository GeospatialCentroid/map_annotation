/**
 * SaveStatus
 *
 * Displays the current persistence state in the footer.
 *
 * status values:
 *   'idle'    — nothing to show
 *   'saving'  — request in flight
 *   'saved'   — confirmed by remote endpoint
 *   'local'   — saved to localStorage only (no write endpoint configured)
 *   'error'   — save failed after retries
 */

const STATUS_CONFIG = {
  idle:    { label: '',                    cls: 'idle'    },
  saving:  { label: 'Saving…',             cls: 'saving'  },
  saved:   { label: 'Saved',              cls: 'saved'   },
  local:   { label: 'Saved locally only', cls: 'warning' },
  error:   { label: 'Save failed',        cls: 'error'   },
};

/**
 * @param {{
 *   status:   'idle'|'saving'|'saved'|'local'|'error',
 *   on_retry?: () => void
 * }} props
 */
export default function SaveStatus({ status = 'idle', on_retry }) {
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG.idle;

  if (!config.label) {
    return <span className="save-status save-status--idle" aria-live="polite" />;
  }

  return (
    <span
      className={`save-status save-status--${config.cls}`}
      aria-live="polite"
      aria-atomic="true"
    >
      {config.label}
      {status === 'error' && on_retry && (
        <>
          {' '}
          <button
            onClick={on_retry}
            style={{
              background: 'none',
              border: 'none',
              color: 'inherit',
              textDecoration: 'underline',
              cursor: 'pointer',
              font: 'inherit',
              padding: 0,
            }}
          >
            Retry
          </button>
        </>
      )}
    </span>
  );
}
