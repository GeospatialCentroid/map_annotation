# IIIF Image Annotation Editor

## Project overview

Build a browser-based JavaScript application that lets users open a IIIF image by pasting a IIIF Presentation API manifest URL, view the image in a Leaflet viewer, and create spatial annotations directly on the image.

Users must be able to create **points, lines, and polygons**, and associate each shape with a transcription and richer descriptive text. Store annotations using the **W3C Web Annotation Data Model**, serialized as JSON-LD. Save annotation changes to a Google Sheet as they are made.

The application should produce portable, standards-based annotation data that can later be consumed by Historic Map Explorer and transformed into GeoJSON using Allmaps georeferencing data.

This README is the product and implementation specification. Kiro should use it as the source of truth when planning and implementing the application.

---

## 1. Goals

1. Load IIIF Presentation API 2.x and 3.x manifests from a user-provided URL.
2. Identify a suitable Canvas and its image service.
3. Display the scanned image in Leaflet, with correct image-pixel coordinates at every zoom level.
4. Let users draw and edit point, line, and polygon annotations.
5. Associate each annotation with:
   - A short transcription or label.
   - A longer description or rich annotation text.
   - Optional annotation purpose/category, tags, and references.
6. Serialize annotations as W3C Web Annotation JSON-LD using `SpecificResource` targets and SVG selectors.
7. Autosave annotation additions, edits, and deletions to a Google Sheet.
8. Reload saved annotations when the same manifest and Canvas are opened again.
9. Support exporting the complete annotation set as a standalone JSON-LD file.
10. Keep the data model compatible with future Allmaps image-to-geographic transformation and GeoJSON export.

## 2. Non-goals for the first release

- Do not build a georeferencing editor. Users will georeference the same IIIF manifest separately in Allmaps.
- Do not modify, crop, or overwrite the original IIIF image or manifest.
- Do not require users to create an account for the initial prototype.
- Do not make GeoJSON the authoritative annotation format. JSON-LD Web Annotations are authoritative; GeoJSON will be a future derived format after georeferencing.
- Do not assume that every IIIF manifest has only one Canvas or one image. The initial interface may default to the first suitable Canvas, but the code should make Canvas selection possible.
- Do not invent image-service URLs when the manifest does not provide enough information. Display a useful error and explain what is missing.

---

## 3. Suggested technology

Use a small, maintainable JavaScript application.

| Area | Preferred approach |
|---|---|
| Language | JavaScript (ES modules) |
| UI | React |
| Map/image viewer | Leaflet |
| IIIF manifest parsing | A maintained IIIF Presentation API parser, or a small well-tested adapter for Presentation 2 and 3 |
| Drawing/editing | Leaflet.draw |
| Annotation format | W3C Web Annotation Data Model, JSON-LD |
| Geometry in annotations | SVG Selector |
| Persistence | Google Sheets through a write-capable API |
| CSV reading | Published Google Sheets CSV URL supplied below |
| Testing | React Testing Library |
| Code quality | ESLint and Prettier all code writen to use Snake case |

Keep IIIF parsing, Leaflet rendering, annotation serialization, and persistence in separate modules. Avoid putting all application logic in React components.

### Important Leaflet coordinate decision

The Leaflet map is an image viewer, not a geographic basemap. Use `L.CRS.Simple` or an equivalent image-coordinate configuration. Treat the original Canvas image as a two-dimensional pixel plane.

Use a consistent coordinate convention throughout the application:

- SVG coordinates: `x` increases to the right; `y` increases downwards.
- Canvas dimensions: original IIIF Canvas width and height in pixels.
- Leaflet `LatLng`: Leaflet's first coordinate represents vertical position and its second represents horizontal position. Implement and test explicit conversion functions between Leaflet coordinates and image-pixel `(x, y)` coordinates.
- Do not use browser display pixels or the current zoom level as annotation coordinates.
- Store selectors relative to the original Canvas coordinate system, not the displayed tile size.

This ensures annotations remain in the correct position when the viewer is resized or zoomed and allows a future Allmaps transformation to use the same image coordinate space.

---

## 4. User workflow

### Step 1: Open a IIIF manifest

The landing view should include:

