# Omega CNC Studio 12.2.0 engineering assessment

**Release scope** — Offline project planning, layout studies, training and simulation. Production machine operation is outside this release.

## Sequence review in 12.2

Each of five sample stations exercised seven expected simulation outcomes. Compare the normal trace with stop, guard and input changes. A single recorded path cannot exercise all branches or fault timings. Travel screening uses the programmed motion model. The desktop C replay checks model agreement only. Independent engineering review and hardware validation remain necessary.

## Template screening in 12.1

The 54 tailored examples were checked across seven controller models. Expansion signal totals and eight-channel slot counts were compared with the rack planner in 378 software combinations. Tests include voltage conflicts, current limits, driver changes, reserved pins, custom presets and wizard transfer. No OEM approval, physical validation, thermal modelling or vendor firmware certification is implied.

## Machine dashboard in 12.0

Seven stages connect controller setup, machine programming and commissioning. Dashboard report generation was checked against 225 catalog defaults. Workflow tests cover fresh and existing paths, ID conflicts, stale review keys, package checksums and prior handoff comparisons. Controller IDs and reviewer references are entered by users. The dashboard cannot verify physical identity, program a device, certify safety or close external verification tasks.

## Controller profiles in 11.9

Offline review covers captured numeric settings, board-specific reference comparison, GRBL 1.1 and Marlin 2.x XYZ mapping, unit conversion and rollback worksheets. Tests exercise profile round trips, a damaged checksum, duplicate evidence, conversion, blocked selections, target preservation and export. No physical restoration, complete EEPROM backup, vendor authentication or live controller change is provided.

## Controller telemetry in 11.8

Read-only serial monitoring adds timed playback, input histories, firmware evidence, searchable parameters and connection guidance. Tests cover staged and split records, stale positions, playback isolation, input assertions, filter results and full-session exports. Windows serial traffic is simulated in the editor tests. Live equipment compatibility, electrical states and real-time accuracy remain unverified.

## Machine health in 11.7

Offline screening compares recorded observations and user-supplied limits. Checks cover configuration matching, trend direction, projected dates, sensor release, current and temperature thresholds, alarms, persistence and exports. No live telemetry, validated lifetime model, automatic shutdown or safety approval is provided.

## Multi-point calibration in 11.6

Offline analysis covers 2–5 linear axes, three samples per direction at 3–20 targets, scale fitting and printable evidence. Tests cover known scale and reversal errors, repeat variation, conflicting readbacks, short spans, outdated records, review invalidation and CSV exchange. The commissioning worksheet still flags axes beyond XYZ. No physical accuracy, gauge uncertainty, ISO compliance or safety validation is claimed.

## Hardware bench in 11.5

Automated tests exercise simulated Windows bridge responses, fixture data and calibration checks. No physical controller or gauge was connected. USB discovery, a chip signature, operator-entered readings and a matched firmware label cannot establish board authenticity, calibration traceability or functional safety. Confirm the exact hardware, original records and measured signals independently. No output activation, programming or motion commands are available in this studio.

## Visual firmware in 11.4

The C99 generator translates custom visual blocks into a bounded instruction table and logical scan engine. Desktop replay tests the C against model traces. Cross-linking and ELF checks verify architecture, marker and static memory budgets. Configured stack space is a reserve. Stack depth, scan execution time, target startup, physical motion and interlocks have no hardware validation. Travel analysis uses ideal pulse distances over all paths and may conservatively reject mutually exclusive cases.

## Visual programming in 11.3

The visual simulator checks structural limits and disjoint parallel resources, then evaluates one sensor history per replay. It models ideal concurrent motion using custom station operation definitions. Test both branch outcomes, input loss, timeouts, stop behavior and travel independently. Simulated demands and positions are separate from the serial firmware and station evidence. Scan duration is model time only. No hardware synchronization, deployment or physical safety verification is provided.

## Custom machine studies in 11.2

The custom station models serial, relative linear moves and timed devices. Only one virtual request may be accepted at once. The desktop replay checks the logical controller and PLC lookup, with synthetic proof and permit bits. Position estimates assume ideal step tracking and immediate fault stops. Piston force excludes spring force, friction, pressure losses and external loads. Validate timing, measured travel, actual hardware, guarding and energy isolation independently.

## Family studies in 11.1

Six four-stage models share the project, controller, PLC, HMI and evidence workflow. Regression tests cover all 42 new family and controller combinations, 256 input combinations per PLC and seven scenarios. Desktop replay checks the generated sequencer against synthetic observations and a PLC lookup table. Independent proof and process readiness are ideal inputs. No physical fault injection, rated safety function, OEM validation or live commissioning is implied.

## Professional machine workflow

The PAP-019 station connects an offline sequence, a combinational PLC and an ideal plant. Tests cover seven targets, all 256 input patterns for the combined vacuum mode, fault responses and stale fixture evidence. The C99 replay consumes simulated inputs and the exported PLC table. It does not test a physical controller. Trace matching is exact with no jitter allowance. Names and CRCs cannot verify identity. The station replaces records, so archive underlying reports separately. No safety-rated I/O, live HIL test, machine acceptance or trusted signing certificate is included.

## Integrated relay and routing study

The design uses generic, active-high low-side MOSFET stages, gate resistors, pull-downs and flyback diodes. The external coil header is for a modeled 5 V DC load only. The calculations screen gate drive, initial current, simultaneous bank load, nominal pickup voltage, conduction loss and diode ratings. No timing, inductive energy, transient, thermal, brownout, EMC or fault containment validation is implied. Confirm all ratings, pin order, coil suppression, boot behavior and return paths independently. No mains, contact loads or safety circuits are modeled.

The optional field gap compares projected copper edges across every layer between optocoupler field nets and other nets. Its default 1 mm is illustrative. It does not calculate creepage around obstacles or certify isolation. It treats field channels as one domain and excludes zone fills. Resolve open routes and verify actual electrical and mechanical clearances in KiCad with real parts. Trial manufacturing outputs remain for review only.

## Passive limit board

A separate passive board models dry contacts to ground. Each channel has an external pull-up, a capacitor to ground and a series resistor to the switch. It assumes the nominal logic rail, no additional MCU pull-up, an ideal switch, constant leakage to ground and no external field voltage. The isolated field loop is an alternative study.

Release uses maximum pull-up resistance and capacitance, starting at zero with leakage reducing the final high. Closure starts at the rail and conservatively combines the largest closed divider voltage with the slowest parallel RC time constant. The capacitance ceiling covers the entered delay budget only. No switch bounce, cable parasitics, clamps, EMC, contact wear, thermal derating, safety integrity or firmware latency is simulated. Closed demand includes a leakage allowance. Peak current is the initial capacitor discharge estimate. Supply reserve applies to the base demand plus all channels.

The schematic uses generic two-pin symbols. Placement and copper are trial geometry with generic through-hole pads. ERC and DRC cannot validate a physical part, connector orientation, actual board stackup or electrical safety. Do not fabricate or connect these studies.

## Firmware and hardware verification

Verification uses the Build manager draft, including staged pin assignments. Each optimization profile requires its own linked ELF and matching build marker. Flash and RAM comparisons measure allocation, not execution speed or worst-case stack depth. Diagnostics classify recognized text from local logs.

Memory positions are offsets in the modeled region. The ESP32 profile covers an application window only. Offset application comparisons are withheld for nonzero STM32 boot reserves. A readback is compared against the primary ELF payload, erased padding and expected boot bytes. Changed pages list the first differing offset and values. Two equal backups cannot establish independent capture, provenance, completeness or recoverability.

