/**
 * DrawingToolbar
 *
 * Point / Line / Polygon draw buttons, an Edit/Move toggle, and Delete.
 * When edit mode is active the draw buttons are hidden and Finish/Cancel
 * edit buttons are shown instead.
 */

/**
 * @param {{
 *   draw_mode:    'point'|'linestring'|'polygon'|null,
 *   is_editing:   boolean,
 *   canvas_loaded: boolean,
 *   has_shapes:   boolean,
 *   has_selection: boolean,
 *   on_draw:      (type: string|null) => void,
 *   on_start_edit:  () => void,
 *   on_finish_edit: () => void,
 *   on_cancel_edit: () => void,
 *   on_delete:    () => void,
 * }} props
 */
export default function DrawingToolbar({
  draw_mode,
  is_editing,
  canvas_loaded,
  has_shapes,
  has_selection,
  on_draw,
  on_start_edit,
  on_finish_edit,
  on_cancel_edit,
  on_delete,
}) {
  function toggle(type) {
    on_draw(draw_mode === type ? null : type);
  }

  if (is_editing) {
    return (
      <div className="drawing-toolbar" aria-label="Edit tools" role="toolbar">
        <p className="toolbar-hint">Drag shapes or vertices to move them.</p>
        <button className="btn-tool btn-tool--active" onClick={on_finish_edit}>
          <span className="tool-icon" aria-hidden="true">✓</span>
          Finish editing
        </button>
        <button className="btn-tool" onClick={on_cancel_edit}>
          <span className="tool-icon" aria-hidden="true">✕</span>
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="drawing-toolbar" aria-label="Drawing tools" role="toolbar">
      <button
        className={`btn-tool${draw_mode === 'point' ? ' btn-tool--active' : ''}`}
        onClick={() => toggle('point')}
        disabled={!canvas_loaded}
        aria-pressed={draw_mode === 'point'}
        title="Draw point"
      >
        <span className="tool-icon" aria-hidden="true">⬤</span>
        Point
      </button>

      <button
        className={`btn-tool${draw_mode === 'linestring' ? ' btn-tool--active' : ''}`}
        onClick={() => toggle('linestring')}
        disabled={!canvas_loaded}
        aria-pressed={draw_mode === 'linestring'}
        title="Draw line"
      >
        <span className="tool-icon" aria-hidden="true">╱</span>
        Line
      </button>

      <button
        className={`btn-tool${draw_mode === 'polygon' ? ' btn-tool--active' : ''}`}
        onClick={() => toggle('polygon')}
        disabled={!canvas_loaded}
        aria-pressed={draw_mode === 'polygon'}
        title="Draw polygon"
      >
        <span className="tool-icon" aria-hidden="true">▭</span>
        Polygon
      </button>

      <div className="toolbar-divider" role="separator" />

      <button
        className="btn-tool"
        onClick={on_start_edit}
        disabled={!has_shapes}
        title="Edit and move shapes"
        aria-label="Edit and move shapes"
      >
        <span className="tool-icon" aria-hidden="true">✎</span>
        Edit / Move
      </button>

      <button
        className="btn-tool btn-tool--danger"
        onClick={on_delete}
        disabled={!has_selection}
        title="Delete selected annotation"
        aria-label="Delete selected annotation"
      >
        <span className="tool-icon" aria-hidden="true">✕</span>
        Delete
      </button>
    </div>
  );
}
