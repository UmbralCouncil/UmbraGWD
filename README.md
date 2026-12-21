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

- Drag a block onto the canvas, or click it to add beside the selected element. Drop onto a section/container to insert inside it. Rectangle, ellipse, and diamond blocks are freeform shapes; drag them to move, drag the corner handle to resize, and set their fill in Properties. Drag a selected element to move it freely, or switch it to Freeform in Properties. Set Position back to Page flow to restore normal layout.
- Select an element on the canvas or in Layers. Edit text, classes, IDs, links, spacing, sizes, colors, and borders in Properties.
- Double-click leaf text on the canvas to edit it; press Enter or click away to apply.
- Drag layers to reorder. Dropping onto a container nests it; dropping onto another element places it after that element. Drag a selected element on the canvas to move it freely, or drag its corner handle to resize it.
- Use Properties for opacity, shadow, transforms, and CSS transitions. The Keyframes section lets you add animation stops, edit position, scale, rotation and opacity, set timing, and replay the result. Animations export as CSS and can also be refined in Code.
- Switch to Code for the page body HTML, stylesheet, and JavaScript. Source changes apply automatically, including edits still pending when you save or export.
- Switch to Preview to run the website's JavaScript. Desktop, tablet (768px), and phone (390px) buttons change the canvas width, constrained to available space.
- Use the project menu to create/open a project. Recovery is stored automatically on this device; Save project writes a portable `.umbra` file.

The initial workspace includes an editable sample studio website; use Create a new project to begin with a blank layout.

## Pages and shared sources

Open **Pages** in the left panel to create, switch, duplicate, rename, delete, or choose the home page. Each page has an HTML filename and title, plus its own HTML/CSS/JavaScript. Projects support up to 100 pages with relative paths such as `about-us.html` or `docs/getting-started.html`.

In Code, choose **This page** or **Shared across pages** for CSS and JavaScript. HTML always belongs to the current page. Shared CSS loads before page CSS; shared JavaScript loads before page JavaScript. Switching pages preserves pending source edits. Page operations participate in undo/redo.

Link to another page using its filename (`about.html`, or `about.html#team`). The link URL field suggests your pages, and Preview follows ordinary internal page links inside the sandbox. Renaming a page updates its internal anchor links throughout the project. **Make home page** assigns `index.html`, swapping filenames and updating links if another home page exists. Move the home role before renaming `index.html`. Deleting a non-home page may leave links that need manual updates; deleting the home page promotes another page. The final page cannot be deleted.

Saved projects now use format version 2. Existing version 1 projects and recovery data migrate automatically, keeping their HTML and treating the original CSS/JS as shared sources.

## Import

Choose **Import → Import files** in the top toolbar. Select your `.html`/`.htm` pages together with their `.css` and `.js` files (use Ctrl/⌘ to select multiple files). All selected HTML pages become a new site, preserving their filenames and page titles. `index.html` is the home page if present; otherwise choose a page and use **Make home page**.

Selected local stylesheets/scripts referenced by multiple pages become shared sources. Sources referenced by one page and inline styles/scripts remain local to that page. Unreferenced selected CSS/JS becomes shared. Missing local CSS/JS references are listed after import; re-import with those files selected to include them.

Selecting only CSS/JavaScript replaces the corresponding shared source, preserving all pages and their local code. Select a single `.umbra` file to reopen an entire saved site. Imports can be undone and accept up to 10 MB total.

Import individual SVG/image/font files to add assets, or import a folder to include linked assets automatically. The editor consolidates linked classic styles/scripts into shared or page sources; arbitrary head metadata is outside the current format. Module files are retained for exported sites; Preview may require a served export for relative module imports or script-driven asset requests.

### Open a folder workspace

In Electron, choose **Import → Open folder workspace**. The selected directory becomes the workspace. The Files panel opens original HTML, CSS, JavaScript, SVG and other supported files. Code edits full source files, including HTML heads. Save writes changes to their original paths; it does not generate replacement stylesheets or require an export. Reload folder reads external changes. Save rejects conflicts when a file has changed on disk.

