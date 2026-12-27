# Omega CNC Studio | Engineering preview 0.1

[![Windows build](https://github.com/pastemedia/Omega-CNC-Master/actions/workflows/windows.yml/badge.svg)](https://github.com/pastemedia/Omega-CNC-Master/actions/workflows/windows.yml)

## Download

Sign in to GitHub, open [Windows builds](https://github.com/pastemedia/Omega-CNC-Master/actions/workflows/windows.yml), select a successful run on main, then download **Omega-Windows-x64** under Artifacts. Every push to main builds a fresh preview.

## Open and try a job

Extract the complete Windows ZIP and launch OmegaCNC.exe on Windows 10/11 x64 with Microsoft Edge WebView2 Runtime installed. The portable build is unsigned. It includes .NET 10. For a browser-only version open Omega.html locally in Edge or Chrome. No login is needed.

1. Open PAP-001. The 900 × 640 mm sheet fits eight 210 × 297 mm pieces with a 5 mm margin. The 100-piece order requires 13 sheets. The ticket gives reference edges for the first sheet. Allow for trim, gripper, grain and waste before production.
2. Select Save project to store a local copy. Save copy duplicates it. The .ocnc button exports portable JSON. Use Open project to import it. Browser and desktop storage are separate. Export important work before clearing site data.
3. Try PKG-001 for a conceptual carton net, BND-001 for equal folds, BND-013 for a book block, or PRT-003 for single-sided repeat imposition.
4. For CNC-002 choose Rectangle or Ellipse or import a single contour. CSV accepts x,y rows without headers. SVG accepts one plain polygon or polyline. ASCII DXF accepts one straight LWPOLYLINE. Use millimetres per coordinate unit. Units, transforms, styling and curves are not converted. Check scale and orientation. The example tag.csv is closed.
5. Play contour shows the path at illustrative speed. Select generic GRBL 1.1 on CNC-002 or LAS-001 to review first-sheet XY simulation text. Never send it to machinery. Even without tool activation, commands can move axes. No Z clearance, compensation, homing, machine limits, tool settings or collisions are calculated.
6. Use Sequence to reorder and preview steps. This plays labels only. The equipment record stores your notes. No connection to a working machine is required.

## Coverage

The 200 catalog entries cover eight industries. 101 use shared geometric planners and 99 are job tickets. Category illustrations are representative. Stock sizes and materials are editable examples. Layouts compare two uniform grid orientations and report bounding rectangle utilization. Contour previews show up to one sheet. Other sheet plans show full capacity. SVG exports are review drawings. No profiles are commissioned.

Manufacturer references are for identification and preliminary sizing. The first two pages supply the metric envelopes used in the app. Verify the installed model and manual before relying on any dimension.

- https://www.summa.com/en-int/cutters/vinyl-cutters/s1d-drag-cutters/s1d60
- https://www.summa.com/en-int/cutters/flatbed-cutters/f-series/f1612
- https://www.shapeoko.com
- https://www.epiloglaser.com/laser-machines/fusion-maker/
- https://github.com/gnea/grbl/blob/master/grbl/cpu_map.h
- https://github.com/gnea/grbl/blob/master/doc/markdown/settings.md

## Electronics and firmware

The two- and three-axis ATmega328P DIP drafts are placement and connectivity studies only. Open in KiCad 9 for review. The 3-axis DRC reported 37 unconnected items and 14 library warnings. Footprints are embedded drafts. The 1×6 ISP breakout is not a standard keyed header. Verify every pin. Routing, oscillator values, supply protection, driver interfaces, isolation, independent safety functions and engineering review remain outstanding. Do not fabricate or connect these drafts to equipment.

The Windows bench wizard is experimental. It requires a separately installed, trusted AVRDUDE executable with USBasp support and a dedicated isolated test fixture. Use a factory-new ATmega328P with a current-limited LED on PB5. No connected tools, motors, output modules or production boards. A technician must check wiring and supply. The wizard reads the chip signature, low and high fuses and flash, then requests a second confirmation for flash erase/write/verify. A wrong signature, clock or nonblank flash aborts the wizard. Never override checks. It does not change fuses. The optional manual instructions bypass the wizard's blank check. Use only on a known blank chip. A flash operation can erase data.

The HEX file pulses the LED according to sequence length. It cannot run a machine. Other platforms are interface references only. No physical programming, OEM integrations, production firmware, safety validation, or Windows runtime testing has been performed. Do not use for production.

## Build from source

Use Python 3, Node.js 20+ for tests, and a current .NET 10 SDK. From the repository root run

    python build.py
    node test.cjs
    dotnet publish Omega.csproj -c Release -r win-x64 --self-contained true

The browser view is embedded in a WPF host using WebView2. The .ocnc format is a JSON object with version 1 and a project property. The offline library and planner use local storage. No update service or CNC transport runs in the background.