A 2% comparison for rail and clock is a screening aid. Manufacturer tolerances and independent electrical review still apply. Printed evidence and files are supplied by the operator. The tool never interrogates or writes a device. Keep reports and unencrypted backups private.

## Advanced controller wizard

The wizard shares the firmware recipe, first-start plan, deployment rehearsal and applied cycle across the project. Blank fields remain unrecorded. A matching signature can identify a chip family without identifying the actual board, wiring or boot state. Verify all independently.

The sequence is limited to eight virtual inputs and eight virtual requests, 20 batch cycles and 4,000 planned scans. Fault previews act on the selected stage in the first cycle. Exported traces use the normal scenario. Axis trajectories and ideal cylinder response are simulation annotations. The generated C models sequence logic only. A build reference does not establish that an image was compiled, verified or installed.

## Unified workspace

Checks use the applied project. PLC checks cover structure. Image inspection covers the selected recipe and memory limits. Wiring diagrams cover carrier signals only. A simulated stop does not establish physical stopping distance or safety compliance. Version comparisons identify changed project fields and individual pin changes for compatible maps. Fingerprints indicate changes and provide no authentication.

A stale first-motion study or mismatched automation sequence stays in the project for correction. Its separate report is omitted and listed in Handoff.html. Inspect the remaining reports independently before review.

## Automation studio

The editor uses the existing sampled sequence engine with up to 16 steps, 20 repetitions per step, 20 batch cycles and a 4,000-scan budget. A trigger must remain high throughout activation. A branch latches its selector on entry. Fault injection targets the chosen stage in the first cycle. Stop and guard checks are software simulations only.

Moves begin at half travel and use triangular velocity profiles. Peak speed is twice mean speed. Coordinate checks use available project limits. Fluid estimates assume constant speed, full piston area and one fresh extension per activation. The model excludes real valve behavior, retraction, load effects, coupled axes, tool paths, collision detection and physical safety verification. The desktop C replay checks scan states, requests and sequence position independently of the motion annotations.

## First motion and calibration

The study models two to five independent linear axes. A and B use millimetres. Each modeled test stroke starts after the virtual home switch releases. Positive command direction assumes a high DIR level before inversion. The stroke model includes acceleration, command quantization and idealized delayed feedback. It excludes coupled kinematics, collisions, elastic deformation, drive tuning and safety certification.

Pulse scale uses motor command pulses per revolution times the drive ratio divided by screw lead or pulley circumference. The calibration estimate divides rounded command pulses by mean observed travel. Missing, reversed or inconsistent readings can withhold the estimate. Investigate backlash, measurement uncertainty and direction before considering any change. Homing fault traces and the nominal stroke are separate simulations. Q labels have no hardware binding. Neither the measurements nor the proposals are written to a controller.

## Recovery studio

The model erases the application window, copies application bytes in ascending order, and then copies a separate loader when the fresh-chip plan includes one. It compares the interrupted window with the expected image and replays complete pages from the second baseline against the original. Actual erase granularity, torn writes, brownouts and device-specific programming sequences vary. Treat simulated outcomes separately from independently supplied readbacks.

A trusted reference checks loader bytes only. Boot lock bits require independent review. AVR checks include signature, capture sequence, fuse and EEPROM consistency. Raw windows lack identity, timestamps and non-flash state. Confirm the provenance of every file. SHA-256 detects accidental archive changes against a trusted manifest. Replacement studies retain the logical sequence and available wizard axis rows. Verify polarity, ratings, motion, PLC logic, interlocks, calibration and wiring on the proposed controller independently.

## Hardware monitor

The desktop bridge enumerates present USB parents. Driver status does not establish child interface availability. Polling can miss rapid changes or a swap between identical adapters. Recheck the unit after any reconnection. Automatic discovery never opens a COM port. Only an explicit AVR read requests the existing native USBasp read operation. It resets the target. The Windows confirmation remains required.

Voltage and hardware clock are supplied by a user-selected CSV logger. There is no onboard voltage or frequency measurement. File following depends on browser file picker support and read permissions. Logs are untrusted observations. Independent calibration, correct unit labels, UTC synchronization and physical verification remain essential. No commissioning approval is issued.

## Fresh chip wizard

Seven analysis profiles reuse the Build manager compiler and ELF inspector. JTAG on STM32 and ESP32 is a planning option subject to the exact device and exposed debug pins. The USB boot ROM profile assumes an assembled Pico. ESP32 covers an application window on an existing module. A programmer selection cannot establish physical access.

The flash comparison assumes erased application padding. The original and recovery windows must match exactly. AVR records include checksum, signature, unit and timestamp checks. EEPROM, fuse and lock changes are reported as discrepancies. Raw windows have no provenance or chronology checks. Record independent backups and external recovery procedures. The review ZIP contains device identifiers, configuration, checksums and selected differences. Keep it private. No pass authorizes programming or machine operation.

## Electrical study

This is a fixed external limit-input topology with a common component specification. The model combines low supply, high LED drop and maximum series resistance for minimum current. High supply, zero sensor drop and minimum resistance give maximum current. R1 has a study allowance of 50% of nameplate power. Fuse checks compare entered ratings only. Cable energy, trip times, motor circuits and protective coordination need independent review.

The release model uses nominal MCU voltage, maximum pull-up resistance, lumped capacitance and constant leakage after a fixed delay. SPICE checks only the passive calculation. Transistor saturation, falling edges, leakage paths, wiring faults and electromagnetic interference require physical verification. Seven fault cases are analytical scenarios. Active polarity and machine safety responses require separate tests. The carrier has a common ground and provides no isolation barrier. Every study remains on hold for engineering review.

## Motherboard designer

The signal carrier links an external controller header to axis connectors. KiCad placement and routing studies have separate schematics with linked footprint identifiers. Driver, sensor and supply data are user inputs. Unknown ratings require independent verification. A clean routing study cannot establish signal integrity, isolation, thermal performance, safe stop behavior or component suitability. The firmware check compares generated pin indices and runs a memory-backed replay. It exercises no physical pins.

## Multi-controller builds

The matrix tests generate three sources for seven profiles and preserve a counted motor stage across targets. CI runs the host replays, links target ELFs with AVR, Arm and Xtensa compilers, inspects memory use and checks version restoration. Negative cases cover invalid probes, fresh serial targets, unsupported link offsets, excessive stack reserves, context changes and altered measurements. Chromium checks board selection, a synthetic AVR fuse conflict, ZIP content, checkpoint rollback and project persistence.

The adapter and compiler models do not establish physical pin suitability or equipment readiness. Source identifiers and CRCs are change detectors only. A sealed capture does not prove bootloader provenance. Restoring a build does not recover controller memory.

## Controller setup

The Windows smoke test exercises the factory guard, signature and memory length checks, the fixed indicator payload and rejection of altered flash and EEPROM. The browser test uses a simulated Windows bridge. It checks inventory, inconsistent baselines, signature errors, imported backup restrictions, cancellation, full readback comparison, report contents, project persistence and changed STM32 recovery files. Unit tests cover all seven profiles and all four external-memory file paths.

No physical USBasp fixture or motherboard was exercised in release automation. Operator observations, USB model hints, checksums and file comparisons cannot establish board safety, firmware provenance or correct boot execution. Device writes are limited here to the existing isolated 328P indicator test. Recovery comparison does not restore a device.

## Integrated machine workspace

