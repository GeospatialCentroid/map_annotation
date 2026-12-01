/**
 * CanvasSelector
 *
 * Rendered only when the manifest contains more than one canvas.
 * Changing the selection calls on_select with the chosen canvas_info object.
 */

/**
 * @param {{
 *   canvases: Array<{ id: string, label: string, width: number, height: number }>,
 *   selected_id: string,
 *   on_select: (canvas_info: object) => void
 * }} props
 */
export default function CanvasSelector({ canvases, selected_id, on_select }) {
  if (!canvases || canvases.length <= 1) return null;

  function handle_change(e) {
    const chosen = canvases.find((c) => c.id === e.target.value);
    if (chosen) on_select(chosen);
  }

  return (
    <div className="canvas-selector">
      <label htmlFor="canvas-select">Canvas</label>
      <select id="canvas-select" value={selected_id} onChange={handle_change}>
        {canvases.map((c, idx) => (
          <option key={c.id} value={c.id}>
            {c.label || `Canvas ${idx + 1}`}
          </option>
        ))}
      </select>
    </div>
  );
}
