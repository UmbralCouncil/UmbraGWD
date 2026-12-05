# Umbra GWD — implementation plan

Build a working Electron graphical web designer using MicroModem-V1's Umbral palette: canvas `#070707`, surfaces `#100e13`, borders `#292330`, violet `#8b5cf6`, lavender `#b9a1ff`.

- [x] Scaffold a TypeScript/Vite frontend and a secure, frameless Electron shell with minimize, maximize/restore, and close controls.
- [x] Build the decorated workspace: element library, layer tree, responsive canvas, property inspector, and status bar.
- [x] Implement drag-and-drop element insertion and reordering, selection, editable text/styles, duplication, deletion, and undo/redo.
- [x] Add HTML/CSS/JavaScript source editing synchronized with the visual document, device sizes, and an isolated interactive preview.
- [x] Implement local recovery, new/open/save project files, and standalone HTML export using native dialogs on desktop and downloads in a browser.
- [x] Run type checking and production builds; document launch instructions and limitations.
- [x] Complete Chromium interaction smoke test; inspect the resulting workspace screenshot. Native Nix package builds successfully.

## Scope decisions

The initial release edits one website document per project, including arbitrary HTML, CSS, and JavaScript. Visual selection and editing operate on HTML body elements. Preview scripts run only in a sandboxed iframe; the editor renderer has no Node access. Projects are portable JSON files. Exports support separate `index.html`, `styles.css`, and `script.js` files, as well as standalone HTML. No backend or account is required.

## Validation

Exercise insertion, canvas selection, inspector edits, source synchronization, undo/redo, responsive sizes, project round-tripping, export, and preview isolation. Verify Electron IPC only exposes the specific window and file operations needed by the editor.

## Results

- `npm test`: all 10 checks passed (project/export behavior and mocked native file/IPC operations).
- `npm run build`: TypeScript and Vite production build passed.
- Electron main/preload/launcher and browser smoke-test scripts pass Node syntax checks.
- Chromium launch attempted; denied by sandbox socket restrictions before page load. No browser or native desktop interaction pass is claimed.
- Added NixOS development shell and an Electron launcher that prefers the system runtime.
- Network package installation was unavailable. Validation used a local copy of MicroModem-V1's installed dependencies; the reference project was not edited. A lockfile is included for normal installs.

## Publishing follow-up

- [x] Fix NixOS launch by explicitly setting the native Electron path in both Nix shell definitions; avoid dependence on `which`.
- [x] Add a vector logo and use it in the application title bar.
- [x] Add a flake development shell (`nix develop`).
- [x] Publish using gh to `UmbralCouncil/UmbraGWD`.
- [x] Pin published implementation revision `376b6664cb4067180ef6c62f36a2dd54baf5f48b` in UmbraOS and validate the installed package.

## Unrestricted follow-up

- GitHub access restored; repository created under UmbralCouncil.
- Removed a Chromium crashpad test flag that caused subprocess crashes; all browser smoke checks now pass and the screenshot was inspected.
- Native Nix package builds using Nix Electron 45.4.1, installs a desktop entry and logo, and runs without npm dependencies.

- Native Electron launch verified under Xvfb: eight blocks render, the file bridge is available, and renderer `require` is undefined.
- UmbraOS package built from the GitHub revision; x86_64 installed-app list includes `umbra-gwd` and aarch64 package evaluates.

## Import (0.1.1)

- [x] Add a visible Import toolbar button using the native file picker in Electron and the standard file picker in browsers.
- [x] Import one HTML page with selected CSS/JS, extracting inline sources and resolving selected local file references by filename.
- [x] Support CSS-only/JS-only source replacement and saved Umbra projects; keep undo available.
- [x] Report missing references; reject unsupported/duplicate filenames, multiple HTML pages, and inputs over 10 MB.
- [x] Extend Chromium smoke coverage for linked/inline imports, CSS-only import, undo, missing references, and multiple-page rejection.
- [x] Publish 0.1.1 (implementation `03e0c39`) and advance the UmbraOS revision pin after native package validation.

Import validation: all 10 unit checks, extended Chromium smoke test, Nix package build, and native Electron startup with the Import button pass. UmbraOS builds the same 0.1.1 package from the pinned GitHub revision.