The generated ladder groups the eight ready inputs into four pairs, then permits only an isolated mapped input. Tests check all 256 input masks, including unused bits, and run the combined 100 ms PLC and 10 ms firmware model. Each station adds absent sensor, mid-stroke loss, jam, stop and conflicting sensor cases. The eight-station test reverses the output mapping on all seven profiles.

Chromium verifies editing, conflicting inputs, blocked application on an overrun, exported files and persistence. GCC independently computes sampled permissions from the station map and replays raw sensor vectors against the generated sequence. The comparison checks grant, accepted input, request, stage and controller state. It does not compile the PLC Structured Text or validate physical machine behavior.

## Modular assembly

Tests cover four presets on seven firmware profiles, eight-station capacity, duplicate channels, invalid parts and scan rounding. Each station adds four fault runs for absent and lost inputs, jams and stop requests. Chromium tests drag insertion, reordering, remapping, overtravel, ZIP content and saved projects. GCC replays the exported vectors against logical C requests and state changes. This verifies sequence agreement only. Travel checks, actuator selection and the wiring diagram are offline engineering aids.

## Virtual sheet line

The closed-loop example uses 10 ms scans. At 500 mm/s a 200 ms feed reaches X 100 mm. At 200 mm/s a 100 ms press reaches Z 20 mm. After return, 300 ms of ejection reaches X 250 mm. Tests cover seven firmware targets, repeated cycles, misregistration, axis overruns, wiring conflicts, early transfer, blocked requests and faults before and during travel. Chromium checks animation, the applied model, draft exchange, ZIP contents and project reload.

Positions are end-of-scan values. Limit violations report the attempted position. A collision in the checks records a blocked request even if expected. Fault checks require a completed baseline. Sensors and protection are simulated. No inertia, stock deformation, contact forces, braking distance, real drives or machine certification.

## Visual logic

The extended carton test checks repeated branches, an output-free dwell, a timed motor request, invalid channel combinations, blocked interlocks and mid-hold loss. CI compares generated C against browser logic across 42 scenarios per board profile and checks the linked ELF against modeled limits. Chromium exercises drag ordering, debugger signals, trace export, artifact import and project persistence. These tests do not measure hardware timing, physical outputs or functional safety.

## Firmware studio

The editor validates assignments and timing before C generation. Machine identifiers become numeric constants. Station names never enter generated C. Versions retain their draft pin map. Source IDs detect stale builds and cannot authenticate a compiler or file.

The regression suite generates each catalog sequence and exercises the seven target profiles. In Linux CI, host GCC compiles Replay.c with reordered, inverted signal banks, then the target toolchains link analysis ELF files. Tests compare extracted images against the ELF and check stale settings, invalid mappings and HEX extended addresses. The browser workflow checks editing, diagnostics, artifact export and persistence. Review independent hardware startup, GPIO, interrupt timing, driver behavior and safety separately.

## First start

Nine controller profiles support recorded identity and startup checks. Uno, Nano, Mega, STM32, RP2040, Pico W and ESP32 reuse deployment rehearsal comparisons. The ESP32 study covers the application window only. PIC and Teensy require external memory review. Signature matching cannot distinguish Uno from Nano, and the RP2040 name cannot establish board variant.

The regression suite checks profile matching, missing or invalid observations, current limits, project persistence and synthetic matching and changed files. The browser test introduces a boot byte mismatch and verifies the offset in the banner, CSV and JSON. Memory comparisons are session-only. Neither the boot configuration nor actual electrical operation is verified on a physical board.

## Device comparison

Tests exercise firmware plan differences, independent missing and zero values, stale device checks, simulated serial metadata, Modbus RTU and TCP requests, duplicate addresses, damaged replies, archive import and comparison ZIPs. The USB hint identifies an adapter model only. A matching project key or banner cannot establish physical identity.

Modbus checks one read per mapped address per capture for functions 01–04. The request must match the applied map. Reply checks include RTU CRC or TCP transaction and header, unit, function and data length. A reply alone cannot establish an RTU address. Captures preserve the supplied pairing. No live Modbus connection, setting restore, flash operation or equipment qualification is provided by this view.

## Motor and spindle studies

The motor comparison changes pulse format only. Torque reserve multiplies configured demand. The servo chart samples a unity-gain second-order step 241 times with underdamped, critically damped and overdamped solutions. Settling is the first sample after the last excursion beyond ±2%. It excludes the motion simulator's feedback delay, plant dynamics and quantization.

Spindle frequency is target rpm × motor-to-spindle ratio × rated Hz / rated motor rpm. The synchronous speed check uses 120 × rated Hz / poles. The model scales ramp times by the target fraction of maximum frequency. It excludes changing slip, load, acceleration limits, flux weakening, minimum-speed cooling and vendor-specific offsets. Readings are manually entered observations with no hardware authentication.

Tests cover legacy studies, independent tolerances, torque reserve, reference scaling, invalid ranges, pole checks, ramp times, damping cases, persistence and export. No physical servo loop or VFD has been tuned or certified.

## DC distribution

The model sums applied field rows separately from drive DC input currents. Supply reserve is common to both budgets. Each branch checks its entered load against a terminal rating and estimates voltage drop using 2 × 0.0175 × one-way metres × amperes / copper area in mm² at 20 °C. Conductor estimates exclude slack, shared returns, contact losses, thermal derating and transient loads. This model cannot determine conductor ampacity, physical routing, fault protection or suitability for installation.

Tests cover unknown loads, block rollover, field reserve overload, excessive drop, terminal overload, malformed settings, escaping, legacy defaults and unified export. Browser coverage checks filtering, project persistence, XML parsing, lead counts and supply totals.

## Machine profiles

The regression suite evaluates all seven targets for each of 24 industry examples, checks default allocations and exercises malformed presets, duplicates, voltage limits and axis capacity. Browser tests cover search, board selection, persistence, JSON transfer, ZIP consistency and wizard handoff. The controller table models the base pin pool and reports expansion separately. Programming paths are reference information. No physical controller, tooling, power supply or safety circuit has been qualified.

## Unified workspace

The workspace combines engineering and project reviews. Findings are grouped by editor and filtered by the selected route. The suggested action prioritizes holds, outdated records and review items. Route selection changes navigation only. Export includes every applicable stage.

A stage record stores a note, a timestamp and checksums of selected project settings and dependencies. A changed checksum asks for renewed review. These checksums cannot authenticate evidence. Progress counts current review notes independently of pending issues. Unapplied editor drafts, live captures and external files remain outside the workspace checks. The handoff uses the saved project data in memory, including applied changes. Simulation reports and the CAM sheet drawing do not authorize fabrication, installation or machine operation.

## Live controller monitor

The Windows serial bridge enumerates local COM ports and matches available VID/PID hints to the USB inventory. Each user-confirmed receive session uses 8N1 with handshake, DTR and RTS disabled. Opening a port may still reset hardware. No queries, movement commands or settings are sent. Only one receive session runs at a time. Leaving the view requests cancellation. The native smoke test checks the receive cap and cancellation using a memory fixture.

The editor checks request token, port, baud, duration and batch offsets. The parser accepts up to 32 KiB and 4,096 lines. Incomplete records wait for a boundary during capture. Batch timestamps describe arrival on the host. They cannot establish controller timing, encoder accuracy or actual machine state. A missing banner leaves identification uncertain. Parameter comparison uses shared settings from a matching saved project snapshot. Device identity, physical adapter behavior and communication with real controllers require separate bench verification.