- A text field labelled **IIIF Manifest URL**.
- An **Open manifest** button.
- A short example/help message explaining that users should paste a IIIF Presentation manifest URL, not an individual image URL.

Use this manifest URL as a test example during development:

`https://iiif.io/api/cookbook/recipe/0001-mvm-image/manifest.json`

When the user submits a URL:

1. Validate that it is a URL.
2. Fetch the manifest.
3. Detect whether it uses IIIF Presentation API 2.x or 3.x.
4. Parse the manifest and find its Canvases.
5. Select the first suitable Canvas by default.
6. Extract the Canvas identifier, label, width, height, and image service information.
7. Display the image in Leaflet.
8. Show the manifest label and selected Canvas label in the interface.
9. If the manifest has multiple Canvases, provide a Canvas selector.
10. Show actionable errors for invalid URLs, network failures, unsupported manifests, missing dimensions, or missing image services.

The application must handle CORS failures gracefully. Do not silently proxy arbitrary URLs through an insecure public proxy. Explain that the IIIF host must permit browser access, or document a configurable trusted backend proxy if one is later required.

### Step 2: View the image

Display the IIIF image in a Leaflet viewer.

Preferred image delivery:

- Use the IIIF Image API service referenced by the manifest.
- Request image tiles or appropriately sized image regions through the IIIF Image API.
- Use a maintained Leaflet IIIF integration if it is compatible with the chosen Leaflet version and the required Presentation API versions.
- If a Leaflet IIIF plugin cannot handle the service, implement a small adapter that requests the image at the needed dimensions and displays it with Leaflet.

The viewer must:

- Preserve the original image aspect ratio.
- Support zooming and panning.
- Fit the image to the available viewer area on initial load.
- Keep annotation geometry aligned at every zoom level.
- Work with large images without requiring the full-resolution image to be downloaded at once.
- Provide a visible indication of the image dimensions.

If the manifest contains multiple image bodies or services, choose a usable IIIF Image API service and retain the original manifest and Canvas identifiers.

### Step 3: Create annotations

Provide drawing controls for:

- **Point**: a location or individual feature.
- **LineString**: a road, railway, river, boundary segment, or other linear feature.
- **Polygon**: a building, property, area, or other bounded feature.

Use Leaflet drawing/editing library. The UI must allow users to:

- Start and finish drawing a shape.
- Select an existing shape.
- Edit its geometry.
- Delete an annotation.
- Open an annotation editor for the selected shape.
- Cancel an unfinished drawing.
- See which shape is currently selected.

Do not make a shape's appearance depend on its transcription text. Use clear, accessible visual styling for points, lines, polygons, selection, and hover states.

### Step 4: Add transcription and descriptive information

When a user finishes drawing a shape, open an annotation form side panel.

Fields:

| Field | Required? | Purpose |
|---|---:|---|
| Transcription / label | No | Short text copied from the map, such as a street name or building label |
| Description | No | Longer descriptive or historical information |
| Category / purpose | No | Optional controlled category, such as transcription, description, identification, or commentary |
| Tags | No | User-defined keywords |
| Reference URL | No | Optional archival catalogue record or external source |

Allow an annotation to have a transcription, a description, both, or neither while it is being edited. Before saving, require at least one non-empty body value, unless the user explicitly chooses to save a geometry-only annotation.

### Rich annotation text

The description field should support basic rich text, at minimum:

- Paragraphs.
- Bold and italic.
- Bulleted and numbered lists.
- Hyperlinks.

Store rich text in a portable and predictable format. Prefer HTML in a `TextualBody` with `format: "text/html"` if the editor produces sanitized HTML. Also retain a plain-text transcription as `text/plain`.

Security requirements:

- Sanitize user-entered HTML before rendering it.
- Do not allow scripts, event-handler attributes, embedded iframes, or unsafe URL schemes.
- Render user-generated annotation text safely.
- Do not interpret arbitrary HTML from the Google Sheet as trusted content.

The UI should distinguish a transcription from descriptive commentary. Do not combine them into one unstructured string.

---

## 5. W3C Web Annotation JSON-LD data model

Use the W3C Web Annotation Data Model:

`https://www.w3.org/TR/annotation-model/`

Use the JSON-LD context:

`http://www.w3.org/ns/anno.jsonld`

