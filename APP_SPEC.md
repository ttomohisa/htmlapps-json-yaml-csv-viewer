# APP_SPEC.md

## 1. Product identity

- **Name:** JSON / YAML / CSV Viewer
- **Version:** 1.0.10
- **Purpose:** Inspect, search, profile, validate, and convert common structured-data files without uploading them.
- **Release artifacts:** `dist/index.html` and `dist/index.self-extract.html`

## 2. Supported input

- JSON (`.json`)
- JSON Lines / NDJSON (`.jsonl`, `.ndjson`)
- YAML (`.yaml`, `.yml`) — common YAML subset
- CSV / TSV (`.csv`, `.tsv`)
- Maximum file size: 50 MB
- Decoding: UTF-8, Shift_JIS, UTF-16LE; automatic UTF-8/Shift_JIS choice

Recognized filename extensions take precedence. For `.txt` and extensionless files, check JSON and JSON Lines first. Prefer repeated YAML mapping keys over delimiters in their values. JSON Lines skips blank records but counts every physical line in error locations.

YAML supports scalar roots, including false, null, empty strings and negative numbers. Literal (`|`) and folded (`>`) blocks preserve hashes, extra indentation, and paragraph breaks. Literal blocks keep line breaks. Folded blocks join adjacent ordinary lines. Preserve the final line break when present by default, strip it with `-`, or retain all trailing breaks with `+`.

## 3. Core flow

1. Drop or select a local file.
2. Detect format, encoding, and CSV delimiter where applicable.
3. Parse entirely in the browser.
4. Browse Tree / Table / Formatted / Analyze views.
5. Search keys, values, and paths.
6. Review inferred types and basic data-quality findings.
7. Export parsed data as JSON, YAML, CSV, or inferred JSON Schema.

Commit the filename, bytes, encoding, parsed data and analysis together after successful parsing. A failed, empty, unreadable or oversized replacement keeps the last successful file, search, page, copy actions and export name. Failed encoding changes also restore the selector. A later selection or Close supersedes any unfinished read.

## 4. Differentiating capabilities

- Cross-format viewer rather than one viewer per format.
- Column profiling: inferred types, missing values, unique counts, numeric min/max, string length.
- Basic quality checks: mixed types, missing values, duplicate CSV headers, uneven rows.
- JSON Schema inference.
- JSON/YAML/CSV conversion after parsing.
- Shift_JIS and delimiter detection for practical Japanese CSV files.
- JSON Lines / NDJSON support.

## 5. Privacy and security

- No runtime network access; CSP contains `connect-src 'none'`.
- No server storage, login, analytics, telemetry, or tracking.
- Input is held in memory only and is discarded when the file/page is closed.
- Downloads occur only after an explicit user action.

## 6. UX and accessibility

- Light-only UI following `htmlapps-template`.
- Mobile-first behavior from 320 px upward.
- The informational page footer is hidden at 820px and below and retained on wider screens; action controls and their content clearance remain unchanged.
- Visible keyboard focus, accessible labels, native dialogs, and `aria-live` status.
- Respect `prefers-reduced-motion`.
- Japanese and English in the same HTML.
- Switching languages refreshes analysis, tree counts and actions, search counts, quality findings and accessible names without reparsing or changing loaded data, table pages or search state.
- Exactly one view button has `aria-pressed="true"`. The encoding selector and previous/next page buttons have localized accessible names.
- At 320, 390 and 640 CSS pixels the file bar keeps both Close and Another file in bounds. Close returns keyboard focus to the visible file picker.
- The header uses EN in Japanese and JA in English, with localized target-language names and Help labels. The version follows vMAJOR.MINOR.PATCH.
- The local-processing badge reads 完全ローカル処理 / Fully local processing. Existing responsive visibility is unchanged.

## 7. Known limitations

- YAML custom tags, anchors/aliases, and complex multi-document YAML are not fully supported.
- Very large or deeply nested data can be expensive to render as a complete tree.
- CSV treats the first parsed record as the header.
- JSON Schema inference is heuristic and is not a substitute for a hand-authored contract.