## Deployment rehearsal

The model compares a repeated baseline, the predicted deployment and a separate recovery readback. It assumes erased application padding (0xFF). An update retains the boot region. A fresh plan requires erased baseline bytes and, for a nonzero reserve, a full boot-region BIN. AVR reserves occupy the end of flash. STM32 reserves occupy the start. The RP2040 window assumes 2 MiB of external flash. The ESP32 window is a plaintext 1 MiB application partition model with relative offsets.

The tool checks supplied metadata and bytes. It cannot verify whether captures came from independent reads, confirm actual boot straps, authorize a firmware image, verify flashed hardware or establish recovery of non-flash state. Generated ELF files are for offline analysis. Resolve discrepancies with the exact board documentation. Reports exclude binary images. The original backup archive is unencrypted and should be protected accordingly.

## Controller I/O

The digital mapper allocates outputs before inputs and reserves motion pins, board locks, integrated ports, applied sequence pins and selected programming buses. It uses the existing board pin pools. These lists cannot account for every board revision or accessory. Ladder-derived sensor and relay assignments are examples. Use the applied field rack to review device types, module polarity, channel loads and supply demand.

Idle and active readings are user records. The screening bands are 0–10% for low and 90–100% for high relative to nominal logic voltage. Check actual input thresholds, transient protection, biasing, isolation, startup and fault behavior separately. The schedule identifier detects accidental changes and provides no authentication. A generated adapter or a matching replay provides no assurance about physical wiring or machine safety.

## Industrial PLC studio

Each 100 ms scan records the input conditions encountered in network order. The contact monitor preserves those intermediate values even when a later alarm clears all output coils. Edge navigation uses the resulting tag state after alarm suppression. The single-acting valve diagram illustrates the existing discrete station model. It does not calculate air flow, pressure dynamics or emergency braking.

The C99 module takes a packed input byte and acknowledgement flag. A caller must zero the state before the first scan. Replay resets state between the nine scenarios and checks all 32 tags, four timers and four counters against simulator traces. It does not test acknowledgements, physical timing or electrical interfaces. Target compilation produces relocatable objects only. A matching replay establishes agreement with the simulator and cannot certify a machine.

## Sensor cycles

The model samples virtual inputs every 50 ms before issuing outputs. Stock arrives after two feeder scans. Feed advances by speed divided by 20 in millimetres until the mark is confirmed. The mark includes its leading edge and excludes its trailing edge. An unexpected exit can stop a missing-mark run before the timeout. Each wait permits confirmation on its deadline. Clamp stroke and spring return use the same interval. Only a confirmed exit increments the count.

Guard, air, clamp feedback and stop tests interrupt the first piece halfway through its timed work. Alarm scans clear outputs immediately. Work steps represent timed outputs only. The model assumes a single sheet, ideal movement and switches, and no residual energy. It does not execute project ladder logic, certify safety functions or generate deployable controller code. Validate physical response and restart behavior separately.

## 3D commissioning

The viewer replays virtual motor and encoder samples from the digital twin and the PLC scan model. A swept square tool footprint intersects an axis-aligned fixture along each linear XYZ segment, including the initial position. The tip is measured above the bed. The shaft extends upward. Contact clips the displayed path and clears simulated outputs. Trace endpoints retain the original full scan for diagnosis.

The model does not check rotary geometry, clamps beyond the single fixture, the gantry itself, stock removal, deviations within a scan or braking dynamics. Firmware cases use the independent sequence simulator. Scene imports contain settings only and rerun against the open machine. No hardware connection is needed. Verify physical clearances and protective functions independently.

## Build manager

The compiler handles generated memory-only C programs. Device-specific GPIO, startup, safety logic and production firmware installation are outside this workflow. The Windows PATH scan checks filenames only. Presence cannot verify the compiler version, dependencies, trust or usability. The operator must independently select a trusted local compiler. Compiler diagnostics use text patterns and can miss messages.

An ELF must match the analysis recipe and target layout. Static memory checks cannot establish runtime stack or heap use. Image comparisons cover program bytes only. CRC32 and source IDs are change indicators and do not authenticate files. History records contain settings and optional size and CRC measurements. Regeneration depends on the current project and generator. Retain the original source, build ZIP and project separately.

Recovery references are operator-provided notes. Missing or rejected evidence remains visible in the report. Firmware parameter drafts are separate from the generated simulation. No automatic flash, erase or restore operations are provided.

## Firmware parameters

Pulses/mm are command pulses per motor revolution multiplied by motor revolutions per output revolution and divided by travel per output revolution. Stepper command pulses use full steps times microsteps. Servo inputs take command pulses directly. The GRBL template checks a 30 kHz planning ceiling. The editor compares entered rates against available drive studies. A valid draft is not evidence of controller compatibility.

GRBL outputs are a settings list for review. FluidNC axes omit physical pin assignments and motor driver definitions. Verify the suggested homing sequence, machine coordinates, switch polarity and direction in the board file. Marlin output assumes millimetres, converts M203 to mm/s and leaves extruder settings untouched. Check build-specific macros, homing bump divisors, hard-limit enforcement and endstop plugs manually. No complete firmware build, EEPROM writes, homing commands or hardware tests are supplied by this editor.

The version archive holds numeric drafts and labels. Diagnostic snapshots compare only overlapping parameters and cannot verify units or infer missing settings. Back up the project before importing history.

## Controller diagnostics

The Windows application combines present USB parent nodes with registry hints for enumerated serial ports. Registry records can be stale. Adapter IDs may be shared. USB problem codes do not prove endpoint health. Manual port verification remains necessary. Windows capture uses the existing confirmation dialog, 8N1 and a 2, 5 or 10 second receive window. No active discovery commands or configuration writes are performed.

Firmware recognition is heuristic. A snapshot contains selected reported numeric fields only. It cannot restore firmware, EEPROM or machine settings. Partial logs, tool-specific settings and differing reporting units can make comparisons incomplete. Inspect firmware versions, device identity, axis scaling, physical wiring and interlocks separately. Training data and simulated bridge tests cannot establish hardware compatibility. Standalone diagnostic reports omit raw log bodies. Existing Controller link data in full project exports can include raw logs.

## Commissioning suite

The dashboard combines existing engineering review tasks with consistency checks on applied configurations. Open items can include pending and external work even when configuration findings are zero. Phase notes compare selected phase, upstream and shared configuration data. A change flag is a reminder to review the note. It cannot certify completeness or detect every change.

The shared scan samples virtual field inputs and evaluates the selected ladder once. Panel values and simulated Modbus reads use that same state only when the sources match. Station replay is independent. An open output preserves the logical request. No physical equipment, firmware execution or live bus is part of that scan. Firmware sequence checks, motion profiles and automation scenarios run as separate simulations. Real safety, wiring, machine limits, response timings and commissioning require independent verification.

## Motion drives

Only positive linear moves from rest to rest are modeled. The smallest feed-to-stroke and acceleration-to-stroke ratios constrain a shared trapezoidal or triangular progress curve. For A and B, check travel independently. Playback uses a fixed preview duration. The timeline reports simulated seconds.

The sizing estimate evaluates the configured acceleration and feed separately. Effective travel per motor revolution is screw lead or belt pitch times teeth, divided by motor revolutions per output revolution. Torque includes translating mass, external opposing force, optional upward gravity and motor rotor inertia. Torque availability is a user input. Speed and acceleration ceilings have no safety factor.

