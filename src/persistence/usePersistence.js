/**
 * usePersistence.js
 *
 * React hook for the Phase 4 persistence lifecycle.
 *
 * Schema: one row per manifest in Google Sheets.
 * Every save replaces the entire annotation array for the manifest.
 *
 * Modes
 * ─────
 *   Online  (offline_mode = false, default)
 *     Saves go directly to Google Sheets. No localStorage used.
 *     Load reads from the CSV.
 *
 *   Offline (offline_mode = true)
 *     Saves go to localStorage only. No remote calls.
 *     Load reads from localStorage.
 *
 * API
 * ───
 *   save_all(manifest_url, annotations, offline_mode)
 *   delete_all(manifest_url, offline_mode)
 *   load_for_manifest(manifest_url, offline_mode) → Promise<object[]>
 *   retry_pending()
 *   save_status
 */

import { useState, useRef, useCallback } from 'react';
import { save_annotations, load_annotations_for_manifest }
  from './googleSheetsRepository.js';
import {
  upsert_draft, remove_draft, get_drafts, clear_drafts,
} from './localDraftRepository.js';
import { has_write_endpoint } from '../config.js';

const MAX_RETRIES   = 3;
const RETRY_DELAY   = 2000;
const SAVED_TIMEOUT = 3000;

// localStorage key for the whole-manifest array
const DRAFT_KEY = (manifest_url) => `map_annotation_draft::${manifest_url}`;

function read_local(manifest_url) {
  try {
    const raw = localStorage.getItem(DRAFT_KEY(manifest_url));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function write_local(manifest_url, annotations) {
  try {
    localStorage.setItem(DRAFT_KEY(manifest_url), JSON.stringify(annotations));
  } catch (err) {
    console.warn('[usePersistence] localStorage write failed:', err.message);
  }
}

function clear_local(manifest_url) {
  try { localStorage.removeItem(DRAFT_KEY(manifest_url)); } catch { /* ignore */ }
}

export function usePersistence() {
  const [save_status, set_save_status] = useState('idle');
  const saved_timer_ref = useRef(null);
  const retry_ref       = useRef(null); // { manifest_url, annotations } pending retry

  function show_saving() {
    if (saved_timer_ref.current) clearTimeout(saved_timer_ref.current);
    set_save_status('saving');
  }

  function show_saved() {
    set_save_status('saved');
    saved_timer_ref.current = setTimeout(() => set_save_status('idle'), SAVED_TIMEOUT);
  }

  function show_error() { set_save_status('error'); }

  // ── Remote write ────────────────────────────────────────────────────────────

  async function attempt_save(manifest_url, annotations, attempt = 1) {
    try {
      await save_annotations(manifest_url, annotations);
      clear_local(manifest_url);
      retry_ref.current = null;
      show_saved();
    } catch (err) {
      console.warn(`[usePersistence] Save attempt ${attempt} failed:`, err.message);
      if (attempt < MAX_RETRIES) {
        setTimeout(
          () => attempt_save(manifest_url, annotations, attempt + 1),
          RETRY_DELAY * Math.pow(2, attempt - 1)
        );
      } else {
        // Keep the pending save so retry_pending() can flush it
        retry_ref.current = { manifest_url, annotations };
        show_error();
      }
    }
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * Save the complete current annotations array for a manifest.
   * Called whenever any annotation is created, updated, or deleted.
   *
   * @param {string}   manifest_url
   * @param {object[]} annotations   Full current list (not just the changed one)
   * @param {boolean}  offline_mode
   */
  const save_all = useCallback((manifest_url, annotations, offline_mode) => {
    if (offline_mode) {
      write_local(manifest_url, annotations);
      set_save_status('local');
      return;
    }

    if (!has_write_endpoint()) {
      set_save_status('error');
      console.warn('[usePersistence] No write endpoint configured.');
      return;
    }

    // Write locally first so a failed remote save doesn't lose data
    write_local(manifest_url, annotations);
    show_saving();
    attempt_save(manifest_url, annotations);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Load annotations for a manifest.
   * Online: fetch CSV. Offline: read localStorage.
   *
   * @param {string}  manifest_url
   * @param {boolean} offline_mode
   * @returns {Promise<object[]>}
   */
  const load_for_manifest = useCallback(async (manifest_url, offline_mode) => {
    if (offline_mode) {
      return read_local(manifest_url) ?? [];
    }

    try {
      return await load_annotations_for_manifest(manifest_url);
    } catch (err) {
      console.warn('[usePersistence] Remote load failed, checking local cache:', err.message);
      return read_local(manifest_url) ?? [];
    }
  }, []);

  /**
   * Retry the last failed remote save.
   */
  const retry_pending = useCallback(() => {
    if (!retry_ref.current) return;
    if (!has_write_endpoint()) return;
    const { manifest_url, annotations } = retry_ref.current;
    show_saving();
    attempt_save(manifest_url, annotations);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return { save_status, save_all, load_for_manifest, retry_pending };
}
