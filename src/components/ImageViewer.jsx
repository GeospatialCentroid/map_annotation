/**
 * ImageViewer
 *
 * Mounts a Leaflet map (L.CRS.Simple) with the leaflet-iiif tile layer and
 * a DrawingManager for point/line/polygon annotation. Stays mounted for the
 * lifetime of the app — visibility is controlled by CSS so Leaflet's container
 * is never torn down between URL changes.
 *
 * Props
 * ─────
 *   canvas_info:      { id, label, width, height } | null
 *   info_json_url:    string | null
 *   draw_mode:        'point'|'linestring'|'polygon'|null
 *   on_annotation_created(record)
 *   on_annotation_updated(record)
 *   on_annotation_deleted(annotation_id)
 *   on_annotation_selected(annotation_id | null)
 *   selected_annotation_id: string | null  — drives highlight from sidebar
 *   on_ready(manager)  — called once with the DrawingManager instance
 */

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import '../lib/leaflet-iiif.js';
import { DrawingManager } from '../annotations/drawingManager.js';

export default function ImageViewer({
  canvas_info,
  manifest_url,
  info_json_url,
  draw_mode,
  on_annotation_created,
  on_annotation_updated,
  on_annotation_deleted,
  on_annotation_selected,
  selected_annotation_id,
  on_ready,
}) {
  const container_ref = useRef(null);
  const map_ref = useRef(null);
  const layer_ref = useRef(null);
  const drawing_manager_ref = useRef(null);
  const initialised_ref = useRef(false);

  // ── Initialise Leaflet map exactly once ─────────────────────────────────────
  useEffect(() => {
    if (initialised_ref.current) return;
    if (!container_ref.current) return;
    initialised_ref.current = true;

    const map = L.map(container_ref.current, {
      crs: L.CRS.Simple,
      center: [0, 0],
      zoom: 1,
      minZoom: -10,
      maxZoom: 10,
      attributionControl: false,
      zoomControl: true,
    });

    map.invalidateSize();
    map_ref.current = map;

    return () => {
      if (drawing_manager_ref.current) {
        drawing_manager_ref.current.destroy();
        drawing_manager_ref.current = null;
      }
      map.remove();
      if (container_ref.current) delete container_ref.current._leaflet_id;
      map_ref.current = null;
      layer_ref.current = null;
      initialised_ref.current = false;
    };
  }, []);

  // ── Swap IIIF layer when info_json_url changes ───────────────────────────────
  useEffect(() => {
    const map = map_ref.current;
    if (!map || !info_json_url) return;

    if (layer_ref.current) {
      try { map.removeLayer(layer_ref.current); } catch (_) { /* ignore */ }
      layer_ref.current = null;
    }

    const iiif_layer = L.tileLayer.iiif(info_json_url, {
      fitBounds: true,
      setMaxBounds: false,
      tileFormat: 'jpg',
    });

    layer_ref.current = iiif_layer;
    iiif_layer.addTo(map);
  }, [info_json_url]);

  // ── Create / replace DrawingManager when canvas changes ─────────────────────
  useEffect(() => {
    const map = map_ref.current;
    if (!map || !canvas_info) return;

    if (drawing_manager_ref.current) {
      drawing_manager_ref.current.destroy();
      drawing_manager_ref.current = null;
    }

    const mgr = new DrawingManager(
      map,
      {
        manifest_url: manifest_url ?? canvas_info.id,
        canvas_id: canvas_info.id,
        canvas_width: canvas_info.width,
        canvas_height: canvas_info.height,
      },
      {
        on_created: on_annotation_created ?? (() => {}),
        on_updated: on_annotation_updated ?? (() => {}),
        on_deleted: on_annotation_deleted ?? (() => {}),
        on_selected: on_annotation_selected ?? (() => {}),
      }
    );

    drawing_manager_ref.current = mgr;
    on_ready?.(mgr);
  }, [canvas_info?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Forward draw_mode changes to the manager ─────────────────────────────────
  useEffect(() => {
    const mgr = drawing_manager_ref.current;
    if (!mgr) return;
    if (draw_mode) {
      mgr.start_draw(draw_mode);
    } else {
      mgr.stop_draw();
    }
  }, [draw_mode]);

  // ── Forward selected_annotation_id to manager for highlight ─────────────────
  useEffect(() => {
    drawing_manager_ref.current?.select(selected_annotation_id ?? null);
  }, [selected_annotation_id]);

  // ── Invalidate size when becoming visible ────────────────────────────────────
  useEffect(() => {
    if (canvas_info && map_ref.current) {
      const id = setTimeout(() => map_ref.current?.invalidateSize(), 0);
      return () => clearTimeout(id);
    }
  }, [canvas_info]);

  const is_visible = Boolean(canvas_info && info_json_url);

  return (
    <div style={{ width: '100%', height: '100%', display: is_visible ? 'block' : 'none' }}>
      <div
        ref={container_ref}
        style={{ width: '100%', height: '100%' }}
        aria-label={
          canvas_info
            ? `IIIF image viewer: ${canvas_info.label || canvas_info.id}`
            : 'IIIF image viewer'
        }
        role="application"
      />
      {canvas_info && (
        <div className="canvas-dimensions" aria-label="Canvas dimensions">
          {canvas_info.width} × {canvas_info.height} px
        </div>
      )}
    </div>
  );
}