## 8. Acceptance criteria

- `scripts/check-repository.ps1` builds and verifies both standalone outputs on Windows.
- No unresolved build placeholder remains in `dist/index.html`.
- No external runtime script, stylesheet, frame, module import, font, or API request is required.
- The main flow works from direct `file://` opening.
- Representative JSON/YAML/CSV/JSONL samples parse without console errors.
- Japanese and English controls fit at narrow mobile width.

## Large-data profiling acceptance
- CSV row width, object-array table length and numeric/string-length column extrema use bounded argument counts, including 200,000-row inputs.
- Full tree rendering retains its existing memory/DOM cost; analysis/table views and export remain the recommended checks for large datasets.

## Tree copy acceptance
- Every rendered object/array summary, including the root and empty containers, offers localized Copy JSON.
- Copy uses the exact selected parsed subtree, formatted on demand; source bytes/formatting are not promised.
- Keep overflowing YAML numbers as their original strings. If parsed numbers include non-finite values or negative zero, show the source in Formatted and block lossy data copying and JSON, YAML or CSV export with a localized explanation. Safe subtrees, individual values and the inferred schema remain available.
- Tree buttons use per-render value references, never evaluated paths or serialized subtree attributes.
- File/parse changes, reset, language/view re-renders and later copy attempts invalidate stale clipboard feedback/fallbacks.
- Valid scalar roots (`0`, `false`, and the empty string) refresh all four views; `null` remains valid.
- Preserve primitive value/path copy, search navigation and existing large-data behavior.

## CSV / TSV numeric precision acceptance

- Numeric fields whose inferred JavaScript Number is an unsafe integer or non-finite are retained as their original string lexemes, including decimal/exponent spellings.
- Safe numbers, booleans, nulls, empty fields, header handling, and the existing CSV/TSV parser remain compatible.
- Protected values stay strings in schema/profile output and survive CSV, JSON, and YAML export/reimport; numeric-looking strings are quoted in YAML output.
- This is not arbitrary-precision decimal parsing. Ordinary decimals, JSON numbers and finite YAML numbers retain their existing Number semantics.

## Dialog layout acceptance

- Help and export dialogs share their bounded height between a fixed header and a scrollable body, so no content is clipped beyond the scroll range.
- The background document stays still while a dialog is open; native Escape, backdrop dismissal and focus restoration remain unchanged.

## Offline application information

- Keep the app title, language switch and Help in the header. Use the desktop footer for the version, the app license and the configured GitHub link. At 820 CSS pixels or less hide the informational footer, preserving controls and operational notices.
- Finish Help with a collapsed **アプリ情報 / About this app** section. Show the same release version, a UTC build timestamp and the original license. Keep the source address readable offline. A repository link opens only at the user's request.
- Copy only the public app name, version, build time, variant and source revision when available. If clipboard access fails, offer the same text for manual copying. Never read the clipboard or include file paths or user input in this operation.
- Test both languages with a keyboard, a narrow viewport and a clean offline browser. Verify the last line of the license is reachable, Escape closes Help and keyboard focus returns to the trigger.
- Keep `src/app-info.json` aligned with `LICENSE`, the repository configuration and the actual distributed components. The builder reads these files locally through `scripts/expand-app-info.ps1`. Review the original attribution, license, notice, applicable source and distribution terms before changing a component or its recorded digest. Bundled text hashes use UTF-8 without BOM, trimmed and with LF line endings.

## v1.0.8 — Interaction requirements

Opening a JSON, YAML or CSV file now uses the visible picker for keyboard input. Tab skips invisible controls. Enter or Space opens the picker once.

## v1.0.9 — Interaction requirements

The data overview now has a name for assistive technology. Expand or collapse a branch and copy its path or JSON using separate keyboard-accessible buttons. After copying offline, keyboard focus stays on the button you used.