Each annotation should be a W3C `Annotation` with:

- A stable, unique `id` URI.
- `type: "Annotation"`.
- One or more `body` resources.
- A `target` that is a `SpecificResource`.
- The IIIF Canvas URI as the target `source`.
- An SVG selector that describes the selected image region.
- `creator` and `created` / `modified` provenance where available.

### Example: polygon with transcription and description

The following is an illustrative annotation. The coordinates and identifiers are examples only.

```json
{
  "@context": "http://www.w3.org/ns/anno.jsonld",
  "id": "https://example.org/annotations/annotation-001",
  "type": "Annotation",
  "motivation": "supplementing",
  "created": "2026-01-15T18:30:00Z",
  "modified": "2026-01-15T18:45:00Z",
  "creator": {
    "type": "Person",
    "name": "Anonymous contributor"
  },
  "body": [
    {
      "type": "TextualBody",
      "purpose": "transcribing",
      "value": "CITY HALL",
      "format": "text/plain",
      "language": "en"
    },
    {
      "type": "TextualBody",
      "purpose": "describing",
      "value": "<p>This building is identified as City Hall on the historic map.</p>",
      "format": "text/html",
      "language": "en"
    }
  ],
  "target": {
    "type": "SpecificResource",
    "source": "https://example.org/iiif/canvas/001",
    "selector": {
      "type": "SvgSelector",
      "value": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 2000 1500\"><polygon points=\"450,300 650,300 650,450 450,450\" /></svg>"
    }
  }
}
```

### Annotation body rules

Use separate `TextualBody` objects for distinct kinds of information.

Suggested purposes:

- `transcribing`: exact text visible on the map.
- `describing`: descriptive or historical explanation.
- `commenting`: editorial or interpretive commentary.
- `tagging`: a classification or keyword, if represented as a body.

The W3C model permits extension and controlled vocabularies. Keep the base Web Annotation structure valid and avoid inventing non-standard top-level properties when a standard body or `purpose` can represent the information.

For tags, use the W3C tagging pattern where practical, or a clearly documented application profile. Do not silently overload the transcription field with tags.

### SVG Selector rules

Use `SvgSelector` for point, line, and polygon geometries.

- Use a valid SVG fragment.
- Include the SVG namespace.
- Set the SVG `viewBox` to the original Canvas dimensions: `0 0 {canvasWidth} {canvasHeight}`.
- Use coordinates in original Canvas pixel space.
- Use SVG `<circle>` or another documented SVG geometry for points.
- Use `<polyline>` for lines.
- Use `<polygon>` for polygons.
- Escape XML-sensitive content correctly when serializing.
- Validate SVG before saving.
- Do not store screen-space or zoom-dependent coordinates.

A point may be represented as a small SVG circle. The radius should be expressed in Canvas image units and should remain a sensible marker size when rendered. If a point is represented as a circle, document that convention in the application profile.

For a line, use `<polyline points="x1,y1 x2,y2 ..."/>`.

For a polygon, use `<polygon points="x1,y1 x2,y2 ..."/>`.

A selector should contain geometry only. Transcription and descriptive content belong in the annotation `body`.

### Stable identifiers

Generate a UUID for each annotation. Use a stable URI form, for example:

`https://example.org/annotations/{uuid}`

Make the base URI configurable. If the application is deployed at a stable public URL, use that domain for annotation identifiers.

Keep the annotation identifier unchanged when its geometry or text is edited. Update `modified` on every successful change.

---

## 6. Google Sheets persistence and autosave

### Supplied published CSV URL (read-only)

Use the following published CSV URL to read the existing spreadsheet data:

```text
https://docs.google.com/spreadsheets/d/e/2PACX-1vR-cWFvv-JYNl0T6fxwS5-fKbpFM9qVYTqcRD7r2VvwqzG1kyvx_dnS2NuWe7NcKzPb_eEbYU36aC8X/pub?gid=0&single=true&output=csv
```

Store this in configuration as `GOOGLE_SHEETS_CSV_URL`.

**Important:** A published CSV URL is read-only. It cannot be used to append or update spreadsheet rows. Do not attempt to POST annotation data to this URL.

### Write endpoint required

Implement a separate write-capable endpoint for Google Sheets. Preferred initial option:

