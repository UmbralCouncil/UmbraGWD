# Umbra GWD

An Electron graphical web designer with the Umbral palette from MicroModem-V1: near-black surfaces, violet controls, lavender details, and custom window chrome.

## Run

Requires Node.js 22.18+ (Node 24 recommended).

```sh
npm ci
npm run build
npm start
```

For development with live updates:

```sh
npm run dev:desktop
```

For a browser workspace, run `npm run dev` and open `http://127.0.0.1:5173`. Browser mode downloads files instead of showing native desktop dialogs.

### NixOS

Use the included development shell so Electron has a native NixOS runtime. The launcher prefers a system Electron executable and also accepts `UMBRA_ELECTRON_PATH`.

```sh
nix-shell
npm ci
npm run build
npm start
```

`ELECTRON_SKIP_BINARY_DOWNLOAD=1` is set by the shell because its Electron package supplies the runtime.

## Create

- Drag a block onto the canvas, or click it to add beside the selected element. Drop onto a section/container to insert inside it.
- Select an element on the canvas or in Layers. Edit text, classes, IDs, links, spacing, sizes, colors, and borders in Properties.
- Double-click leaf text on the canvas to edit it; press Enter or click away to apply.
- Drag layers to reorder. Dropping onto a container nests the layer; dropping onto another element places it after that element.
- Switch to Code for the page body HTML, stylesheet, and JavaScript. Source changes apply automatically, including edits still pending when you save or export.
- Switch to Preview to run the website's JavaScript. Desktop, tablet (768px), and phone (390px) buttons change the canvas width, constrained to available space.
- Use the project menu to create/open a project. Recovery is stored automatically on this device; Save project writes a portable `.umbra` file.

The initial workspace includes an editable sample studio website; use Create a new project to begin with a blank layout.

## Import

Click **Import** in the top toolbar. Select one `.html`/`.htm` page together with its `.css` and `.js` files (use Ctrl/⌘ to select multiple files). Inline styles/scripts and selected local stylesheet/script references are brought into the editor. The HTML title becomes the project name. Missing local CSS/JS references are listed after import; re-import with those files selected to include them.

Selecting only CSS or JavaScript replaces that source tab while keeping the page and the other source tab. Select a single `.umbra` file to reopen a saved project. Every successful import can be undone. Imports accept up to 10 MB total and one HTML page at a time.

Images, fonts, relative module imports, and other assets are not copied. Supply their URLs or keep them alongside the exported website. The editor imports the page body and consolidates styles/scripts; arbitrary head metadata and body attributes are outside the current project format.

## Export

**Export → HTML, CSS & JavaScript** produces:

```text
index.html    # Links styles.css and loads script.js with defer
styles.css    # Your stylesheet
script.js     # Your JavaScript
```

Desktop mode asks for a destination folder and confirms replacement of existing files. Browser mode starts three downloads; allow multiple downloads if the browser asks. Keep the three files in the same directory.

**Export → Single HTML file** embeds your CSS and JavaScript in one HTML document. Both options remove the designer's internal element identifiers.

## Shortcuts

| Action | Shortcut |
| --- | --- |
| Save / open / new | Ctrl or ⌘ + S / O / N |
| Undo / redo | Ctrl or ⌘ + Z / Shift + Z |
| Duplicate selection | Ctrl or ⌘ + D |
| Delete selection | Delete or Backspace |
| Deselect | Escape |
| Find an element | / |

Source text inputs keep their native text-editing shortcuts. Toolbar undo/redo also covers document changes.

## Verification

```sh
npm test
npm run build
npm run test:browser
```

The 10 unit checks cover project parsing, code preservation, exported file references, removal of internal IDs, escaping, Electron isolation settings, file validation, and dialog cancellation. The dependency-free browser smoke test requires Chromium (`CHROMIUM_PATH` can override its executable) and writes `test-results/workspace.png`.

Type checking, production bundling, all 10 unit checks, and the Chromium interaction smoke test pass. The browser test exercises insertion, property editing, source synchronization, undo/redo, responsive sizing, and three-file export. The native Nix package also builds successfully and starts under Xvfb, rendering all eight element blocks with its preload file bridge available and Node access disabled in the renderer.

## Current scope

One HTML body, stylesheet, and script per project. The source editor is a plain text editor with line numbers and tab indentation. CSS rules, media queries, and scripts are authored directly in Code; visual properties write inline style overrides. Relative images/assets must be supplied beside the exported website; external HTTPS image URLs and data URLs are supported in the canvas. Full HTML document/head editing, asset management, multiple pages, and installer packaging are future work.

Design mode disables authored scripts and embedded frames. Preview uses an opaque-origin sandbox with scripts enabled and network API requests blocked; exports have no preview restrictions. The Electron renderer has Node integration disabled, context isolation enabled, and a sandboxed preload exposing only window controls and specific file dialogs.

### Flake development environment

Use `nix develop` for the flake-based shell, then `npm start`. `nix shell` selects runnable packages rather than development shells. Both `nix develop` and legacy `nix-shell` now set `UMBRA_ELECTRON_PATH` directly to the native Nix Electron binary, avoiding npm's bundled Linux executable. Re-enter the shell after pulling this change.

The vector brand asset is `assets/logo.svg`; `public/logo.svg` is the copy used in the application title bar.

## Native Nix package

Run the published application with `nix run github:UmbralCouncil/UmbraGWD` or build locally with `nix build`. The package uses Nix's Electron runtime and installs the application launcher, desktop entry, and SVG icon. Production frontend files in `dist/` are versioned so installation requires no npm downloads; regenerate them with `npm run build` after frontend changes.