The encoder model delays the rounded command and quantizes it to encoder counts. The maximum reported error uses 201 samples during the move. Real peaks can be missed. Open-loop axes have no feedback prediction. The simulation omits servo dynamics, resonance, jerk limits, brake behavior, compliance, thermal limits, drive electronics and other rotating inertia. Confirm all actual torque-speed curves, travel, controller throughput and independent safety functions with qualified personnel. No tuning data is sent to hardware.

## Machine I/O

The virtual rack models signal direction, nominal interface type, terminal uniqueness, entered simultaneous 24 V loads and a common per-channel digital output limit. Load examples are placeholders. Control signals are independent of the MCU pin study. No physical driver, sensor, safety circuit, or relay is controlled. The diagram omits power and return wiring.

The virtual PLC samples mapped inputs every 100 ms of simulated time. Unmapped inputs are false. Analog values use 0–10 V or 4–20 mA linear scaling. An AI threshold sets a bit. AO uses low scale (including 4 mA on current loops) or one selected high level. An open input reads false regardless of device behavior. An open output preserves the request and displays OPEN. The simulation cannot establish safe failure behavior.

Verify real part specifications, input thresholds, reference potentials, isolation, inrush, thermal derating, inductive suppression, short-circuit protection, return paths and independent safety functions before any hardware work. The exports are conceptual studies only.

## Modbus studio

Offline single-point reads only. Each poll takes a 100 ms virtual PLC step and generates one exchange per mapped signal. Bit tables use the PLC bit, including the done flag for timers and counters. Word tables use unsigned 16-bit values, timer milliseconds or counts. The virtual responder shares the configured mapping. Injected faults affect responses only. No hardware timing, automatic discovery, writes, multi-register formats or live communications are implemented.

The decoder checks RTU CRC or TCP transaction, protocol and length fields, then unit, function, byte count and data shape. These checks cannot certify device identity, wiring or the meaning of an address. Export retains up to 500 exchanges and 500 virtual scans. Pasted frames stay outside the export.

## HMI designer

The operator panel has no device connection. Buttons affect only I0–I7 in a local simulation. Replay uses Automation studio frames and cannot write inputs. Missing writers are flagged. Labels and input meanings need review whenever the ladder changes. The alarm banner and output inhibition belong to the virtual model and provide no physical protection.

Manual sessions keep the last 500 scans and 100 alarm events. Replay exports through the selected frame. Only layouts persist in projects. Timing depends on browser scheduling and input events. Verify physical controls, safety functions and wiring independently.

## Automation studio

The four preset studies use a common single-item mechanism with different timing and station labels. The regression matrix covers a normal batch and eight fault injections per preset. It also tests project logic with a forced conveyor request, a removed sensor conflict check, short timeouts and a trace exceeding 500 scans. The stop checks use the virtual PLC engine's automatic alarm suppression. They cannot validate physical interlocks or an OEM controller. Sensor changes are sampled at 100 ms intervals. Transient interlocks recover after alarm detection so the test can check that the alarm remains latched. Mechanical motion freezes on an alarm. No restart sequence or physical stopping distance is modeled.

## Machine setup wizard

Tests generate and validate the 225 default projects, exercise seven controller profiles and check the 28 combinations of two through five linear channels. The browser exercise covers folder-gluer setup, pulse scaling, unsupported microstepping, pin capacity, custom virtual timing, ZIP contents and reopening the saved brief. A valid project is evidence of software consistency only. No physical device, high-power output, angular axis, multi-axis synchronization or OEM protocol was qualified. Verify driver carrier ratings, actual timing and interlocks separately.

## Multi-controller file diagnostics

Synthetic browser tests use independently constructed STM32, ESP32 and Pico files. They cover altered payloads and digests, invalid offsets, vector errors, out-of-order UF2 blocks, damaged boot2 CRC, mismatched readback size and address inspection. The STM32 check assumes a standard vector table at flash base. RP2040 assumes standard boot2 and vectors at offset 256. ESP32 uses an operator-specified offset and header capacity. The parser does not establish partition boundaries, validate every peripheral constraint or authenticate the source. Standard SWD and serial adapter IDs provide hints only. Physical probes and production firmware have not been qualified.

## Read-only AVR bring-up

The Windows capture path accepts a fixed choice of m328p or m2560 with USBasp and read-only memory operations. AVRDUDE is selected by the operator. ISP resets the target. Windows smoke tests exercise fixture guards and synthetic read lengths and signatures. No connected hardware was used in release testing.

Browser tests use a simulated bridge and synthetic captures. They cover unit binding, checksum rejection, EEPROM differences, update comparison and ZIP contents. The recorded time comes from the host clock. Unit identity is operator-supplied. A lock indication, inconsistent fuse values or an unexpected clock requires independent inspection. Erased-looking bytes alone cannot prove a chip is new. BOOTSZ sizes are in bytes. Boot contents are preserved conservatively even when reset points at the application. Only contiguous application HEX is supported.

## Controller integration and C replay

The test matrix runs seven controller profiles across seven scenarios with permuted bank bits and active-low channels. Host C checks state, stage, cycle and predicted output against the browser model. A browser case introduces a deliberate output discrepancy and checks the C exit code. These comparisons exercise generated logic with synthetic traces. They cannot establish electrical compatibility or the origin of supplied samples. The pin schedule is limited to modeled pin pools and exclusions. It does not validate custom routing, all alternate functions, boot states, analog behavior or safety circuits. Verify the board separately.

## Unified engineering review

The workspace computes applicable phases from applied project records and prioritizes holds independently of a checkpoint. Changes use CRC32 comparisons of selected settings, including board studies, firmware records, inspection records and bench summaries. These comparisons are neither audit signatures nor a complete project diff. Keep independent revision history. Project copies also copy operator records. Repeat checks before using a copy for another physical unit.

The catalog test exercises all 225 defaults. Browser coverage uses a simulated USB response, synthetic AVR dumps, an intentional mismatch, a changed board revision and a guard issue. This checks software behavior only. No additional physical programmer, commissioning or machine control capability is certified.

## Programmer discovery and diagnostics

Windows Configuration Manager enumerates present USB parents with VID/PID instance paths. Child interfaces, driver versions, electrical faults and firmware are outside this inventory. Identical models are grouped by ID. Replacing a device with an identical model and status may be invisible. Imported JSON is untrusted evidence. Log matching covers selected English phrases and cannot certify success. Browser tests use simulated scans. The Windows smoke test calls the real inventory API. Physical probe behavior remains unverified.

## AVR deployment evidence

The file comparison models 128-byte pages on ATmega328P and 256-byte pages on ATmega2560. Tests cover both flash sizes, wrong signatures, incomplete dumps, checksum errors, gaps, overlapping data, protected-region differences and full recovery comparisons. The browser exercise uses synthetic bytes and checks exported hashes independently. A shared signature cannot distinguish the two 328P boards. External HEX has no trusted target binding. The tool cannot tell whether two files came from the same device or whether an operator reused a backup as a readback. No physical programming, fuse changes, recovery or commissioning was validated here.

## Production planning and single-board review plots

Sample verification with KiCad 9.0.2 and Gerbonara 1.6.3 matched 1,305 copper features, four outline segments and 205 drill hits in a four-layer DIP study. Both mask files matched 186 modelled pad openings each. This comparison tests export geometry only. It cannot validate part selection, tolerances, production tooling, thermal behavior, safety or physical performance. The quality journal is editable project data. It is unsuitable as a signed release record. A hold does not suppress review plots. Confirm all inspection evidence independently.