- A Google Apps Script deployed as a Web App, with a `doPost(e)` handler that validates and writes annotation records to the spreadsheet.

Alternatively, use a small serverless API (Cloudflare Worker, Netlify Function, Vercel Function, or similar) that writes to Google Sheets through the Google Sheets API.

Store the write endpoint in configuration as:

`ANNOTATION_API_URL`

Do not put Google service-account credentials, OAuth client secrets, or private API keys in browser code or variables. 

### Persistence architecture

Create a persistence adapter with a clear interface, for example:

```javascript
loadAnnotations({ manifestId, canvasId })
saveAnnotation(annotation, { manifestId, canvasId })
deleteAnnotation(annotationId, { manifestId, canvasId })
```

The adapter should be independent of the UI and should be replaceable if the project later moves from Google Sheets to a database.

### Suggested spreadsheet schema

Use one row per annotation. Suggested columns:

| Column | Description |
|---|---|
| `annotation_id` | Stable annotation URI or UUID |
| `manifest_id` | IIIF manifest URI |
| `canvas_id` | IIIF Canvas URI |
| `manifest_label` | Human-readable manifest label |
| `canvas_label` | Human-readable Canvas label |
| `annotation_json` | Complete serialized W3C Web Annotation JSON-LD |
| `created` | ISO 8601 creation timestamp |
| `modified` | ISO 8601 last-modified timestamp |
| `deleted` | Boolean or tombstone status |
| `schema_version` | Application annotation profile version |

The complete JSON-LD object in `annotation_json` is authoritative. Other columns are indexes to make rows easier to find and manage.

If the supplied sheet already has a different header structure, inspect and document it before writing. Do not overwrite or repurpose existing columns without confirmation.

### Autosave behavior

Save changes as they are made:

- Save a newly completed annotation after the user submits its annotation form.
- Save edits after the user commits changes in the annotation form.
- Save geometry edits after the drawing library reports that the edit is complete.
- Save deletion as a tombstone or explicit delete operation. Do not silently leave a deleted annotation in the active dataset.
- Debounce rapid geometry changes so a drag operation does not trigger a request for every pointer movement.
- Do not save every intermediate drawing vertex.
- Show a visible save state: `Saving…`, `Saved`, or `Save failed`.
- If saving fails, retain the local change and provide a retry action.
- Do not show `Saved` until the write endpoint confirms success.
- Avoid duplicate rows when the same annotation is saved more than once. Use `annotation_id` as the upsert key.
- Handle concurrent edits conservatively. At minimum, compare `modified` timestamps or use a version field and warn before overwriting a newer row.

### Local resilience

- Keep a local working copy in browser storage so a reload or temporary network failure does not discard unsaved edits.
- Clearly distinguish locally saved changes from changes confirmed in Google Sheets.
- On reconnect, retry unsaved changes in a controlled queue.
- Do not overwrite newer server data with an older local copy without warning.

### Google Apps Script notes

If using Apps Script:

1. Provide a separate Apps Script source file and setup instructions.
2. The script should validate required fields and payload size.
3. It should find an existing row by `annotation_id` and update it, or append a new row.
4. It should support a tombstone/delete operation.
5. It should return a structured success or error response.
6. It should not trust arbitrary spreadsheet IDs supplied by the browser. Configure the target spreadsheet ID in the Apps Script project.
7. Document deployment permissions and the security implications of an endpoint accessible to anyone.

Apps Script web apps can have cross-origin and redirect behavior that needs testing in the target browser. Do not assume a browser `fetch()` POST will work merely because the endpoint URL responds in a new tab. Implement and test the complete write/readback flow. If direct browser access is unreliable, use a small serverless proxy or a documented form-submit/readback pattern.

### Configuration example

Create `.env.example`:

```dotenv
GOOGLE_SHEETS_CSV_URL=https://docs.google.com/spreadsheets/d/e/2PACX-1vR-cWFvv-JYNl0T6fxwS5-fKbpFM9qVYTqcRD7r2VvwqzG1kyvx_dnS2NuWe7NcKzPb_eEbYU36aC8X/pub?gid=0&single=true&output=csv
ANNOTATION_API_URL=
ANNOTATION_ID_BASE_URL=https://example.org/annotations
```

