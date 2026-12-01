/**
 * Code.gs — IIIF Annotation Editor · Google Apps Script web app
 *
 * Spreadsheet schema (3 columns, row 1 is the header):
 *   A: id             — manifest URL (human-readable grouping key)
 *   B: annotation_id  — annotation UUID URI (the true upsert key)
 *   C: annotation     — full annotation record JSON
 *
 * Deploy as: Execute as Me · Anyone can access
 *
 * POST body (Content-Type: text/plain;charset=utf-8), JSON string:
 *   {
 *     id:             string   manifest URL
 *     annotation_id:  string   annotation UUID URI
 *     annotationText: string   full record JSON (or "" for delete)
 *     action?:        "delete"
 *   }
 *
 * Response JSON:
 *   { status: "success", action: "created"|"updated"|"deleted", id: string }
 *   { status: "error",   message: string }
 */

// ── Configuration ─────────────────────────────────────────────────────────────

// Set this to the ID of your spreadsheet.
// Find it in the sheet URL: .../spreadsheets/d/{SPREADSHEET_ID}/edit
var SPREADSHEET_ID = '1Qcf7YEZPI3TaSxFODkXW1cYC9OkMFyB9MmVUSbRFjf4';

var SHEET_NAME     = 'Sheet1';
var MAX_PAYLOAD_BYTES = 500000; // 500 KB safety limit

// ── Entry point ───────────────────────────────────────────────────────────────

function doPost(e) {
  try {
    // Parse body
    if (!e || !e.postData || !e.postData.contents) {
      return json_response({ status: 'error', message: 'Empty request body.' });
    }

    if (e.postData.contents.length > MAX_PAYLOAD_BYTES) {
      return json_response({ status: 'error', message: 'Payload too large.' });
    }

    var payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (parse_err) {
      return json_response({ status: 'error', message: 'Invalid JSON in request body.' });
    }

    // Validate required fields
    var annotation_id = (payload.annotation_id || '').toString().trim();
    var manifest_url  = (payload.id            || '').toString().trim();
    var annotation_text = (payload.annotationText || '').toString();
    var action        = (payload.action        || '').toString().trim().toLowerCase();

    if (!annotation_id) {
      return json_response({ status: 'error', message: 'annotation_id is required.' });
    }

    // Open sheet
    var ss    = SpreadsheetApp.openById(SPREADSHEET_ID);
    var sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) {
      return json_response({ status: 'error', message: 'Sheet "' + SHEET_NAME + '" not found.' });
    }

    // Ensure header row exists
    ensure_headers(sheet);

    if (action === 'delete') {
      return handle_delete(sheet, annotation_id);
    }

    if (!annotation_text) {
      return json_response({ status: 'error', message: 'annotationText is required for create/update.' });
    }

    return handle_upsert(sheet, manifest_url, annotation_id, annotation_text);

  } catch (err) {
    return json_response({ status: 'error', message: err.message || 'Unexpected server error.' });
  }
}

// ── Operations ────────────────────────────────────────────────────────────────

function handle_upsert(sheet, manifest_url, annotation_id, annotation_text) {
  var existing_row = find_row_by_annotation_id(sheet, annotation_id);

  if (existing_row > 0) {
    // Update existing row in place
    sheet.getRange(existing_row, 1).setValue(manifest_url);
    sheet.getRange(existing_row, 2).setValue(annotation_id);
    sheet.getRange(existing_row, 3).setValue(annotation_text);
    return json_response({ status: 'success', action: 'updated', id: annotation_id });
  }

  // Append new row
  sheet.appendRow([manifest_url, annotation_id, annotation_text]);
  return json_response({ status: 'success', action: 'created', id: annotation_id });
}

function handle_delete(sheet, annotation_id) {
  var existing_row = find_row_by_annotation_id(sheet, annotation_id);

  if (existing_row > 0) {
    sheet.deleteRow(existing_row);
    return json_response({ status: 'success', action: 'deleted', id: annotation_id });
  }

  // Nothing to delete — treat as success so the client doesn't retry
  return json_response({ status: 'success', action: 'deleted', id: annotation_id });
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Find the 1-based row number whose column B matches annotation_id.
 * Returns 0 if not found.
 */
function find_row_by_annotation_id(sheet, annotation_id) {
  var last_row = sheet.getLastRow();
  if (last_row < 2) return 0; // only header or empty

  var col_b = sheet.getRange(2, 2, last_row - 1, 1).getValues();
  for (var i = 0; i < col_b.length; i++) {
    if (col_b[i][0].toString().trim() === annotation_id) {
      return i + 2; // +1 for 0-index, +1 for header row
    }
  }
  return 0;
}

/**
 * Write the header row if column A row 1 is empty.
 */
function ensure_headers(sheet) {
  if (sheet.getRange(1, 1).getValue().toString().trim() === '') {
    sheet.getRange(1, 1, 1, 3).setValues([['id', 'annotation_id', 'annotation']]);
  }
}

/**
 * Return a JSON ContentService response with CORS headers.
 */
function json_response(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ── CORS pre-flight (GET used by some clients) ────────────────────────────────

function doGet(e) {
  return json_response({ status: 'ok', message: 'IIIF Annotation Editor endpoint is live.' });
}
