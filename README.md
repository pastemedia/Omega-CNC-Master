# Omega CNC Studio | Engineering preview 0.3.0

[![Windows build](https://github.com/pastemedia/Omega-CNC-Master/actions/workflows/windows.yml/badge.svg)](https://github.com/pastemedia/Omega-CNC-Master/actions/workflows/windows.yml)

## Download

Use the [engineering prereleases](https://github.com/pastemedia/Omega-CNC-Master/releases) for the unsigned installer, portable archive and SHA-256 checksums. For development builds, sign in to GitHub, open [Windows builds](https://github.com/pastemedia/Omega-CNC-Master/actions/workflows/windows.yml), select a successful run on main, then download **Omega-Windows-x64** under Artifacts. Every push to main builds a fresh preview.

## Open and try a job

Run Omega-Setup-x64.exe or extract Omega-Portable-x64.zip and launch OmegaCNC.exe on Windows 10/11 x64 with Microsoft Edge WebView2 Runtime installed. The portable build is unsigned. It includes .NET 10. For a browser-only version open Omega.html locally in Edge or Chrome. No login is needed.

1. Open PAP-001. The 900 × 640 mm sheet fits eight 210 × 297 mm pieces with a 5 mm margin. The 100-piece order requires 13 sheets. The ticket gives reference edges for the first sheet. Allow for trim, gripper, grain and waste before production.
2. Select Save project to store a local copy. Save copy duplicates it. The .ocnc button exports portable JSON. Use Open project to import it. Browser and desktop storage are separate. Export important work before clearing site data.
3. Try PKG-001 for a conceptual carton net, BND-001 for equal folds, BND-013 for a book block, or PRT-003 for single-sided repeat imposition.
4. For CNC-002 choose Rectangle or Ellipse or import a single contour. CSV accepts x,y rows without headers. SVG accepts one plain polygon or polyline. ASCII DXF accepts one straight LWPOLYLINE. Use millimetres per coordinate unit. Units, transforms, styling and curves are not converted. Check scale and orientation. The example tag.csv is closed.
5. Play contour shows the path at illustrative speed. Select generic GRBL 1.1 on CNC-002 or LAS-001 to review first-sheet XY simulation text. Never send it to machinery. Even without tool activation, commands can move axes. Configured XY limits are checked. Homing, Z clearance, actual tool states and collisions are outside this simulation.
6. Use Sequence to reorder and preview steps. This plays labels only. The equipment record stores your notes. No connection to a working machine is required.

## Planning and testing a job

- Open a contour job and enter measured X/Y travel. Zero indicates an unset travel value. Legacy limits accept only positive X × Y millimetres. If both sets exist the stricter values apply. Review GRBL settings from a previously captured report in Equipment record. No live commands are sent.
- Choose a tool, compensation side, gap and material thickness. Toolpath shows centre offsets. Only the generic CNC-002 and LAS-001 profiles export XY simulation text. Depth passes are repeated XY traces with no Z moves. One motion operation covers the first sheet. Conditions use the selected virtual sensor. Stop and sensor timeout block motion. Diagnostics reports reasons.
- The CAD tab allows shape creation, selection, node movement, Boolean operations, transformations, undo, redo and size changes. Import plain SVG paths in mm or trace the largest dark silhouette from a raster image. Transfer visible selected paths into one contour job. PDF, AI, CDR, full DXF and multi-operation machine output are outside this preview.
- Build a cycle with paired Repeat and End repeat, If sensor and End if, Delay, Count and Wait for sensor. The trace is bounded at 1,000 events. Arduino and IEC Structured Text downloads replay simulated states without actuator outputs. Timers on the PLC preview are recorded values. These exports do not implement machine firmware or real-time control. The LED wizard remains independent.
- Print layouts support a gripper allowance, opposing duplex positions and trim marks. Pagination CSV uses nested four-page folding pairs inside each signature. Confirm binding direction, creep, paper grain and press allowances. The packaging view is a concept net and envelope. 3D views are illustrative and do not check fixtures or mechanical collisions.
- Costing uses manually supplied stock on hand, unit cost, waste, time, rate, setup and markup. Estimates exclude tax. Save and use History for prior revisions. Draft recovery stores the last valid edit. Windows retains up to 12 explicit versions per saved project in %LOCALAPPDATA%/OmegaCNC/projects.db, the browser up to five versions in local storage. Export .ocnc backups separately.

## CAD walkthrough for a sign with cutouts

1. Start a CNC-002 router job and open CAD. Draw a rectangle, set its width and height and click Resize. Use X and Y with Position to set the top left. Snap controls the drawing grid interval in mm. Pan by dragging with the Pan tool. Use Fit selection to zoom in.
2. Draw a smaller ellipse inside the panel on Cut. Use Shift-click on the object list to select the cutout and the panel. Select Use selected artwork. Both paths retain their shared dimensions and positions when nested. Area uses the even-odd rule on closed cut boundaries. Union overlapping solids before transfer. Open cut paths do not have a fill area.
3. Back in CAD, choose Score or Engrave before drawing, or move a selection to that layer. Choose another layer before hiding the active layer. Visibility resets on reopening CAD. Guides are excluded from job transfers. Drawing SVG includes visible guides. The planner stores a separate snapshot. Reapply after editing. The 3D path view shows centre lines.
4. Import SVG path elements in millimetres without transforms. Import DXF LINE and straight LWPOLYLINE entities in millimetres. DXF coordinates are rebased to the upper left. Unknown layers become Cut. Text to curves uses a local TTF or OTF, saved as geometry. Check glyph shaping and dimensions before use. The original font is not stored.
5. Use Grid copies for repeated objects. Offset mm creates an additional closed contour and leaves the source in place. Use a negative offset for an inset. Centreline review is required for grouped artwork. Mixed layers can export review SVG and DXF. GRBL simulation supports Cut paths only and follows selection order without hole ordering or tool switching.

## Coverage

The 200 catalog entries cover eight industries. 101 use shared geometric planners and 99 are job tickets. Category illustrations are representative. Stock sizes and materials are editable examples. Contour layouts can also mix rows. Area used refers to the first sheet, based on nominal geometry, excluding bleed and tool diameter. Open paths have no area. Contour previews show up to one sheet. Other sheet plans show full capacity. SVG exports are review drawings. No profiles are commissioned.

Manufacturer references are for identification and preliminary sizing. The first two pages supply the metric envelopes used in the app. Verify the installed model and manual before relying on any dimension.

- https://www.summa.com/en-int/cutters/vinyl-cutters/s1d-drag-cutters/s1d60
- https://www.summa.com/en-int/cutters/flatbed-cutters/f-series/f1612
- https://www.shapeoko.com
- https://www.epiloglaser.com/laser-machines/fusion-maker/
- https://github.com/gnea/grbl/blob/master/grbl/cpu_map.h
- https://github.com/gnea/grbl/blob/master/doc/markdown/settings.md

## Electronics and firmware

The two- and three-axis ATmega328P DIP drafts are placement and connectivity studies only. Open in KiCad 9 for review. Default KiCad 9 checks on both routed drafts reported zero unconnected pads, zero footprint errors and zero design-rule violations. No library equivalence, electrical, EMI, safety or manufacturability assessment is implied. Footprints are embedded drafts. The 1×6 ISP breakout is not a standard keyed header. Verify every pin. Oscillator and capacitor selection, supply protection, driver interfaces, isolation, independent safety functions and engineering review remain outstanding. Do not fabricate or connect these drafts to equipment.

The Windows bench wizard is experimental. It requires a separately installed, trusted AVRDUDE executable with USBasp support and a dedicated isolated test fixture. Use a factory-new ATmega328P with a current-limited LED on PB5. No connected tools, motors, output modules or production boards. A technician must check wiring and supply. The wizard reads the chip signature, low and high fuses and flash, then requests a second confirmation for flash erase/write/verify. A wrong signature, clock or nonblank flash aborts the wizard. Never override checks. It does not change fuses. The optional manual instructions bypass the wizard's blank check. Use only on a known blank chip. A flash operation can erase data.

The HEX file pulses the LED according to sequence length. It cannot run a machine. Other platforms are interface references only. Physical programming, OEM integrations, production firmware and safety validation remain untested or unavailable. Do not use for production.

## Build from source

Use Python 3, Node.js 20+ for tests, and a current .NET 10 SDK. From the repository root run

    npm ci --ignore-scripts
    python build.py
    node test.cjs
    dotnet publish Omega.csproj -c Release -r win-x64 --self-contained true

The browser view is embedded in a WPF host using WebView2. The .ocnc format is a JSON object with version 2 and a project property. Version 1 projects still open. Earlier apps cannot open version 2 exports. The offline library and planner use local storage. No update service or CNC transport runs in the background.


## Verification

The Windows workflow launches the packaged application in an isolated profile and checks the catalog and default job before building the user-level Inno Setup installer. The optional browser suite runs on Linux with Chromium and Python Playwright via `python tools/smoke.py`. Reproduce the board study with the commands below from the repository root. Keep generated files in a separate working directory.

    python tools/route.py
    mkdir -p dist
    node tools/board.cjs dist
    kicad-cli pcb drc --exit-code-violations -o dist/check2.txt dist/avr2.kicad_pcb
    kicad-cli pcb drc --exit-code-violations -o dist/check3.txt dist/avr3.kicad_pcb

This release has no certified production post-processors, machine drivers, closed-loop feedback, vendor PLC uploads or live tool actuation. Any production integration requires the exact controller, documentation, machine-specific safety design and supervised commissioning. The application is unsigned. Automatic updates and external inventory, accounting and press integrations are not included.
