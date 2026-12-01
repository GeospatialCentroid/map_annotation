/**
 * drawingManager.js
 *
 * Encapsulates all Leaflet.draw interaction for the annotation editor.
 * Keeps Leaflet.draw entirely outside React components.
 *
 * Public API
 * ──────────
 *   start_draw(type)      begin drawing a point / linestring / polygon
 *   stop_draw()           cancel in-progress drawing
 *   start_edit()          enable edit/move handles on all shapes
 *   finish_edit()         commit edits and fire on_updated for changed layers
 *   cancel_edit()         discard edits
 *   select(id)            highlight a shape by annotation id
 *   delete_selected()     remove the currently selected shape
 *   load_annotations([])  render saved records onto the map
 *   clear()               remove all layers
 *   destroy()             full teardown
 *
 * Callbacks
 * ─────────
 *   on_created(record)
 *   on_updated(record)
 *   on_deleted(annotation_id)
 *   on_selected(annotation_id | null)
 *   on_edit_mode_changed(editing: boolean)
 */

import L from 'leaflet';
import 'leaflet-draw';
import 'leaflet-draw/dist/leaflet.draw.css';

import { latlng_to_pixel, latlngs_to_pixels, pixels_to_latlngs } from './coordinateConversion.js';
import {
  point_to_svg_selector,
  line_to_svg_selector,
  polygon_to_svg_selector,
} from './svgSelector.js';
import { create_annotation_record, update_annotation_geometry } from './annotationStore.js';

// ─── Visual styles ────────────────────────────────────────────────────────────

const STYLE_DEFAULT = {
  color: '#2563eb',
  weight: 2,
  opacity: 0.9,
  fillColor: '#2563eb',
  fillOpacity: 0.15,
};

const STYLE_SELECTED = {
  color: '#dc2626',
  weight: 3,
  opacity: 1,
  fillColor: '#dc2626',
  fillOpacity: 0.25,
};

const STYLE_EDITING = {
  color: '#d97706',
  weight: 2,
  opacity: 1,
  fillColor: '#d97706',
  fillOpacity: 0.15,
  dashArray: '6 4',
};

