/**
 * App.jsx — Phase 1 + 2 root component.
 *
 * State owned here:
 *   manifest / canvas loading
 *   draw_mode and is_editing
 *   annotations list + selected annotation id
 *   annotation editor open/closed
 *   URL param sync (?url=)
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import ManifestUrlForm    from '../components/ManifestUrlForm.jsx';
import CanvasSelector     from '../components/CanvasSelector.jsx';
import ImageViewer        from '../components/ImageViewer.jsx';
import DrawingToolbar     from '../components/DrawingToolbar.jsx';
import AnnotationList     from '../components/AnnotationList.jsx';
import AnnotationEditor   from '../components/AnnotationEditor.jsx';
import SaveStatus         from '../components/SaveStatus.jsx';
import { parse_manifest, parse_info_json, looks_like_info_json_url } from '../iiif/parseManifest.js';
import { resolve_default_canvas }              from '../iiif/resolveCanvas.js';
import { resolve_image_service_from_manifest } from '../iiif/resolveImageService.js';
import { download_annotation_page }            from '../annotations/serializeAnnotationPage.js';
import { usePersistence }                      from '../persistence/usePersistence.js';

// ─── URL param helpers ────────────────────────────────────────────────────────

function get_url_param() {
  return new URLSearchParams(window.location.search).get('url') ?? '';
}

function set_url_param(url) {
  const params = new URLSearchParams(window.location.search);
  if (url) { params.set('url', url); } else { params.delete('url'); }
  window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function App() {
  // Manifest / canvas
  const [is_loading,        set_is_loading]        = useState(false);
  const [load_error,        set_load_error]         = useState(null);
  const [manifest_meta,     set_manifest_meta]      = useState(null);
  const [all_canvases,      set_all_canvases]       = useState([]);
  const [selected_canvas,   set_selected_canvas]    = useState(null);
  const [current_info_json, set_current_info_json]  = useState(null);

  // Drawing
  const [draw_mode,   set_draw_mode]   = useState(null);
  const [is_editing,  set_is_editing]  = useState(false);

  // Annotations
  const [annotations,            set_annotations]             = useState([]);
  const [selected_annotation_id, set_selected_annotation_id] = useState(null);
  const [editor_open,            set_editor_open]             = useState(false);

  const drawing_manager_ref = useRef(null);

  const { save_status, enqueue_save, enqueue_delete, load_for_canvas, retry_pending } =
    usePersistence();

  // ── Load URL ───────────────────────────────────────────────────────────────

  const load_url = useCallback(async (url) => {
    set_is_loading(true);
    set_load_error(null);
    set_draw_mode(null);
    set_is_editing(false);
    set_annotations([]);
    set_selected_annotation_id(null);
    set_editor_open(false);

    try {
      if (looks_like_info_json_url(url)) {
        const result = await parse_info_json(url);
        set_manifest_meta({ label: '', manifest_id: result.manifest_id });
        set_all_canvases([result.canvas_info]);
        set_selected_canvas(result.canvas_info);
        set_current_info_json(result.info_json_url);
      } else {
        const parsed = await parse_manifest(url);
        const { selected_canvas: default_canvas, all_canvases: canvases } =
          resolve_default_canvas(parsed);
        const info_url = resolve_image_service_from_manifest(default_canvas, parsed.api_version);
        set_manifest_meta({ label: parsed.label, manifest_id: parsed.manifest_id });
        set_all_canvases(canvases);
        set_selected_canvas(default_canvas);
        set_current_info_json(info_url);
      }
      set_url_param(url);
    } catch (err) {
      set_load_error(err.message || 'An unexpected error occurred.');
    } finally {
      set_is_loading(false);
    }
  }, [load_for_canvas]);

  useEffect(() => {
    const param_url = get_url_param();
    if (param_url) load_url(param_url);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Load saved annotations when canvas is ready ───────────────────────────
  // This is called by ImageViewer's on_ready once the DrawingManager exists,
  // guaranteeing load_annotations() has a live manager to render into.

  const handle_manager_ready = useCallback((mgr) => {
    drawing_manager_ref.current = mgr;

    if (!selected_canvas) return;
    const manifest_url = manifest_meta?.manifest_id ?? selected_canvas.id;

    load_for_canvas(manifest_url).then((records) => {
      if (!records.length) return;
      if (drawing_manager_ref.current !== mgr) return;
      set_annotations(records);
      mgr.load_annotations(records);
    }).catch((err) => {
      console.warn('[App] Failed to load saved annotations:', err.message);
    });
  }, [selected_canvas?.id, manifest_meta?.manifest_id, load_for_canvas]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Canvas switching ───────────────────────────────────────────────────────

  function handle_canvas_select(canvas_info) {
    set_load_error(null);
    set_annotations([]);
    set_selected_annotation_id(null);
    set_draw_mode(null);
    set_is_editing(false);
    set_editor_open(false);
    try {
      const info_url = resolve_image_service_from_manifest(canvas_info, 3);
      set_selected_canvas(canvas_info);
      set_current_info_json(info_url);
    } catch (err) {
      set_load_error(err.message);
    }
  }

  // ── Drawing toolbar handlers ───────────────────────────────────────────────

  function handle_draw(type) {
    set_draw_mode((prev) => (prev === type ? null : type));
  }

  function handle_start_edit() {
    set_draw_mode(null);
    set_editor_open(false);
    set_selected_annotation_id(null);
    drawing_manager_ref.current?.start_edit();
  }

  function handle_finish_edit() {
    drawing_manager_ref.current?.finish_edit();
  }

  function handle_cancel_edit() {
    drawing_manager_ref.current?.cancel_edit();
  }

  function handle_delete() {
    drawing_manager_ref.current?.delete_selected();
  }

  // ── Annotation callbacks from DrawingManager ───────────────────────────────

  function handle_annotation_created(record) {
    set_draw_mode(null);
    set_annotations((prev) => [...prev, record]);
    set_selected_annotation_id(record.id);
    set_editor_open(true);
    enqueue_save(record);
  }

  function handle_annotation_updated(record) {
    set_annotations((prev) => prev.map((a) => (a.id === record.id ? record : a)));
    enqueue_save(record);
  }

  function handle_annotation_deleted(annotation_id) {
    set_annotations((prev) => prev.filter((a) => a.id !== annotation_id));
    set_selected_annotation_id((prev) => (prev === annotation_id ? null : prev));
    set_editor_open(false);
    const manifest_url = manifest_meta?.manifest_id ?? selected_canvas?.id;
    enqueue_delete(annotation_id, manifest_url);
  }

  function handle_annotation_selected(annotation_id) {
    set_selected_annotation_id(annotation_id);
    set_editor_open(Boolean(annotation_id));
  }

  function handle_edit_mode_changed(editing) {
    set_is_editing(editing);
  }

  // ── Annotation editor handlers ─────────────────────────────────────────────

  function handle_editor_save(fields) {
    set_annotations((prev) =>
      prev.map((a) => {
        if (a.id !== selected_annotation_id) return a;
        const updated = { ...a, ...fields, modified: new Date().toISOString() };
        enqueue_save(updated);
        return updated;
      })
    );
  }

  function handle_editor_close() {
    set_editor_open(false);
    set_selected_annotation_id(null);
    drawing_manager_ref.current?.select(null);
  }

  // ── Sidebar list selection ─────────────────────────────────────────────────

  function handle_list_select(annotation_id) {
    set_selected_annotation_id(annotation_id);
    set_editor_open(true);
  }

  // ── Derived ───────────────────────────────────────────────────────────────

  const canvas_loaded = Boolean(selected_canvas && current_info_json && !is_loading);
  const show_viewer   = Boolean(selected_canvas && current_info_json);
  const selected_annotation = annotations.find((a) => a.id === selected_annotation_id) ?? null;

  function handle_export() {
    download_annotation_page(
      annotations,
      selected_canvas?.id ?? '',
      manifest_meta?.manifest_id,
      manifest_meta?.label || selected_canvas?.label || selected_canvas?.id
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="app-shell">
      {/* ── Header ── */}
      <header className="app-header">
        <h1>IIIF Annotation Editor</h1>
        <ManifestUrlForm
          on_submit={load_url}
          is_loading={is_loading}
          initial_value={get_url_param()}
        />
      </header>

      {/* ── Sidebar ── */}
      <aside className="app-sidebar" aria-label="Annotation panel">
        {manifest_meta && (
          <div className="manifest-meta">
            {manifest_meta.label && (
              <p><strong>Manifest:</strong> {manifest_meta.label}</p>
            )}
            {selected_canvas?.label && (
              <p><strong>Canvas:</strong> {selected_canvas.label}</p>
            )}
          </div>
        )}

        {all_canvases.length > 1 && (
          <CanvasSelector
            canvases={all_canvases}
            selected_id={selected_canvas?.id}
            on_select={handle_canvas_select}
          />
        )}

        {load_error && (
          <div role="alert" className="banner banner--error">{load_error}</div>
        )}

        <div>
          <p className="sidebar-section-title">Drawing tools</p>
          <DrawingToolbar
            draw_mode={draw_mode}
            is_editing={is_editing}
            canvas_loaded={canvas_loaded}
            has_shapes={annotations.length > 0}
            has_selection={Boolean(selected_annotation_id)}
            on_draw={handle_draw}
            on_start_edit={handle_start_edit}
            on_finish_edit={handle_finish_edit}
            on_cancel_edit={handle_cancel_edit}
            on_delete={handle_delete}
          />
        </div>

        <div>
          <p className="sidebar-section-title">
            Annotations
            {annotations.length > 0 && (
              <span className="annotation-count"> ({annotations.length})</span>
            )}
          </p>
          <AnnotationList
            annotations={annotations}
            selected_id={selected_annotation_id}
            on_select={handle_list_select}
          />
        </div>
      </aside>

      {/* ── Main viewer ── */}
      <main className="app-viewer-pane">
        {is_loading && (
          <div className="viewer-overlay">
            <div className="spinner" aria-label="Loading" role="status" />
            <p>Loading…</p>
          </div>
        )}

        {!is_loading && !show_viewer && !load_error && (
          <div className="viewer-placeholder">
            <p>
              Paste a IIIF Presentation manifest URL or a IIIF Image API{' '}
              <code>info.json</code> URL above and click <strong>Open manifest</strong>.
            </p>
            <p>
              Manifest example:{' '}
              <code>https://iiif.io/api/cookbook/recipe/0001-mvm-image/manifest.json</code>
            </p>
          </div>
        )}

        {!is_loading && load_error && !show_viewer && (
          <div className="viewer-placeholder">
            <div className="banner banner--error" role="alert">{load_error}</div>
          </div>
        )}

        <ImageViewer
          canvas_info={selected_canvas}
          manifest_url={manifest_meta?.manifest_id ?? selected_canvas?.id}
          info_json_url={current_info_json}
          draw_mode={draw_mode}
          on_annotation_created={handle_annotation_created}
          on_annotation_updated={handle_annotation_updated}
          on_annotation_deleted={handle_annotation_deleted}
          on_annotation_selected={handle_annotation_selected}
          on_edit_mode_changed={handle_edit_mode_changed}
          selected_annotation_id={selected_annotation_id}
          on_ready={handle_manager_ready}
        />
      </main>

      {/* ── Annotation editor — third column, beside the viewer ── */}
      {editor_open && selected_annotation ? (
        <AnnotationEditor
          annotation={selected_annotation}
          on_save={handle_editor_save}
          on_close={handle_editor_close}
        />
      ) : (
        /* Keep the grid column present so viewer doesn't jump */
        <div className="annotation-editor annotation-editor--empty" aria-hidden="true" />
      )}

      {/* ── Footer ── */}
      <footer className="app-footer">
        <button
          className="btn-primary"
          onClick={handle_export}
          disabled={annotations.length === 0}
          title={annotations.length === 0 ? 'Draw annotations first' : 'Export annotations as JSON-LD'}
        >
          Export JSON-LD
        </button>
        <SaveStatus status={save_status} on_retry={retry_pending} />
      </footer>
    </div>
  );
}