The application should still run in a local/demo mode if no write endpoint is configured, but it must clearly indicate that annotations are not being persisted remotely.

---

## 7. Loading and matching saved annotations

When a manifest and Canvas are opened:

1. Read the manifest and selected Canvas identifiers.
2. Query the persistence adapter for annotations matching both identifiers.
3. Parse each `annotation_json` value.
4. Validate that it is a Web Annotation targeting the selected Canvas.
5. Parse the SVG selector.
6. Convert SVG image-pixel geometry into Leaflet coordinates.
7. Render the annotation shapes.
8. Populate the annotation list or sidebar.

Do not match annotations only by the manifest's human-readable label. Use the stable manifest and Canvas URIs.

If the same manifest is served from a different URL or has aliases, do not assume the aliases are equivalent. A future mapping/alias feature can address that explicitly.

If an annotation has an unsupported selector or malformed JSON-LD, skip rendering that annotation, log a useful diagnostic, and show a non-blocking warning. One malformed record must not prevent all other annotations from loading.

---

## 8. Interface requirements

Use a clean, accessible interface suitable for archivists, librarians, and researchers.

Suggested layout:

```text
+--------------------------------------------------------------+
| IIIF Image Annotation Editor                                 |
| [ IIIF Manifest URL                                  ] [Open] |
+-------------------+------------------------------------------+
| Annotations       |                                          |
|                   |                                          |
| [ + Point ]       |                                          |
| [ + Line ]        |              LEAFLET VIEWER              |
| [ + Polygon ]     |                                          |
|                   |       Historic IIIF image with           |
| Annotation list  |       editable annotation shapes         |
|                   |                                          |
| - City Hall       |                                          |
| - Main Street     |                                          |
| - River           |                                          |
+-------------------+------------------------------------------+
| [Export JSON-LD]                    Save status: Saved        |
+--------------------------------------------------------------+
```

The layout should adapt to smaller screens. On narrow screens, the annotation panel may become a collapsible drawer.

### Annotation list

Display a list of annotations with:

- Shape icon.
- Transcription or first line of description.
- Category, if supplied.
- Save status if relevant.

Selecting an item should pan/zoom to its geometry, highlight it, and open its details.

### Annotation editor

Provide a form or side panel for the selected shape. Include:

- Transcription field.
- Rich description editor.
- Category/purpose selector.
- Tags.
- Optional reference URL.
- Save/apply and cancel controls.

Because autosave is required, the Save/Apply control commits the local edit and starts remote persistence. It does not replace the automatic persistence behavior for completed geometry edits.

### Accessibility

- Use semantic HTML and accessible labels.
- All drawing toolbar actions must have text labels or accessible names.
- Provide keyboard access to the annotation list and annotation editor.
- Do not rely on colour alone to communicate shape type or save status.
- Ensure visible focus indicators and adequate contrast.
- Make save errors available to assistive technologies through an appropriate live region.

---

## 9. Export

Provide an **Export JSON-LD** action.

The exported document should be a valid JSON-LD representation of the annotations for the selected Canvas. Prefer a W3C-compatible `AnnotationPage` containing the annotation objects:

```json
{
  "@context": "http://www.w3.org/ns/anno.jsonld",
  "id": "https://example.org/annotation-pages/canvas-001",
  "type": "AnnotationPage",
  "items": [
    {
      "@context": "http://www.w3.org/ns/anno.jsonld",
      "id": "https://example.org/annotations/annotation-001",
      "type": "Annotation",
      "motivation": "supplementing",
      "body": [],
      "target": {}
    }
  ]
}
```

The example is illustrative; exported annotations must contain their actual bodies and targets.

Export requirements:

- Include the selected Canvas URI.
- Include all non-deleted annotations.
- Preserve annotation IDs, provenance, bodies, and SVG selectors.
- Use UTF-8.
- Use a filename derived safely from the manifest/Canvas label, for example `fort-collins-1901-annotations.json`.
- Do not export internal UI state or Leaflet objects.

A future enhancement may expose an IIIF Presentation API 3 AnnotationPage URL or provide a manifest integration recipe. Do not modify the source manifest in the first release.

---

## 10. Future Allmaps and GeoJSON compatibility