## Multipage (0.2.0)

- [x] Introduce version 2 projects with pages, shared sources, page sources, and automatic v1 migration.
- [x] Add Pages panel: create, switch, duplicate, rename, set homepage, delete; preserve pending source edits and undo.
- [x] Enable page-link navigation in sandboxed Preview and update internal links after filename changes.
- [x] Import multiple HTML pages with shared/local sources; export all pages and assets with safe filenames.
- [x] Verify migration, page isolation, persistence, navigation, imports, export and native file validation.
- [x] Publish 0.2.0 and advance the UmbraOS pin to implementation revision `714c5b2c2966382fa795e7af74526131e65c6135`.

Multipage validation: 18 unit checks and the expanded Chromium interaction suite pass. The native Nix 0.2.0 package builds and starts under Xvfb; a second page can be created and persisted as format version 2. Renderer Node access remains disabled.

UmbraOS builds the pinned 0.2.0 package successfully; the ARM64 package evaluates as 0.2.0.

## Folder import and assets (0.3.0)

- [x] Add Import → Folder using a native desktop folder picker and browser directory picker.
- [x] Preserve nested page paths and SVG/image/font/static asset bytes in portable projects and exports.
- [x] Resolve CSS URLs relative to their original source files; render local images/SVG/fonts in Design and Preview.
- [x] Support nested export folders on desktop and a single ZIP in browsers; reject traversal, symlinks, and conflicting paths.
- [x] Test folder scanning, nested page navigation, SVG editing/rendering, binary round trips, missing references, and export.
- [x] Publish 0.3.0 (implementation `49f799064bb811421e61630f7ee06ed3f948bed7`) and advance the UmbraOS pin (`a47946d`).
- [ ] Deliver the requested handoff to the other Codex instance; the app tool currently rejects delivery because that thread has an active writer.

Folder validation: all 26 unit checks and the expanded Chromium suite pass, including an actual directory selection, nested SVG/CSS rendering, inline SVG properties, image insertion, binary project/export round trips, cross-directory page rename, and an actual ZIP download. Asset-only folders are supported.

Native validation: the 0.3.0 Nix package builds. `test:desktop` passes folder selection via Electron IPC, nested SVG byte-preserving export, portable project saving, and renderer Node isolation under Xvfb. Native dialog results are fixed to a temporary test folder in this automated test.

The pinned UmbraOS Nix package builds successfully; ARM64 evaluates as 0.3.0. Existing Studio/Terminal worktree edits matched published UmbraOS commit 94679fe exactly; they were preserved byte-for-byte while fast-forwarding before the new GWD pin.

Handoff prepared for Codex thread 01a242d5-99c4-71b2-8868-88dfa639fc6f: continue the previously discussed local `/etc/umbra` update/rebuild using UmbraOS main commit `a47946dce9d6483477354dd3c3dc2f33aca22b94`. The GWD implementation is `49f799064bb811421e61630f7ee06ed3f948bed7`. Delivery is blocked by the other session’s active-writer lock; no local system switch was performed by this task.

## Correct workspace semantics and Preview (0.4.0)

The prior folder feature copied files into a portable project. The user's intended behavior is to open the directory itself as the workspace and save edits to its original files. The srcdoc Preview also breaks relative module imports and local fetch requests; earlier smoke tests missed these cases.

- [x] Add a disk-backed workspace session, file explorer, original full-file HTML/CSS/JS editing, direct Save, reload and conflict checks.
- [x] Keep original file paths and HTML head markup; visual edits update the original HTML file without generating replacement CSS/JS.
- [x] Serve Preview over a local HTTP origin with unsaved-file overlays, working modules, root-relative assets and local fetch.
- [ ] Verify real on-disk saves, external-change conflicts, modules/fetch and existing editing features before publishing/pinning.

0.4.0 native regression passes: opening/saving leaves original HTML unchanged; ES modules and local JSON fetch execute; unsaved CSS appears in HTTP Preview without disk writes; Save updates original CSS/HTML paths, preserves head metadata/scripts, and rejects external conflicts.
