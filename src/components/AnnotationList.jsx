/**
 * AnnotationList
 *
 * Displays all annotations for the current canvas as a selectable list.
 * Selecting an item highlights it on the map via on_select.
 */

const TYPE_ICONS = {
  point: '⬤',
  linestring: '╱',
  polygon: '▭',
};

const TYPE_LABELS = {
  point: 'Point',
  linestring: 'Line',
  polygon: 'Polygon',
};

/**
 * @param {{
 *   annotations: object[],
 *   selected_id: string|null,
 *   on_select: (id: string) => void,
 * }} props
 */
export default function AnnotationList({ annotations, selected_id, on_select }) {
  if (!annotations || annotations.length === 0) {
    return <p className="annotation-list-empty">No annotations yet.</p>;
  }

  return (
    <ul className="annotation-list" role="listbox" aria-label="Annotations">
      {annotations.map((ann) => {
        const is_selected = ann.id === selected_id;
        const icon = TYPE_ICONS[ann.type] ?? '?';
        const type_label = TYPE_LABELS[ann.type] ?? ann.type;
        const display_label = ann.transcription || ann.description || `${type_label} annotation`;

        return (
          <li
            key={ann.id}
            role="option"
            aria-selected={is_selected}
            className={`annotation-list-item${is_selected ? ' annotation-list-item--selected' : ''}`}
            onClick={() => on_select(ann.id)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') on_select(ann.id); }}
            tabIndex={0}
          >
            <span className="annotation-list-icon" aria-label={type_label} aria-hidden="true">
              {icon}
            </span>
            <span className="annotation-list-label">{display_label}</span>
          </li>
        );
      })}
    </ul>
  );
}
