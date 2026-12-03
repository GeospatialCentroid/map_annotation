/**
 * Code.gs — IIIF Annotation Editor · Google Apps Script web app
 *
 * Spreadsheet schema (3 columns, row 1 is the header):
 *   A: id          — manifest URL (the upsert key)
 *   B: date_time   — ISO 8601 timestamp of the last save
 *   C: annotation  — JSON array of all annotation records for this manifest
 *
 * One row per manifest. Every save replaces the entire annotation array for
 * that manifest URL.
 *
 * Deploy as: Execute as Me · Anyone can access
 *
 * POST body (Content-Type: text/plain;charset=utf-8), JSON string:
 *   {
 *     id:             string   manifest URL (row key)
 *     date_time:      string   ISO 8601 timestamp
 *     annotationText: string   JSON array of all annotation records
 *     action?:        "delete" deletes the entire row for this manifest
 *   }
 *
 * Response JSON:
 *   { status: "success", action: "created"|"updated"|"deleted", id: string }
 *   { status: "error",   message: string }
 */

// ── Configuration ─────────────────────────────────────────────────────────────

var SPREADSHEET_ID    = '1Qcf7YEZPI3TaSxFODkXW1cYC9OkMFyB9MmVUSbRFjf4';
var SHEET_NAME        = 'Sheet1';
var MAX_PAYLOAD_BYTES = 1000000; // 1 MB — arrays can be larger than single records

var COL_ID         = 1; // manifest URL
var COL_DATE_TIME  = 2; // ISO 8601 timestamp
var COL_ANNOTATION = 3; // JSON array of annotation records

// ── Entry point ───────────────────────────────────────────────────────────────

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return json_response({ status: 'error', message: 'Empty request body.' });
    }

    if (e.postData.contents.length > MAX_PAYLOAD_BYTES) {
      return json_response({ status: 'error', message: 'Payload too large.' });
    }

    var payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (err) {
      return json_response({ status: 'error', message: 'Invalid JSON in request body.' });
    }

    var manifest_url    = (payload.id             || '').toString().trim();
    var date_time       = (payload.date_time       || new Date().toISOString()).toString().trim();
    var annotation_text = (payload.annotationText  || '').toString();
    var action          = (payload.action          || '').toString().trim().toLowerCase();

    if (!manifest_url) {
      return json_response({ status: 'error', message: 'id (manifest URL) is required.' });
    }

    var ss    = SpreadsheetApp.openById(SPREADSHEET_ID);
    var sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) {
      return json_response({ status: 'error', message: 'Sheet "' + SHEET_NAME + '" not found.' });
    }

    ensure_headers(sheet);

    if (action === 'delete') {
      return handle_delete(sheet, manifest_url);
    }

    if (!annotation_text) {
      return json_response({ status: 'error', message: 'annotationText is required.' });
    }

    return handle_upsert(sheet, manifest_url, date_time, annotation_text);

  } catch (err) {
    return json_response({ status: 'error', message: err.message || 'Unexpected server error.' });
  }
}

// ── Operations ────────────────────────────────────────────────────────────────

function handle_upsert(sheet, manifest_url, date_time, annotation_text) {
  var existing_row = find_row_by_manifest_url(sheet, manifest_url);

  if (existing_row > 0) {
    sheet.getRange(existing_row, COL_ID).setValue(manifest_url);
    sheet.getRange(existing_row, COL_DATE_TIME).setValue(date_time);
    sheet.getRange(existing_row, COL_ANNOTATION).setValue(annotation_text);
    return json_response({ status: 'success', action: 'updated', id: manifest_url });
  }

  sheet.appendRow([manifest_url, date_time, annotation_text]);
  return json_response({ status: 'success', action: 'created', id: manifest_url });
}

function handle_delete(sheet, manifest_url) {
  var existing_row = find_row_by_manifest_url(sheet, manifest_url);
  if (existing_row > 0) {
    sheet.deleteRow(existing_row);
  }
  return json_response({ status: 'success', action: 'deleted', id: manifest_url });
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function find_row_by_manifest_url(sheet, manifest_url) {
  var last_row = sheet.getLastRow();
  if (last_row < 2) return 0;

  var col_a = sheet.getRange(2, COL_ID, last_row - 1, 1).getValues();
  for (var i = 0; i < col_a.length; i++) {
    if (col_a[i][0].toString().trim() === manifest_url) {
      return i + 2; // +1 for 0-index, +1 for header row
    }
  }
  return 0;
}

function ensure_headers(sheet) {
  if (sheet.getRange(1, 1).getValue().toString().trim() === '') {
    sheet.getRange(1, 1, 1, 3).setValues([['id', 'date_time', 'annotation']]);
  }
}

function json_response(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  return json_response({ status: 'ok', message: 'IIIF Annotation Editor endpoint is live.' });
}
