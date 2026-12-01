/**
 * AnnotationEditor
 *
 * Side panel that opens when a shape is selected.
 * Fields: transcription (plain text), description (rich HTML),
 *         category, tags, reference URL.
 *
 * The description field uses Tiptap for rich text. The HTML it produces
 * is stored as-is in the annotation record; DOMPurify sanitises it before
 * any render outside this editor.
 *
 * Props
 * ─────
 *   annotation  object | null
 *   on_save     (fields: object) => void
 *   on_close    () => void
 */

import { useState, useEffect } from 'react';
import RichTextEditor from './RichTextEditor.jsx';

const CATEGORIES = [
  { value: '',               label: '— none —'       },
  { value: 'transcribing',   label: 'Transcription'  },
  { value: 'describing',     label: 'Description'    },
  { value: 'commenting',     label: 'Commentary'     },
  { value: 'identifying',    label: 'Identification' },
];

const TYPE_LABELS = { point: 'Point', linestring: 'Line', polygon: 'Polygon' };

function empty_fields() {
  return { transcription: '', description: '', category: '', tags: '', ref_url: '' };
}

export default function AnnotationEditor({ annotation, on_save, on_close }) {
  const [fields, set_fields] = useState(empty_fields());
  const [dirty, set_dirty]   = useState(false);

  // Reset fields whenever the selected annotation changes
  useEffect(() => {
    if (!annotation) return;
    set_fields({
      transcription: annotation.transcription ?? '',
      description:   annotation.description   ?? '',
      category:      annotation.category      ?? '',
      tags:          annotation.tags          ?? '',
      ref_url:       annotation.ref_url       ?? '',
    });
    set_dirty(false);
  }, [annotation?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!annotation) return null;

  function set_field(name, value) {
    set_fields((prev) => ({ ...prev, [name]: value }));
    set_dirty(true);
  }

  function handle_save(e) {
    e.preventDefault();
    on_save({ ...fields });
    set_dirty(false);
  }

  const type_label = TYPE_LABELS[annotation.type] ?? annotation.type;

  return (
    <aside className="annotation-editor" aria-label="Annotation editor">

      <div className="annotation-editor-header">
        <h2 className="annotation-editor-title">{type_label} annotation</h2>
        <button
          className="annotation-editor-close"
          onClick={on_close}
          aria-label="Close annotation editor"
        >
          ✕
        </button>
      </div>

      <form className="annotation-editor-form" onSubmit={handle_save} noValidate>

        {/* ── Transcription ── */}
        <div className="field-group">
          <label className="field-label" htmlFor="ae-transcription">
            Transcription
          </label>
          <span className="field-hint">Text visible on the map</span>
          <input
            id="ae-transcription"
            type="text"
            className="field-input"
            value={fields.transcription}
            onChange={(e) => set_field('transcription', e.target.value)}
            placeholder="e.g. City Hall"
          />
        </div>

        {/* ── Description (rich text) ── */}
        <div className="field-group">
          <label className="field-label" htmlFor="ae-description">
            Description
          </label>
          <span className="field-hint">Historical or descriptive notes — supports bold, italic, lists, and links</span>
          <RichTextEditor
            content={fields.description}
            on_change={(html) => set_field('description', html)}
            placeholder="Add a description…"
          />
        </div>

        {/* ── Category ── */}
        <div className="field-group">
          <label className="field-label" htmlFor="ae-category">
            Category
          </label>
          <select
            id="ae-category"
            className="field-select"
            value={fields.category}
            onChange={(e) => set_field('category', e.target.value)}
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>

        {/* ── Tags ── */}
        <div className="field-group">
          <label className="field-label" htmlFor="ae-tags">
            Tags
          </label>
          <span className="field-hint">Comma-separated keywords</span>
          <input
            id="ae-tags"
            type="text"
            className="field-input"
            value={fields.tags}
            onChange={(e) => set_field('tags', e.target.value)}
            placeholder="e.g. building, civic, 1901"
          />
        </div>

        {/* ── Reference URL ── */}
        <div className="field-group">
          <label className="field-label" htmlFor="ae-ref-url">
            Reference URL
          </label>
          <input
            id="ae-ref-url"
            type="url"
            className="field-input"
            value={fields.ref_url}
            onChange={(e) => set_field('ref_url', e.target.value)}
            placeholder="https://…"
          />
        </div>

        {/* ── Actions ── */}
        <div className="annotation-editor-actions">
          <button type="submit" className="btn-primary" disabled={!dirty}>
            Save
          </button>
          <button type="button" className="btn-secondary" onClick={on_close}>
            Close
          </button>
        </div>

      </form>
    </aside>
  );
}