The application must be designed so annotations can later be transformed into geographic GeoJSON when the same IIIF image is georeferenced in Allmaps.

The intended future workflow is:

1. User creates annotations against the IIIF Canvas.
2. Application saves W3C Web Annotation JSON-LD with SVG selectors in original Canvas pixel coordinates.
3. User opens the same IIIF manifest in Allmaps Editor and georeferences it.
4. Historic Map Explorer retrieves the Allmaps georeferencing annotation.
5. A future transformation module uses `@allmaps/annotation` and `@allmaps/transform` to convert the SVG image geometry into geographic GeoJSON.
6. Annotation bodies and metadata become GeoJSON feature properties.

Relevant resources:

- W3C Web Annotation Data Model: https://www.w3.org/TR/annotation-model/
- IIIF Presentation API 3.0: https://iiif.io/api/presentation/3.0/
- Allmaps documentation: https://docs.allmaps.org/
- Allmaps annotation transformation guide: https://docs.allmaps.org/guides/transforming-ocr-annotations
- Allmaps transform package: https://docs.allmaps.org/packages/transform/

Do not implement the Allmaps transformation in the first release unless it can be added without compromising the annotation editor. The most important requirement now is to preserve correct Canvas pixel coordinates and valid SVG selectors.

---

## 11. Suggested application structure

Use a structure similar to:

```text
src/
  app/
    App.jsx
    app.css
  components/
    ManifestUrlForm.jsx
    CanvasSelector.jsx
    ImageViewer.jsx
    DrawingToolbar.jsx
    AnnotationList.jsx
    AnnotationEditor.jsx
    SaveStatus.jsx
  iiif/
    parseManifest.js
    resolveCanvas.js
    resolveImageService.js
  annotations/
    createAnnotation.js
    svgSelector.js
    parseAnnotation.js
    validateAnnotation.js
    serializeAnnotationPage.js
    coordinateConversion.js
  persistence/
    annotationRepository.js
    googleSheetsRepository.js
    localDraftRepository.js
  utils/
    sanitizeHtml.js
    ids.js
    errors.js
  main.jsx

apps-script/
  Code.gs

tests/
  iiif/
  annotations/
  coordinate-conversion/
  persistence/
```

This is a suggested structure, not a requirement to create empty files. Keep modules cohesive and avoid unnecessary abstraction.

---

## 12. Error handling and security

- Validate all user-provided URLs.
- Restrict unsupported URL schemes; allow HTTPS and, for local development where needed, HTTP.
- Do not evaluate manifest content or annotation HTML as code.
- Sanitize rich text before rendering.
- Validate SVG selector XML and reject scripts, foreign objects, event handlers, external references, and other unsafe SVG content.
- Escape values written to spreadsheet cells where spreadsheet formula injection could occur.
- Set reasonable request and payload size limits.
- Handle network errors, timeouts, malformed JSON, unsupported IIIF versions, missing image services, and persistence failures.
- Do not include secrets in frontend environment variables.
- Do not claim a save succeeded until the persistence layer confirms it.
- Avoid logging private annotation text unnecessarily.

---

## 13. Testing requirements

Create automated tests for at least the following.

### IIIF handling

- Valid Presentation API 2 manifest.
- Valid Presentation API 3 manifest.
- Manifest with multiple Canvases.
- Canvas with missing image service.
- Invalid URL and malformed manifest.
- CORS/network error handling.

### Geometry and selectors

- Point converts from Leaflet coordinates to image-pixel coordinates and back.
- LineString converts correctly.
- Polygon converts correctly, including closing ring behavior.
- Geometry remains aligned after zoom and pan.
- Geometry remains aligned after viewer resize.
- SVG selector `viewBox` equals original Canvas dimensions.
- SVG serialization and parsing round-trip without changing coordinates.
- Invalid or unsafe SVG is rejected.

### Annotation model

- Create valid W3C Annotation JSON-LD.
- Separate transcription and description bodies.
- Preserve annotation ID after editing.
- Update `modified` after edits.
- Export a valid AnnotationPage.
- Handle annotations with no transcription but a description, and vice versa.

### Persistence