const MARKER_ICON = L.divIcon({
  className: 'annotation-point-icon',
  html: '<span class="annotation-point-dot"></span>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

const MARKER_ICON_SELECTED = L.divIcon({
  className: 'annotation-point-icon annotation-point-icon--selected',
  html: '<span class="annotation-point-dot annotation-point-dot--selected"></span>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

// ─── DrawingManager ───────────────────────────────────────────────────────────

export class DrawingManager {
  constructor(map, canvas_info, callbacks) {
    this._map = map;
    this._canvas_info = canvas_info;
    this._callbacks = callbacks;

    this._layer_to_annotation = new Map(); // leaflet_id → record
    this._selected_layer = null;
    this._active_draw_handler = null;
    this._edit_handler = null;
    this._is_editing = false;

    this._feature_group = new L.FeatureGroup();
    this._feature_group.addTo(map);

    this._bind_map_events();
  }

  // ── Draw ────────────────────────────────────────────────────────────────────

  start_draw(type) {
    if (this._is_editing) this.finish_edit();
    this._stop_active_draw();

    const map = this._map;
    let handler;

    if (type === 'point') {
      handler = new L.Draw.Marker(map, { icon: MARKER_ICON });
    } else if (type === 'linestring') {
      handler = new L.Draw.Polyline(map, { shapeOptions: STYLE_DEFAULT, showLength: false });
    } else if (type === 'polygon') {
      handler = new L.Draw.Polygon(map, { shapeOptions: STYLE_DEFAULT, showArea: false });
    } else {
      return;
    }

    this._active_draw_handler = handler;
    handler.enable();
  }

  stop_draw() {
    this._stop_active_draw();
  }

  // ── Edit / move ─────────────────────────────────────────────────────────────

  start_edit() {
    if (this._feature_group.getLayers().length === 0) return;
    this._stop_active_draw();
    this._deselect_current();

    // Apply editing style to all shapes so it's clear they're moveable
    this._feature_group.eachLayer((layer) => {
      if (layer.setStyle) layer.setStyle(STYLE_EDITING);
    });

    this._edit_handler = new L.EditToolbar.Edit(this._map, {
      featureGroup: this._feature_group,
      selectedPathOptions: STYLE_EDITING,
    });
    this._edit_handler.enable();
    this._is_editing = true;
    this._callbacks.on_edit_mode_changed?.(true);
  }

  finish_edit() {
    if (!this._edit_handler) return;
    this._edit_handler.save();   // fires draw:edited for changed layers
    this._edit_handler.disable();
    this._edit_handler = null;
    this._is_editing = false;

    // Restore default styles
    this._feature_group.eachLayer((layer) => {
      const lid = layer._leaflet_id;
      const record = this._layer_to_annotation.get(lid);
      if (record) this._apply_style(layer, record.type, false);
    });

    this._callbacks.on_edit_mode_changed?.(false);
  }

  cancel_edit() {
    if (!this._edit_handler) return;
    this._edit_handler.revertLayers();
    this._edit_handler.disable();
    this._edit_handler = null;
    this._is_editing = false;

    this._feature_group.eachLayer((layer) => {
      const lid = layer._leaflet_id;
      const record = this._layer_to_annotation.get(lid);
      if (record) this._apply_style(layer, record.type, false);
    });

    this._callbacks.on_edit_mode_changed?.(false);
  }

  get is_editing() {
    return this._is_editing;
  }

  // ── Selection ───────────────────────────────────────────────────────────────

  select(annotation_id) {
    this._deselect_current();
    if (!annotation_id) return;

    for (const [lid, record] of this._layer_to_annotation) {
      if (record.id === annotation_id) {
        const layer = this._feature_group.getLayer(lid);
        if (layer) this._select_layer(layer);
        break;
      }
    }
  }

  // ── Delete ──────────────────────────────────────────────────────────────────

  delete_selected() {
    if (!this._selected_layer) return;
    const lid = this._selected_layer._leaflet_id;
    const record = this._layer_to_annotation.get(lid);
    if (!record) return;

    this._feature_group.removeLayer(this._selected_layer);
    this._layer_to_annotation.delete(lid);
    this._selected_layer = null;

    this._callbacks.on_deleted(record.id);
    this._callbacks.on_selected(null);
  }

  // ── Bulk load ───────────────────────────────────────────────────────────────

  load_annotations(records) {
    for (const record of records) {
      let layer;
      try {
        layer = this._make_layer_from_record(record);
      } catch (err) {
        console.warn('[DrawingManager] Could not render annotation', record.id, err);
        continue;
      }
      this._feature_group.addLayer(layer);
      const lid = layer._leaflet_id;
      this._layer_to_annotation.set(lid, { ...record, leaflet_id: lid });
      this._bind_layer_click(layer);
    }
  }

  clear() {
    this._deselect_current();
    this._feature_group.clearLayers();
    this._layer_to_annotation.clear();
  }

  destroy() {
    if (this._is_editing) this.cancel_edit();
    this._stop_active_draw();
    this._map.off('draw:created', this._on_draw_created, this);
    this._map.off('draw:edited', this._on_draw_edited, this);
    this._map.off('draw:deleted', this._on_draw_deleted, this);
    this._map.removeLayer(this._feature_group);
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  _bind_map_events() {
    this._map.on('draw:created', this._on_draw_created, this);
    this._map.on('draw:edited', this._on_draw_edited, this);
    this._map.on('draw:deleted', this._on_draw_deleted, this);
  }

  _on_draw_created(e) {
    const layer = e.layer;
    this._active_draw_handler = null;

    const { type, pixels, svg_selector } = this._extract_geometry(layer, e.layerType);
    this._apply_style(layer, type, false);
    this._feature_group.addLayer(layer);

    const lid = layer._leaflet_id;
    const record = create_annotation_record({
      leaflet_id: lid,
      type,
      pixels,
      svg_selector,
      manifest_url: this._canvas_info.manifest_url,
      canvas_id: this._canvas_info.canvas_id,
      canvas_width: this._canvas_info.canvas_width,
      canvas_height: this._canvas_info.canvas_height,
    });

    this._layer_to_annotation.set(lid, record);
    this._bind_layer_click(layer);

    this._deselect_current();
    this._select_layer(layer);
    this._callbacks.on_created(record);
  }

  _on_draw_edited(e) {
    e.layers.eachLayer((layer) => {
      const lid = layer._leaflet_id;
      const existing = this._layer_to_annotation.get(lid);
      if (!existing) return;

      const { pixels, svg_selector } = this._extract_geometry(layer, existing.type);
      const updated = update_annotation_geometry(existing, pixels, svg_selector, lid);
      this._layer_to_annotation.set(lid, updated);
      this._callbacks.on_updated(updated);
    });
  }

  _on_draw_deleted(e) {
    e.layers.eachLayer((layer) => {
      const lid = layer._leaflet_id;
      const record = this._layer_to_annotation.get(lid);
      if (!record) return;
      this._layer_to_annotation.delete(lid);
      if (this._selected_layer === layer) {
        this._selected_layer = null;
        this._callbacks.on_selected(null);
      }
      this._callbacks.on_deleted(record.id);
    });
  }

  _extract_geometry(layer, layer_type) {
    const { canvas_width, canvas_height } = this._canvas_info;
    let type, pixels, svg_selector;

    if (layer_type === 'marker' || layer_type === 'point') {
      type = 'point';
      const px = latlng_to_pixel(layer.getLatLng(), canvas_height);
      pixels = [px];
      svg_selector = point_to_svg_selector(px, canvas_width, canvas_height);
    } else if (layer_type === 'polyline' || layer_type === 'linestring') {
      type = 'linestring';
      pixels = latlngs_to_pixels(layer.getLatLngs(), canvas_height);
      svg_selector = line_to_svg_selector(pixels, canvas_width, canvas_height);
    } else {
      type = 'polygon';
      const latlngs = layer.getLatLngs();
      const ring = Array.isArray(latlngs[0]) ? latlngs[0] : latlngs;
      pixels = latlngs_to_pixels(ring, canvas_height);
      svg_selector = polygon_to_svg_selector(pixels, canvas_width, canvas_height);
    }

    return { type, pixels, svg_selector };
  }

  _make_layer_from_record(record) {
    const { canvas_height } = this._canvas_info;
    const { type, pixels } = record;

    if (type === 'point') {
      const ll = { lat: canvas_height - pixels[0].y, lng: pixels[0].x };
      return L.marker(ll, { icon: MARKER_ICON });
    }

    const latlngs = pixels_to_latlngs(pixels, canvas_height);

    if (type === 'linestring') {
      const line = L.polyline(latlngs);
      this._apply_style(line, 'linestring', false);
      return line;
    }

    const poly = L.polygon(latlngs);
    this._apply_style(poly, 'polygon', false);
    return poly;
  }

  _bind_layer_click(layer) {
    layer.on('click', (e) => {
      if (this._is_editing) return; // ignore clicks during edit mode
      L.DomEvent.stopPropagation(e);
      this._deselect_current();
      this._select_layer(layer);
      const lid = layer._leaflet_id;
      const record = this._layer_to_annotation.get(lid);
      this._callbacks.on_selected(record?.id ?? null);
    });
  }

  _select_layer(layer) {
    this._selected_layer = layer;
    this._apply_style(layer, this._get_type(layer), true);
  }

  _deselect_current() {
    if (!this._selected_layer) return;
    this._apply_style(this._selected_layer, this._get_type(this._selected_layer), false);
    this._selected_layer = null;
  }

  _get_type(layer) {
    return this._layer_to_annotation.get(layer._leaflet_id)?.type ?? 'polygon';
  }

  _apply_style(layer, type, selected) {
    if (type === 'point') {
      layer.setIcon?.(selected ? MARKER_ICON_SELECTED : MARKER_ICON);
      return;
    }
    layer.setStyle?.(selected ? STYLE_SELECTED : STYLE_DEFAULT);
  }

  _stop_active_draw() {
    if (this._active_draw_handler) {
      try { this._active_draw_handler.disable(); } catch (_) { /* ignore */ }
      this._active_draw_handler = null;
    }
  }
}