## PCB routing and manufacturing preparation

A separate two- or four-layer routing trial can now be exported from the integrated study. The router flags disconnected islands and copper spacing before any zone fill. The internal screen omits solder mask, actual component geometry, creepage, high-current thermal and impedance analysis, and loaded electrical performance. Minima and trace lengths refer to modelled geometry. A successful trial does not certify a board.

The KiCad 9.0.2 checks on a three-axis AVR engineering sample found no schematic parity issues. With 0.25 mm signal tracks, 0.5 mm power tracks and 0.2 mm clearance, two layers left four unconnected items across two nets. Four layers connected all pads on that sample. Re-run ERC and DRC for every revision and after any zone changes.

## Integrated DIP studies

The integrated project is unrouted. Body checks use provisional rectangles and a 3 mm edge margin. Net highlighting draws direct logical links. Review programming bus sharing, MCU support networks, speed grades, regulator requirements, module and connector orientation, current sensing, reverse protection and isolated field returns. The rule checks cannot establish signal integrity, electrical safety, creepage or standards compliance.

KiCad 9.0.2 opened five-axis ATmega328P and PIC16F887 samples. The checker reported zero schematic-to-board parity issues after aligning unconnected pad names. The samples still had 162 and 161 unconnected items respectively. Passive generic symbols limit the coverage of electrical rule checking. No fabrication or physical hardware validation was performed.

## Custom controller wizard

Component checks use nominal profiles and user-entered ratings. Verify transient limits, module thermal derating, regulator capacity, grounding, EMI, power sequencing, isolation and independent protection separately. Placement ranking is a geometric estimate. Dashed links are logical connections. The signal carrier excludes active devices and power distribution. Generic footprints and quotes require part-level verification. Independent engineering review, completed routing, ERC, DRC and fabrication checks remain necessary.

## Machine assistant

Deterministic review of applied project data. Simulated axis faults cannot detect real wiring conditions. The assistant highlights recorded safety issues, controller conflicts, missing commissioning readings and maintenance reminders. It cannot detect unreported hazards or certify a machine. Applied inspections can become outdated after configuration changes. Review their original scope before using the exported history.

## Controller link

Receive-only, bounded ASCII capture and offline GRBL 1.1 XYZ review. The browser tests simulate the Windows bridge. Port enumeration, device resets and electrical behavior require physical bench validation. Windows USB registry hints and firmware strings cannot establish board identity. Frames show controller reports without independent motor or sensor measurements. Logs may start or end mid-record. Check source reports before using partial snapshots for comparison. No controller writes or restoration.

## Firmware blocks

The call list expands to at most 16 timed stages from up to eight non-recursive routines. The simulator uses the project's axis settings or illustrative defaults. Each coordinated move begins and ends at rest. Repeating a program requires returning to zero. Timing uses the existing scan engine and a maximum 4,000-scan budget. Abort scenarios affect virtual outputs. They do not model physical braking. The generated C carries no trajectory or motor pulse generator. Fault injection occurs in cycle one. Memory figures require an ELF with the matching build identifier. Stack, heap and peripheral behavior require separate measurement.

## Development dashboard

The setup wizard creates example records on a project copy. Its drive comparison covers two nominal component limits. No observations or commissioning approvals are inferred. The axis trial uses a virtual stroke, independent of the applied controller program. The dashboard gives cabinet links precedence over the twin for these trials. Open or stale studies require separate review. A recorded or simulated step indicates available evidence only. Extract the complete archive and check unavailable reports in Handoff.html before using its contents.

## Motherboard routing

The two-face router grows each net on a 0.5 mm grid with 0.25 mm tracks and 0.8 mm vias drilled at 0.4 mm. These are illustrative geometry assumptions. A second pass reconstructs touching copper on each face, including through-hole links, and checks a 0.2 mm different-net gap. Each bypass distance is a straight line between the MCU supply pad and capacitor supply pad. The 6 mm screen cannot assess bypass loop impedance. J2 uses a custom sequence. Link checks do not establish compatibility with a programmer cable. Rail continuity does not establish current capacity. No thermal, impedance, insulation or physical verification is included. All manufacturing remains blocked.

## Fresh-chip studies

Nine controller profiles share a programming plan and manual observation checks. The ATmega328P DIP-28 and PIC16F887 DIP-40 studies use generic through-hole geometry and passive schematic symbols. Unassigned pins are marked unused for the study. Analog references, actual package, decoupling, oscillator stability, supply sequencing, programmer isolation, protection and boot configuration need independent review. The source PCB has open nets by design. The separate Trial PCB may contain unresolved connections. KiCad schematic checks cover connectivity only. The DIP packages are standalone design alternatives and may differ from the fitted controller package. No physical tests, device writes or compliance assessment are performed.

## Signal carrier routing

The two-face grid search uses 0.25 mm tracks and through-hole junctions without vias. Its gap screen compares other-net tracks on the same face and through-hole pad outlines on both faces. It omits board-edge, hole, mask, thermal and voltage-specific limits. Clearance is a review threshold only. The automatic ranking may prefer an open route to one with gap findings. Individual trial layouts can contain opens. Inspect Study.json and check both projects independently in KiCad. The passive schematic excludes MCU internals, drivers, power and protection. No physical board validation is claimed.

## Harness planning

The two-dimensional signal study models a single side trunk and one duct per rail. Shared centre lines are intentional. Lengths use ideal corners, device centres along the top edge and user allowances. Duct counts provide a planning warning only. No conductor sizing, depth, bend allowance, physical continuity, safety validation or cable fill calculation is included. End styles are provisional. Never fabricate from these estimates.

## Cabinet planning

The layout uses two-dimensional footprints on horizontal rails and an illustrative 15 mm planning border. Neither clearances nor cabinet dimensions establish electrical compliance. The drive budget uses entered DC demand with a percentage margin, without dynamic transients or simultaneous inrush. The diagram covers base signal groups only. The twin receives only STEP, DIR and limit assignments. Review open findings even when a trace finishes normally. Independent engineering is required for all physical hardware.

## Digital twin

Regression coverage includes linear and rotary axes, mismatched scales, lost steps, disconnected and crossed wires, pull-up contact behavior, frozen encoders, stalled motion, PLC contact loss, trace export and stale settings. Position is sampled every 100 ms. Activity indicators aggregate step counts. A travel or following-error trip is detected after that sample. Simulated inhibition assumes no coast or restart. Limits model contact events separately from numeric travel bounds. No forces, electrical delays, collision geometry, hardware interlock certification or physical stopping behavior are inferred.

## Multi-architecture builds

The ARM and Xtensa builds link a test program and zero-initialized RAM segment using analysis.ld. Only matching memory windows, ELF machine type, entry, permissions and build ID are accepted. CRC identifiers detect stale settings and provide no authentication. The desktop adapter tests run on the host. No instruction-set emulator or physical device is used. The timer and UART estimates exclude oscillator tolerance, interrupts, queuing and driver overhead. Actual usable RAM, flash partitions, device startup and safety circuits require independent engineering.

## Embedded build

Regression tests link all three AVR profiles, compare ELF load data with avr-size and avr-objcopy, and replay the memory adapter with a host compiler. Flash includes initialized data. SRAM includes initialized and zero-initialized storage. Budgets account for address gaps and user reserves. Other memory regions and discontinuous flash are rejected. The importer expects a matching Omega program identifier, not a signed image. ELF files are stored as data and never executed by the app. Only select a compiler from a trusted installation.