- Load annotations by manifest and Canvas ID.
- Insert a new annotation.
- Update an existing annotation without creating a duplicate row.
- Delete/tombstone an annotation.
- Handle failed writes and retry.
- Preserve unsaved changes locally.
- Show correct save status.
- Detect a newer server version before overwriting.

---

## 14. Development phases

Implement in small, testable phases.

### Phase 1: Project foundation and IIIF display

- Create the React project.
- Add Leaflet and the selected drawing library.
- Build the manifest URL form.
- Parse Presentation API 2 and 3 manifests.
- Display the first Canvas image.
- Add Canvas selection if needed.
- Verify original image-pixel coordinate handling.

**Deliverable:** A user can paste a IIIF manifest URL and view its image in Leaflet.

### Phase 2: Drawing and geometry

- Add point, line, and polygon drawing.
- Add selection, editing, and deletion.
- Implement image-pixel/Leaflet coordinate conversion.
- Serialize and parse SVG selectors.
- Add geometry unit tests.

**Deliverable:** A user can draw and edit all three geometry types, with selectors in original Canvas coordinates.

### Phase 3: Annotation editor and JSON-LD

- Build the transcription and rich description editor.
- Add categories, tags, and reference URLs.
- Generate valid W3C Web Annotation JSON-LD.
- Display saved annotations in the sidebar.
- Add JSON-LD export.

**Deliverable:** A user can create, edit, delete, and export standards-based annotations.

### Phase 4: Google Sheets persistence

- Inspect the supplied CSV's existing headers and records.
- Confirm the spreadsheet schema before changing it.
- Implement the write-capable Apps Script or serverless endpoint.
- Implement load, upsert, and delete/tombstone operations.
- Add autosave, local recovery, retry, and save status.
- Test the full browser-to-sheet write and readback workflow.

**Deliverable:** Annotation changes persist to the Google Sheet and reload when the same Canvas is opened.

### Phase 5: Documentation and handoff

- Write setup instructions.
- Document Google Apps Script deployment or serverless API configuration.
- Add `.env.example`.
- Document the JSON-LD annotation profile and SVG coordinate convention.
- Document known limitations and future Allmaps integration.
- Ensure the app runs from a clean clone using the README instructions.

**Deliverable:** A reproducible application that another developer can run and maintain.

---

## 15. Definition of done

The first release is complete when:

- [ ] A user can paste a IIIF Presentation API 2 or 3 manifest URL.
- [ ] The application displays a Canvas image in Leaflet.
- [ ] The user can create a point, line, and polygon.
- [ ] The user can edit and delete shapes.
- [ ] Each shape can have a transcription and rich descriptive text.
- [ ] Annotations are serialized as W3C Web Annotation JSON-LD.
- [ ] SVG selectors use original Canvas pixel coordinates.
- [ ] Annotations are associated with the correct Canvas URI.
- [ ] Changes autosave to the configured Google Sheets write endpoint.
- [ ] Saved annotations reload when the same manifest and Canvas are reopened.
- [ ] Save failures are visible and do not discard local edits.
- [ ] The user can export an AnnotationPage as JSON-LD.
- [ ] The application has automated tests for coordinate conversion and annotation serialization.
- [ ] The README documents setup, configuration, deployment, and the Google Sheets write endpoint.

## 16. Instructions to Kiro

Before implementing:

1. Review this specification and propose a concise implementation plan.
2. Identify any uncertain technical choices, especially IIIF Image API display in Leaflet and the Google Sheets write mechanism.
3. Inspect the supplied published CSV endpoint and report its actual headers and existing structure if it is accessible from the development environment.
4. Do not assume the published CSV endpoint supports writes.
5. Recommend a safe and testable write architecture for the spreadsheet.
6. Implement in the phases above. Keep the app runnable at the end of each phase.
7. Add tests as features are implemented.
8. Do not silently change the W3C annotation model or coordinate convention.
9. Ask before changing or overwriting existing Google Sheet columns or data.
10. Prioritize a working, interoperable annotation workflow over unnecessary features.

The core architectural principle is:

**IIIF provides the image. Leaflet provides the annotation interface. W3C Web Annotation JSON-LD stores the interpretation. Google Sheets provides the initial persistence layer. Allmaps can later transform the image-based SVG geometry into geographic GeoJSON.**
