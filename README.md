# Omega CNC Studio | 12.2.0 · Offline planning

[![Windows build](https://github.com/pastemedia/Omega-CNC-Master/actions/workflows/windows.yml/badge.svg)](https://github.com/pastemedia/Omega-CNC-Master/actions/workflows/windows.yml)

## Download

Use the [stable release](https://github.com/pastemedia/Omega-CNC-Master/releases/tag/v12.2.0) for the unsigned installer, portable archive and SHA-256 checksums. For development builds, sign in to GitHub, open [Windows builds](https://github.com/pastemedia/Omega-CNC-Master/actions/workflows/windows.yml), select a successful run on main, then download **Omega-Windows-x64** under Artifacts. Every push to main builds a fresh preview.

## New in 12.2.0 · No-code machine sequences

1. Open **Professional builder**, select the custom machine family and choose an **Industry starter**. Load a sheet register, vacuum fixture, carton folder, cover press or label station. Loading replaces the draft station settings. Review the illustrative travel, sensor assignments and timings before creating the project.
2. Open the visual programming studio. Drag a conditional cycle, material wait or repeated cycle onto a lane. Under **Reusable groups**, name and export the selected lane. Import its JSON on the same station design and drag the named group from the palette. The group carries blocks only. Keep the project separately for sensor recordings.
3. Open **Stop, guard and sensor tests** and choose **Run fault tests**. Select a result and step back one scan to compare active demand with the response. Reset before another manual run. Each virtual scan represents 10 ms. The limit is 4,000 scans.
4. Review untested branches and operations. Adjust the simulated inputs and rerun. Resolve parallel output conflicts and travel violations before applying. The sequence ZIP includes fault results, travel and coverage tables and machine-readable test data. Generated desktop C replay checks include the injected scenarios.

An expected fault means the model removed virtual demand as predicted. It cannot establish braking distance, pneumatic pressure release, safe wiring or real interlock performance. Cylinder position is a timing estimate. No controller is connected or programmed by these tests.

## 12.1.0 · Machine Template and Controller Compatibility Library

Open **Machine profiles** from the library or unified workspace. The catalog has 225 machine types and 54 tailored examples. The 30 additional examples cover printing and prepress, paper handling, folding and binding, signage, packaging and label finishing. Search by industry, ID, machine name or a listed model reference. Examples use illustrative dimensions and sequences. Model references do not establish OEM controller compatibility.

1. Select a template, enter a custom machine name and adjust travel, feed, microsteps, cylinders and sensors. The setup assumes linear axes and one stepper driver type across all axes.
2. Expand **Motor, driver and sensor requirements**. Enter comparable per-phase current ratings, driver input HIGH threshold, conditioned sensor peak at the MCU and desired spare base pins. Changing the driver clears its carrier rating and threshold. Verify cooling, wiring, timing and electrical margins independently.
3. Compare seven board studies including Arduino Uno R3, Nano Classic and Mega 2560, Raspberry Pi Pico and Pico W, ESP32-DevKitC and an STM32F103C8 Blue Pill study. The provisional suggestion excludes blocked configurations, ranks by fewest review notes and uses spare pins to break ties. Missing ratings remain review items. Firmware candidates require independent verification of the specific board, build and pin map.
4. Check the I/O budget. Sensor inputs include axis sensors, extra inputs and two feedback signals per cylinder. Auxiliary outputs include cylinder valves and a head request when applicable. Expansion inputs and outputs use separate eight-channel module counts. STEP/DIR counts are separate from auxiliary outputs. Expansion is a conceptual study with no implemented field bus.
5. Save a named preset locally or share the JSON. Export the setup ZIP for the board comparison, Compatibility.json, IO budget.csv and project. The setup wizard carries the selected interface into the machine project. The engineering handoff keeps the original template study separate from later design edits.

## 12.0.0 · Unified Professional CNC Machine Programming and Commissioning Platform

Choose **Start engineering** to create a project or **Unified workspace** to open an existing machine. The **Machine dashboard** connects seven stages from machine identity through handoff. Beginner view focuses on the current stage. Professional view lists the checks across all seven stages. The workspace's Guided and Advanced modes follow this selection.

1. **Identify the machine.** Select Fresh controller or Existing controller. Enter the controller unit ID separately from the machine serial number. New setup forms can reuse this ID. Check it against the physical label before recording evidence. A conflicting target profile, first-start, deployment, rehearsal, bench or calibration ID creates a hold. Existing evidence retains its original ID.
2. **Review board and signals.** Open the board, field wiring and controller I/O tools. Apply each study before returning to the workspace.
3. **Prepare the controller.** The fresh path includes chip preparation, programmer inventory and supported MCU checks. The existing path starts with a diagnostic snapshot and parameter comparison. Deployment rehearsals use local evidence files that must be reloaded separately.
4. **Review programming.** Check the firmware parameter draft, sequence, PLC networks and available build evidence. Firmware builds are for analysis only.
5. **Run virtual tests.** Review the applicable digital twin or finishing simulation and the 3D commissioning study. Simulation cannot verify physical equipment.
6. **Record commissioning evidence.** Review first motion, bench observations where applicable, inspection and multi-point calibration. External checks remain open for independent verification.
7. **Prepare the handoff.** Review maintenance tasks and outstanding stages. Record the reviewer and evidence reference at each checkpoint. Changing a relevant study or route can invalidate a checkpoint. Recording one cannot clear a conflicting or pending task.

**Save the project** to retain checkpoints. **Engineering package** exports applied data and a printable report in the Machine dashboard folder. Open Handoff.html for the file index and unavailable reports. Checksums.csv contains CRC32 values for all files except the checksum and index lists. These checks detect accidental changes and do not authenticate the package.

Use **Compare handoff** to open an earlier Machine review.json for the same machine ID, asset and nonempty unit ID. The comparison distinguishes changed evidence from changed checkpoints. It never imports settings or replaces the project.

## 11.9.0 · Controller Configuration and Parameter Backup Studio

Open **Controller profiles** from the engineering workspace or **Controller diagnostics**. The studio creates offline review and rollback worksheets. It does not write settings or restore a controller.

1. Preserve a complete backup using the manufacturer's procedure. In Controller diagnostics, save a snapshot from a numeric settings report with a firmware banner. In Controller profiles, add the unit ID and evidence reference. Save up to 16 profiles per project or import a previously exported profile JSON.
2. Select the current target backup. For **Restore review**, select a backup for the same unit, board, firmware family and version. For **Controller migration**, select the donor profile. **Machine template** uses the matching current firmware draft when available, otherwise project mechanics with fallback values. Independently verify every assumption.
3. For a factory comparison, save a separate, documented manufacturer record as **Factory reference**. The board, family and version must match the target. Missing values stay unknown. The software cannot authenticate manufacturer records or physical device identity.
4. Confirm metric motion units. Review the source reading, converted value and original target. Only XYZ steps/mm, maximum feed and acceleration are selectable for GRBL 1.1 and Marlin 2.x. GRBL feed uses mm/min and Marlin M203 uses mm/s. Conversion uses a factor of 60 and rounds to six decimal places. Other settings require separate review. FluidNC and grblHAL support comparison only.
5. Select changes and export the ZIP. Incomplete target parameters, example data, stale selections and validation conflicts block the proposed change and rollback worksheets. The review and original profiles remain available. The target copy contains reported numeric parameters only. Retain all vendor backups and verify a fresh readback and independent commissioning after service.

Save the project to retain profiles. Each ZIP includes all stored profiles, including unit IDs and evidence references. The profile checksum catches accidental changes and provides no proof of origin.

## 11.8.0 · Advanced CNC Controller Communication and Live Monitoring Studio

Open **Live monitor** from the controller workspace. Choose **Example** to practice without hardware.

- **Windows capture** — Only use an isolated bench fixture with machinery, motors and tools disconnected. Opening a port can reset a board. Refresh ports, confirm the physical adapter and baud independently and approve the timed listening window. The app reads ASCII serial data (8N1) for 10, 30 or 60 seconds, up to 32 KiB. It sends no queries, motion commands or settings. Many GRBL boards remain silent without a status request.
- **Identification** — Firmware banners identify GRBL, grblHAL, FluidNC and selected Marlin reports. A compatible position frame without a banner is labelled unverified. USB IDs are adapter hints. Confirm the controller and firmware version independently.
- **Status and inputs** — Inspect GRBL-style XYZ, feed, spindle, alarms, overrides and named input assertions. The second position is derived only if the same frame supplies WCO. The input list records what the firmware reported. An unlisted signal does not establish a voltage, an inactive circuit or a safe state. Marlin XYZ lines provide positions only.
- **Playback** — Open an exported Session.json and choose **Play session**. Pause, change speed or step between receive batches. The dashboard includes only data through the selected batch. The position slider inspects a frame within that interval. **Follow latest** returns to the full capture. Timing reflects host reception. Plain text logs lack playback timing.
- **Diagnosis** — Select a connection problem and answer the question for the next check. Search received parameters by name or number. Compare with a matching Connection desk snapshot when available. Repeated values are excluded. No parameter writes are supported.
- **Export** — Export before leaving the monitor. Even during playback the ZIP includes the full session, raw traffic, positions, events, input history, parameters, changes and connection findings. Protect equipment identifiers in shared logs.

## 11.7.0 · Machine Diagnostics and Predictive Maintenance

Open **Machine health** in the engineering workspace. The dashboard brings together calibration trends, diagnostic evidence, service reminders, stock alerts and open faults.

1. Apply a multi-point inspection and choose **Archive applied inspection** before replacing it. Use a unique report ID each time. Up to 30 studies and 200 component checks are retained per project. Save the project after each update.
2. Compare peak position error, reversal and repeat range. History matches the current setup, asset, unit, gauge, axis plan, limits and target positions. Only the current study and matching earlier observations are plotted. The current report ID counts once.
3. For three or more strictly rising samples on distinct dates, the rate is the change from first to last divided by elapsed days. A projected limit date appears only within one observed time span beyond the latest reading. **Recheck** means that estimate has arrived. These prompts do not predict equipment failure.
4. Under **Diagnose a component**, enter evidence from a qualified inspection. Compare temperature or current with the manufacturer's maximum in matching units. For a driver, record its exact alarm code or NONE for a confirmed absence of alarms. For a sensor, compare the intended active level against idle, active and released observations. Review the finding before recording it.
5. A failed observation opens a maintenance fault. Use **Maintenance journal** to document repairs and independent verification. A passing observation cannot close a fault. Schedule recurring tasks in calendar days, operating hours or both. Update the cumulative meter in the journal. The first limit reached makes the task due.
6. **Service ZIP** contains printable health and service reports, trend and observation CSVs and JSON records. Protect technician names, machine identifiers and inspection evidence.

All checks use entered records. This release has no live condition monitoring, automatic machine intervention or safety certification.

## 11.6.0 · Advanced CNC Machine Commissioning and Calibration Studio

Open **Multi-point calibration** from the engineering workspace. Use measurements from an independent inspection of linear axes. This offline tool sends no commands and changes no settings.

1. Record the asset, controller unit, inspection ID, inspector, instrument, inspection date and calibration due date. Use your approved acceptance limits and the controller readback for each axis.
2. Enter 3–20 increasing target positions per axis in millimetres. Record three absolute readings from each approach direction using a common datum. **Worksheet CSV** provides the column order and configuration ID. Import replaces only the listed axes. Keep the ID as text and use a decimal point.
3. Inspect the error graph, individual peak error, reversal and repeat range. Reversal compares directional means and can reflect backlash, compliance or other effects. The repeat range is the worst same-direction spread. The report includes sample standard deviations.
4. For a stable linear scale error, the worksheet divides steps/mm by the fitted slope of bidirectional means. It withholds estimates for spans below half travel, excessive offset, residuals, reversal or spread, conflicting records and other failed checks. This coverage rule is a software screening choice. Review the sampled span and retest independently after any adjustment.
5. Complete the separate commissioning worksheet. Reference an independent review, choose **Apply study** and save the project. **Acceptance ZIP** includes a printable HTML report, readings, axis and position CSV files and JSON evidence. Archive it before starting another inspection.

A changed study or linked record requires review again. The reviewer reference documents an external check and does not authenticate the reviewer. Criteria apply to measured points only. The separate commissioning worksheet covers XYZ, so auxiliary axes still require external review. No result certifies machine safety or authorizes operation.

## 11.5.0 · Controller Hardware Integration and Bench Testing Studio

Open **Hardware bench** in an engineering workspace with a supported embedded controller and a sequence. Keep all machine wiring, tools, drives and motor power disconnected. Only trained personnel should work with an isolated fixture.

1. Enter the unit ID. On Windows, **Scan USB** lists adapters and driver status. With one healthy USBasp, confirm isolation and select **Read AVR signature** within ten seconds. This uses a trusted local AVRDUDE and a signature-only read. ISP resets the target. For STM32, ESP32 and RP2040 profiles enter the observed part from the vendor tool. Verify the board variant separately.
2. Enter the independently approved fixture firmware ID, inspector, report ID and inspection date. Open **Fixture format and channel map**. Download the header for a separately operated logger. Import ASCII CSV under 32 KiB or use the Windows five-second receive-only listener. Opening a serial port can reset a board. Omega never sends stimulus from this studio.
3. Review the first mismatched sample and per-channel coverage. The log must start and end at idle. For each input record one isolated stimulus with no demand. For each output record an isolated logical demand with no stimulus under normal, guard-open and stop conditions. Raw input and output bytes include mapped bit order and polarity. Inhibited demand must produce the inactive output bank. Use consecutive sequence numbers from 1 and strictly increasing elapsed milliseconds.
4. Enter the gauge ID, due date, target, tolerance and three pairs of positive forward and return measurements in mm. The review checks maximum absolute error, the full range and the difference between directional means. The gauge must have been in calibration on the inspection date. Results never change machine settings.
5. **Check analysis firmware** optionally inspects a linked serial or visual ELF for the selected project. The bench ZIP includes this session's memory summary. The binary is excluded. Never install an analysis image. Fixture firmware ID comparison cannot authenticate a device or its firmware.

Apply the record and save the project. Configuration changes mark earlier evidence stale. Archive the ZIP before replacing the record. Changing the unit clears the draft identity, measurements and trace. Protect the operator, unit and log data included in projects and handoffs.

## 11.4.0 · Visual Program-to-Firmware Compiler

Open **Professional builder → Custom machine**, create the project, then choose **Visual programming → Firmware compiler**. The compiler reads the open draft. Choose **Apply to project** in the editor to include that flow in the engineering handoff.

1. Review the target, instruction count and conservative travel bounds. The compiler includes both sides of each condition and every loop iteration. It blocks potential overtravel even if the recorded inputs avoid that path. Parallel branches must use separate resources.
2. Use **Compile on Windows** and select a trusted local GCC executable. AVR profiles use avr-gcc, STM32 and Pico profiles use arm-none-eabi-gcc, and ESP32 uses xtensa-esp32-elf-gcc. Alternatively, export the build ZIP and use the target command in Read me.txt. Toolchains are supplied separately.
3. **Inspect ELF** checks a linked image against the target architecture, memory windows and build marker. Compare linked flash and static RAM with boot and stack reserves. Export the build ZIP before leaving the panel to retain Memory.json and a fitting image. Wrong targets and mismatched builds are rejected. The marker detects mismatches and does not authenticate files.
4. Compile Replay.c alone with desktop C99 and run it. The harness compares demands and controller states scan by scan against the visual model for recorded, asserted, clear and signal-loss histories. It also checks guard and stop latching. Expected.csv lists model outcomes, including expected faults. The harness tests logical behavior on a desktop.

The generated C handles sequencing, conditions, loops, timers, sensor waits and parallel requests. It assumes initialized memory and an external 10 ms sample clock. These analysis images have no machine drivers, position feedback or physical safety function. **Never flash them.** The original serial station, its build image and its commissioning evidence remain separate.

## 11.3.0 · Advanced Visual Machine Programming Studio

Choose **Professional builder → Custom machine** and create the engineering project. In the workspace choose **Visual programming**, or open it through **Station review**. The initial flow uses the custom machine's operations and cycle count.

1. Drag a palette block into a lane or select **Main +**, **Body +**, **Then +**, **Else +** or a parallel lane and click a block. Drag a block by its title to insert it before another block. Use the arrows, Copy, ×, Undo and Redo to refine the program.
2. Choose **If / else** to sample a normalized sensor once when entering a branch. **Wait for sensor** checks each scan until the condition is met or the timeout expires. **Timer** creates an unconditional delay. **Repeat** runs a body 1–20 times. Both sides of **Parallel** start together and the following block waits for both. Each side must use separate axes and actuators, including nested branches.
3. Set the initial sensors and use **Run**, **Pause** or **Step**. Operation blocks retain their original trigger, condition, timing and cylinder return. Change a sensor while paused to record its state for the next scan. Reset retains the recording. Clear changes removes it. Replay evaluates the current flow from the start. Use the slider to inspect previous scans.
4. Choose **Apply to project** and save the project. The engineering ZIP includes Visual program/Flow.json, Operations.json, Events.csv and Trace.csv. **Export simulation** also exports a valid draft without applying it. Exports replay the recorded inputs from the start. The manual Stop button ends only the current session.

The model permits up to 64 blocks, five nested groups, 4096 block visits, 256 sensor changes and 4000 scans of 10 ms. Timers use 10 ms increments. Invalid shared resources block simulation. Input loss, travel violations and timeouts terminate a run with virtual demands off. A successful run covers only the tested sensor history.

**Simulation scope**. These visual programs are separate from serial station checks, firmware, controller replay and PLC outputs. Applying one never authorizes hardware operation. Creating a revised machine starts a new visual flow.

## 11.2.0 · Universal Custom Machine Builder

Choose **Professional builder → Machine family → Custom machine** to start an indexing and stamping example. Use **Station review → Revise as new** to change a saved design. A revision starts with an empty unit ID and no test records.

1. **Machine**. Name the asset and choose the closest job template, controller, supply and stepper driver. The template determines the job planner and may restrict axes. The custom sequence is in the Station folder.
2. **Axes & motors**. Set 2–5 linear channels, subject to board limits. A and B are linear too. Set start, travel, pulses per revolution, microsteps, lead, gearing, speed, acceleration, home and direction. The study rounds moves to pulses, estimates a triangular or trapezoidal velocity profile and checks cumulative travel over every cycle.
3. **Sensors**. Name 1–8 process sensors and choose active levels. S0–S7 are logical sequencer inputs. The firmware adapter handles inversion. Use normalized sensor bits in the fixture CSV. PLC I0–I5 are request bits, I6 is an independent proof and I7 is a permit.
4. **Actuators**. Each axis and actuator consumes one of six virtual request channels. Add timed relays, vacuum outputs or single-acting spring-return cylinders. Enter bore, pressure, stroke and travel times. Inspect the functional diagram and ideal force and volume. Size and verify real components separately.
5. **Operations**. Add, duplicate, reorder or remove operations. Each stage requires an asserted sensor and optionally a second asserted or clear condition. Enter signed relative millimetres for motion and milliseconds for dwell and actuator requests. Spring return inserts an off stage requiring the same sensor conditions. The limit is 16 compiled stages including returns, with a 4000-scan budget including timeouts.

Create the project, open **Station review**, examine seven synthetic scenarios and export the engineering ZIP. Inspect Station/Design.json, Travel.csv, Sensors.csv, Actuators.csv, Cycle.csv and Pneumatics.svg when applicable. StationReplay.c tests logical requests and the PLC table on a host computer. Sequencing is serial. The model assumes ideal feedback, motion and returns. No pulse train, live sensor wiring, braking simulation or safety-rated controls are generated.

## 11.1.0 · Professional Machine Builder

Select **Professional builder → Machine family**. Choose a controller, give the machine a revision and unit ID, then enter stock, rates and process settings. The original automatic creaser is still available. Switching families loads a fresh form. Save your existing project first. **Revise as new** starts a separate study with empty bench records.

| Study | Setup and results |
| --- | --- |
| PAP-001 programmable paper guillotine | Sheet and trim dimensions, stack height, clamp dwell, reference cuts and one representative knife cycle |
| BND-001 buckle folder | Roll-fold panel count, tuck reduction, stop positions and delivery length |
| BND-013 perfect binder | Page count, leaf caliper, adhesive and hinge allowances, spine, cover and nip dwell |
| CNC-002 three-axis router | Rectangular centreline, diameter, depth per pass, spindle rating and retract |
| LAS-001 CO₂ laser | Rectangular outside kerf offset, purge dwell and outline length |
| PKG-001 digital packaging sample cutter | Carton width, height, depth and tab, score lines and cut perimeter |

**Station review** displays stage timing, diagram and scan history. Try a stall, missing or lost feedback, false confirmation, guard opening and stop request. The additional six designs use four controller requests and a separate virtual PLC. I0–I3 mirror requests. I4 indicates current stage feedback, I5 represents independent confirmation, I6 holds the auxiliary window between adjacent stages and I7 is the process permit. Q0–Q3 represent gated requests and Q4 is the auxiliary. These tags do not map to physical pins.

In **Export engineering ZIP → Station**, inspect Process.txt, Study.svg, Cycle.csv and Geometry.csv. Coordinates describe ideal local process distances, including separate registration and fold references. They are unsuitable for execution. The estimates omit dynamics, setup, head changes, positioning between paths and material effects. Run StationReplay.c on a desktop C99 compiler for regression testing. Keep original bench logs and qualified reviews separately.

Each new family models one representative catalog machine. Check the exact OEM interface, mechanical limits and safety circuits independently. No physical outputs, laser power, heated glue control or production authorization are provided.

## 11.0.0 · Professional CNC Machine Engineering Platform

**Professional builder** creates a new PAP-019 automatic creaser study. The library retains 225 profiles. The steps below describe the original creaser.

1. Set machine, revision, controller and unit ID. Set X feed lead, guide travel, press geometry, registration tolerance, speeds, sheet count and the vacuum stage. Delays round up to 10 ms. Check the travel and timing in **Station review**.
2. Inspect the new project's controller setup, motherboard, field I/O, PLC, HMI and first-motion worksheets. The generic XYZ worksheet reserves three drive channels. The process simulation uses a belt and a spring-return pneumatic press, with a static guide. Resolve the actual drive and valve design separately.
3. Select each fault and move the scan slider. I0–I2 are stock, mark and ejection readiness. I3–I5 mirror sequencer requests. I6 assumes an independent position sensor. I7 is a simulated permit. Q0–Q2 are gated process outputs and Q3 is the vacuum request. The embedded study generates requests only. The model has no real safety function.
4. Export the engineering ZIP. In Station, read the CSV contract and review the model files. For an unchanged, passing design compile StationReplay.c alone with a desktop C99 compiler to replay the seven virtual cases. This checks sequencer output and PLC table lookup against modeled samples.
5. In **Add a fixture trace or report**, select normal, guard or stop. Import an independent, isolated fixture log with integer masks and exact timestamps. A discrepancy reports the first differing field. Keep originals externally. Each record replaces its previous entry. Add controller, recovery, calibration and safety report references. Save the project and recheck after modifications.

Evidence contains operator names and report IDs. Share projects and ZIP files only with authorized reviewers. A CRC detects changes and cannot authenticate a record. No status authorizes motion, flashing or production use.

### Optional local signing

Public Windows downloads remain unsigned. On a controlled Windows host, prepare a clean dist folder using the Windows workflow through the documentation and examples copy steps. Install Inno Setup 6 and put the Windows SDK signtool.exe on PATH. Run tools/sign-windows.ps1 with -Thumbprint for your CurrentUser code signing certificate and -TimestampServer for an HTTPS RFC 3161 service. It stages a copy under signed, signs the application before packaging, signs the installer and verifies both signatures and timestamps. Distribute only after successful completion and independent installation checks.

## 10.4.0 · Integrated controller and PCB routing

Open **Board studio → Integrated motherboard** with an Uno, Nano Classic or PIC DIP study. Confirm the motion interface, logic supply and motor load first.

1. Under **Inputs & drives**, choose dry contacts or optocouplers. Confirm the module settings against the intended interface.
2. Under **Relay outputs**, add up to four external 5 V DC coil channels when pins are available. Choose a free GPIO, set coil current and pickup requirements, and review switch ratings. Select **Show K1** or another channel to trace its net. These are independent hardware studies with no GPIO commands or relay contact wiring.
3. Under **Power**, enter base 5 V demand excluding the added channels. Omega includes their current in the regulator and bus budgets. Check placement under **Footprints**.
4. Choose **PCB routing**. Isolated input studies have a projected field-to-logic gap setting. Compare routing orders to include an outputs-first trial. Inspect opens, vias, spacing and the field boundary before export.
5. Extract the routing ZIP and open **Integrated.kicad_pro** with its project libraries. Review the channel diagrams, Relay outputs.csv, Field separation.csv when applicable, and preparation report. Production studio carries the same parts and routing evidence forward.
6. Keep settings, use the motherboard draft, apply the board and save. Changed pin assignments clear the compiled image. Rebuild and repeat engineering reviews.

## New in 10.3.0 · Motherboard and electrical engineering

Open **Build manager → Motherboard designer → Limit board** to add a separate two-layer input board to a controller study. The board supports two to five dry-contact channels. The MCU, motor drivers, isolation and safety circuits remain external.

1. In the carrier view choose your processor, pin assignments, drivers and sensors. Use **Dry contact** and **Board pull-up** for this passive study. If an axis uses a driven sensor or another interface, the filter export contains a review and withholds KiCad files.
2. In **Limit board** select a channel, adjust its resistors, capacitance, leakage and time limit, then drag columns or choose a physical slot. The axis retains its MCU pin and circuit values. Enter base logic demand excluding this board, supply capacity and reserve.
3. Review high and low levels, threshold crossing delays, discharge current, power findings and the estimated total demand. Check the assumptions in READINESS.md.
4. Download **Filter board ZIP** for the independent study. Extract the archive and open Limits.kicad_pro with its local libraries. Check the schematic, routing, component values and connector map. With KiCad 9 installed, run `python tools/check-limits.py path/to/extracted/folder` to check ERC, DRC, schematic parity and Parts.csv.
5. Choose **Use design** and save to retain the study. The motherboard and handoff ZIPs include it under Board/Limit board. Applying a design clears the compiled image.

## New in 10.2.0 · Firmware and hardware verification

1. Open **Build manager**. Compile the generated simulation source locally in Windows with a trusted target GCC or load its matching ELF. Select **Verify build and hardware** to inspect the current draft.
2. **Builds** compares the primary ELF with the opposite optimization profile, -Os or -O2. Compile it locally or export its source and import the alternate ELF. Compare flash and static RAM including reserved space. Review compiler messages before proceeding.
3. **Controller** compares the recorded identity, programming interface and clock with the selected profile. Enter independent measurements from an isolated fixture. Changing the unit clears its identity, observations and loaded memory files.
4. **Memory** accepts full binary captures for the displayed region. Compare two original backups, a readback and a recovery capture. Fresh layouts with reserved boot space require a separate boot region. The application comparison assumes erased padding. A matching pair can be saved privately with its unit ID. This archive is unencrypted.
5. **Findings** lists missing evidence and discrepancies. Export the report before closing. It contains identifiers, measurements and differing byte values. Raw firmware, backups and compiler logs stay out of this report.

This is an offline analysis workflow. There is no live device identification or flashing in this view. Never install the generated test programs on real equipment.

## New in 10.1.0 · No-code programming and fresh controller setup

Choose **Program controller** in the library or **New controller project** in the workspace. The latter copies the original machine brief into a new study. Existing project modifications and bench evidence stay with the original.

1. Choose a machine, controller, tool, sensors and drivers. Check travel, step scaling, maximum rate and acceleration.
2. In **Chip setup**, choose the target condition, programming interface and boot reserve. Check logic levels, reset and clock against the exact board documentation. Leave unknown unit IDs and observed identities blank.
3. In **Program**, use the machine recipe or replace it with an industry example. Add, remove or reorder up to 16 stages. Configure virtual inputs, permits, requests, repeats, timers, branches, moves or cylinders. Choose a stage and preview a stop or missing input. The preview affects only that simulation.
4. Review open findings. **Download setup ZIP** includes the project, simulated C, replay tests, pin diagrams, startup review, calibration sheets and cycle traces. **Create and review setup** opens the unified workspace. Save the project and use Automation in Advanced mode to edit its applied cycle.

The seven controller profiles cover Uno R3, Nano Classic, Mega 2560, STM32F103C8, RP2040, Pico W and ESP32. Use assembled profiles for Pico W and ESP32. The virtual program runs on memory-backed signals. No flashing, device access or physical motion occurs in this wizard.

## New in 10.0.0 · Unified machine engineering workspace

Open **Start engineering** and select a machine. **Guided** suggests a review based on outdated, flagged and pending items. **Advanced** shows the evidence and direct links to the board, firmware, PLC, automation, first motion, twin and commissioning tools.

1. Apply a motherboard design. In **Wiring**, select an axis and signal to trace its pin through the harness. Preview both assignments when swapping occupied pins. Applying a change clears the current compiled image. Recheck wiring and rebuild.
2. In **Digital twin**, select a fault and use the slider to inspect the simulated position, drive and stop reason. Use **3D commissioning** to save a scene. Apply a shorter controller program for exercises beyond 3,000 scans.
3. In **Versions**, compare the working copy with the last save, inspect firmware history or compare a saved version with the current machine. Restore creates an unsaved copy. Save after recording changes.
4. **Export handoff ZIP** collects the project, integration checks, engineering reports and available studies. Extract it and open Handoff.html. Reconcile a divergent automation sequence and repeat outdated first-motion observations before relying on those reports.

## New in 9.9.0 · Automation studio

Open **Automation studio** in Build manager or Commissioning suite. Load an offset printing, sign cutting, paper folding, carton packaging, stack cutting or book binding example. **Use project sequence** imports logical stages. Supply displacement values for imported motor steps.

* Drag blocks onto the sequence or click to insert after the selected step. Reorder using drag or the arrow buttons. Set the trigger, optional interlock, active time, wait limit, step repeats and batch cycles.
* Use a Move block for signed linear displacements. All axes finish together. Pneumatic and hydraulic blocks estimate extension time, force and swept volume. Timer stages keep requests off. A Branch selects one of two outputs at activation.
* Select a step and a test scenario. Click the timeline or step through scans to see virtual inputs, requests, stop status, coordinates and cylinder displacement. Review automatic checks before applying.
* Download **Study ZIP** for tables and traces. With no blocking findings, the ZIP includes the project and a C replay test. In Replay, compile with `gcc -std=c99 -Wall -Werror verify.c -o verify` and run `./verify < vectors.txt` on Linux or `verify.exe < vectors.txt` in Windows Command Prompt.
* **Apply program** replaces the logical sequence and build settings and clears the compiled artifact. Save the project to retain the automation worksheet. Reimporting the logical sequence cannot reconstruct motion or cylinder annotations.

All inputs and outputs are virtual. The C program models logic and timing only. It has no physical actuator or motion drivers.

## 9.8.0 · First motion and calibration

Choose **Create and test motion** on the final page of the machine setup wizard. For existing projects, open **Commissioning suite → First motion** or use Build manager.

1. Select a linear axis, motor and transmission. Check the example ratings against the actual drive, mechanics and load. For a new study without a drive worksheet, the first test feed is capped at the project limit.
2. Review the homing end, switch distance, seek budget and pull-off. Try each virtual fault. Use Play stroke for a scaled preview and the slider for individual samples. The displayed time is model time.
3. Record the observed direction and idle, contact and released sensor levels. Enter forward and return distances as positive magnitudes in mm. Review differences before considering any proposed scale.
4. Assign the virtual spindle, laser, knife or auxiliary requests. Outputs stay off. Download **Commissioning ZIP** for the study, calibration table, homing scenarios, stroke samples and output schedule.
5. Choose **Keep study**, then save the project. The worksheet stays separate from the machine settings. Changes to the source configuration require reloading project values and repeating observations.

## 9.7.0 · Recovery studio

Open **Build manager** and save a version with a measured ELF. Select **Recovery studio → Target and files**. Identify the original unit, load two independent baselines and a separate application image, then add the deployment and recovery readbacks as they become available. A fresh AVR with reserved space also needs a complete boot image.

* Select **Recovery studio** to compare the build history with the current source, board and measured image. Compare the full reserved loader window with a trusted BIN reference.
* Use **Save private backup pair** to package matching originals with a SHA-256 manifest. This ZIP is unencrypted. Protect it separately. The **Recovery report ZIP** contains checks, selected differences and simulation results without the full dumps.
* Move the power-loss slider to interrupt a simulated write. Move the recovery slider to restore pages from the second baseline and see differences against the first.
* Choose a replacement controller and a new unit ID to export a separate project and pin comparison. Review every connection and rebuild before repeating commissioning. Other machine settings come from a template.

No firmware installation, erase or device recovery occurs. The simulated sequence cannot operate machinery.

## 9.6.0 · Hardware monitor

Open **Build manager → Hardware monitor** on Windows. Enter a unit ID and choose the programmer. The monitor scans USB every three seconds while open. It lists recognized adapters and Windows driver issues. An adapter ID alone cannot identify the connected chip.

**Instrument data** comes from an external logger. Use Follow CSV where available or Snapshot for a single file. The first line must be `utc,unit,volts,clock_MHz`. An illustrative row is `2026-01-01T12:00:00.000Z,BENCH-01,5.01,16`. Use increasing UTC timestamps with milliseconds, a matching unit, decimal volts and MHz. Enter documented min/max values. Samples more than 15 seconds old or dated in the future trigger review. The session keeps up to 10,000 readings, including excursions. Export before switching logs or units. Each file is limited to 1 MiB.

**Read-only AVR inspection** requires one healthy USBasp, a trusted AVRDUDE installation and an isolated ATmega328P or ATmega2560 fixture. Disconnect all machinery, drivers and tools. ISP resets the chip. Confirm the fixture checklist, read twice and compare flash, EEPROM, fuses and lock bytes. Save each private capture individually if required. The session ZIP excludes raw dumps. Other programmers support identification of possible adapters and troubleshooting only.

## 9.5.0 · Fresh chip wizard

Open **Build manager**. Compile the generated analysis program locally with the matching GCC toolchain on Windows or import its ELF. Open **Fresh chip wizard**. Choose the target condition and interface, then record the unit, observed part or signature, reference voltage, hardware clock and boot reserve.

For AVR, optionally enter the four expected low, high, extended and lock bytes as eight hex digits from an independent record. Use four timestamped MCU bring-up JSON captures from one unit. For other boards, provide four complete binary windows in the displayed size. Keep the originals separately.

1. Compare the original backup with a second independent baseline.
2. Load a separate application image for comparison with the inspected ELF. For a fresh AVR with boot space, provide a binary covering the whole boot section.
3. Compare the deployment readback with the modeled layout and check recovery against the original.
4. Export **Review ZIP** before changing the plan or closing. Apply the plan and build, then save the project. Changing boot space invalidates the ELF and requires recompilation.

This is an offline comparison of supplied files. Generated programs use simulated signals. Never install these builds on hardware. The wizard cannot write flash, change fuses or restore a device.

## 9.4.0 · Electrical study

Open **Build manager → Motherboard designer → Electrical study**. Choose a 12 V or 24 V example and edit the component values for an external optocoupler circuit repeated on every limit input. The shared field supply feeds only the modeled LED loops. Budget sensor electronics separately. Use the actual maximum total capacitance and guaranteed component limits.

Review the release plot, threshold margins, current, heat and seven fault cases. Each axis is checked against the carrier pin map, interface type and MCU peak setting. The examples are hypothetical. Findings remain visible in exported studies. **Use design** and then save the project to retain the study.

Download **Electrical report ZIP** for the component list, model, fault table, SVG plot, review and SPICE netlist. Run `ngspice -b Release.cir` to measure the passive rise from zero. Multiply t_rc in seconds by 1,000,000 and add the entered optical delay in microseconds to compare with VIH crossing. The combined KiCad and firmware ZIP also contains this report under Electrical. The external circuits are excluded from the carrier PCB.

## 9.3.0 · Motherboard designer

Open **Build manager → Motherboard designer** or enter from Board studio. Select a controller, lock any fixed assignments and run automatic pin assignment. Pick an axis and signal to follow the connection from J1 to the drive header. Drag a connector to change placement. The highlighted lines show connectivity only.

Enter the actual driver, sensor interface and supply specifications. Expand **Power and logic margins** to check the rail and shared ENABLE budgets. Resolve blocking findings and investigate all unknown ratings. Export alternate controllers as separate studies.

The ZIP includes a project, harness list, wiring diagram, electrical review, matched KiCad projects and virtual firmware. Open the routed Study project in KiCad and run ERC and DRC with schematic parity enabled. From Firmware, compile `gcc -std=c99 -Wall -Werror Verify.c -o verify` and run the resulting desktop replay to check pin consistency.

These connector boards assume external control electronics. Do not fabricate, wire or flash these studies.

## 9.2.0 · Advanced CNC Firmware Generation and Multi-Controller Programming Studio

Open **Build manager → Multi-controller studio**. Compare Uno R3, Nano Classic, Mega 2560, STM32, RP2040, Pico W and ESP32 from a single build draft, machine template or applied modular assembly.

1. Select a board row to configure the chip state, programming interface, flash and stack reserves and compiler optimization. Checkboxes select exports independently. **Select compatible** excludes blocked profiles. Alternate boards get new example studies with their own clocks and pin maps. Verify all mechanics and wiring separately.
2. For AVR, optionally select **Check AVR backup** and open a sealed JSON capture from Controller setup. Review reset selection, boot section size and chip identity. Only review metadata goes into the export. A matching layout cannot establish what a bootloader does. Clearing the check removes its evidence. Serial profiles require an existing bootloader. STM32 analysis currently links at the flash base.
3. On Windows, **Detect compilers** checks executable names on PATH. **Compile locally** prompts for a trusted compiler for the selected target. You can also inspect a linked ELF produced from the same recipe. Only measured builds show actual linked flash and static RAM usage. The stack reserve is a planning allowance.
4. Enter an archive version and select **Export selected**. Targets.csv indexes the package. Each target directory includes its own project, checkpoint, programmer notes, generated source and host replay. The project snapshot retains up to eight versions. Keep older archives separately.
5. **Restore checkpoint** checks the machine, board, axis count, source ID and any stored ELF measurements before staging a build for review. Use **Apply build** and save separately. To inspect an alternate board or an earlier project context, open its Project.ocnc independently. Restore does not write a device.

These are memory-backed firmware studies. No bootloader or production firmware is installed. The separate Controller setup fixture test remains limited to an isolated blank ATmega328P.

## 9.1.0 · Advanced CNC Controller Hardware Programming and Commissioning Studio

Open **Build manager → Controller setup**. Enter a unit ID and observed target details. Review power, reset and pinout on an isolated fixture. **Scan Windows** enumerates USB and serial adapters without opening a port. VID/PID hints cannot establish the chip identity. Paste a programmer log from one session to diagnose connection and verification errors.

- **AVR** — Use trusted AVRDUDE and USBasp on Windows to read an isolated ATmega328P or ATmega2560, or import sealed Omega AVR JSON files. Read twice. Compare flash, boot, EEPROM, fuses and locks. Use the readback slot to check recovery against the original, or select an application HEX to compare an external deployment. Signature and entry bytes alone cannot prove bootloader compatibility.
- **Fresh-chip test** — On a 328P profile, choose the isolated blank fixture path only for a separate factory-new chip, with the machine completely disconnected. This profile uses a 5 V reference and the factory 1 MHz CPU clock, independent of the assembled board plan. Two matching live reads and a unique working USBasp are required. The Windows prompts repeat the factory check. Confirming programming erases flash and installs only the fixed three-pulse PB5 indicator test. Windows reads the full flash again and compares EEPROM and configuration with their original bytes. No user-selected image, bootloader, fuse or motion firmware can be written through this screen.
- **STM32, RP2040, Pico W and ESP32** — Compare external programmer BIN files for repeatability, application size, reserved regions, deployment and restoration. ESP32 models a 1 MiB application window only. No direct programming on these targets.
- **Parameters and evidence** — Open Firmware parameters for GRBL, Marlin or FluidNC drafts. Save each sealed AVR backup separately and protect it as private data. Report ZIP includes comparisons, adapter hints and applied parameter drafts. Raw dumps and session logs are excluded. Apply record saves observations and updates the board rehearsal plan outside fixture mode. Save the project separately. Connection confirmations must be repeated in every session.

## 9.0.0 · Unified Industrial CNC Machine Design, Programming and Digital Twin Platform

Open **Build manager → Machine workspace** on a supported firmware profile. The workspace starts from the applied assembly or the carton example. **Edit assembly** opens the component library. Drag modules into order, assign sensors, actuators and stroke limits, then choose **Machine workspace** to review the draft.

1. Select a station on the canvas. Step through the sequence, play it or move the scan slider. The bars show displacement against the configured limit. Try **Conflicting sensors** to see input acceptance drop during a stroke.
2. Toggle ready sensors in **Operator panel test**. The PLC grants a permission only when exactly one mapped input is active. The panel test runs independently of the automatic trace. Review the ladder contacts and HMI pages below the canvas.
3. The PLC model samples every 100 ms. The sequence checks the current sensor and sampled permission every 10 ms. The simulator removes acceptance immediately on a missing or conflicting sensor. PLC permissions and timed firmware requests are separate logical banks.
4. **Engineering ZIP** packages the candidate project, a printable report, component and wiring schedules, ladder and HMI definitions, controller source, test vectors and commissioning results. Run the desktop comparisons using Start here.txt. Resolve failed commissioning checks before exporting or applying.
5. **Apply integrated project** replaces the assembly, ladder, widgets, panel, sequence and firmware profile together after confirmation. It uses the applied board profile or board defaults, clears the compiled result and replaces the Build manager draft. Back up custom logic and previous builds first. Save the project to keep changes.

The PLC-to-firmware connection runs in the desktop simulator only. The motion model uses one workpiece and independent constant-speed strokes. Hardware timing, retraction, physical wiring, guarding, safety functions and production commissioning require independent engineering.

## 8.9.0 · Advanced CNC Machine Component Library and Modular Machine Builder

Open **Build manager → Modular builder** with a supported firmware profile. Load a carton, print, sign or folding preset. Pick from ten modules, from sheet feeders and conveyors to print carriages, rollers and stacker lifts. Click to append or drag onto a station to insert before it. Drag existing stations to reorder them or use the arrows.

1. Select a station. Choose its ready sensor, actuator, travel, speed and travel limit. Changing an actuator also selects its logical interface. New modules take free I/Q channels. **Auto map** renumbers both banks in station order.
2. Run the normal sequence or select a fault for one station. Step or scrub through scans. Each stroke rounds up to a whole scan. A 99 mm stroke at 500 mm/s takes 20 scans of 10 ms and reaches 100 mm. A 99 mm limit blocks staging.
3. **Apply assembly** stores the design in the current project. **Stage sequence** replaces the build draft and clears the draft ELF. Select **Apply build** to retain the generated sequence, then save the project. Later edits to the assembly require staging again.
4. **Export package** includes a logical signal diagram, component quantities, I/O list, assembly JSON, selected trace and automatic checks. Passing designs also include C source, a desktop verifier and test vectors. See Readme.txt in the package for replay instructions.

The model represents independent constant-speed strokes and one workpiece. It assumes each ready signal stays high during the stroke. It omits retraction, physical addresses, component sizing and safety circuits. The C sequence has no displacement feedback. A simulated jam or overtravel is detected by the model only.

## 8.8.0 · Advanced Virtual CNC Machine Commissioning and Digital Twin Studio

Open **Build manager → Virtual commissioning** on a supported firmware target. Play the sheet line example, step through scans or scrub to a stage. The same sequence engine used by Visual logic reads modeled sensors before each scan. A feed request moves the sheet, the press descends and springs back, then the conveyor ejects the sheet. Each completed cycle loads a new sheet.

- Choose **Build manager sequence** to test the current draft. Assign three distinct inputs and three distinct outputs. Other inputs stay low and unmapped output requests stop the model.
- Try **Feeder jam** during feed or **Press stuck down** during the stroke. Choose **Jam + false registration** at scan 1 to see a press request blocked by the model. An expected collision still warrants controller review.
- Change belt speed to 450 mm/s to miss the press window, or reduce X limit to 230 mm to catch an overrun. **Defaults** restores geometry and wiring.
- **Export report ZIP** includes the model, sequence, selected trace, nine standard checks and a summary. **Apply model** retains geometry and wiring when you save the project. **Stage example** replaces the current build draft, clearing its compiled result. Apply the build separately to keep the example sequence.

The sheet line uses constant speeds, instant stops, a single sheet reference point and idealized sensors. X is sheet travel and positive Z is downward press travel. Use the existing 3D commissioning view for gantry and fixture studies. Neither model authorizes live operation.

## 8.7.0 · Advanced CNC Machine Logic and Visual Firmware Programming Studio

Open **Build manager → Firmware studio → Visual logic**. Drag up to 16 stages into order or move them with the arrows. Each block waits for its trigger and optional high or low interlock to stay valid for the configured number of scans. Set 1–20 repetitions per block. The same held signal can qualify again without a new edge.

Try a carton feeder with **Branch** on I0, interlock I3 low and selector I1. Choose Q0 if high and Q2 if low. Select **Alternate branch → Next activation**. Q2 stays selected for the hold even when I1 changes. Try **Interlock lost** and step once after activation to see the fault latch and requests clear. Use **Timer** for a dwell with outputs off. **Motor** labels a timed virtual request without generating motion pulses.

Inspect the selected block’s signal traces, step through scans or export the trace CSV. Choose **Use program**, return to Build manager and apply the build settings before saving. The generated C and desktop replay cover both branch paths and interlock faults. Compilation needs a separate toolchain. All signals are memory-backed. No physical machine control or flashing.

## 8.6.0 · Integrated CNC Firmware Generation and Compilation Studio

Open **Build manager → Firmware studio** for Uno R3, Nano Classic, Mega 2560, STM32, RP2040, Pico W or ESP32. Try PKG-036 for a six-stage carton cutting example. This is a memory-backed controller simulation. Do not install the compiled analysis images on hardware.

1. Start with the machine template, current sequence or applied machine stations. Edit stage names, input and output tags, hold and timeout, scan period, filtering, watchdog and cycles. Review the normal and fault scenarios before generating C.
2. Check the board assignments. Fixed and locked pins cannot be edited here. The pin constants index the project's pin pool and appear in Board pins.csv. They describe the harness. Virtual I and Q banks remain independent of physical GPIO.
3. Choose **Generate C project**, then check optimization and memory reserves. On Windows choose **Compile locally** and select a trusted target GCC executable. Alternatively, export the ZIP, follow Instructions.txt and import build.elf. The compiler is not bundled. GCC locations referencing build.c are mapped against the current source. Use logs from the same build.
4. **Export build ZIP** includes the C source, station and pin tables, simulated scenario results and Replay.c. With a matching linked ELF within budget, the package also contains a derived Analysis.hex for AVR or Analysis.bin for other targets. Conversion is checked against the same ELF. Use a separately built image for independent comparison.
5. To test the compiled adapter on a desktop, compile Replay.c alone using the host command in Test instructions.txt. The program checks output bits, state, stage and cycle against simulated vectors and exits on the first mismatch. This does not test a physical MCU.
6. Choose **Apply build** to replace the project's pin map, sequence and build profile. Save the project and review dependent wiring records. Saved studio versions retain the pin selections. Preserve the ZIP for compiled artifacts.

## 8.5.0 · Fresh chip and motherboard first start

Open **Fresh chip → First start**. Review Target, Clock, Power and Bench in the chip study first. This offline worksheet records independent observations and compares local files. It cannot identify connected silicon, install firmware, change fuses or commission a machine.

1. Enter a unit ID, an observed AVR signature or the exact part name, and a build reference. The matching profiles list can include more than one board. Verify the exact package and revision separately. Select an interface, baseline and boot reserve from the applicable manufacturer records.
2. **Fresh** expects an erased baseline and a separate raw boot section if space is reserved. **Update** compares the reserved section with the original. Check the layout against the applied build and rehearsal. A reserved range does not prove bootloader compatibility.
3. Record the peak logic current and the results of output isolation, reset recovery and startup heartbeat checks. Check all findings and the startup checklist. Changing the unit, identity, build, programmer or memory layout clears loaded files and dependent observations. Changing target or clock plan fields in Fresh chip clears the first-start record.
4. For supported targets, choose the original backup, repeat backup, application, any required boot image, deployment readback and recovery readback. Dumps must be exact-size raw binary files. Application formats depend on the target. Review missing evidence and the first differing offset for each region.
5. **Export First start ZIP before closing** to keep the comparisons and startup review. The ZIP excludes original firmware and dump bytes. Keep trusted copies separately. Apply the study and save the project to retain observations. Reopening or exporting the saved project shows memory evidence as pending until files are loaded again.

## 8.4.0 · Controller communication and programming review

Open **Controller diagnostics → Device comparison**. The comparison uses saved evidence only. It does not transmit commands, change controller settings or authorize operation.

1. In Controller diagnostics, keep a named snapshot before service and a second snapshot from a later readback. New receive-only serial snapshots retain the port, baud rate and available USB adapter hint. Pasted and imported logs have no verified serial origin. Opening a port can reset hardware. Only use an isolated bench fixture.
2. Under **Firmware snapshots**, select Before and Readback. Since baseline describes what changed. Against plan compares the later reading with matching applied GRBL or Marlin firmware parameters. Marlin assumes millimetres and M203 in mm/s. FluidNC and grblHAL support snapshot differences only. Unobserved fields remain unknown.
3. Use **Exceptions only** to focus on missing, changed and mismatched values. Export the ZIP for both snapshots, the full comparison and a programming review checklist. Preserve original vendor backups separately.
4. For a Modbus study, first apply the endpoint and signal map in **Modbus studio**. Choose **Modbus captures** and paste one single-address request and reply per line with space-separated hexadecimal bytes and a > between frames. Load example generates illustrative pairs for that map. Keep up to eight named captures separately from the eight firmware snapshots. Recheck the pairing against the source log, especially for RTU.
5. Save the project. Export report ZIP includes Diagnostics.json and decoded Modbus CSVs. Import archive replaces the diagnostic profile and both histories. Reports can contain private identifiers, endpoint settings and captured bytes.

## 8.3.0 · Motor, servo and VFD studies

Open **Motion drives → Axis sizing**. Set each axis motor, feed, load, torque available at speed, pulse limit and transmission. For feedback use decoded encoder counts per motor revolution. Choose **Motor & VFD** to review the same study.

- **Motor options** compares the three pulse formats at the same feed and gearing. Inactive formats use retained or example values. Check the pulse and encoder settings for each motor before comparing. Torque reserve increases the required torque displayed here. The original axis acceleration ceiling remains unreserved.
- **Pulse servo** shows an ideal step response. Change natural frequency and damping to compare overshoot and approximate settling time. Use Axis sizing for the separate delayed and quantized feedback model. Neither model predicts actual stability or drive gains.
- **Include spindle** enables a shared VFD worksheet. Enter motor poles, rated frequency and rpm, gearing, spindle speed limit, frequency range, target, ramp times and reference type. Verify the example ratings against the equipment. A flagged spindle check withholds the reference. The worksheet assumes the full signal range maps to zero through maximum frequency.
- **Commissioning readings** compares independently obtained travel and tachometer readings with the entered targets. Blank readings stay unrecorded. Configuration edits clear the affected reading. Apply the study and save the project to retain it. Import Drives.json to transfer a study. Export ZIP includes motor options, torque reserve, observations and applicable servo traces and VFD settings.

The studies do not issue hardware commands or generate vendor parameters. Verify torque curves, braking, guarding, limits and actual drive configuration independently.

## 8.2.0 · Electrical wiring and cabinet distribution

Open **Electrical cabinet → DC distribution**. Set the drive input current for each axis under the drive controls. Use DC input ratings from the equipment records. Motor phase currents have a different meaning. To include the separate 24 V field budget, apply a schedule in **Machine I/O** first. The panel identifies demo and project sources.

- Compare PS1 motor demand and PS2 field demand with their own capacities, including the cabinet reserve. Missing drive loads keep the PS1 total unknown.
- Select a terminal style, pairs per block, per-terminal rating and drop target. Enter one-way lengths and copper areas for drives and field devices. Check the diagram, branch schedule, lead estimates and design findings.
- Choose **Apply cabinet** and save the project. **Cabinet ZIP** exports the draft. The unified handoff uses applied settings. Both include Distribution.svg, Branches.csv, DC leads.csv, DC budgets.csv, Distribution parts.csv and Distribution.json.

XM and XF identify conceptual terminal pairs in schedule order. P and R mark the two estimated conductors. IO references the Machine I/O signal schedule. Regenerate reports after changing the schedule. The 24 V model treats each device current as a separate load equivalent, including devices whose actual supply topology differs. These estimates do not establish physical pin connections, block placement, cable suitability or protection requirements.

## 8.1.0 · Machine profiles and controller library

Open **Machine profiles** in the library. Search by industry, name or ID. The 24 starred examples come first. Try PKG-036 for a microflute sample box, PRT-031 for an offset press or BND-031 for gatefold brochures. Each includes illustrative linear travel, tooling, sensor counts, cylinders, station timing and a process check.

1. Choose a board and adjust the driver, nominal supply or sensors. Select a blocked board to see the reason. Expand the review notes before continuing. Spare pins exclude the setup allocation and reservations. Expansion signals use a separate conceptual rack.
2. Use **Open setup wizard** to refine the axes, tool and sequence and create a new project. **Machine profiles** in the unified workspace starts from the original setup brief or template defaults. Later project edits and commissioning records stay with the project.
3. Save up to 30 uniquely named presets on this device. Export each as JSON before changing computers or clearing storage. Import adds a preset without replacing an existing name. The setup ZIP includes Preset.json, Controller comparison.csv, Machine.ocnc, a controller worksheet and simulated firmware files.

The comparison covers seven embedded study targets. A successful allocation does not certify electrical compatibility, machine safety or OEM firmware support. Verify all values independently. No machine is commissioned by this workflow.

## 8.0.0 · Unified CNC Machine Engineering and Programming Platform

Choose **Start engineering** in the library to set up a new machine or **Unified workspace** in an existing project. Use **All tools** to return to the original editor. All 225 catalog templates use the same workspace, with tools filtered by project type and controller.

1. Pick **Full platform**, **Plan a job**, **Build a controller** or **Commission a machine**. The full route spans machine definition, design and CAM, board and wiring, firmware, PLC and automation, connections, motion and digital twin, and commissioning.
2. Follow the suggested tool or search across available studios by name or topic. **Review findings** opens the source editor for an issue. Apply changes inside each studio before returning with **← Workspace**.
3. Use **Run project checks** to run relevant planning and simulation checks against applied data. The results link back to the tools. A successful simulation does not establish physical readiness.
4. Enter a note and choose **Record review** to remember the stage settings. Changes to the stage or its dependencies flag the review as changed. The progress count tracks current notes. Open engineering findings remain visible.
5. Save the project to resume your route. **Export handoff ZIP** includes the project, review notes, tool status, simulation results, job metrics and available engineering reports. Contour jobs also include a selected-sheet preview and CAM summary when simulation succeeds. Open Handoff.html to inspect omissions.

Projects retain the existing .ocnc format. Keep a backup before upgrading. Older editors may discard workspace notes when saving.

## 7.9.0 · Live controller diagnostics

Open **Live monitor** in the Windows app. Use **Example** or **Open log** for offline review. The monitor only receives ASCII traffic. Opening a port can reset a board. Use a disconnected bench fixture with all motors, tools and machine wiring isolated.

1. Refresh ports, independently confirm the COM port and choose a baud rate and duration. USB identifiers are adapter hints. Check the selected port again in the Windows confirmation prompt.
2. Start listening for 10, 30 or 60 seconds. Stop early with **Stop listening**. The capture also ends at 32 KiB. A silent device may require polling by its own vendor software. This tool sends no queries.
3. Inspect received XYZ reports, feed and spindle trends, input changes and fault messages. Drag the slider to inspect an earlier sample. **Follow latest** resumes tracking. Two seconds without a new position report marks the latest XYZ reading stale.
4. Export the ZIP before leaving. It contains the ASCII log, Session.json, position and event tables, parameter differences and a compatibility report. Reopen Session.json to retain host receive times. Plain text logs have no timing. Review the archive for identifying details before sharing.

The monitor recognizes GRBL, grblHAL, FluidNC and Marlin banners. Position support covers GRBL-style three-axis frames and basic Marlin XYZ lines with an identified Marlin banner. The graph uses report order. Confirm coordinate space and units separately.

## 7.8.0 · Microcontroller programming and deployment rehearsal

Open **Deployment rehearsal** for Uno R3, Nano Classic, Mega 2560, STM32F103C8, RP2040, Pico W or ESP32. Start with **Run example** to inspect a failed deployment or recovery. **Reset files** returns to the saved plan.

1. Enter the unit ID, observed signature or part marking, logic reference and hardware clock. Choose a compatible programmer and reserve. Fresh AVR plans require ISP. Existing serial bootloaders require a nonzero reserve.
2. Import two independently acquired raw BIN captures of the entire modeled window. **Export original backup** requires matching baselines and a consistent target plan. The separate archive contains the original window and its SHA-256 checksum.
3. Use **Build manager** to compile a bench program or load an external application. Choose BIN, contiguous AVR HEX, contiguous RP2040 UF2 or a matching Omega ELF. Compare an imported payload to the applied ELF or use that ELF for a rehearsal. Bench builds must stay offline.
4. Load the deployment and recovery readbacks. Inspect region counts and changed blocks. The report ZIP contains the plan, CRC32 inventory and comparison tables without firmware binaries. Apply the plan and save your project to keep the settings. Reload files for each review.

No device writes or reads occur here. The ESP32 model covers a 1 MiB application window only. Flash comparisons exclude EEPROM, option bytes, fuses and other storage. Keep the original backups and any separate configuration records.

## 7.7.0 · Controller firmware and physical I/O planning

Open **Controller I/O**. Start with the six-channel simulated feeder, choose **Project ladder** to infer digital channels or use **Applied field rack** for the project devices and their current requirements. Select **New schedule** to allocate available pins. Review suggested interfaces against your actual design.

1. Check each pin against the motion assignments, board reservations, sequence I/O and programming bus. Select an isolated logic interface and active polarity for each channel. Keep 24 V field signals isolated from GPIO.
2. Download Readings.csv. Preserve the schedule identifier and row order. Enter previously recorded idle and active logic-side volts or leave unknown cells blank. Import the CSV to review levels. Example readings are treated as simulated.
3. Apply and save to include the study in the project handoff. Changing hardware or ladder settings can invalidate a schedule. Create a new schedule and repeat the checks.
4. Export the review ZIP. Mapping or voltage conflicts withhold source files. Pending readings are disclosed. For conflict-free digital plans, pin_plan.h translates memory buffers and check.c exercises all 256 byte patterns. The export includes training Structured Text and, for Uno R3, Mega 2560, STM32F103 and ESP32 Xtensa, the virtual C99 PLC module.

The adapter has no GPIO driver, hardware connection or flash image. Analog channels require a separate converter study.

## 7.6.0 · Industrial PLC programming and automation

Open **PLC studio**. Choose a print registration, carton folding, label application or sheet stacking station and click **Load example**. **Project ladder** brings your existing networks into the station. Draft changes stay local until you apply them.

1. Play the batch or step through 100 ms scans. Watch the pneumatic cylinder, sensor states and ladder contacts. **Function blocks** shows the same logic as AND, OR and inversion blocks.
2. Select a tag and jump to its previous or next transition. Choose a fault and jump to the first alarm. Alarm latches suppress the final output coils.
3. Click a contact to invert it. Adjust TON delays in multiples of 100 ms and CTU counts in whole pieces. Station timing defines the expected process independently of the ladder. Run all nine checks after a change.
4. **Apply to project** replaces the ladder, HMI tiles and automation settings after confirmation. **Edit networks** applies and opens the full branch editor. Save your project to keep the changes.
5. Choose Uno R3, Mega 2560, STM32F103 or ESP32 Xtensa and export the ZIP. Build.txt covers the C99 module and host replay. The archive also includes training Structured Text, Station.json, a tag map, scan trace and fault results. Import Station.json and select a target to reuse the logic.

Each target uses the same virtual scan logic with a processor guard and compiler options. The module has no physical I/O, scheduler or flash image. Replay checks simulator agreement even when the ladder fails a station check.

## 7.5.0 · Sensor feedback and automated cycles

Open **Sensor cycles**. Start with sheet printing, carton finishing, label application, binding or stacking. If Automation Studio settings are applied, the initial recipe takes its batch size and timing from that station. Recipes are independent after applying.

1. Set feed speed, registration mark position and width, stroke time and exit distance. Each scan lasts 50 ms. **Stable scans** sets the number of consecutive samples required for each transition.
2. Add up to eight work steps. Choose an operation, edit its duration in scans and use the up arrow to reorder it. Feed, clamp, release and confirmed ejection surround the work automatically.
3. Play a normal batch. Try a 5 mm mark at 100 mm/s with two stable scans. Only one sample sees the mark, so registration fails. Widen the mark and test again.
4. Select a fault and use **Last scan** to inspect its inputs and outputs. **Test all cases** runs the baseline and twelve fault tests. Resolve baseline issues before reviewing the fault results.
5. **Export checks ZIP** includes the selected trace, test matrix and Recipe.json. Import that file to reuse a recipe. **Apply recipe** and save the project to include the normal recipe in the machine package.

This offline model uses virtual signals and ideal stops. No commands are sent to equipment.

## 7.4.0 · 3D digital twin and virtual commissioning

Open **3D commissioning** from the machine editor. Choose **Gantry exercise** or replay an applied controller program. Drag to orbit, scrub the timeline or step through 100 ms scans. Compare commanded motion, motor position, encoder feedback, PLC inputs and outputs.

1. Start with **Normal cycle**. Review wiring and travel warnings. During playback **Simulate E-stop** requests a virtual stop on the next scan.
2. Set a fixture corner, size and tool half-width in millimetres. **Place on path** creates a collision example. Reset with **Defaults**.
3. Choose an axis and injection percentage. **Run all scenarios** compares the baseline and ten faults. A blocked baseline or wiring issue flags the suite for review. A sensor or motor fault may have no effect after its last use.
4. **Export report ZIP** saves the scene, trace, results and any separate firmware sequence tests. Import Scene.json to reuse settings on the current machine. **Apply scene** and save the project to include the study in the machine package.

The generic XYZ gantry draws a square tool envelope and one rectangular fixture. Rotary axes appear in telemetry. Machine-specific geometry, real stopping distances and physical safety validation remain outside the model.

## 7.3.0 · Advanced CNC Firmware Build, Compilation and Deployment Manager

Open **Build manager** to manage generated bench programs. The profiles cover Uno R3, Nano Classic, Mega 2560, STM32, RP2040, Pico W and ESP32. No hardware programming or machine operation is performed.

1. Apply a project sequence or select **Use example sequence**. Select a compatible controller in the project. **New target profile** resets optimization, memory reserves and bank settings. **Target settings** opens the separate firmware build editor for the applied project.
2. Inspect the generated C project, configuration, channel schedule and build instructions. On Windows, **Detect tools** checks PATH for the expected GCC, size and objcopy executable names without running them. **Compile locally** prompts you to select a trusted local compiler. Alternatively export the ZIP and compile the included analysis source externally.
3. Import a matching Omega ELF up to 64 KiB. Review the linked program, static RAM and remaining reserves. Compare a contiguous zero-based AVR Intel HEX or a flat program BIN against the loaded ELF. Size checks alone cannot establish a match. Paste GCC and linker output for suggested checks.
4. Give the study a unique version and record backup, recovery procedure and readback references. **Save version** keeps up to eight sequence and profile snapshots with measurements. **Load into editor** regenerates the source in the current project context. Check the source ID and rebuild. **Apply build** replaces the project sequence and embedded settings after confirmation. Save the project.
5. **Export build ZIP** preserves source, build instructions, any accepted ELF, version history, comparison results, recovery notes and categorized diagnostics. **Import versions** accepts the extracted Versions.json. Inspect references for private data before sharing. Deployment review provides separate offline AVR backup and readback checks.

## 7.2.0 · Advanced CNC Firmware Configuration and Controller Parameter Management Studio

Open **Firmware parameters** in a project. This editor prepares offline configuration drafts. It never writes settings to a controller.

1. Select GRBL 1.1 XYZ, FluidNC for 2–5 linear axes, or Marlin XYZ. **Reload project axes** starts from a compatible axis worksheet, wizard settings or examples. **Use motion drives** imports a matching drive study. Both reset the homing defaults. Check every value.
2. Choose a stepper or pulse servo on each axis. Enter full steps and microsteps or command pulses per motor revolution. Set gearing, travel per output revolution, rates, acceleration, travel and directions. For a belt drive, use pulley teeth multiplied by pitch. Review the calculated pulses/mm and frequency.
3. Set the home direction, homing speeds, pull-off, limit input polarity and requested protections. Correct errors before generating settings. Review warnings against your machine and drive documentation. Changes here leave existing controller worksheets untouched.
4. **Save revision** stores a named copy and applies the draft to the project. Keep up to 12 revisions. Compare with project defaults, another revision, or compatible GRBL and Marlin snapshots from Controller diagnostics. Confirm units and firmware version. **Load revision** changes only the editor draft. Choose **Apply draft** and save the project to retain it.
5. **Export ZIP** includes Parameters.json, Motion.csv, Comparison.csv for the selected reference, Review.txt and generated files when validation allows. **Import archive** accepts the extracted Parameters.json. Review and apply the imported draft and history. The commissioning package also includes the applied parameter study.

| Template | Generated files | Scope |
|---|---|---|
| GRBL | GRBL-settings.txt | Decimal XYZ settings and direction masks for review |
| FluidNC | FluidNC-axes.yaml | Axes fragment for integration into a verified board definition |
| Marlin | Marlin-motion.txt and Marlin-Configuration.h.txt | Motion parameters in firmware units and selected configuration macros |

## 7.1.0 · Advanced CNC Controller Communication and Hardware Diagnostics Studio

Open **Controller diagnostics** in a project. Start with **GRBL example** or **Marlin example**. All parsing, comparisons and reports work offline.

1. In Windows, **Refresh USB and ports** compares enumerated COM ports and adapter hints with present USB parent devices. Review missing drivers, ambiguous adapters and changed ports independently. Select a port, baud and duration. **Remember profile** stores the selection in the project. Recheck identity before every session.
2. **Listen** requests a confirmed receive-only capture on an isolated bench fixture. Opening a port can reset hardware. Disconnect all machinery, tools and motor wiring. No commands are sent. Silent boards may require an existing vendor log. Import or paste one session up to 32,768 characters or select **Applied log** to review the saved Controller link capture.
3. The parser recognizes selected GRBL, grblHAL, FluidNC and Marlin banners. It extracts numeric dollar settings or Marlin M92, M201, M203, M204 and M205 fields. Check units and scope. Repeated parameters, conflicting banners and malformed settings can prevent a snapshot.
4. Name a snapshot, choose **Keep snapshot**, then save the project. Store up to eight. Select a baseline and load a new log, or choose **Inspect saved values** and switch the comparison baseline. Filter to changed, added or missing settings. Use Controller link for detailed GRBL frame replay.
5. **Export report ZIP** saves numeric backups, session findings, adapter hints and parameter comparisons. **Import archive** accepts the extracted Diagnostics.json and replaces the project's profile and snapshot history after confirmation. The commissioning ZIP includes the saved diagnostics archive.

## 7.0.0 · Unified CNC Machine Engineering and Commissioning Suite

Open **Commissioning suite** in a project or from Engineering workspace. All checks use applied settings and virtual signals. They do not authorize physical operation.

1. Use **New machine wizard** for a new project. For an existing machine, review its identity and the six phases. Choose a task to open its editor. Apply changes there and return to **Commissioning suite** to recompute the findings.
2. Choose **Add missing studies** to fill gaps in the field map, drive study, panel and Modbus map. Existing studies are preserved. The field or communication source takes precedence, followed by panel selection and project ladder availability. Check the displayed source. A feeder demo can be used independently of the machine's firmware.
3. Review differences in target boards, motor types, pulse scaling, motion limits, field channels and signal sources. Each phase accepts a note. Choose **Record note** and save the project. Changed settings can mark a note outdated. Notes cannot resolve findings.
4. In the feeder demo, enable I0 and I1 and step 500 ms. Open X2.1 and step 100 ms. Compare the open field circuit with the Q0 request, HMI and Modbus values. Raise I3 to 50% or more and step to latch an alarm. Clear the input and step before acknowledging. Virtual outputs may resume.
5. **Export machine ZIP** before leaving or saving to retain the last 500 shared scans. Extract the archive and open Handoff.html. Read Suite/Review.csv for open items and notes. Machine.ocnc contains the project. Reports depend on applied modules. Inspect unavailable reports and check for private project data before sharing.

## 6.9.0 · Advanced CNC Motor, Servo and Motion Drive Configuration Studio

Open **Motion drives** for a linear, rest-to-rest study across two to five axes. No controller settings change. The initial draft uses compatible GRBL or LinuxCNC setup values where available. Other values are examples. Check every field against the actual machine and drive specifications.

1. Choose each axis and select a stepper, closed-loop stepper or pulse servo. Enter motor full steps and microstepping or servo command pulses per motor revolution. Closed-loop configurations use decoded encoder counts per motor revolution.
2. Choose screw lead or pulley teeth and belt pitch. Enter motor revolutions per output revolution, transmission efficiency, moving mass, rotor inertia and external opposing force. Vertical lift adds gravity automatically.
3. Enter available torque at speed, motor RPM and pulse-rate limits. Set the stroke, feed and acceleration for each axis. A zero stroke leaves the axis stationary. All axes, including A and B, use millimetres in this study.
4. Play or scrub the common move. Compare the pulse-rounded command with delayed, quantized feedback. Try a frozen encoder on a closed-loop axis. Compare 100%, 75% and 50% feed settings to see how simulated error and move time change.
5. **Export ZIP** saves Drives.json, sizing, move and feed comparison CSVs and a review. **Import study** accepts the extracted JSON. **Apply study** and save the project to keep the draft. Fault selection is temporary. Reload project axes after changing the underlying machine setup.

## 6.8.0 · Advanced CNC Machine I/O Mapping and Electrical Integration Studio

Open **Machine I/O** in a project. The field rack is a virtual 24 V study. It has eight digital inputs, eight digital outputs, four analog inputs and four analog outputs. No physical connection is made.

1. Start with the sheet feeder or choose **Map project ladder** to suggest PNP sensors and relay coils for the project's I contacts, counter reset inputs and Q coils. Confirm each suggested device and example load. Changing the virtual PLC alone keeps the current assignments.
2. Select a signal path to edit it. Match PNP devices with sinking inputs and NPN devices with sourcing inputs. Choose a digital output for a relay coil, valve, indicator or driver request. Associate a driver request or analog reference with an axis or an auxiliary drive. These are field-side roles. The separate **Axis driver reference** shows planned controller signals.
3. Channels begin at zero. The first DI, DO, AI and AO terminals are X1.1, X2.1, X3.1 and X4.1 respectively. Resolve duplicate terminals, tag conflicts, current limits and incompatible interfaces before applying or testing.
4. In the feeder demo, check **Start request** and **Guard feedback**. Choose **Step 500 ms**. Q0 requests the feed drive and the reference rises to 5 V. Open X2.1 and step again to see the missing field response while Q0 remains on.
5. Raise the jam input to 50% (12 mA) and step. The alarm inhibits output requests. Lower the input, step and acknowledge. Virtual outputs may resume. Reset clears the session.
6. Choose **Export study ZIP** before editing, saving or leaving. It includes a signal-path SVG, terminal CSV, review, last 500 scans, reusable Field-map.json and an axis reference for supported boards. **Import map** loads the extracted JSON as a draft. **Apply map** and save the project to keep the layout.

## 6.7.0 · Industrial Communication and CNC Controller Connectivity Studio

Open **Modbus studio** in any machine project. This offline tool builds read requests, simulates device responses and checks pasted reply frames. It never opens a serial port or network connection.

1. Choose **Sheet feeder demo** or **Project ladder**. Select RTU with RS-485 serial settings or TCP with an IPv4 address and port. Unit IDs range from 1 to 247. Apply each transport before switching to preserve its settings.
2. Map up to 32 signals. FC01 reads coils and FC02 reads discrete inputs. FC03 reads holding registers and FC04 reads input registers. Enter a zero-based offset from 0 through 65535. Check the vendor manual for the correct table and numbering. Each table and offset pair must be unique.
3. For the demo, switch on I0 and I1. Choose **Poll once** five times. Look for T0 at 500 ms and Q0 at 1. Switch I2 on and poll, then off and poll to simulate a passing sheet. Switch I3 on and poll to raise an alarm. Switch it off and poll before acknowledging. Acknowledging advances a scan and can resume virtual outputs.
4. Select a simulated timeout, illegal address, wrong unit or damaged frame. Poll and inspect the exchange. **Decode reply** checks a complete hex response against the selected request. TCP transaction IDs must match. Read responses omit the requested address, so verify that separately.
5. **Export session ZIP** includes Map.json, Addresses.csv, Exchanges.csv and PLC.csv. Map edits reset the session. **Import map** accepts the extracted Map.json. Choose **Apply map** and save the project. The project stores the map and settings only.

## 6.6.0 · Industrial HMI Designer and Machine Operator Control Panel Studio

Open **HMI designer** in any machine project. All controls operate offline on virtual signals.

1. Select **Sheet feeder demo** and **Use source template**. Changing the source alone keeps existing bindings. Review each tag when switching ladders. The project template uses the project's HMI tiles or, if empty, its inputs and ladder outputs.
2. Drag to swap controls or select **Move** followed by the destination. Choose a position, control type, virtual tag and label, then **Set control**. Use up to four screens of 12 positions. Landscape and portrait layouts adapt to narrow windows.
3. Choose **Run panel**. Turn on **Start request** and **Guard closed**. Step four times to reach the 500 ms feeder delay. Press **Sheet detected** three times. Check the batch lamp and reset the count.
4. Switch **Jam** on. Check that outputs turn off. Switch it off and acknowledge the cleared alarm. Outputs can resume. Input changes, including button releases, advance the simulation one 100 ms scan each. Play adds timed scans. Reset clears session state.
5. Select **Automation replay** in edit mode and load its template to inspect a saved station or sample. Pick a normal or fault run and scrub the timeline. Inputs are read-only during replay.
6. Export **Session ZIP** before saving or leaving. It includes the layout, ladder, trace and alarm records. Use **Export panel** to share just the layout. **Import panel** accepts the exported JSON or extracted Panel.json. Save the project to retain layout changes.

## 6.5.0 · Industrial CNC Automation and PLC Programming Studio

Open **Automation studio** in a project. Choose print registration, carton folding, label application or sheet stacking. Each preset models one conveyor and a spring-return pneumatic cylinder handling one item at a time. The PLC reads simulated sensors, evaluates its networks in order, then moves the virtual mechanism for the next scan.

1. Choose **Generate from settings**. Set batch size, feed and exit travel, cylinder stroke, extended dwell and timeouts. A scan represents 100 ms. Short timeouts can trip the simulated station.
2. Play the trace or inspect one scan at a time. Select a scenario in the results table. Compare alarm states, input contacts, timers and the exit counter. A fault passes when the expected alarm latches and output requests remain off. A pass applies to that simulation only.
3. **Apply station** stores settings. **Copy to PLC & HMI** also installs the generated 13 networks and HMI labels in the virtual project, with confirmation before replacing existing networks or tiles. Save the project. Edit the ladder, return to Automation studio and select **Test project ladder** to test edits against the same mechanism.
4. Use the station tag map when editing. Q0 is conveyor motion, Q1 extension, Q2 batch complete and C0 the rising-edge exit count. I0 is held on. Project logic supplies its own timer and counter presets. The model still checks the expected batch size and minimum dwell. Each scenario starts from reset.
5. Export the ZIP for station JSON, virtual Structured Text, a tag map, the selected trace, alarm history and results for all nine scenarios. The engineering workspace recomputes the checks after a station is applied.

This is an offline teaching model. It does not implement physical safety circuits, hydraulic or pneumatic dynamics, multi-item buffering or industrial PLC communication. Do not deploy the Structured Text study to equipment.

## 6.4.0 · Universal CNC Machine Configuration and Controller Programming Wizard

Choose **Machine setup wizard** in the library. Start with any of the 201 catalog templates, including printing, signage, label converting and carton finishing. The wizard builds a new linear motion study. Template names describe workflows. Confirm the actual machine architecture, ratings and OEM requirements independently.

1. **Machine** — Choose the industry and template. Enter the machine name and board revision. Changing templates resets the wizard.
2. **Controller** — Choose one of seven board profiles, A4988 or DRV8825, contact type, supply, pulse width and auxiliary devices. The allocator checks fixed signal maps, input-only pins and selected reservations. Expansion terminals are conceptual. The wizard needs Mega 2560, STM32, RP2040 or Pico W for five linear channels.
3. **Motors** — Set steps per revolution, microsteps, gearing, travel per output revolution, travel, feed, acceleration and direction. Check steps/mm, peak pulse rate and STEP low time. The model uses a 30 kHz planning ceiling per axis.
4. **Firmware** — Edit the wait timeout and request duration of each virtual stage. Review the nominal cycle and fault simulations. The generated C project operates on simulated registers only. Virtual tags do not switch physical pins.
5. **Review** — Inspect pin assignments and open findings. Download the ZIP for the project, controller JSON, pin and motion tables, stage schedule, firmware study and pending commissioning checklist. Create the project to open Engineering workspace and save it. **New setup from wizard** reuses original wizard values in a separate project. Later project edits are excluded.

The generic XYZ router uses a GRBL worksheet with Uno R3 and a LinuxCNC host worksheet on other boards. Host motion settings and the embedded study are independent. Other templates use planning tables and, where applicable, simulation profiles. Defaults are illustrative. No live machine commands, firmware installation or safety approval are provided.

## 6.3.0 · Multi-Controller Firmware Engineering and Hardware Diagnostics Studio

Open **Firmware diagnostics** for a file-based review. On Windows, **Find USB interfaces** lists possible adapters and parent device errors without opening ports. Verify the actual board and probe independently. Additional USB model hints cover selected J-Link, DAPLink, Picoprobe, CP2105 and FT2232 interfaces.

| Profile | Firmware input | Checks |
|---|---|---|
| STM32F103C8 | BIN starting at 0x08000000 | 64 KiB flash window, initial stack in 20 KiB SRAM, Thumb reset destination |
| ESP32 classic | Single plaintext ESP BIN and documented partition offset | Segment lengths, load overlap, entry point, XOR checksum, optional appended SHA-256 |
| RP2040 Pico and Pico W | Contiguous 256-byte payload UF2 blocks from 0x10000000 | Family, addresses, block numbering, boot2 CRC, stack and reset vector |

1. Select the profile and firmware. ESP32 offsets accept decimal or 0x-prefixed hex and must be aligned to 4 KiB. Use the actual partition table.
2. Load an independent raw BIN dump starting at flash offset zero. Supply 65,536 bytes for the C8, 2,097,152 bytes for Pico, or the ESP32 capacity declared in the image header (1–16 MiB). Only the supplied firmware range is compared.
3. Inspect the first mismatch or enter a flash address. The 16-byte viewer uses absolute addresses on ARM and flash offsets on ESP32. Each differing region lists its first difference and whether the compared dump range contains only FF.
4. Export a ZIP containing the JSON report, SHA-256 hashes, difference CSV and review notes. Reports include differing byte values. Keep them private. Record the result in **Engineering workspace → Connection** when the project profile matches. Full files stay outside the project.

The checks assess structure and byte agreement. They cannot establish authenticity or hardware safety. Encrypted dumps, signed trailers, merged ESP binaries, alternate boot layouts and sparse UF2 files are outside this workflow. No new read, erase or programming commands are sent to a chip.

## 6.2.0 · Advanced MCU Programming, Firmware Deployment and Machine Bring-Up Studio

Open **MCU bring-up** for Uno R3, Nano Classic (ATmega328P) or Mega 2560 (ATmega2560). The Windows app can request a read through a trusted local AVRDUDE installation and USBasp. Browser users can import saved backups. No new erase, program, fuse or restore commands are included.

1. Disconnect machinery, drives and tools. Use an isolated fixture, verify the board voltage and ISP wiring, then check the USBasp connection. ISP resets the device. Only inspect targets you are authorized to read.
2. Enter a unique physical unit ID. Choose **Read USBasp** or **Open backup** under original memory. Check the signature, clock selection, boot section, reset destination and protection flags against the exact device documentation. Uno and Nano share a signature.
3. Save the private JSON immediately. It contains raw flash, EEPROM and configuration bytes in cleartext or Base64. Keep a trusted copy securely. The SHA-256 check detects changes but cannot authenticate a source.
4. For recovery comparison, supply a later read of the same unit. For an application update, first select the update mode and load contiguous Intel HEX starting at zero. The comparison expects FF padding through the application window and preserves the entire fuse-defined boot section, EEPROM, fuse and lock bytes. Any physical update or recovery is a separate operation.
5. Inspect the first differing offset and values in each region. Export the private ZIP **before saving or navigating away**. It includes JSON captures, raw memory files, comparison details and the application HEX if supplied. **Record MCU review** stores a summary in Engineering workspace. Keep full captures separately.

A matching readback does not establish a safe machine. Review timing, isolation, reset behavior, guard functions and commissioning evidence with qualified personnel. The existing factory-blank ATmega328P fixture tests remain separate.

## 6.1.0 · Advanced CNC Controller Programming and Hardware Integration

Open **Controller integration** on Uno R3, Nano Classic, Mega 2560, STM32, ESP32, RP2040 or Pico W. The project uses the applied sequence and the bank mapping and active levels from Firmware build. Without a saved build configuration it uses the board defaults.

1. Apply a sequence or choose **Create training sequence**. Suggest pins and inspect each input and output. Suggestions exclude assigned machine signals, board reservations, integrated communication ports and selected programming pins. Check the exact schematic and voltage levels independently.
2. Generate a normal or fault example. For an external comparison, load an unquoted CSV with the exact header below. Supply one row per scan starting from a reset state. Use decimal milliseconds since the preceding sample (1–65535), raw input byte, guard closed flag, stop requested flag and raw output byte sampled after the scan. Both flags are 0 or 1. Use 1–4010 rows and up to 125,000 characters.

```csv
dt_ms,input,guard,stop,output
10,1,1,0,0
10,1,1,0,1
```

3. Review timing, terminal state and differing output bits. A fault may match the expected logic exactly and still require review. The model counts samples for hold and timeout periods and uses elapsed time for the overdue check.
4. Choose **Apply integration study** and save the project. Samples are stored with the project. Inspect the summary in **Engineering workspace → Firmware**. After a revision, review the new pin proposals before reusing old samples.
5. Export the C replay ZIP. Compile only `replay.c` on a desktop with `gcc -std=c99 -Wall -Werror replay.c -o replay`. Exit codes 0, 1 and 2 indicate agreement, an observed bank mismatch and a model disagreement respectively. Review the other findings in `Review.json` separately.

The proposed pins are documentation only. The C model uses RAM and has no physical GPIO driver. The tool does not sample a live controller, establish chip identity, change fuses or program a target.

## 6.0.0 · Unified CNC Machine Engineering and Programming Platform

Open **Engineering workspace** in a project. The review groups applicable records under Machine, Electronics, Firmware, Connection, Setup & calibration and Commissioning. **Review next** prioritizes holds, outdated checks and findings. Open any item to inspect its source. Apply edits there and return through **Engineering workspace**.

1. Set a checkpoint before a revision. Save the project. The workspace compares selected applied settings with that checkpoint and lists changed fields. Export the comparison before replacing the checkpoint.
2. Inspect pin assignments and board studies, review the chip profile and apply the firmware sequence and embedded build where supported. Simulated tasks retain their own labels.
3. On Windows, use **Record USB review** after a live scan. In AVR firmware deployment, **Record comparison** stores the unit plan and a summary after a full comparison. Save the project. Keep private dumps and full reports separately. A changed target can make a recorded summary outdated.
4. Review motor settings, axis measurements, inspection records and service issues. Resolve physical safety issues independently with qualified personnel.
5. Export the engineering ZIP for a JSON review, spreadsheet-compatible work list and handoff notes. Treat exported equipment details as private.

This workflow does not authorize machine operation. Imported records are operator evidence. USB identification, simulation and matching flash bytes cannot establish safe wiring or behavior.

## 5.9.0 · Universal CNC Programmer and Hardware Connectivity Studio

Open **Programmer hub** in a project. The Windows app reads present USB device IDs and parent status without opening a serial port. The browser edition supports examples, snapshots and logs.

1. Disconnect machine wiring and keep the fixture isolated. Choose **Scan Windows USB** and **Set baseline**. Connect the isolated adapter and scan again. Look for a positive change next to its model.
2. Inspect Windows errors and compare possible interfaces with the project. Check individual interfaces in Device Manager. A serial adapter cannot program a blank AVR by itself.
3. Paste one programmer session or open a text log. The hub flags common communication, access, power and verification messages and compares recognized AVRDUDE signature lines with the project.
4. Export a JSON report before leaving. For offline comparison, open the first inventory and choose **Compare snapshot** for the second. Import restores inventory only. New inventories clear the text log. Reports contain all listed USB model IDs, problem codes and parsed findings. They exclude USB serial numbers and raw log text.

USB ID hints include USBasp, AVRISP mkII, Atmel-ICE, ST-LINK, PICkit, Raspberry Pi probes, bootloaders and serial bridges. A matching ID cannot prove which controller is attached. The hub runs no programmer commands. Existing isolated fixture programming restrictions still apply.

## 5.8.0 · CNC Firmware Programming and Controller Deployment Studio

Open **Firmware deployment** for Uno R3, Nano Classic or Mega 2560. This offline review compares files supplied by the operator. It cannot read or program a physical chip.

1. Give the fixture a unit ID and enter the observed AVR signature. Uno and Nano share a signature. Confirm the board revision independently.
2. Choose **Fresh chip** for an erased device, **Application update** to preserve a specified boot region or **Recovery** to compare the entire readback with the backup. Check the actual boot reserve against the device configuration. Changing it here only changes the comparison.
3. Import a full backup and a separate full readback as raw BIN or Intel HEX, including erased bytes. Load a contiguous application HEX starting at zero before the readback. For a software exercise use the PB5 study on a 328P or apply a linked build in **Embedded build** and choose **Use project ELF**. Keep study images off hardware.
4. Inspect page differences. **Apply plan to project** retains the unit ID, board, mode and reserve when saved. Export the private ZIP before leaving the tab for normalized binary copies, SHA-256 hashes, input issues and per-page results. Treat the ZIP as sensitive. Store an independent trusted copy.

The comparison assumes FF padding after the application. Recovery covers flash only. Keep EEPROM, fuse and lock records separately. A match does not establish image origin, controller compatibility or machine safety. Review the physical setup and acceptance tests separately.

## 5.7.0 · CNC Motherboard Manufacturing and Production Studio

In **Board studio → Integrated motherboard → PCB routing**, run **Route board** and open **Production studio**. Use an ATmega328P DIP-28 or PIC16F887 DIP-40 project.

1. **Lot & panel** compares uniform 0° and 90° grids after edge rails and board gaps. Panel cost applies to whole panels. Assembly and testing apply to requested boards. Extra blanks stay unpopulated. This drawing does not include panel tooling, breakaway tabs or scoring.
2. **Parts & suppliers** groups integrated components by value and pad pattern. Enter supplier, part code, price, pack size, minimum order and lead time in days. Verify grouping against actual specifications. Spare quantities round up before minimums and packs. Blank prices are excluded from the subtotal and counted as missing. Freight and tax are excluded. The currency is retained from the original plan.
3. **Assembly** locates footprint bodies and identifies pad 1. The drawing and CSV are top views with a top-left origin. Body centers are estimates. Verify actual part orientation and centroids.
4. **Quality & history** records revision notes and unit inspection results. Set a batch ID before recording entries. Counts use the board design ID, revision and batch. Failed units remain on hold until a recorded retest passes all checks. History preserves earlier entries. A design ID is a change indicator, not proof of authenticity. Inspection data is manually entered.
5. **Export production ZIP** saves the exact trial under Routing, a printable Production.html report, procurement and cost tables, assembly and panel drawings, inspection history and a lot snapshot. Supplier and inspector details are included. Review before sharing.
6. Choose **Keep production plan → Keep settings & placement → Use motherboard draft → Apply design**, then save the project. To revisit the plan, regenerate the route. Keep each ZIP to preserve its exact copper trial.

For closed trials with no board or spacing conflicts and no unfilled planes, Plots contains single-board metric RS-274X copper, top and bottom mask openings, outline and Excellon plated drills. Coordinates use a common lower-left origin, Y upward. The assumed mask expansion is 0.05 mm per side with tented vias. No silkscreen, paste, panel fabrication data or production approval is included. Quality holds are documented and review exports remain available for investigation.

To compare a trusted extracted study with KiCad 9, install Gerbonara 1.6.3 in a Python environment with kicad-cli on PATH and run `python tools/verify-plots.py path-to-extracted-study`. The check compares geometry and mask openings. Complete independent hardware and manufacturing verification before considering fabrication.

## 5.6.0 · Advanced PCB Routing and Manufacturing Preparation Studio

Open **Board studio → Integrated motherboard → PCB routing** on an ATmega328P DIP-28 or PIC16F887 DIP-40 study. Resolve board conflicts before routing. The original integrated design remains available as an unrouted export.

1. Choose two or four copper layers. Enter signal width, power width, minimum clearance, design current, copper thickness and allowable temperature rise. The IPC-2221 empirical estimate compares inner and outer widths for one entered current. Separately check shared rail current, voltage drop, copper temperature, vias, returns and actual stack-up.
2. Optionally propose GND and VCC areas. The ZIP includes unfilled KiCad zone outlines on the back and front faces or inner layers 1 and 2. Isolated input designs require manually defined boundaries and omit zones. Refill zones and check connectivity, spacing and return paths in KiCad.
3. **Optimize placement** tries equal-size body swaps within each functional group to reduce the sum of net bounding-box half-perimeters. Manual positions stay fixed. Compare the result with **Undo**. A shorter estimate cannot guarantee better routing.
4. **Route board** searches a 0.5 mm grid using orthogonal tracks and 0.8 mm through vias with 0.4 mm drills. Compare local-first and power-first orders. A failed local trial triggers another order prioritizing the open nets. Results rank spacing findings, open nets, failed branches and length with a 5 mm penalty per via. Rule edits invalidate previous results and rerun an active study. **Stop** cancels the background search.
5. Inspect a layer or net, then open **Net connectivity**. An independent geometry pass groups connected pads and checks spacing before zone fill. Open nets may remain. A spacing failure excludes trial copper from the KiCad export.
6. **Export routing ZIP** saves the trial, a printable Preparation.html report, the SVG preview, drill and placement review tables, layer and net lengths, settings and connectivity evidence. Open Integrated.kicad_pro after extracting all files. **Keep settings & placement** returns to the integrated draft. Use motherboard draft, apply design and save the project. Export the routing ZIP separately to retain the exact copper trial.

All exports are engineering studies. Generic symbols and footprints, isolation, electrical performance, mechanical fit, stack-up and final manufacturing checks require independent verification. Do not fabricate or connect the trial.

## 5.5.0 · Integrated CNC Motherboard Engineering Studio

Open **Board studio → Integrated motherboard**. Choose Uno R3 or Nano Classic for a bare ATmega328P DIP-28 study, or PIC for PIC16F887 DIP-40. The controller profile supplies logical pin names. Verify the actual package and firmware separately. Other targets retain the module workflow.

1. In Board studio, select each axis driver under **Modules** and enter aggregate DC motor draw, rail voltage and STEP timing under **Power**. A4988 and DRV8825 use assumed 16-pin plug-in socket patterns. External pulse drives use signal headers.
2. Select the crystal, UART header or USB-to-UART adapter and optional SPI CAN or Ethernet adapters. Use **Reassign motion pins** to avoid bus conflicts where the selected firmware map permits. The design uses external bridges, controllers and transceivers. It includes no network firmware.
3. Review the example 5 V regulator assumptions. Enter total logic draw including accessories and compare headroom, current with reserve, estimated dissipation and combined DC demand. The motor load comes from the aggregate carrier budget. Current estimates exclude startup and fault transients.
4. Choose dry contacts or four-pin optocouplers. Enter the field voltage, LED drop, series resistance, power rating, LED limit, minimum current transfer ratio and pull-up. Verify the circuit over temperature, tolerances and isolation requirements independently.
5. Set the outline, field connector pitch and minimum body gap. Drag a footprint or edit its upper-left coordinates. Highlight a net to inspect its logical connections. **Reset placement** removes manual positions.
6. **Study ZIP** exports a KiCad project with local symbols and footprints, a placement drawing, net and component tables, power estimates and findings. Extract the full ZIP before opening Integrated.kicad_pro. With conflicts, **Findings ZIP** excludes CAD. **Use motherboard draft** returns to Board studio. Apply design and save the project to retain changes. Engineering ZIP includes the study under Integrated.

The integrated board is a separate unrouted concept. The carrier routing trial does not route it. All numerical defaults are examples. Generic footprints, connector order and passive schematic symbols need independent replacement or validation. Complete power, protection, thermal, mechanical, safety and routing design before any fabrication review.

## 5.4.0 · Advanced motherboard and custom controller designer

Open **Board studio → Custom controller wizard** from a machine project. The wizard works on a copy. **Cancel wizard** discards the copy. **Use this draft** returns the selected variant to Board studio. Review it, choose **Apply design**, then save the project. Back up existing work before switching controller profiles.

1. **Controller** shows the MCU, nominal logic voltage and pin demand for the project axes. Auto-assign uses the board’s pin pool, input restrictions, reserved pins, signal locks and applicable fixed AVR GRBL map. Set constraints in Board studio under Pins.
2. **Interfaces** selects each driver, sensor, active level and conditioning stage. Compare pulse duration, drive voltage range, logic margin and peak input level against the exact module datasheets. Frequency and microstep checks need a compatible axis worksheet.
3. **Power** adds base logic and per-axis supply currents. Enter zero for a known zero load. Blanks keep the breakdown incomplete. **Use calculated loads** copies the totals into the aggregate rail budgets. Reserve is added once. Check ENABLE current separately in Board studio.
4. **Placement** compares row and column layouts with center or edge controller headers. It skips candidates that fail the board outline, mounting and overlap checks. Inspect the dashed connections by axis or signal. Rankings use estimated horizontal plus vertical distance for each connector branch. Check the selected placement separately under Routing for open branches and gap findings.
5. **Purchasing** groups parts, rounds up spares per line and computes a priced subtotal in the recorded currency. Enter supplier codes and prices from current quotes. Blank prices stay unpriced. Verify quoted specifications after editing the design. Labor, tax and freight are excluded.

Extract the **Engineering ZIP** and open **Controller-review.html**. The archive includes purchasing, interface, connector and placement tables, a connection overlay and separate KiCad carrier and trial routing projects. The carrier contains signal connectors only. The MCU module, drives and sensors are external. These are engineering studies. Do not fabricate or connect them without independent design completion and verification.

## 5.3.0 · Machine setup and troubleshooting

Open **Machine assistant** from any project or the Guided build dashboard. The assistant uses rules and applied project records. Save changes in each tool before returning to the assistant.

1. Start with **Equipment** and record the machine name, board revision, controller and working limits. Follow the numbered path for the selected equipment. **Pin assignments** compares standard AVR GRBL signals on matching targets. A pin match covers the logical map only. Consult OEM documentation for external controllers.
2. Filter the follow-up list. **Hold** flags recorded guard or emergency-stop issues. **Review** identifies conflicts, outdated evidence and service concerns. **Missing** shows incomplete records. Open the named tool beside a finding to review it. Keep equipment isolated until a qualified technician independently verifies safety.
3. On supported board studies, choose an axis and a simulated condition. Compare rest, actuation and release levels, then try a missing STEP signal or reversed motor. These virtual tests leave the machine record unchanged.
4. Apply actual readings in **Commissioning**. Review direction, limits, return offsets, backlash and distance consistency before considering scale changes. Outdated inspections stay in the report for reference. The current matrix excludes their measurements.
5. For a documented fault, select a symptom, answer the evidence question and add the observation to **Maintenance**. Save the project. Use **Manage service & resolutions** to record the outcome. Resolved entries stay in history.
6. **Export setup ZIP** creates a printable Setup.html, action list, applicable pin map, service history and any applied inspection. Review technician names, identifiers and notes before sharing. Guided build archives include the summary under Setup.

## 5.2.0 · Controller link

1. Open a machine project and select **Controller link → Load example**. Play the five frames or drag the slider. The final sample shows an asserted X limit and a recorded hard-limit alarm. Replay advances one frame per second regardless of original timing.
2. Choose **Use as baseline**, change the pasted $100 value from 250 to 275 and inspect the highlighted difference. Load a single GRBL 1.1 settings report to compare your own values. A compatible Uno XYZ worksheet adds planned values alongside the baseline. A missing setting means the log did not include it. Verify controller identity and units independently.
3. **Export review ZIP** includes the raw log, events, XYZ frames, settings comparison and a session JSON for reopening. For an unambiguous report, import its Snapshot.json as a future baseline. This partial record cannot restore a controller. **Apply review** and save the project to retain the session. Draft changes are lost on leaving the tab. Redact sensitive log data before sharing projects or archives.
4. In Windows, refresh COM ports and choose 9600–230400 baud from the list, 8N1 and 2, 5 or 10 seconds. USB vendor and product IDs can be stale or identify only the adapter. **Listen** requires confirmation. Opening a port can reset a board. Disconnect all machinery, tools and motors and use an isolated test fixture only. Omega sends no polling requests. A quiet controller can return nothing. You can paste or import logs offline on any supported browser.

## 5.1.0 · Firmware blocks

Open **Firmware blocks** from a controller project or Guided build. Start with the example or use **Copy sequence** to convert the applied sequence into one routine of timed relay blocks. Save existing work before loading another draft.

1. Select a routine and edit its blocks. Each block waits for a stable sensor signal on I0–I7, then holds one virtual output on Q0–Q7. Motor, actuator and relay blocks use a timed hold. A coordinated move computes the hold from the synchronized travel profile and rounds up to a scan boundary. XYZ use mm and AB use degrees.
2. Choose **+ Routine** to create a definition and **+ Call** to insert it into the call order. Reordering or editing a definition changes every call. Unused routines stay in the project. Remove all calls before deleting a routine.
3. Select **Break on activation**, then **Next breakpoint**. The marker stops at the first active scan. Choose a scenario and injection stage, then step through the trace. Each plot scales to the maximum simulated position of that axis.
4. **Apply blocks** updates the project's Sequence firmware stages after confirmation if an existing sequence changes. Save the project. Direct sequence edits can make the block study outdated. Review both drafts before reapplying.
5. **Block project ZIP** includes the editable block data, expanded call map, selected trace, generated C99 and host verification vectors. The Target folder appears for compatible embedded build profiles. Use **Apply and open build** for compiler diagnostics and ELF inspection. PIC and Teensy support host replay only.

Only virtual output timing and input checks are generated in C. Positions and breakpoints are viewer features. The generated projects have no physical motion driver or hardware interlocks. Never flash them.

## 5.0.0 · Machine development dashboard

Start **Guided machine build** from the library or **Guided build** in an existing project. The dashboard groups tasks by machine, electronics, programming and verification. Select a group or search the plan. **Diagnostics** opens findings in the relevant tools. The percentage counts recorded and simulated tasks only.

1. On a controller project, choose **Connected setup** and select hardware, firmware or twin drafts. Compare A4988 and DRV8825 nominal motor voltage and minimum STEP high time. External drive ratings stay blank. The comparison omits thermal limits, carrier ratings, current and logic compatibility.
2. Preview additions, retained records and outdated reviews. Create studies to populate missing records only. Defaults are examples. Review hardware and program assumptions before saving. Editing earlier studies may require reloading dependent ones.
3. Use **Test an axis** to replay motion, inject a virtual fault and inspect signal history. The trial uses current cabinet assignments first, then saved twin links or sample links. **Test finishing PLC** displays expected and observed logic responses for finishing machines.
4. Add handoff notes, save the project and choose **Download build ZIP**. Extract the complete archive and open Handoff.html locally. Review unavailable reports, diagnostics and links to engineering studies. Index.csv records file sizes excluding itself. Machine.ocnc resumes the applied project.

These are offline planning and simulation tools. The suite does not program physical chips, validate safety systems or operate machinery.

## 4.9.0 · Motherboard routing review

Open **Fresh chip** on an eligible ATmega328P DIP-28 or PIC16F887 DIP-40 study and select **Route motherboard**. Choose a net and face to inspect the proposed copper. Every change to study inputs clears the preview. The ZIP regenerates the trial from current values.

- Review separate VCC and GND pad groups, bypass distances and the custom J2 programming order. The connectivity check reconstructs links on both faces regardless of which face is displayed.
- Extract **Chip ZIP** into a new folder. Keep the local Omega libraries with both projects. Motherboard.kicad_pro contains the schematic and blank layout. Trial.kicad_pro contains the routing proposal. Open Readiness.txt, Connectivity.csv, Bypass.csv and Programming.csv before reviewing the copper in KiCad.
- STM32F103C8 studies include an LQFP-48 pin map, SWD labels and a top view. Motherboard routing remains limited to the two DIP designs.

The trials are blocked for manufacture. Verify the programmer pinout and shared signals, actual packages, current paths, clearances, crystal and bypass layout, protection and return paths independently. Run KiCad checks using the intended design rules. Do not fabricate or energize these studies.

## 4.8.0 · Fresh chip

Open **Board studio** to select and apply a controller. Open **Fresh chip** directly or through Guided build. Reload after changing the project. Fresh chip imports a saved Chip setup plan when available.

1. **Target** covers the physical device, programming interface, reset, supply and reference levels. The default profile describes the intended application. Confirm the actual factory clock, device identity, boot state and part suffix independently.
2. **Clock** compares hardware and build references. Equal crystal capacitor estimates use twice the difference between load and stray capacitance. Confirm each value against the oscillator specification.
3. **Power** estimates supply demand with reserve. Onboard regulator mode assumes a linear regulator. Enter the input voltage, worst-case dropout and allowed loss. Bypass, bulk and pull-up values are illustrative.
4. **Bench** compares independently recorded clock and rail readings against a user tolerance. Changes to relevant inputs clear readings. **Apply study** preserves the separate Chip setup plan. **Apply and open chip setup** copies the plan and restarts review stages. Save the project.
5. **Chip ZIP** includes findings, pin assignments and measurement tables. DIP-28 ATmega328P (Uno or Nano mapping) and DIP-40 PIC16F887 can include a package diagram and an unrouted KiCad motherboard study. Select fresh chip, external regulated supply, external reset network and crystal with the profile voltage, clock and component values. Extract the entire archive before opening Motherboard.kicad_pro. J1 follows the Board studio carrier and J2 lists programming signals in a custom order.

The other six profiles provide worksheets. ESP32 and Teensy profiles require modules or assemblies. Physical programming, production footprints and electrical qualification remain outside this release. Do not fabricate or connect these drafts.

## 4.7.0 · Board studio routing review

1. Open **Board studio**. Select the controller and drive modules, assign pins and enter rail ratings. Power shows current remaining after reserve and the required watts.
2. In **PCB**, place headers or use auto-placement. **Routing** compares short, long and STEP-first orders. Automatic favours fewer spacing findings, then fewer open connections, then shorter added track length. A retry gives blocked branches priority.
3. Select a net and copper face. Shared branches end at the first junction. A dashed line indicates an open connection. The minimum gap setting screens proposals without changing the routing grid. **Try header shifts** compares vertical moves of ±6 and ±12 mm for all axis headers. Undo on the same tab or review the new coordinates before applying. Save to retain the design.
4. Extract the entire **Engineering ZIP** to a fresh folder. Open Carrier.kicad_pro for the passive connector schematic and unrouted board. Study.kicad_pro contains the separate trial layout. Keep the Omega libraries and project tables beside the files. Compare Strategies.csv, Branches.csv, Spacing.csv, Rails.csv and Study.json. Run KiCad ERC and DRC independently with your actual design rules.

The external controller, drive and sensor blocks are functional diagrams. The KiCad files model signal connectors only. Do not fabricate, wire or energize these studies.

## 4.6.0 · Signal harness routing

In **Electrical cabinet**, select **Harness**. Existing cabinet projects start with a right trunk and one horizontal duct per rail. The centre offset is measured from the selected side and the top of each rail band.

1. Set the duct width, offset and example lead limit. Inspect the findings for collisions. Counts include every lead using any portion of a duct. The 30-lead default is an example and provides no physical fill rating.
2. Trace an individual wire to separate overlapping paths. **Lengths** shows the orthogonal route between device top centres, plus a separate estimate including slack and tails. Field leads stop at the plate edge and have one internal tail. Supply wiring and external cable runs are excluded.
3. Check **Continuity** for open, crossed or duplicate endpoints. This checks logical assignments only. **Ends** lists contact categories and your terminal end preference. Confirm every material, terminal and dimension independently.
4. Choose **Cabinet ZIP** and open **Assembly.html** locally to print the review. Routes.svg and the Lengths, Ducts, Ends and Continuity CSV files support offline review. Use **Apply cabinet** and save the project to retain changes.

## 4.5.0 · Electrical cabinet designer

**Electrical cabinet** is available for supported microcontroller projects directly and through **Guided build**. This is a low-voltage planning tool for two to five base axes.

1. Review the board and carrier pin order. Set the backplate dimensions, rail count and planning gap. Drag devices between rails or set their left offsets. Edit the example footprints to match your drawings. **Auto arrange** keeps your device sizes and resets positions.
2. Choose a DC supply example or enter ratings for PS1. Select each driver and enter its DC input demand in amperes. The supply estimate adds the selected reserve to the combined drive loads. It excludes logic and auxiliary equipment. Review the driver and sensor worksheet for missing input limits and timing data.
3. Inspect **Signal plan** for each axis. A1.J2.1 denotes controller header J2, pad 1. Terminal sides A and B have independent lead numbers. Open connections reserve a number. The terminal schedule uses the carrier pad order and records the corresponding J1 pad. Physical placement never changes the IDs.
4. **Cabinet ZIP** contains the backplate, per-axis signal drawings, wire and terminal lists, printable labels, component quantities, placement coordinates and review findings. Open findings stay in the archive. Exports are drafts.
5. **Apply and test in twin** applies the cabinet and previews STEP, DIR and LIMIT connections. The saved twin stays unchanged until you choose **Apply twin**. Drive choices and supply ratings do not replace Board studio data. Save the project to retain applied settings. If the original machine changes, reload the cabinet and review it again.

No protection design, mains circuits, isolation, grounding, motor phases, thermal calculations or certified safety wiring is provided. Never wire from these conceptual drawings.

## 4.4.0 · Controller digital twin

Open **Digital twin** on a microcontroller project or from **Guided build**. Choose **Axis test** for a short virtual out-and-back stroke or **Program** to replay an applied Controller program, including its ladder gates. The lab is independent of the compiled firmware and physical machine.

1. Select a motor. Compare command and drive steps per unit, encoder counts per unit, maximum tracking error and simulated pulse loss. XYZ use millimetres and AB use degrees. Check the assumed values against your own equipment.
2. Select STEP, DIR or LIMIT on the diagram to disconnect or restore that virtual connection. Use the source selectors to model crossed cables. Changes stay in the lab.
3. Play the trace, scrub the timeline or advance a scan. Choose a fault to inject it at the current scan. Change the starting scan to move the event. Clear the event before trying another scenario. A modeled trip ends the run. The white trace is the request, green is motor travel and amber is encoder feedback.
4. **Run checks** tests the configured axes independently, guard, stop, limit contacts, open wires, jammed drives and frozen feedback. Program mode adds the applied cycle and required stock and mark contacts. A normally open limit may hide a wire break. Review every unmatched result.
5. **Trace ZIP** exports the chosen scenario, per-axis CSV and commissioning report. **Apply twin** stores lab settings. Save the project to keep them. Guided build recomputes checks and exports a baseline trace. Changing the machine or program can require reloading settings.

The 100 ms model assumes idealized inhibition and does not measure stop distances, pulse timing, electrical levels or physical safety. No controller connection is made.

## 4.3.0 · Multi-architecture firmware development

Choose the project board in **Electronics & firmware**. Apply a program in **Sequence firmware** and choose **Apply and build**. Reset the sequence timing and build profile when changing targets. Review the schematic, channel map and reservations again.

| Board | Separately installed compiler | Analysis budget | Timer model |
|---|---|---|---|
| STM32F103C8 | arm-none-eabi-gcc | 64 KiB code, 20 KiB RAM | TIM2 at 72 MHz |
| RP2040 and Pico W | arm-none-eabi-gcc | 2 MiB code, 264 KiB RAM | Alarm at 1 MHz |
| Original ESP32-WROOM-32 | xtensa-esp32-elf-gcc | 1 MiB code, 128 KiB RAM | TIMG0 at 80 MHz |

- Use the Windows compiler picker or extract **Build ZIP** and run the commands in Instructions.txt. The desktop compiler requires the full toolchain including binutils. The firmware timer model derives its interval from the applied scan time. Divisors must produce whole counter ticks. The UART model checks six bytes at 8N1 per reporting interval.
- Inspect the linked ELF and compare its program segment to the raw .text binary. **Apply build** stores the current result. Save the project to keep it. The ZIP includes analysis.ld, timer settings and simulated Telemetry.csv with first-stage faults. Packet bytes represent state, stage index, completed cycles, raw inputs, raw outputs and guard/stop bits. The final counters use zero-based stage indices.
- These are freestanding memory models. No boot code, vector tables, physical I/O, real UART traffic, SDK, RTOS or radio stack is included. The ESP32 windows are illustrative budgets and exclude operating system overhead. Never flash these analysis files. ESP32-C and S variants require their own targets.

## 4.2.0 · Embedded firmware build

**Firmware build** links a memory-only controller test program for Uno R3 or Nano Classic (ATmega328P) and Mega 2560 (ATmega2560). PIC and Teensy retain portable C export and virtual diagnostics.

1. In **Sequence firmware**, apply a sequence. Open **Firmware build** directly or from Guided build. Review the chip, bootloader and stack reserves. Set optimization and map logical signals to independent input and output memory banks. Selecting an occupied bit swaps assignments. Low inverts that channel. Guard and stop are independent sample fields.
2. On Windows, install a trusted AVR-GCC toolchain with avr-libc and binutils separately. Choose **Compile with AVR-GCC** and select its local avr-gcc.exe. The desktop app uses a temporary directory and does not invoke a shell. In the offline browser, use **Build ZIP**, extract the archive and follow Instructions.txt. Load build.elf to inspect the result.
3. Check flash and static RAM usage against the assumed reserves. Compare an Intel HEX made from the same build against all ELF load bytes. The CRC and build ID assist comparison only. Never use them to establish authenticity.
4. Choose **Apply build** and save the project to retain the ELF. The guided ZIP includes the applied build. A changed sequence, board, configuration, wiring profile or firmware revision can require rebuilding. Use **Reset build profile** after a board change.

The linked program exchanges samples through RAM only. No GPIO, clock initialization, guard circuitry, autonomous watchdog or physical motion. Do not program a device with the test build. No stack high-water measurement or hardware validation is performed.

## 4.1.0 · Sequence firmware

1. Choose **Sequence firmware** in a supported controller project or Guided build. Use **Copy station timings** to turn an applied Machine builder sequence into pairs of work and transfer stages. This copies durations and sensor and output tags only. Review the new sequence separately from the original station logic.
2. Set the illustrative timer input clock, divisor, scan interval, consecutive stable samples, overdue threshold and cycle count. Each of up to 16 stages waits for its input, then requests one virtual output for the hold duration. Timeout includes input filtering. Each transition has an off scan. A high input may qualify again without a new edge.
3. Choose a fault and injection stage. Step scans or scrub the waveform. Loss of input during a hold, an open guard, a stop request or a late scan latches a fault. Restart the simulation to clear it. The nominal check and six cases per stage run automatically.
4. Choose **Apply sequence** and save the project. **C project ZIP** exports the current draft, portable C99 state machine, desktop verifier, test vectors, controller profile, stage CSV and results. Restore the draft with **Import sequence** and Sequence.json. The guided build ZIP includes the applied version.

The C logic has no pin drivers, interrupt setup or autonomous watchdog. Timing uses sample counts. A stopped scheduler cannot detect its own failure. Only run the verifier on a computer. No machine-ready firmware or electrical approval is provided.

## 4.0.0 · Unified no-code machine builder

1. Choose **Guided machine build** in the library. Select a router, laser, plotter or finishing machine. Enter verified equipment data and review wiring where available. For an existing project choose **Guided build**.
2. Open a step and apply edits in its tool before navigating. Changes in tool drafts are excluded until applied. **Build overview** recalculates the list from current records. **Resume** opens the last selected step. **All tools** returns to the full editor.
3. For motion projects, review the layout, controller board, expansion, chip, diagnostic simulation, axes, controller program, calibration and commissioning. Axis worksheets depend on the controller. The setup guide covers linear XYZ readings. Use independent verification for other axes. OEM projects use external programming and commissioning review, with virtual PLC, station and service planning.
4. Add handoff notes and save. **Download build ZIP** collects the editable project, status, notes and available reports. Check Start here.txt for missing evidence and export errors. The archive can contain service history, names and measurements. Share only with authorized reviewers.

Progress counts recorded or simulated steps. It does not certify hardware, production readiness or safety. The builder never sends commands to a machine.

## 3.9.0 · Board studio

Choose **Board studio** on a supported controller project. Each controller profile has its own temporary draft based on the applied project. **Apply design** and save to retain a draft. Changing the project controller replaces the pin map and clears the GRBL worksheet and virtual homing exercise. Review earlier setup evidence again.

- **Modules** lets you drag functional blocks and select each axis driver, limit sensor and input interface. Signal lines represent groups. Crossings have no electrical junction. The drawing is a system diagram.
- **Pins** reserves lines used by other functions and keeps locked assignments during allocation. The allocator checks the standard AVR GRBL map and ESP32 input-only restrictions. Five-axis ESP32 studies need at least one appropriately conditioned external input. Check the actual device, boot states and pin multiplexing separately.
- **Power** compares nominal rail voltage, entered loads with margin, shared enable current, sensor return voltage and high-level thresholds. Missing or inconsistent ratings generate review notes. These checks cannot establish electrical safety.
- **PCB** places the controller harness and axis connectors. Adjust pitch, orientation and coordinates or try automatic columns and rows. The first pad is the placement origin. Resolve edge, mounting and overlap conflicts before exporting.

**Engineering ZIP** includes an editable KiCad connector schematic and unrouted board, SVG views, a grouped system BOM, connector BOM, pinout, placement CSV and review notes. The MCU module, drivers, sensors, isolation and power distribution are external to this signal carrier. No fabrication package or verified production circuit is provided.

## 3.8.0 · Controller program

Open **Controller program** in a supported controller project. The editor starts with a four-stage example. Apply the program and save to retain it. Use **Load example** after changing axis count.

1. Build up to four stages with distinct virtual outputs. Choose a timed motor or actuator, or set absolute coordinated destinations. The simulator starts at zero and releases all outputs for one scan between stages. Axis trajectories share a ramp and finish together. Durations round up to 100 ms scans. XYZ use millimetres and AB use degrees. The controller worksheet and equipment limits constrain entered values when present.
2. Click ladder contacts to cycle through Ignore, ON and OFF. Set the simulated I4 stock and I5 mark signals for each stage. AND requires all enabled contacts. OR accepts either enabled contact. Ignoring both removes the sensor condition. M0–M3 require a single stage request, I6 guard closed and I7 stop clear. A0 and A1 latch faults. Rewinding replays the stored simulation.
3. Select a fault and stage, then play or scrub the trace. The fault starts at the midpoint scan. A failed condition immediately freezes the virtual axes and drops the outputs. Sensor loss can leave a permissive true under OR or an inverted contact. The automatic test suite runs a separate normal cycle, four sensor combinations and three interlock interruptions per stage.
4. Compare base pin capacity across nine profiles and review the generated diagram. Only the project board uses its saved assignments. PLC tags have no physical connection. **Test ZIP** contains SVG diagrams, the generated networks, results, compatibility notes and a CSV trace for the selected scenario.
5. **Copy gates to PLC** applies the sequence and replaces the PLC editor’s networks and HMI tiles after confirmation if populated. The copy is independent. Supply one stage request manually in PLC & HMI. Automatic sequencing, timing and synchronized axis simulation remain in Controller program.

This offline exercise does not write firmware, actuate hardware or certify a safety circuit.

## 3.7.0 · Maintenance and machine health

Open **Maintenance** in any project. Use one project per physical machine. Save the project to retain up to 500 journal events. Project copies have independent histories and inventory.

1. **Schedule** recurring work from the last service or baseline date using manufacturer intervals. Update cumulative meter hours manually. Enter meter and schedule records in date order. The first calendar or hour limit reached triggers a reminder. Due soon means within seven days or the last 10% of the hour interval. Record completed service to restart both intervals.
2. **Spare parts** tracks stock by part number or unique name. Receipts add units and replacements consume units. The reorder reminder appears at or below the entered minimum. Enter the component location and findings with each replacement.
3. **Fault guide** provides questions and next checks based on the symptom. Preserve fault evidence and record independent verification before closing an issue. Closing a record never authorizes equipment operation.
4. **Calibration** captures distance measurements from an applied, current commissioning record with a machine ID, inspector and date. Capture once per axis and date before replacing the inspection. Compare peak absolute error, signed mean error and spread for the same machine, axis and target distance. Verify instrument and setup consistency separately.
5. **Journal** lists transactions and previous service records. Undo removes the last journal entry and recalculates balances. Use **Service ZIP** for printable HTML, CSV and JSON. Keep the .ocnc project for recovery.

The Maintenance badge refreshes in the editor and counts upcoming or due tasks, low stock and open faults. Historical service log dates remain reference information. No automatic controller connection or background notifications.

## 3.6.0 · CNC commissioning and calibration

Open **Commissioning** on a supported controller project. Start with an equipment record and the applicable axis worksheet. Matching Setup guide measurements prefill the new inspection. The worksheet uses linear XYZ only. Auxiliary axes require separate review.

1. Compare planned and reported direction inversion, travel and steps/mm. Record the observed direction of movement. Enter the measured logic levels at rest, on actuation and after release. For the supported GRBL XYZ worksheet paste one settings report on **Acceptance**. The comparison covers mapped parameters only.
2. Enter 3–20 readings per series in millimetres, separated by spaces. Use the machine specification for tolerances. Distance readings must be from the same direction. The chart shows signed errors against the tolerance band. The scale estimate equals current steps/mm multiplied by requested distance divided by mean measured distance. A spread greater than the distance tolerance suppresses the estimate.
3. Use signed home offsets from one reference and nonnegative reversal gaps. Check the maximum absolute offset and peak gap. A stable excessive gap shows mean lost motion for mechanical review. Resolve play before considering compensation. No corrections are applied.
4. On **Gantry**, use a rectangular reference. Compare each diagonal with the nominal length and check their difference against the diagonal tolerance. Compare both sides from a common datum. This screening check cannot isolate the cause of geometric error.
5. Record the machine ID, inspector, date, instrument and checklist. **Apply record** and save. **Report ZIP** contains printable HTML, CSV and JSON. The project holds one inspection. Export before replacing it. Changes to the underlying setup can mark an inspection outdated. Preserve the old report and collect fresh evidence.

This is an offline review of supplied evidence. A complete worksheet does not authorize operation or replace independent safety and accuracy testing.

## 3.5.0 · Firmware studio

Select **Firmware studio** on a supported controller project. Reorder up to 64 diagnostic blocks. Step through the starter example to see a limit inhibit a pulse. Clear the input and reset the latch to resume. Only Wait advances logical time. This is a discrete event model without electrical or mechanical timing.

Select one or more of nine controller profiles. The machine board inherits its base pin map. Additional targets receive example assignments. Resolve pin conflicts before export. **Simulation ZIP** contains one host C++11 console program, pin manifest and expected trace per profile. These projects simulate logic on a computer without GPIO or machine motion.

Capture up to 12 named versions of the script and selected targets. **Apply script** and save the machine project. Import Script.json from a simulation ZIP to replace blocks and version history for a matching axis count. Versions use the current machine settings. Back up the full project separately to retain prior wiring decisions.

**Firmware backup** accepts supplied Intel HEX for Uno R3, Nano Classic and Mega 2560 or RP2040-family UF2 for Pico W and RP2040. Check the exact bootloader reservation independently. The ZIP preserves the original bytes and inspection report, even for an overlapping image. Select a separate read-back file to compare addressed payload bytes. Images stay outside the saved project. There is no automatic device read, restore or flashing.

## 3.4.0 · Controller wizard

Choose a controller board in **Electronics & firmware**, then open **Controller wizard**. The nine supported profiles share the existing J1 harness, drive and switch settings. Choose a pin to swap connections on editable profiles. For the standard AVR GRBL map use Restore profile pins. Change drive and contact in Axis setup when a motion worksheet is applied.

Each axis has its own virtual switch distance, direction, seek speed, latch speed, clearance and search budget. Try an active input at startup, absent contact, failed release, missed latch or a stop during seek. Positions are relative to the starting point. The simulation assumes instantaneous transitions and constant speed and does not write homing registers. **Apply setup** and save before leaving. Changing drive type or contact resets component prices. Recheck the electrical ratings, chip and motherboard reviews.

**Review ZIP** includes the harness, serial simulation sketch, setup notes and virtual traces. On Uno R3 and Nano Classic only, **Compile indicator ZIP** also builds ATmega328P assembly and Intel HEX for an isolated blank test fixture. The reset entry is at zero. Use external bias on every input. The only output is PB5 for a current-limited LED indicating any active input. There is no debounce or safety logic. Keep all machine loads disconnected. A read-back comparison checks exact supplied addresses and bytes, including extra data. It cannot identify the physical part. No programmer transport, fuse editing or motion firmware is included.

## 3.3.0 · Machine builder

Open **Machine builder** in any project. Start with the template operations, then add, remove or reorder stations. Each of two to four stations has a sensor, an actuator, a transfer motor and a selection input. Drag the components on the 2D diagram or enter their coordinates. The numbered tabs set processing order independently of placement. Resolve overlaps and duplicate tags before applying.

1. Set work and transfer durations from 100 to 5000 ms. Step through a cycle. Each station adds a 100 ms release scan.
2. Select missing stock at a station and play. Its alarm latches and all virtual outputs drop. Export **Trace JSON** to record the scenario. Rewind resets the simulation.
3. Choose **Apply builder**, then save. The Machine studio ZIP includes a normal run for an applied builder. Its timeline is separate from Cycle lab and the 3D assembly.
4. **Copy to PLC & HMI** applies the builder and copies station networks and tiles. Save a copy first to keep prior PLC edits. In the PLC panel supply the sensor and select inputs together. A timer changes the actuator to the transfer motor after the work interval. Clear both inputs to end transfer. The builder supplies this schedule automatically only in its own simulation. Subsequent PLC and builder edits are independent.
5. Use the board review to find outstanding motherboard and chip setup checks. These virtual tags have no physical pin mapping. Setup records do not verify wiring, flash a chip or authorize motion.

## 3.2.0 · Machine-specific assemblies

Open **3D assembly** to see the training mechanism assigned to the selected template. Seven profiles cover 39 templates. The other 162 use the shared gantry rig. The motion follows applied Cycle lab blocks or the machine example. Timings and dimensions are illustrative.

| Profile | Catalog templates | Illustrated motion |
| --- | --- | --- |
| CNC router | CNC-002 through 007 and CNC-010 | Spindle and carriage pass |
| Laser gantry | LAS-001 through 015 | Nozzle traverse and spot |
| Paper guillotine | PAP-001 and 002 | Hold-down, cut and stack separation |
| Offset press | PRT-001 through 005 | One, two or four print units and incremental colour application |
| Paper folder | BND-001 through 006 | Sheet rotation around a crease |
| Folder-gluer | PKG-007 | Folding flap and adhesive pass |
| Book binder | BND-013 through 015 | Clamp, spine adhesive and cover |

Set **Station X offset** to move the processing unit along the bed and **Stock Y offset** to change the feed lane. Check alignment in **Top view**, apply dimensions and save. Offsets default to zero in earlier projects. Select a processing event and scrub through its duration. Download **Motion report** for the selected profile, dimensions, phases and modeled contacts.

Finishing profiles check incoming flat stock against the feed opening and side rails only. The router, laser and shared rig retain five bounding-box checks. Actual cutting, heat, nip pressure, adhesive behavior, folded clearances, machine-specific axes and protective systems are outside the model. No commissioning or physical clearance approval is provided.

## New in 3.1.0 · Interactive 3D assembly

1. Open **3D assembly** for the current Cycle lab timing, or use **View 3D motion** in Machine studio to replay its temporary input overrides and stop condition. Playback starts at the beginning. Drag to orbit, scroll to zoom, or choose a fixed view.
2. Set stock width and thickness, head travel, tool height, fixture offset and clamp stroke in mm. The training rig has a 900 × 380 mm belt and 380 mm stock length. These illustrative dimensions are independent of job geometry. Load, register and eject move the stock. Processing events use a clamp, descent, gantry pass, lift and release.
3. Play, pause, change speed or scrub time. The first modeled contact ends replay. Try 25 mm stock at the default 18 mm tool height, then reset dimensions. Use **Motion report** to inspect the event, position and time. Apply dimensions and save to retain them. Machine studio includes Motion-review.json in Project ZIP.

The same training rig serves all machine templates. The display is a kinematic illustration, independent of actual CAM paths and controller commands. Five swept bounding-box checks cover stock against rails, fixture, tool and clamp, plus tool against fixture. Touching counts as contact. No collision-free, safety or manufacturing guarantee is implied.

## New in 3.0.0 · Machine studio

1. Open **Machine studio** on any catalog machine. The diagram follows your applied Cycle lab blocks or the default two-pass example. Add or remove devices by editing the cycle in Cycle lab. Drag modules or enter screen coordinates, resolve overlaps, then apply the layout and save. Positions have no mechanical units.
2. Select a virtual wire or module to inspect its endpoints and related blocks. Play, pause, step or scrub the cycle. Overrides for an input apply to every occurrence of that sensor and restart the trace. **Rewind** clears injected stops. Return inputs to **Block setting** to clear overrides. Playback gives zero-time events a short visible dwell. Reported milliseconds use simulated durations.
3. The separate **Controller harness** shows the project pin map where supported. Click a line or select a net to highlight J1 and every corresponding axis terminal. Check the actual board independently. Virtual signals have no physical connection.
4. **Project ZIP** captures current diagram positions and the selected scenario. Extract the ZIP locally and open Project.ocnc to resume editing. Cycle.json and Trace.csv preserve temporary panel results. Check README.txt inside the ZIP for unavailable exports. A full project includes notes and records. Review them before sharing.

This is an offline functional diagram and training replay. The PLC program remains independent. Stops act at event entry. No physical operation, safety verification or fabrication approval occurs.

## New in 2.9.0 · Cycle lab

1. Open **Cycle lab** on a catalog machine. Start with its two-pass example or **Copy sequence**. Copying takes a snapshot of the operations, repeat count, delay and sensor settings. New action durations and input names are illustrative. The original CAM sequence and PLC logic stay unchanged.
2. Select a block to edit its input, duration, response time or repeat count. Insert after the selected block, move, duplicate or remove it. Match Repeat and If sensor with the corresponding end blocks. Limits are 60 blocks and 1,000 executed events.
3. Compare the required and simulated levels. An action with a missing permit stops before its virtual output turns on. A wait times out when its level differs or its response exceeds the deadline. A failed condition skips the enclosed branch. All readings are per block and repeat on subsequent passes.
4. Select a trace event or use the slider. Inject a guard, jam, stop or opposite level by **event number** to target one pass. **Test all interlocks** runs four separate faults at each completed action and wait on the baseline path. It excludes skipped branches and any blocks past a stop.
5. Export **Cycle JSON** for the current run and any fault sweep, or **Trace CSV** for the current trace. **Apply cycle** and **Save project** retain the blocks. Fault injections and sweep results are temporary. Project review checks the saved baseline.

The lab is an offline discrete-event study. Inputs are sampled at block entry, without mid-action interrupts, real sensors, safety-rated interlocks or equipment control. Timings are training assumptions.

## New in 2.8.0 · Firmware builder and parameter backups

1. Complete **Axis setup** for an Uno GRBL or LinuxCNC XYZ router. Open **Firmware builder** to edit feed, acceleration, motor sign and home direction. Check pulse rates, then export a GRBL register comparison or LinuxCNC joint CSV. The GRBL comparison uses the saved Chip setup report where available. CSV files are review worksheets only.
2. Map controller pins. Occupied pins swap and AVR GRBL assignments stay locked. Select matching expansion ports after adding modules in **Motherboard**. Inspect the terminal destinations and export **I/O map CSV**. Other controller profiles support signal planning only.
3. Enter recorded idle and triggered logic levels and export **Diagnostic JSON**. Inverted readings and missing transitions indicate possible issues. Readings are temporary. Apply configuration before leaving, then save the project. Existing calibration, simulation and chip records may need review.
4. Use **Back up parameters** to export an Omega machine definition for a supported generic machine. **Compare backup** lists differences against the draft. Identity conflicts, missing revisions or missing configuration sections block a restored copy. Keep a full .ocnc project for your artwork, PLC, notes and measurements. A machine definition covers modeled parameters only.
5. Use **Download restored copy** to get a new setup project with sample geometry. Verify its settings independently before reusing any values. No firmware build, hardware read, parameter write or physical test occurs.

## New in 2.7.0 · Fresh-chip wizard

1. Enter the physical revision and firmware build in **Equipment record**. Choose a board in **Electronics & firmware**. Open **Chip setup → Start plan**. Choose the target condition, interface, supply, reset and clock parts. Enter nominal logic levels and the clock reference before multiplication. The choices describe a design. Confirm the actual programmer model, connector, electrical ratings, oscillator, reset and recovery requirements in manufacturer documentation.
2. Record observed identity and signal ratings. For Uno GRBL 1.1 XYZ, complete **Axis setup** and **Driver & sensor setup**. Paste a single saved settings report into the wizard. Expand the comparison to inspect planned, missing and different settings. Extra registers are outside the comparison. The report never changes the controller.
3. On Uno, Nano Classic and Mega use Intel HEX. On Pico and Pico W use supported RP2040 UF2 files. Select the local build first, then an independent readback in the same format. Check warnings, address differences and extra data. The comparison covers only supplied addresses. Obtain other device reports with the vendor tools.
4. Download **Programming review JSON** and **Setup report** before leaving. Review the commissioning record, then **Apply setup** and save the project. In **Setup guide** complete virtual tests and review calibration separately. Changed plans invalidate prior records. File evidence is session-only. Plan fields and pasted settings stay in the project and are excluded from Machine JSON.

No device discovery, fuse writes, firmware installation, powered commissioning or machine motion. A matching file cannot prove device identity, provenance, safe behavior or correct programming.

## New in 2.6.0 · Signal routing studies

1. In **Carrier layout**, choose a generic 2.54 mm pin strip or 3.50 / 3.96 mm wire landing for each connector. Check pad order and orientation. Review the drill sizes in **Connector BOM** against actual parts.
2. Enter the allowable ENABLE pin current on J1 and the worst-case simultaneous ENABLE input load for each drive in mA. Use ratings for the same operating conditions and drive polarity. The sum checks one pin only. It cannot validate logic thresholds, source versus sink behavior, or controller bank limits.
3. Select **Study routes**. Inspect both layers separately. Orange tracks are on the front and blue on the back. Pink dashed lines are unresolved. Change the layout or pin order and recalculate. The study includes driver and sensor findings and external supply budgets.
4. Download **KiCad track draft**, **Layer SVG**, **Connector BOM** and **Review JSON**. The track draft always includes both layers. The placement PCB remains unrouted. Apply and save the carrier settings before leaving. Machine JSON v7 retains non-default patterns and current entries. Routes are recalculated on demand.

Manufacturing remains blocked even if every connection is drawn. These generic signal studies omit physical connector bodies, protection and power circuitry. Do not fabricate, wire or energize them.

## New in 2.5.0 · Custom signal carrier

1. Choose a microcontroller and 2–5 axes. Open **Carrier layout**. Set the board size and drag headers on the half-millimetre grid or enter exact positions relative to the top left. The square pad marks pin 1. Choose Down or Right for the remaining pins.
2. Select an axis connector and change one signal to swap two positions. J1 follows the controller mapping. Resolve edge, mounting and overlap conflicts before exporting. The harness CSV includes both KiCad page coordinates and board-relative endpoints in mm.
3. Enter external logic and motor supply loads and ratings. Motor voltage comes from **Driver & sensor setup**. The budget adds your reserve to each simultaneous load. Missing or insufficient ratings are advisory and remain visible in the setup report.
4. Export a KiCad schematic, unrouted PCB, placement SVG and harness CSV. Select **Apply carrier** before leaving the tab, then **Save project**. Machine JSON v6 preserves the layout. Recheck the setup guide after edits.

This connector study has no powered electronics, protection, isolation, routing or verified mechanical fit. Do not fabricate, wire or power it.

## New in 2.4.0 · Driver and sensor setup

1. Choose a microcontroller and configure the base axes. In **Driver & sensor setup**, enter the motor supply and firmware STEP high time. Select a driver per axis. The A4988 and DRV8825 options describe nominal IC limits. Verify the actual carrier, current regulation, heat dissipation and voltage transients independently.
2. For external drives enter the operating voltage range and the stricter minimum STEP high or low duration. An XYZ worksheet provides microstep and pulse rate data where supported. Low time is estimated from the nominal period. The screen cannot verify real pulse timing.
3. Select each sensor, interface, actuated level and peak voltage at the controller pin. Review active levels against the assumed pull-up contact model. A GRBL worksheet supplies the numbered settings. Mixed or inconsistent levels leave the common limit inversion unresolved. LinuxCNC exports include joint parameters.
4. Export **Review JSON** or **Commissioning report**. These are planning records only. **Apply components** and **Save project** retain the study. Applying component changes invalidates earlier configuration-dependent reviews, calibration and virtual results. Machine JSON v5 carries the component selection without private review notes.

Nominal reference data comes from the [Allegro A4988 datasheet](https://www.allegromicro.com/-/media/files/datasheets/a4988-datasheet.pdf) and [TI DRV8825 datasheet](https://www.ti.com/lit/ds/symlink/drv8825.pdf). Confirm manufacturer specifications for your exact revision. No hardware or firmware is changed by the component editor.

## New in 2.3.0 · Shift planning and line costs

Open **Production line** in a finishing project. Existing lines start with continuous working time, unlimited queues and zero losses and costs.

- Under **Station limits**, enter output storage in units. Zero means unlimited. A completed batch stays at the machine until it fits downstream. The planner flags transfers that cannot finish. The last station has no output buffer.
- Enter a whole reject percentage from 0 to 90. Each cycle adds that percentage to a running total. At 100%, the entire cycle output is discarded and the balance carries forward. Each station runs until it has supplied enough good units. Rejections and surplus pieces are separate.
- Set one breakdown start and repair duration per station in staffed minutes from line start. Set shared shift minutes and off time between shifts. All stations pause together during off time, including setup and repairs.
- Enter price per source sheet, cost per staffed line hour and fixed job cost in one currency. The calculation charges staffed time once for the full line including waits and repairs. It excludes off hours. No exchange rates or automatic prices are assumed.
- Play the timeline to inspect waiting, blocked, repair and off-shift states. **Schedule CSV** and the printable report include costs and delays. **Apply line** and save the project to retain the scenario.

Example using the five-station book line below with buffers of eight after cutting and six after folding, 5% folder rejects, a four-minute folder repair at minute eight and a ten-minute break every 20 staffed minutes. The model uses 79 sheets for 100 books in 36.9 staffed minutes and 46.9 elapsed minutes. With illustrative INR 5 per sheet, INR 600 per hour and INR 250 fixed, the total is INR 1,014.

## New in 2.2.0 · Production line designer

1. Open a finishing project created through **New CNC machine**, then choose **Production line**. The current setup provides the initial station. Import another finishing setup with **Add setup JSON**, or choose a station type and replace the illustrative 600 cycles/hour with your planning rate. The line stores a snapshot. Later edits to a machine do not update it.
2. Arrange up to 12 stations using the arrow controls. Set the finished quantity and setup times in minutes. A single cutter can produce multiple pieces per sheet. A final binder can consume multiple incoming units per book. All other stations pass one unit per cycle.
3. Use **Play** or drag the timeline. Each station waits for its own setup and enough input, then processes a single cycle. The table shows queued inputs, completed cycles and output. Amber highlights the lowest capacity measured in finished units per hour. First output, total elapsed time and spare pieces reflect whole cycles.
4. Download **Schedule CSV**. Choose **Apply line**, then **Save project** to retain the line. The setup guide report includes the applied schedule. Send the .ocnc file for editing. Single-machine setup JSON excludes the line.

For example, a 1,200 sheets/hour feeder and conveyor supply a 600 sheets/hour cutter producing four pieces per sheet. A 600 pieces/hour folder supplies a 600 books/hour binder requiring three folded pieces per book. With two minutes of binder setup and zero elsewhere, 100 books require 75 sheets and 30.3 ideal minutes. The folder limits sustained output to 200 books/hour.

The simulation assumes parallel setup, unlimited queues and instantaneous handoff. Check material compatibility, buffer limits, production losses and safety separately. No machine commands are generated.

## New in 2.1.0 · Printing and packaging finishing

Choose **New CNC machine** in the library and select a finishing machine under **Machine type**. Enter measured job dimensions and a planning rate. **Create finishing project** opens the setup guide with an editable job and virtual PLC example.

| Profile | Planning result |
| --- | --- |
| Paper cutter · PAP-001 | Pieces per sheet, source sheet count and cut boundaries |
| Paper folder · BND-001 | Panel widths and fold positions |
| Perfect binder · BND-013 | Book spine and cover width estimates |
| Creasing machine · PAP-019 | Panel widths between increasing crease positions measured from the left |
| Sheet conveyor · PAP-026 | Width check, side clearance, pitch and theoretical throughput |
| Automatic feeder · PAP-013 | Sheet pitch, interval and theoretical throughput |

For transport, enter sheet length along the travel direction. Pitch equals length plus gap. The hourly estimate divides distance travelled in one hour by pitch. Rates exclude setup, interruptions, waste, multiple passes and downstream constraints.

**Setup guide** compares the current PLC networks against eleven expected ready lamp and alarm states. Use **PLC & HMI** to inspect or edit the networks. Changes affect the comparison. The test covers only the simulated Q0 lamp and A0 alarm. It cannot validate physical wiring, guarding or a production controller.

Download **Printable setup report** for the results. **Setup JSON** saves the form fields. Import it through **New CNC machine → Import machine file** to start a fresh project with default training logic. Save **.ocnc** to retain custom networks, planner options and notes.

## New in 2.0.0 · New CNC Machine Wizard

1. Choose **New CNC machine** from the library. Start a generic XYZ router, XY laser or XY vinyl plotter, or import an Omega machine definition. Enter measured travel, feed ceiling and equipment details, review wiring and create the project.
2. **Setup guide** opens with eight sections. Check the equipment, harness, axis worksheet, layout, expansion and chip records. Open a section for all findings, apply edits, then return to **Setup guide**. Save the project to resume later. Controller parameter worksheets cover Uno GRBL and LinuxCNC XYZ. Other combinations require external review.
3. In **Axis calibration**, enter 3–20 existing readings per linear axis in millimetres. The guide uses worksheet steps/mm when available. Unstable readings suppress suggestions. Recording new values replaces that axis record. Suggestions never update motor settings automatically.
4. Run **Virtual commissioning** to exercise a fixed training PLC with synthetic faults. Review undetected cases. Configuration changes can invalidate calibration and virtual results.
5. Download **Printable setup report** for project checks, wiring, expansion, equipment, calibration, firmware notes, service history and current simulation results. Print the HTML from a browser. Keep it private. The report excludes firmware file contents and temporary file inspections. Save **.ocnc** separately for editing. Machine JSON excludes personal notes, measurements and run records.

## New in 1.9.0 · Axis setup

- Open **Axis setup** on a controller project. Choose a motor pin pair or limit input to swap it with another axis. Standard AVR GRBL assignments stay fixed. Additional gantry motors remain in **Motherboard**.
- Use a generic XYZ router with Uno GRBL 1.1 XYZ or LinuxCNC XYZ for the motion worksheet. Enter mechanics, travel, rates and directions. Review the calculated steps/mm and pulse rate. **Apply axes** changes project limits and may reduce rapid speed. Save the project to retain the worksheet.
- **Axis review JSON** exports a planning record. GRBL uses numbered parameter values in mm/min for feed. LinuxCNC uses linear XYZ joints with velocity in mm/s and separate direction flags. Other controller profiles export the signal map only. The document cannot be installed or sent to a controller.
- **Virtual fault test** compares expected limit response with simulated contacts. Try crossed inputs and watch an X actuation register on Y. The separate motor scenario illustrates missing pulses or reversed travel. These temporary scenarios cannot diagnose real wiring.

## New in 1.8.0 · Chip setup

1. Open a machine project and select a controller. Enter the board revision and firmware version in **Equipment record**. Under **Chip setup**, select the target specified by the firmware provider. Enter the observed AVR signature or the exact listed device or module marking.
2. Compare guaranteed high levels at the drive interface and the maximum return voltage at the controller input. Use data for the actual supply and load. Check the low level, current, isolation and timing separately.
3. Optionally inspect an AVR HEX or Pico UF2 file. **Setup report** includes a SHA-256 file fingerprint, inspection findings, the base signal map and any saved GRBL worksheet. Download the report before leaving. File bytes and fingerprints stay out of projects.
4. Record each manual review in sequence, add notes, choose **Apply setup** and save the project. A change in controller, wiring, declared build or signal ratings resets review progress. Machine JSON excludes the private setup record.

This workflow works offline with nine controller profiles. It does not detect blank flash, validate the actual clock or fuses, authenticate files, install firmware or authorize operation. Use manufacturer documentation and qualified personnel for all physical work.

## New in 1.7.0 · Motherboard planning and axis simulation

1. Open a controller project and apply **Machine layout**. In **Motherboard**, add virtual modules. For an independent Y pair, both end sensors, a spindle and two cylinders on XYZ, try Dual motion, 8 digital inputs and 4 in + 4 out.
2. Choose **Auto-assign channels** to replace the proposed map. Click a diagram row to change a terminal. Missing channels can stay in a draft project. Conflicting or stale assignments must be fixed before applying. Machine JSON v3 requires complete assignments and omits review notes.
3. Record commissioning findings, export **Review report** and **Diagram SVG**, then **Apply plan** and **Save project**. Layout, controller or channel changes can make the review stale. Keep projects and reports private.
4. Open **Axis simulation** for a single synchronized move across 2–5 axes. Scrub time or export 101 samples to CSV. Inputs are temporary. XYZ use millimetres and A/B use degrees.

A virtual channel has no physical connector, driver or bus implementation. Base controller wiring and PCB exports remain separate. Standard AVR GRBL cannot independently command the extra Y motor. Review firmware, wiring and machine safety with a qualified integrator.

## New in 1.6.0 · Machine layouts and service records

1. Open a project and select **Machine layout**. Choose the X and Y drive arrangements, axis sensing, tool head, cylinder count and additional sensors. Each motor has its own drive. Shared commands count once per logical axis. Independent gantries need another step/direction channel and separate homing logic. Additional motors do not acquire pins automatically.
2. Review the channel table. The STEP, DIR and limit labels come from the current controller design. A second independent motor remains unassigned. The simplified sensor model counts one home sensor or two end sensors per command channel. Only one base limit input per axis is shown. Auxiliary devices add requirements without connecting real outputs.
3. Use **Layout SVG** for a planning diagram and **BOM CSV** for component counts, pricing, channel assignments and unresolved requirements. A zero price means unpriced. Confirm quotes after changing device types, ratings or currency. The subtotal excludes power, safety systems, electrical protection, labour and installation. Do not add it to the controller estimate without checking for duplicated parts.
4. Select **Apply layout** before leaving the tab, then save the project. **Load virtual cycle** also applies the layout and replaces any existing project PLC logic after confirmation. The three stage durations use 100 ms increments and total at most 60 seconds. In PLC & HMI turn Test request on to simulate preparation, processing, return and completion lamps. Release the request to reset. Axis, guard and stop faults latch alarms. The simulation has no actuator feedback or hardware outputs.
5. **Service records** is available from Machine layout and Equipment record. Log up to 100 dated commissioning reviews, inspections, maintenance tasks, repairs and calibrations per project. Export Service CSV and save the project. Records are editable notes, not evidence of certification. Their optional due dates do not schedule reminders.
6. Project files and backups retain layouts and service records. **Machine JSON** with a layout uses machine format 2, which includes component prices and currency. Technician names and service entries are excluded. Importing creates the original training PLC. Load the timed cycle separately if needed. Version 1 machine files still open. Older releases may drop new project data when resaving.

## New in 1.5.0 · Machine builder

1. Choose **New CNC machine** on the library sidebar. Pick a generic XYZ router, XY laser or XY vinyl plotter. Record the controller, revision, drive, contact type, measured travel and the lowest verified axis feed ceiling. The simulation format is a separate planning choice. Selecting a microcontroller does not establish firmware support.
2. Choose **Review wiring**. Select a signal by clicking its coloured line or choosing it from the list. Assigning an occupied pin swaps the signals. Check the voltage, pin functions, connector order and isolation independently. Uno R3 and Nano Classic GRBL studies require the standard variable-spindle signal assignments. The controller designer remains available for custom studies.
3. Review the **Virtual fault tests** before creating the project. The software assumes pull-ups. A break reads high and a short to ground reads low. On a normally closed input, a short can look like the resting contact. On a normally open input, a broken wire can look like the resting contact. Undetected means that the simplified input model reports no alarm. No physical fault is introduced.
4. Choose **Create setup project** and save it. Edit the placeholder stock, geometry, tool and machining values before reviewing CAM. Open **PLC & HMI** to edit the training logic. I0–I2 represent active axis limits where applicable, I5 represents an open guard, I6 a stop request, and I7 a test request. Three 100 ms scans with a request and no fault turn on the virtual Q0 lamp. Clear the fault and request before acknowledging. The wiring dialog always tests a fresh copy of this training example, independent of edits to the project PLC.
5. Use **Wiring and tests → Machine JSON** for a reusable equipment definition. **New CNC machine → Import machine file** opens a new project with the saved board, firmware label, drive, travel, connectors and applicable GRBL worksheet. It excludes original artwork, programs, costs, custom networks and firmware binaries. Use a project file to retain those job settings.
6. Use **Equipment record → GRBL fault review** to interpret saved GRBL 1.1 alarm and error lines. Unknown codes retain their line numbers for manual lookup. The reviewer does not access serial ports or send commands.

All wiring and fault results are training aids. They cannot certify safety, validate stop circuits or establish a commissioned machine.

## New in 1.4.0 · Visual CNC programming

1. Start with **Set up CNC** and enter the machine limits and stock. Choose GRBL 1.1 XYZ or LinuxCNC XYZ for a supported router, or GRBL 1.1 XY for a laser. Open **CAM → Visual program**.
2. Add up to 60 blocks. A rectangle starts at its lower-left corner. A circle uses centre and radius, with 64 straight segments. A line has two endpoints. Router drilling uses the current tool at a single point. Enter coordinates in millimetres or click the preview to place the selected block. Use Earlier, Later, Duplicate and Remove to edit the order.
3. The orange marker follows the move slider. Green paths are programmed feeds and dashed lines connect operations. Check the Z value and code for each pass. Router depths are positive distances below the top surface. Blocks inherit the project's maximum depth, stepdown, clearance, tool and exclusion zone. Rejected moves block export.
4. **Download simulation** saves a tool-off text program. Keep it away from physical equipment. **Keep in project** commits the blocks to the editor. Save the project to retain them in the .ocnc file. Closing the dialog discards unkept edits. Reopen Visual program to view them. This independent single-sheet simulation does not replace CAD or the CAM layout and does not enter costing. Older releases may discard the new fields when saving.
5. **Equipment record → Axis calibration** compares 3–20 measurements in the same direction. If spread exceeds the entered tolerance, check mechanics and measurement technique before changing calibration. The report makes no hardware changes.

### Firmware and motherboard review

Nano Classic (ATmega328P) and Pico W join the controller designer. Their logic pin profiles do not imply an electrical or firmware match. **Electronics & firmware → Inspect firmware file** checks AVR Intel HEX for Uno R3, Nano Classic and Mega 2560, or RP2040-family UF2 for Pico and Pico W. The file stays local. No firmware is installed by the inspector.

HEX checks cover record types 00, 01, 02 and 04, checksums, overlaps and address ranges. Bootloader warnings assume 512, 2048 and 8192 bytes respectively. Bootloader size depends on the actual fuses and installation. UF2 checks expect 256-byte aligned flash payloads with the RP2040 family flag and a complete, unique block sequence in a 2 MiB flash range. Other valid formats may be rejected. These checks cannot identify an exact target model or establish authenticity, wiring, clock or runtime compatibility.

## New in 1.3.0 · CNC programming and board setup

- **Set up CNC → Router → Drill array** generates a multi-hole program from the drill diameter, rows, columns and centre pitches. The top and left margins start at the outside of the hole pattern. Preview up to 144 holes with the existing stock, clearance and feed checks. Open the project in CAM or continue directly to motherboard setup.
- **Electronics & firmware → GRBL motherboard setup** applies to generic XYZ router and mill projects using the Uno R3 profile. Enter full motor steps, microsteps, transmission ratio, lead, maximum feed, travel and acceleration. Pulse/direction servos use command pulses per turn and microsteps of one. Resolution equals pulses × microsteps × motor turns per output turn / mm per output turn. The individual 30 kHz planning ceiling does not guarantee achievable rates.
- Review motor inversion, home direction and a saved GRBL settings dump. Check limit polarity, homing and the physical stop circuit independently. The worksheet shows differences and missing readings. **Apply to project** replaces the pin assignments, driver type, limit contacts, travel, feed ceiling and simulation post. Save as .ocnc to retain the worksheet inputs. Older versions may drop these inputs when resaving. The comparison dump is not saved.
- The three-axis variable-spindle profile uses D2/D3/D4 for steps, D5/D6/D7 for direction, D8 for enable and D9/D10/D12 for limits. D11 is reserved for PWM. The movable harness and fixed DIP-28 board use different connector numbering. The fixed board is a study, not a production controller. Check the actual build and clock separately. No GRBL firmware or configuration is sent to hardware.
- **Electronics & firmware → Inspect or test fresh chip** offers read-only Windows inspection and two alternative diagnostic images. A dedicated blank ATmega328P fixture with factory fuse settings is required. Never use a populated Uno or production machine for these tests. The switch indicator uses internal pull-ups and lights PB5 when PB1, PB2 or PB4 is low. Power down and disconnect ISP before fitting passive test contacts. PB4 shares the programmer data line. This demonstration does not test a safety circuit.

## New in 1.2.0 · CNC setup and programming

1. From the library choose **Set up CNC**. Pick an XYZ router (GRBL 1.1 or LinuxCNC), XY laser (GRBL 1.1) or vinyl plotter (HP-GL). Name the machine and record its firmware revision. These are generic simulation formats.
2. Enter each axis's usable travel in mm and maximum feed in mm/min. For GRBL you can paste one saved $$ report with steps ($100–102), rates ($110–112) and travel ($130–132). XY profiles need only the first two entries in each group. Controller settings can differ from measured limits. Verify the numbers before continuing. The lowest selected axis limit caps program feeds.
3. Optionally enter current steps/mm, requested distance and measured distance. The suggested scale equals current scale × requested / measured. It appears alongside the existing value in the project drives record. Investigate backlash, units and mechanical errors independently. No controller settings are changed.
4. Choose a rectangle or ellipse profile, or a router pocket or drill operation. Enter actual stock, tool and program dimensions. The examples are illustrative. XY zero is the lower-left stock corner. Z zero is the top surface. Preview the simulation and download the setup report. **Open in CAM** creates an unsaved editable project. Save it and use **Equipment record → Equipment presets** to reuse its limits.
5. In generic router or laser CAM, **Check G-code** accepts a text file, pasted program or current simulation. It checks a restricted linear subset and reports the first rejected line. Declare G21 G90 G94. Use explicit G0 or G1 blocks with space-separated words, a separate Z block on routers, a positive feed for the first G1 and M2 or M30 to finish. XY stays within stock including tool radius. Router XY rapids require clearance. Exclusion checks assume straight segments. Controller-specific rapid trajectories, actual work offsets, machine state, fixtures, arcs, macros and live tooling fall outside the checker. Plotter output has no G-code checker.

The wizard never connects to machinery. The simulation text can contain motion commands. Keep it off physical controllers. Commissioning, wiring, safety circuits, homing, hardware limits and physical verification require qualified personnel and the manufacturer procedure.

## New in 1.1.0

- **Job settings → Model reference** adds Heidelberg Speedmaster SX 52-4 and CX 104, Komori Lithrone G40, POLAR N 115, Heidelberg Stahlfolder TH 82, Graphtec CE8000-60 and Epilog Fusion Maker 12. These are planning references. Check the exact variant, minimum sheet, image or cutting area, orientation, gripper and margins. Enter the measured travel in Equipment record. The POLAR and folder entries identify families without imposing a size.
- **CAD → Flap carton** creates four panels, a tapered glue tab, relieved flaps and twelve scores. **Box sleeve** omits the flaps. Enter nominal score-to-score sizes in mm. Review cut and score layers separately. Caliper compensation, closure strength, glue allowance and grain require a physical proof.
- **Nesting → Optimize batch** excludes stock beyond the recorded model or travel limits. Select **All sheets backup**, then **Backups → Choose backup → Restore copies** to open the individual sheets. Each sheet is a separate full-size project with the simulation controller unset. Review the origin, tool width, clearances and cut order before simulation.
- **Controller designer → Logic profile** saves the pin map, board, axis count, drive and switch types and connector positions. Loading a profile clears prices. **Pin labels .h** exports string labels for firmware planning. **Connector CSV** identifies J1 harness pins and axis pads. The KiCad exports add schematic signal names and four 3.2 mm carrier mounting holes. These unrouted studies are unsuitable for manufacture.
- **Equipment record → GRBL status** reviews pasted GRBL 1.1 XYZ status frames, including machine or work coordinates. It reports controller units without converting them. Windows can also receive existing output on a selected COM port for up to five seconds or 32 KiB at 115200 8N1. No status request or motion command is transmitted. A quiet controller may produce no frames. Opening a port may reset the device. Use only a disconnected, isolated test fixture with no tools or motors attached. Close other serial software first. No physical device was tested.

Back up saved projects before upgrading. The project file version remains 7. Use version 1.1.0 to open projects with the new model references.

## New in 1.0.0

This release covers offline planning and simulation. Install Edge WebView2 for the Windows x64 app. Export a backup before upgrading. See [Upgrade.txt](Upgrade.txt) for profile and file locations.

- Open **Examples** to filter 20 editable projects by industry or search for a job. The ten new projects cover work and turn, work and tumble, flyers, guillotine trimming, roll folding, signature binding, two carton concepts, round labels and a scored sleeve.
- Open **Setup assistant** in Job settings for checks specific to the planner. For sheet layouts, select a stock size to apply it. The list ranks total nominal sheet area for the order, excluding spoilage, prices and inventory. Verify grain, machine travel and material cost after changing sizes.
- Use **Recovery** in the library to export the latest draft or open a copy. A damaged project library opens read-only. Download its original data before repairing. Repair retains readable projects and saves a local archive of the original if space permits. Close other instances first. A subsequent repair replaces that archive.
- Diagnostics include the applicable project review checks. An unsaved draft warning appears if validation or local storage fails. Export a valid .ocnc file before closing.
- Keep VERSION in sync with the app, installer and release workflow. The build checks the version. Run node tools/cam-samples.cjs --check to verify the worked examples.

## Changes in RC2

Use **Manual** in the header to search 76 offline tutorials or download a text copy. The editor shows whether a project is new, saved or has unsaved changes. See [Engineering assessment](READINESS.md) for audit findings, test boundaries and outstanding hardware work.

**Equipment record → Equipment presets** stores machine identity, board revision, firmware, drives, travel, feed ceiling and manual reference locally. Only projects with the same template ID offer a saved preset. Applying a preset checks the sheet envelope and current contour feed. It leaves project geometry, controller assignments and CAM post unchanged. Verify the selected physical machine independently. Applied fields are saved with the project. The separate local preset list is excluded from backups.

The project wizard includes grain orientation, press duplex settings and contour feed limits where applicable. The planner and CAD share a DXF reader with automatic conversion for declared inch, cm and metre units. Unknown declared units are rejected. Unitless drawings use mm.

For CAD SVG import use plain paths, lines, rectangles, polygons, polylines, circles and ellipses. Uniform physical scaling supports mm, cm, in, px (96 per inch) and pt (72 per inch) with a viewBox. Unitless values are treated as mm. Flatten transforms, styling, text and rounded rectangles first. Confirm a known dimension and check layers. **Export DXF** flattens visible objects to planar polylines with mm units, including visible Guide marks. Reimport places drawing bounds at the upper left. This is a geometry review file.

## First steps

Select **New project** to choose from 225 templates grouped by industry. Choose **Worked examples** to open any of the 20 bundled jobs without locating a file. For a first walkthrough choose the layered sign. Its dimensions, rates and prices are fictional. Check all values before relying on any estimate.

The second screen asks for the settings relevant to the machine. Dimensions are in millimetres. Zero travel means unset. Changing controller or axis count resets custom pin and connector assignments. Review the setup, then choose **Create project**. A new project starts as an unsaved draft. Save it explicitly to include it in a library backup.

**Project review** links to the applicable planner, CAD, CAM, operations, nesting, sequence, virtual PLC, controller and costing sections. Return to review after editing. Fix indicates a failed calculation or check. Review identifies details to inspect. Checked means the individual software check completed. The workflow does not commission hardware or connect the PLC simulator to motion. Review example values, routing and safety independently. Some machine types provide planning tickets only.

**Download planning report** creates a standalone HTML file with job details, checks, planner notes, configured operations, sequence, PLC logic and operator notes as applicable. Open it in a browser and print or save to PDF. Reports can contain customer or equipment information. Review before sharing. This document is for planning, never machine instructions.

## Backups and Windows upgrades

- Before upgrading from an older version, export important jobs individually as .ocnc files. Store copies outside the application directory. See [Upgrade.txt](Upgrade.txt) for installation and runtime notes.
- On the library screen use **Backups → Download backup**. The .omega-backup file contains the latest saved projects in readable JSON. Keep it private. Unsaved edits, version history, favourites, equipment and tool presets are excluded.
- Choose **Backups → Choose backup** to validate a file of up to 16 MB and preview project names. **Restore copies** creates new project IDs and adds a suffix to duplicate names. Invalid archives or insufficient local storage leave the existing library unchanged. The application does not merge histories or overwrite originals.
- The per-user installer retains the application ID and previous install path. It offers a desktop shortcut. The Windows executable uses the existing WebView2 profile. The browser has separate storage. The installer replaces its bundled examples. Back up edited copies before reinstalling.

## Open and try a job

Run Omega-Setup-x64.exe or extract Omega-Portable-x64.zip and launch OmegaCNC.exe on Windows 10/11 x64 with Microsoft Edge WebView2 Runtime installed. The portable build is unsigned. It includes .NET 10. For a browser-only version open Omega.html locally in Edge or Chrome. No login is needed.

1. Open PAP-001. The 900 × 640 mm sheet fits eight 210 × 297 mm pieces with a 5 mm margin. The 100-piece order requires 13 sheets. The ticket gives reference edges for the first sheet. Allow for trim, gripper, grain and waste before production.
2. Select Save project to store a local copy. Save copy duplicates it. The .ocnc button exports portable JSON. Use Open project to import it. Browser and desktop storage are separate. Export important work before clearing site data.
3. Try PKG-001 for a conceptual carton net, BND-001 for equal folds, BND-013 for a book block, or PRT-003 for single-sided repeat imposition.
4. For CNC-002 choose Rectangle or Ellipse or import a single contour. CSV and TSV accept X,Y pairs with optional headers. Semicolon-separated coordinates also work. Use a plain SVG polygon or polyline or one planar DXF Cut entity. Check scale and orientation. The example tag.csv is closed.
5. Open CAM on a contour project. Use Play, Pause or the timeline to inspect feed moves, vertical passes and rapid links. Simulations can contain axis commands. Never send them to equipment.
6. Edit the Sequence tab to test loops, conditions and virtual sensor timeouts. No machine connection is required.

## Virtual PLC and HMI in 0.9.0

Open **10-Feeder-PLC.ocnc** and select **PLC & HMI**. This simulated sheet feeder is also available from **Load feeder example** in any template. Loading it replaces that project's networks and panel after confirmation. The PLC does not communicate with the Sequence tab, CAM, controller designer, hardware or a vendor runtime.

1. Switch on **Start request** and **Guard closed**. Press **Step** five times. Each scan represents 100 ms. The start delay reaches 500 ms and the simulated feeder lamp turns on.
2. Turn **Sheet detected** on, step, turn it off and step again. Repeat for three sheets. The counter advances only on a rising edge. At three, the feeder goes off and the batch lamp comes on. Toggle **Reset count** on for a scan, then off for a scan.
3. Turn **Jam** on and step. The alarm latches and all Q lamps go off at the end of the scan. Turn Jam off and step. The alarm stays latched until **Acknowledge**. Acknowledgement pauses Run, advances one scan and clears only alarms whose condition is false. Virtual outputs can resume. This is a training example with automatic restart behavior, never a safety control.
4. Use **Scan CSV** to download the last 500 scans and **Alarm CSV** for the last 100 events. The panel shows the most recent eight events. **Training ST** exports a Structured Text model using local variables, virtual inputs and a 100 ms logical step. SimAck is a one-scan acknowledgement flag. No vendor compiler or hardware compatibility has been verified. Do not load the model onto equipment.

### Build your own simulation

- **Add network** creates a rung. Choose an output and add contacts. Click a contact to invert it or drag it into another position. A branch uses AND, parallel branches use OR. Up to four branches are supported with up to six contacts in each. Use **Function blocks** for a second view of the same logic.
- Drag a network or use its arrows to change scan order. Each output has one writer. A read before its writer uses the previous scan. Missing writers and forward reads are flagged. Unwritten outputs start false. The alarm override applies after all networks evaluate. Inputs are sampled on the next scan.
- Available tags include eight input switches (I), eight output lamps (Q), four memory bits (M), four non-retentive on-delay timers (T), four rising-edge counters (C) and four latched alarms (A). Timers reset when disabled. Counters saturate at their preset and support an optional reset input. A reset takes priority over counting.
- **Design HMI** adds labelled tiles for tags. Choose wide tiles or drag the tiles into a different order. **Run** advances the simulation using browser callbacks. This clock is illustrative. **Step** pauses and advances once. Save the project to keep panel and logic edits. Saving, editing, resetting or leaving the view discards runtime values and logs.

## Controller designer in 0.8.0

Open **09-Pico-controller.ocnc** and choose **Electronics & firmware → Open controller designer**. This example uses a four-axis router template and an RP2040 Pico signal plan. The sample prices are fictional and total INR 2,415.

1. Choose a controller family, two to five axes, drive interface and normally open or closed limit contacts. The editor supports Uno R3, Mega 2560, ESP32-WROOM-32 DevKitC, STM32F103C8 Blue Pill, Pico, PIC16F887 and Teensy 4.1 profiles. PLC and OEM equipment are reference only. The axis count defines the signal plan. CAM still supports only its listed XY and XYZ profiles.
2. **Auto assign** resets the map to a predefined pin pool. Override a pin or swap header slots. Duplicate pins and ESP32 input-only pins assigned to outputs block designer exports. Changing platform or axis count resets pins and slots. Verify every pin against the exact board revision. No checks for alternate functions, timer availability, voltage compatibility, current, pulse timing or boot configuration are provided.
3. **Test cycle** displays virtual input levels with assumed pull-ups. Toggle a limit or Stop to block simulated pulses. This demonstration is independent of the Sequence tab. **Virtual sketch** creates OmegaVirtual.ino for serial simulation. Send an uppercase axis letter to toggle its virtual limit, or ! to toggle the stop flag. It has no GPIO functions. The sketch requires a compatible Arduino core and serial interface. The host test uses a mock serial port. No physical target has been verified.
4. Enter unit prices and choose **Cost CSV**. Zero means unpriced. Recheck all prices when changing platforms, drive types or currency. Currency selection is shared with Costing and does not convert amounts.
5. **Wiring SVG** shows J1 harness pins and axis header connections. **KiCad schematic** and **Carrier PCB** export embedded connector studies. The schematic uses passive pins. The PCB has 2.54 mm headers and no routing. KiCad 9 reports missing external Omega symbol and footprint libraries. The four-axis sample has 20 unrouted connections. Use the files only for planning. The named controller, drivers and switches are external to the carrier. Power, protection, level conversion, isolation, safety systems and driver electronics are omitted. Do not fabricate or wire these studies.

The saved project includes pins, slots, sensor mode, interface and prices. The existing fixed AVR board and bench wizard do not use these custom settings.

## CAD and imports in 0.7.0

Open [08-Tray-and-guides.ocnc](examples/08-Tray-and-guides.ocnc) and choose **CAD**. The sample uses a 100 × 65 mm base, 20 mm walls and 10 mm glue ears. Use **Tray dieline** in a blank drawing to change these dimensions. The perimeter and four slits are Cut paths. The eight folds are Score lines. Check board caliper, grain, crease allowances and assembly on a physical mockup before use.

- **Registration marks** creates four corner crosses on the Guide layer. Visible guides appear in the CAD SVG and are omitted from CAM transfer. These are visual references only. There is no camera alignment, distortion correction or vendor mark protocol.
- **Import PDF** accepts a page number. **Trace image** accepts a PNG or JPEG and its full width in millimetres. Select a threshold, destination layer and either all dark regions including holes or the largest silhouette. Files are processed locally (20 MB maximum). PDF.js renders a single page at 1,400 pixels on the long side without annotations. Scale is approximate. Thin details, unsupported fonts, large embedded images and fine gaps may disappear. Inspect the curves and measure a known dimension. No OCR or native PDF path recovery is performed.
- **Import DXF** converts planar circular arcs and circles to straight segments with nominal chord error up to 0.04 mm. Convert splines, bulges, blocks and nonplanar geometry before import.
- **Nodes** lets you drag anchors and Bézier handles. **Smooth nodes** changes the selected geometry. Use Undo to revert. **Text to curves** keeps up to six local TTF/OTF fonts in memory for this session. Pick a session font or supply a new file. Engrave is the default text layer. Only the resulting paths are stored.
- **Nesting → Optimize batch → Save batch and open sheet in CAM** saves the batch locally and opens a separate unsaved project. The selected sheet is a single full-size drawing, preserving all part coordinates. It starts with a centre profile, no tabs, no saved operations and an unspecified controller. Verify stock, travel, cutter spacing and compensation again. Save this project separately.

The offline build embeds PDF.js 5.4.624 under the Apache 2.0 license (see Notices/PDFjs.txt). Use a current Chrome, Edge or WebView2 runtime.

## Mixed-part nesting in 0.6.0

Open [07-Mixed-sign-batch.ocnc](examples/07-Mixed-sign-batch.ocnc), select **Nesting**, then **Optimize batch**. Two 110 × 110 mm sheets each hold a corner bracket and a plaque within its recess. One 75 × 75 mm sheet holds the last plaque. The five parts use 22,875 mm² of 29,825 mm². The example costs 72 INR in stock. Select each sheet to inspect its placement.

1. Start with a contour template such as CNC-002. Set the part name, dimensions, material and thickness. Add the current part with a copy count, edit the job and add another, or import a matching contour project. Each batch entry freezes one closed Cut outline. Re-add a part after changing its geometry. Material and thickness must match across the batch.
2. Add each usable sheet size, available quantity and unit cost. Dimensions are millimetres. Set prices in the currency selected under Costing. Zero means unknown. Inventory is local to this plan and is never decremented automatically.
3. Enter the margin and part gap. Fixed grain prohibits turns for all parts. Free grain allows 90° increments for unlocked parts. Click a part's rotation button to toggle its lock. Grain, margin and gap also affect the job planner.
4. Optimize and save the project to retain batch inputs. Recalculate after reopening. **Batch CSV** includes sheet costs, unused area, utilization, part IDs, upper-left coordinates and clockwise rotations. **Sheet SVG** is a scale drawing of the selected layout. Costs exclude labor, tooling, setup, tax and other allowances.

The planner tests three greedy arrangements with different stock and part priorities. It compares complete layouts by total material cost when all sizes are priced, then by sheet area and count. With missing prices it uses area and count. This bounded search may miss feasible or better arrangements. Split large batches if the search limit is reached.

Limits are 16 part types, 8 sheet sizes, 500 total copies and 3–128 vertices per simple polygon. Minimum gap is 0.01 mm. Coordinates round to 0.001 mm. Curves are approximated. Holes, open paths, multiple layers, guillotine constraints, automatic kerf compensation and fixture detection are unsupported. The batch report is separate from Costing. Transfer a selected sheet to a new CAM project as described above. Check machine travel and stock suitability separately.

## Multi-operation CAM in 0.5.0

Open [06-Layered-sign.ocnc](examples/06-Layered-sign.ocnc) and select **Operations**. The example hatches a panel, marks a score line with the same engraving tip, then switches to an end mill for the outside profile with tabs.

1. Choose **Load in CAM** on any row to copy its settings into the editor. Play the path and adjust the tool or feed. Return to **Operations** and choose **Replace with current** on that row. Loading another row overwrites the current CAM controls.
2. To build your own list, select a single layer and strategy in CAM, then **Add to operations**. Use Engrave for a centreline score. Move steps up or down and save the project. Up to 12 steps share the current geometry, stock, sheet number, machine constraints, sequence and fixtures. Changing those inputs affects all steps. Verify ordering yourself, especially before releasing a part.
3. **Setup sheet** exports a text summary. **Review package** exports JSON with separate simulation strings and settings for each operation. Choose a supported simulation post in CAM first. Every operation must pass its checks. Plans are limited to 250,000 moves total.

Each step starts independently at the origin and repeats the current sequence. Times exclude tool changes and repositioning between steps. Tool change indicators compare preset name and diameter. Verify custom tool identity separately. The preview does not track material left by earlier steps or simulate transitions between tools. Never concatenate or run these simulations on equipment.

## Advanced CAM walkthrough

Use **Open project** to load [01-Profile-and-tabs.ocnc](examples/01-Profile-and-tabs.ocnc) from the examples folder. These sample files contain fictional travel and tool values. They are for offline evaluation only. Choose CAM, review the four nested parts and expand Path order. Inner cutouts precede outer profiles. Red marks show retained bridges. Choose Tool footprint and move the depth slider from surface to base to see material left by the tabs. Open 3D review to see the cutter height change. The shared time cursor includes vertical and rapid moves.

| Example | What to inspect |
| --- | --- |
| [Window frames](examples/01-Profile-and-tabs.ocnc) | Outside compensation reverses for interior holes. Four tabs retain stock on each outer profile. |
| [Pocket](examples/02-Pocket-and-island.ocnc) | Inward concentric rings preserve an island. Check remaining stock and tight corners with Tool footprint. |
| [Drilling](examples/03-Drill-pattern.ocnc) | Circular centres, 24 holes, full retraction after each peck and a shorter final peck. |
| [Hatching](examples/04-Hatch-sign.ocnc) | Alternating parallel lines split at the central opening. Change hatch pitch and axis. |
| [Vinyl](examples/05-Vinyl-labels.ocnc) | Oval contour ordering, a partial last sheet and an HP-GL plot preview. |

### Settings and boundaries

- Use **Tool library** to store diameter, feed, plunge, stepdown and stepover on this device. Projects store applied numeric values. Built-in tool names supply example widths only. Confirm every setting independently. CAM uses millimetres and mm/min. No automatic spindle speed, power, material recommendation or physical tool change is generated.
- **Profile** accepts centre paths and closed inside/outside offsets. Use non-intersecting simple contours. Nesting depth is inferred from bounding boxes and point containment. Overlapping or touching rings may be ambiguous. **Inside first** prioritizes marks, open paths and inner boundaries. **Nearest eligible** greedily chooses the nearest start within each rank. **Drawing order** preserves source order without enforcing hole priority. Winding applies to closed paths viewed from above. Inspect tabs for corners or neighbouring features.
- **Pocket** and **Drill** are available on generic CNC-002, CNC-015 and CNC-016 planning templates. Pockets use repeated inward offsets at 5–70% of tool width. Drill requires circular outlines matching the drill diameter within 0.1 mm. **Engrave** follows centre lines. **Hatch** sweeps one layer of closed regions and skips openings using the even-odd rule. Generated hatch and pocket paths use their own order. Simulations use straight vertical entries and full clearance between paths and depth passes. They do not model ramps or helixes.
- Select one layer to isolate it. The nominal planner shows the first sheet. CAM, motion CSV, review DXF, 3D tool review and simulation posts use the selected sheet, including partial final sheets. Exports are per sheet. Times assume constant rates, origin at the lower left and Z zero at the stock surface. Setup, acceleration, tool changes and physical feedback are excluded. The footprint is a raster approximation with a flat circular tool, not a clearance certificate.
- Enter measured travel in CAM or Equipment record. Zero indicates an unset limit. A legacy X × Y limit can further restrict travel. Check a captured GRBL report in Equipment record. Exclusion zone coordinates are measured from the upper left. All links, including rapids, are checked against one rectangle expanded by tool radius. This does not model actual holders, other fixtures, homing, machine offsets or collisions. Stop and sensor timeout block motion. The engine limits path size, number of passes and repeats to keep previews bounded.

### Simulation posts

| Controller preview | Available on generic profiles | Scope |
| --- | --- | --- |
| GRBL 1.1 | CNC-002, CNC-015, CNC-016, LAS-001 | XY projection only, repeated passes with no Z clearance |
| GRBL 1.1 XYZ, LinuxCNC XYZ | CNC-002, CNC-015, CNC-016 | Clearance, plunges, passes, tabs, retracts and dwell. Requires XYZ travel |
| HP-GL review | SIG-001 | Plot coordinates at 40 units/mm, pen-up links, maximum coordinate 32767 |

Posts require configured X/Y travel and a single operation layer. Non-cut layers require Engrave or Hatch. Use XYZ for milling pockets, drilling, tabs and mill hatching. Named manufacturer profiles have no simulation post. Output is simulation text only, with no spindle or laser activation. HP-GL contains pen movement instructions. Do not send these files to physical machinery.

## Planning and testing a job

- The CAD tab allows shape creation, selection, node movement, Boolean operations, transformations, undo, redo and size changes. Import plain SVG shapes or trace dark contours from PNG, JPEG or PDF pages. Transfer visible selected paths into one contour job. Native PDF vector extraction, AI, CDR, full DXF and multi-operation machine output are outside this preview.
- Build a cycle with paired Repeat and End repeat, If sensor and End if, Delay, Count and Wait for sensor. The trace is bounded at 1,000 events. Arduino and IEC Structured Text downloads replay simulated states without actuator outputs. Timers on the PLC preview are recorded values. These exports do not implement machine firmware or real-time control. The LED wizard remains independent.
- Print layouts support a gripper allowance, opposing duplex positions and trim marks. Pagination CSV uses nested four-page folding pairs inside each signature. Confirm binding direction, creep, paper grain and press allowances. The packaging view is a concept net and envelope. 3D views are illustrative and do not check fixtures or mechanical collisions.
- Costing uses manually supplied stock on hand, unit cost, waste, time, rate, setup and markup. Estimates exclude tax. Save and use History for prior revisions. Draft recovery stores the last valid edit. Windows retains up to 12 explicit versions per saved project in %LOCALAPPDATA%/OmegaCNC/projects.db, the browser up to five versions in local storage. Export .ocnc backups separately.

## CAD walkthrough for a sign with cutouts

1. Start a CNC-002 router job and open CAD. Draw a rectangle, set its width and height and click Resize. Use X and Y with Position to set the top left. Snap controls the drawing grid interval in mm. Pan by dragging with the Pan tool. Use Fit selection to zoom in.
2. Draw a smaller ellipse inside the panel on Cut. Use Shift-click on the object list to select the cutout and the panel. Select Use selected artwork. Both paths retain their shared dimensions and positions when nested. Area uses the even-odd rule on closed cut boundaries. Union overlapping solids before transfer. Open cut paths do not have a fill area.
3. Back in CAD, choose Score or Engrave before drawing, or move a selection to that layer. Choose another layer before hiding the active layer. Visibility resets on reopening CAD. Guides are excluded from job transfers. Drawing SVG includes visible guides. The planner stores a separate snapshot. Reapply after editing. The 3D path view shows centre lines.
4. Import SVG shapes without transforms. Import DXF LINE, CIRCLE, ARC and straight LWPOLYLINE entities in millimetres. DXF coordinates are rebased to the upper left. Unknown layers become Cut. Text to curves uses a local TTF or OTF, saved as geometry. Check glyph shaping and dimensions before use. The original font is not stored.
5. Use Grid copies for repeated objects. Offset mm creates an additional closed contour and leaves the source in place. Use a negative offset for an inset. Grouped artwork supports compensated cut profiles. Use SVG and DXF to review mixed layers, then filter by layer in CAM for single-operation simulation.

## Coverage

The 225 catalog entries cover eight industries. 125 use shared geometric planners and 100 are job tickets. Category illustrations are representative. Stock sizes and materials are editable examples. Contour layouts can also mix rows. Area used refers to the first sheet, based on nominal geometry, excluding bleed and tool diameter. Open paths have no area. Contour previews show up to one sheet. Other sheet plans show full capacity. SVG exports are review drawings. No profiles are commissioned.

Manufacturer references are for identification and preliminary sizing. Model dimensions are preliminary nominal limits. Manufacturer links are starting points for checking the exact machine. Verify the installed model and manual before relying on any dimension.

- https://www.summa.com/en-int/cutters/vinyl-cutters/s1d-drag-cutters/s1d60
- https://www.summa.com/en-int/cutters/flatbed-cutters/f-series/f1612
- https://www.heidelberg.com/
- https://www.komori.com/
- https://www.polar-mohr.com/
- https://www.graphteccorp.com/
- https://www.shapeoko.com
- https://www.epiloglaser.com/laser-machines/fusion-maker/
- https://github.com/gnea/grbl/blob/master/grbl/cpu_map.h
- https://github.com/gnea/grbl/blob/master/doc/markdown/settings.md

## Electronics and firmware

The two- and three-axis ATmega328P DIP drafts are placement and connectivity studies only. Open in KiCad 9 for review. Default KiCad 9 checks on both routed drafts reported zero unconnected pads, zero footprint errors and zero design-rule violations. No library equivalence, electrical, EMI, safety or manufacturability assessment is implied. Footprints are embedded drafts. The 1×6 ISP breakout is not a standard keyed header. Verify every pin. Oscillator and capacitor selection, supply protection, driver interfaces, isolation, independent safety functions and engineering review remain outstanding. Do not fabricate or connect these drafts to equipment.

The Windows bench wizard is experimental. It requires a separately installed, trusted AVRDUDE executable with USBasp support and a dedicated isolated test fixture. Use a factory-new ATmega328P with a current-limited LED on PB5. No connected tools, motors, output modules or production boards. A technician must check wiring and supply. The wizard reads the chip signature, low, high and extended fuses, lock bits, flash and EEPROM, then requests a second confirmation for flash erase/write/verify. A wrong signature, clock or nonblank flash aborts the wizard. Never override checks. It does not change fuses. The optional manual instructions bypass the wizard's blank check. Use only on a known blank chip. A flash operation can erase data.

The LED HEX file pulses the LED according to sequence length. It cannot run a machine. Other controller profiles support planning and simulation only. Physical programming, OEM integrations, production firmware and safety validation remain untested or unavailable. Do not use for production.

## Build from source

Use Python 3, Node.js 20+ for tests, and a current .NET 10 SDK. From the repository root run

    npm ci --ignore-scripts
    python build.py
    node test.cjs
    node tools/cam-samples.cjs
    dotnet publish Omega.csproj -c Release -r win-x64 --self-contained true

The browser view is embedded in a WPF host using WebView2. The .ocnc format is a JSON object with version 7 and a project property. Versions 1 through 6 still open. Keep a copy before saving for use with earlier apps. The offline library and planner use local storage. No update service or CNC transport runs in the background.


## Verification

The Windows workflow launches the packaged application in an isolated profile and checks the catalog and default job before building the user-level Inno Setup installer. It then installs twice in a temporary directory, checks a user file for changes, compares executable hashes and smoke-tests the installed app. This is a same-version reinstall test. It does not test migration from every earlier release. The browser suite runs on Linux with Chromium and Python Playwright via `python tools/smoke.py`. Reproduce the board study with the commands below from the repository root. Keep generated files in a separate working directory.

    python tools/route.py
    mkdir -p dist
    node tools/board.cjs dist
    python tools/check-carrier.py dist
    g++ -Idist tools/virtual-test.cpp -o dist/test-controller
    dist/test-controller
    kicad-cli pcb drc --exit-code-violations -o dist/check2.txt dist/avr2.kicad_pcb
    kicad-cli pcb drc --exit-code-violations -o dist/check3.txt dist/avr3.kicad_pcb

This release has no certified production post-processors, machine drivers, closed-loop feedback, vendor PLC uploads or live tool actuation. Any production integration requires the exact controller, documentation, machine-specific safety design and supervised commissioning. The application is unsigned. Automatic updates and external inventory, accounting and press integrations are not included.