## Sequence firmware

The desktop verifier compares C99 output, state, stage and cycle against generated scan vectors. Tests include all nine illustrative profiles and an intentionally incorrect expectation. AVR builds check compilation of the logic as an object file. These checks cannot verify real clocks, I/O wiring, device scheduling, interrupt contention, motor behavior, stopping distance or functional safety. The guard and stop are virtual signals.

## Guided builds

The build overview recomputes the current route and records from applied project data. Simulations check logical sequences, including station sensor loss, under idealized conditions. The fixed training PLC may miss wiring faults. Physical stop distances, OEM safety logic and actual firmware remain unverified. Archived readings and reports may be outdated. Check Review.json and the underlying measurements before relying on them.

## Board studio

Tests exercise nine module profiles with two to five axes. The five-axis ESP32 case must reject an all-pull-up configuration. A simulated conditioned input permits a separate allocation test. Placement checks cover generic pad geometry, margins and mounting keepouts only. KiCad exports represent connectors on an unrouted signal carrier. The system drawing omits electrical details. Power stages, regulator design, return paths, electrical isolation, fusing, housing clearance, boot state and EMC need separate engineering and physical verification.

## Controller program

The 100 ms simulation models sequential stages, Boolean sensor gates and one output at a time. Motion uses a shared normalized profile with scan-rounded duration. Regression cases exercise two through five axes on nine controller profiles and verify the position stays fixed when a guard, stop or conflicting request interrupts a move. Tests exercise the four stock and mark combinations independently of the user-selected scenario.

Virtual faults freeze simulated position immediately. Real stopping distance, inertia, latency, axis coupling, fixtures and collisions are outside the model. The diagram and spare pin counts do not verify electrical compatibility or safety integrity. Copied PLC gates require external stage requests. No downloadable motion firmware or device control is added.

## Maintenance records

The project journal replays transactions to derive stock, meter totals and due work. Tests cover leap days, hour and calendar thresholds, service resets, low stock, closed faults, incompatible calibration snapshots and older equipment notes. Time comes from the computer calendar and user readings. No live telemetry, background alerts, shop-wide inventory reconciliation or automatic diagnosis is provided.

## Commissioning

The software compares supplied measurements with technician-entered tolerances. It checks axis direction, travel, scale, home and reversal data, limit transitions and XY geometry. A settings comparison covers mapped GRBL XYZ parameters only. Checklists are self-reported. The record does not establish metrological traceability, compensate for thermal effects, measure rotary axes, validate safety functions or certify machinery. Reference instruments and independent physical verification are required for actual acceptance.

## Firmware studio

The browser and nine generated host C++ fixtures run the same scripted input transitions. CI compares the event traces. Pin checks cover logical assignments and known board constraints. They cannot verify actual wiring, pin multiplexing or peripheral timing. Image review checks supported file structure and assumed flash ranges. A matching payload does not verify board identity, boot settings or firmware provenance.

## Controller wizard

Tests cover two to five axes, nine board profiles, two assumed switch polarities and five injected homing faults. The ATmega328P tests decode each generated polling loop and check every combination of switch levels for the tested maps. CI independently assembles eight reference images with GNU AVR binutils and compares bytes. This tests digital logic only. Physical timing, mechanical travel, boot settings, programming and recovery on a device remain unverified.

## Station simulation

All 225 templates have a default virtual transfer sequence. Tests check scan counts, active coils, conflicting selections and missing stock. The 2D view checks overlapping symbols only. It models one workpiece and assumes instantaneous sensor response. Transfer timing comes from the offline sequencer. No physical verification or controller deployment is included.

## Software checks

| Area | Verification | Boundary |
| --- | --- | --- |
| Planning | Node regression suite covers all 225 templates, 20 worked examples, reports and project validation | Generic catalog entries do not establish manufacturer compatibility |
| Geometry | DXF unit conversion, SVG page scaling, CSV headers and mixed-row bounds have dedicated regressions | Check physical scale, coordinate orientation, clipping and layer assignments with a known drawing |
| Exchange | Chromium imports a 100 × 50 mm drawing, exports layered DXF and reopens it with width and Score layer preserved | CAD export approximates curves and includes visible Guide geometry |
| Signal carrier | Run node tools/board.cjs dist in a prepared build, then python tools/check-carrier.py dist with KiCad CLI 9. Compare 2–5 axis schematic nets, PCB pads and harness endpoints after swapping pins and moving headers. | Unconnected pads and missing Omega library warnings are expected. Placement checks use rectangles and circular keepouts. The budget uses entered loads and omits transients. |
| Routing study | The same KiCad check compares the track draft with the reported open count and flags unexpected DRC findings. The four fixtures cover 70 branches and three pad patterns. | Fixed 0.25 mm tracks, 0.5 mm search grid, two faces, no vias. One retry prioritizes open branches. No impedance, EMI, thermal, current capacity or fabrication checks. Independent DRC is required for every layout. |
| Fresh-chip wizard | Test programmer and reference mismatch, malformed and duplicate register rows, calibration invalidation, reordered HEX records, extra, missing and changed bytes and UF2 differences. | Interface family checks use profile assumptions. GRBL comparison covers the Uno XYZ worksheet only. No programmer detection, physical readback, signature authentication or verified circuit design. |
| Firmware builder | Check controller CSVs, pin swaps, fixed pins, limit observations, missing sections, identity conflicts and restored definition equality. | Checks are based on declared machine identity and saved files. No verified serial number, controller memory access, firmware compilation, HAL mapping or safe motion validation. |
| Cycle lab | Exercise every catalog example and reachable action/wait fault sweep. Check nested controls, later-pass injection, deadline equality, late signals, event cap, project round trips and unchanged CAM sequence. | No PLC scan timing, continuous input monitoring, mechanical model, physical outputs or safety validation. Trace count represents executed Count blocks. |
| Machine studio | Test all catalog layouts and stock timeouts, diagram persistence, range and overlap checks, guard event, playback, harness selection, exported ZIP integrity and project content. | Two-dimensional diagram with virtual block states. No dimensional fit, PLC synchronization, real-time control, physical wiring validation or mid-event response. ZIP availability depends on project configuration. |
| 3D assembly | Exercise default timelines across all templates, each of the five contact pairs, initial contact, between-frame crossings, guard interruption, input timeout, settings persistence and report export. | Shared educational geometry and piecewise linear paths with smooth timing. No full mesh collision checks, dynamic forces, tool cutting models, deceleration or calibrated machine kinematics. |
| Station profiles | Check each family, print unit count, event phases, guard interruption, legacy offset defaults, out-of-range values, feed-height and lane contacts, project round trip and ZIP report. | Seven generic mechanisms for 39 related templates. Finishing checks cover incoming stock only. These models do not reproduce the geometry or tolerances of any manufacturer. |
| Persistence | The browser upgrade test loads 4.4.0 and 12.2.0 at the same origin, restores a draft, checks two revisions and imports a backup copy | Separate WebView2 installations, SQLite history migration and arbitrary past versions are not covered |
| Windows | The workflow builds a self-contained x64 app, launches WebView2, installs twice, compares the executable hash and checks an additional user file | This tests reinstalling the same version. The installer and executable remain unsigned |
| Controller studies | Simulated pins, signals, counters and alarms use software models | No connected motor, laser, press, cutter or production PLC has been tested |

## 2.4.0 verification boundaries