Design edits update the original page body while preserving its head. Preview serves the workspace over a local HTTP origin with unsaved edits overlaid in memory, so relative modules, local fetch, nested paths and root-relative assets work. Preview does not save changes automatically. Renderer Node access remains disabled.

Browser directory selection still creates a portable snapshot because the browser picker cannot grant general filesystem writes. Use Electron for disk-backed folder workspaces. Saved/recovered workspace snapshots must be reconnected by opening their folder before saving to disk.

## Export

**Export → HTML, CSS & JavaScript** exports the entire site:

```text
index.html          # Home page, links shared and local source files
about.html          # Another page with its own title and markup
styles.css          # Shared stylesheet
script.js           # Shared JavaScript
about.html.css      # About page's CSS (only emitted if nonempty)
about.html.js       # About page's JavaScript (only emitted if nonempty)
```

All HTML pages load the shared sources. Page-specific source files use the HTML filename plus `.css`/`.js`, avoiding collisions between `.html` and `.htm` pages. Desktop mode asks for a destination folder, creates nested directories, and confirms replacement of existing files. Browser mode downloads one ZIP with the complete directory tree and binary assets. Extract it before opening or serving the site. Exports leave unrelated and previously exported files in the folder; use a clean folder to avoid stale pages after renaming or deleting.

**Export → Current page as single HTML** embeds shared/local CSS/JavaScript and local asset URLs for the current page only. Use the full-site export to include the pages it links to. Both options remove internal editor identifiers.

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
npm run test:desktop  # Nix + Xvfb: folder IPC, binary export and portable saving
```

The 29 unit checks cover project parsing, code preservation, exported file references, removal of internal IDs, escaping, Electron isolation settings, file validation, and dialog cancellation. The dependency-free browser smoke test requires Chromium (`CHROMIUM_PATH` can override its executable) and writes `test-results/workspace.png`.

Type checking, production bundling, all 29 unit checks, and the Chromium interaction smoke test pass. The browser test exercises insertion, property editing, source synchronization, undo/redo, responsive sizing, migration, page management, shared/local source isolation, import/export, and real sandboxed page navigation. The native Nix package is checked under Xvfb with its preload file bridge available and Node access disabled in the renderer. Folder tests cover SVG/binary round trips, path safety, symlink rejection, CSS rebasing and ZIP integrity; Chromium tests exercise an actual directory picker, nested page navigation, SVG rendering/selection, asset insertion, project reopening, and a downloaded ZIP.

## Current scope

Up to 100 pages, each with an HTML body, stylesheet and script, plus shared CSS/JS per project. The source editor is a plain text editor with line numbers and tab indentation. CSS rules, media queries, and scripts are authored directly in Code; visual properties write inline style overrides. Imported SVG/images/fonts/static assets are bundled with the project and export; HTTPS image URLs and data URLs are also supported. Full HTML head editing, direct editing of retained asset-file contents, and installer packaging are future work. Preview supports ordinary anchor navigation between project pages; script-driven navigation and server routes need a separately served exported site.

Design mode disables authored scripts and embedded frames. Preview uses an opaque-origin sandbox with scripts enabled and network API requests blocked; exports have no preview restrictions. The Electron renderer has Node integration disabled, context isolation enabled, and a sandboxed preload exposing only window controls and specific file dialogs.

### Flake development environment

Use `nix develop` for the flake-based shell, then `npm start`. `nix shell` selects runnable packages rather than development shells. Both `nix develop` and legacy `nix-shell` now set `UMBRA_ELECTRON_PATH` directly to the native Nix Electron binary, avoiding npm's bundled Linux executable. Re-enter the shell after pulling this change.

The vector brand asset is `assets/logo.svg`; `public/logo.svg` is the copy used in the application title bar.

## Native Nix package

Run the published application with `nix run github:UmbralCouncil/UmbraGWD` or build locally with `nix build`. The package uses Nix's Electron runtime and installs the application launcher, desktop entry, and SVG icon. Production frontend files in `dist/` are versioned so installation requires no npm downloads; regenerate them with `npm run build` after frontend changes.