Tests cover voltage ranges, unsupported microsteps, minimum STEP timing, return voltage, polarity conflicts, firmware review parameters, stale records and v5 machine exchange. These checks use entered values and nominal IC limits. They omit carrier design, actual timing, electrical isolation, current and thermal measurements. No expansion outputs are modeled by the new base-channel editor. Physical commissioning requires independent verification.

## 2.3.0 verification boundaries

Tests cover finite buffer blocking, impossible transfers, shift boundaries, repairs spanning a break, accumulated cycle losses, cost arithmetic and exports. The simulation uses one fixed downtime window per station and a common repeating shift calendar. Blocked minutes count staffed time waiting to release completed batches. The steady bottleneck estimate includes yield and excludes downtime. Actual elapsed time is scenario dependent. Physical transport, stochastic failures, overtime, taxation and machine control are outside the model.

## 2.2.0 verification boundaries

Tests cover cycle timing, parallel setup, conversion between sheets and books, surplus, tied bottlenecks, queue counts, invalid ordering, import, exports and saving. The serial model supports 1–12 stations, 1–100,000 target units and up to 500,000 station cycles. It assumes unlimited buffers, constant rates and no material losses, blocking, faults, shift breaks or additional transfer time. The line simulator runs independently of PLC scans and performs no physical control.

## 2.1.0 verification boundaries

Tests cover all six finishing profiles, measurement validation, planning results, virtual PLC mismatches, report escaping, setup import and project archives. The sheet conveyor is a new independent catalog entry. The default PLC models abstract inputs and a lamp. It has no motion outputs. The simulations do not establish OEM compatibility, physical throughput or safety.

## 2.0.0 verification boundaries

Tests cover wizard entry, saved calibration samples, travel bounds, outdated records, escaped report text, diagrams, project archives and training PLC results. Readings are manually recorded. The report reconstructs the deterministic fault table when the saved configuration matches. It does not test a custom PLC, hardware, firmware or safety system. Controller worksheets and physical measurement checks require independent review.

## 1.9.0 verification boundaries

Tests cover paired motor swaps, separate limit assignments, fixed AVR pins, GRBL direction masks, LinuxCNC unit conversion, machine round trips and simulated faults with both contact types. The model assumes pull-ups and one base limit per axis. The 30 kHz planning cap is shared across both worksheets. No controller timing, HAL configuration, physical homing, gantry squaring or machine safety is verified.

## 1.8.0 verification boundaries

Tests cover declared target and observed ID mismatches, signal thresholds, ordered reviews, stale progress, private notes, image errors and report downloads. All observations are entered manually. The nominal logic rail is a conservative ceiling for this screen. No electrical measurements, fuse changes, hardware writes or physical commissioning are part of Chip setup. A file fingerprint establishes byte identity only. Manual review states refer to configuration inputs and do not approve an image.

## 1.7.0 verification boundaries

Tests cover resource types, duplicate and stale assignments, machine round trips, checklist changes, feed and travel bounds, triangular and trapezoidal moves and browser exports. The simulator uses independent joint limits with a common time profile. It omits kinematics, collisions, electrical loads, actual firmware behaviour and sensor feedback. Review records are editable notes. No physical controller, expansion board or commissioning procedure was verified.

## 1.6.0 verification boundaries

Tests cover shared and independent command counts, missing gantry channels, auxiliary quantities, price arithmetic, machine format 2 exchange, service dates, project backup round trips and virtual PLC timing and alarms. Tests do not establish electrical capacity, motor synchronization, real homing, pneumatic response, interface compatibility or safe operation. The diagram and component counts represent requirements for review. A recorded inspection is a user entry only.

## 1.5.0 verification boundaries

Tests cover all three builder machine types and nine controller studies, including both contact types, virtual alarm latching, acknowledgement and undetected contact faults. The browser suite exercises wiring selection, pin restrictions, training PLC scans, stored GRBL fault messages and machine-file import without replacing saved projects. A valid equipment file establishes only a consistent software record. No firmware binary, physical pin, controller, motor or safety function was validated on equipment.

## 1.4.0 verification boundaries

The visual editor uses the linear program reviewer for generated simulation blocks. Tests exercise all four block types, multi-pass depth, exclusion zones, stock and feed limits, simulator export and project persistence. These checks do not model dynamic acceleration, deflection, electrical interfaces or actual motion. Firmware inspection tests use small HEX images and synthetic UF2 blocks. No firmware file was flashed and no machine was commissioned.

## 1.3.0 verification boundaries

The Windows launch check exercises factory-profile and blank-memory validation using synthetic readbacks, including missing and changed bytes. Linux CI compares the switch diagnostic export with assembled AVR source. Browser checks cover motherboard setup, comparison with a settings report, saved worksheet inputs and a drill array. No tests operated USBasp, exercised a physical chip, installed GRBL, validated a motion controller or commissioned a machine.

## 1.2.0 CNC programming scope

Software tests cover simulated first projects for three machine families, axis calibration arithmetic, GRBL settings import and restricted linear program review. The wizard has no command transport. The checker assumes stock-aligned coordinates, explicit motion, straight rapids and an existing machine record. It cannot establish safe operation, certify G-code or measure a physical machine.

## 1.1.0 checks and limits

The regression suite checks carton dimensions and layers, inventory exclusions, multi-sheet archive validation, pin profile import, connector mapping and GRBL log parsing. KiCad schematic netlists are compared to the two- through five-axis connector pads. The carrier designs remain unrouted, with unconnected pad and custom footprint library warnings. Mounting holes do not imply mechanical fit.

Windows serial capture is experimental. The automated checks exercise pasted status logs without any serial hardware. No manufacturer profiles have been commissioned. Never open a port connected to operating machinery.

## 1.0.0 recovery checks

Browser tests cover blocked draft writes, draft download, damage to one library record, read-only protection, confirmed repair and retention of the original data. The repair archive uses the same local storage as the library. Keep an external copy. Profile deletion, concurrent edits and recovery of unreadable records are outside these checks.

## RC2 audit findings

- The planner had a separate DXF reader that ignored unit declarations. Both import routes now share the planar reader, which converts inches, centimetres and metres and rejects unsupported units. Files without units still assume millimetres.
- Mixed-row optimization could return only a piece count when the best layout exceeded 5,000 slots. It now retains the regular grid when an explicit mixed layout would exceed that limit.
- Imported projects could refer to an unknown tool preset. Validation now rejects it before CAM review.
- Simulation review previously planned the same moves twice. It now checks the selected format against the motion already calculated. Multi-operation exports reuse each step's validated motion.
- Unsupported SVG transforms and styling are rejected. SVG shapes with explicit physical dimensions and a matching viewBox are scaled before transfer. Documented unit assumptions still require operator review.

## Outstanding production requirements

Before any separate production deployment, qualified engineers must verify the specific model and controller documentation, electrical design, independent safety functions, interlocks, limits, fixtures, tooling, material behavior, post-processor output and actual hardware response. The simulator cannot establish safe motion. Do not send training files to equipment, fabricate the experimental boards or treat virtual PLC signals as safety functions.

The isolated AVR LED bench wizard is a separate physical flash operation. It can erase chip contents. This release assessment does not verify flash hardware or authorize bench testing on installed controllers.

## Reproduce

Run the source build and tests in README.md. To repeat the browser migration test, pass a local copy of the 3.1.0 Omega.html from commit 44c90b3f3ae5bc3d45e8908ed54061e31a6f1baa to python tools/upgrade.py. The Windows release workflow records the build and packaging results.
