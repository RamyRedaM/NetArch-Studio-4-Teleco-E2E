# Roadmap

NetArch Studio grows in four phases. Each phase is released only when its features are tested, and the tool runs in your browser at [netarch-studio-e2e.ai.studio](https://netarch-studio-e2e.ai.studio), with no account.

| Phase | Theme | Items done | Status |
| :--- | :--- | :---: | :--- |
| [v1.1](#v11-trust-and-daily-editing) | Trust and daily editing | 16 of 16 | ✅ Done (December 2026) |
| [v1.2](#v12-real-network-data) | Real network data | 6 of 6 | ✅ Done |
| [v1.3](#v13-engineering-depth) | Engineering depth | 5 of 5 | ✅ Done |
| [v2.0](#v20-reach) | AI assistant and wider formats | 1 of 4 | 🔨 In progress |

Order and scope can change with feedback. Dates are not promised.

## v1.1: Trust and daily editing

**Status: done, December 2026.**

Fixes results that could mislead, and adds the editing tools that people expect.

**Fixes**
- [x] Auto-IPAM gives every node and link a unique address across the whole project, drill-downs included
- [x] Single points of failure are found from the paths that are drawn, not from a label alone
- [x] The Call Flow tab is now called Link Sequence, because it lists links and is not a signalling procedure
- [x] A clear warning when work cannot be saved in the browser
- [x] Moving a node or zone can be undone in one step
- [x] Undo always acts on the canvas where the change was made
- [x] Moving a zone moves the nodes inside it

**New**
- [x] Copy, cut, paste, select all and box select
- [x] Align and space evenly
- [x] Edit many nodes, and the links between them, at once
- [x] Project library: create, open, duplicate and delete
- [x] Save to the same file with Ctrl/Cmd + S, and open with Ctrl/Cmd + O
- [x] Automated tests for the engine (`npm test`)

**Update v1.1.1: new look**
- [x] Built-in IBM Plex fonts, so the tool looks the same on every computer
- [x] Deep violet top bar, with clear red and amber validation states

**Update v1.1.2: HLD-style icons**
- [x] Navy tile icons with white symbols for all 160 network elements, on screen and in exports

## v1.2: Real network data

**Status: done, December 2026.**

- [x] NetBox import and export: sites, racks, devices, cables, IPs and VLANs
- [x] Containerlab export, to turn an IP design into a runnable lab
- [x] Failure simulation: click a node or link and see what is cut off
- [x] Better automatic layout, with no overlapping labels on screen
- [x] Start wizard: pick technology, sites, vendor and redundancy, and get a first design
- [x] Tablet and phone view

## v1.3: Engineering depth

**Status: done, December 2026.**

- [x] Real call flows: 5G registration, PDU session, handover and VoNR, checked against the topology
- [x] Capacity calculator: subscribers and traffic in, link and UPF sizes out, fronthaul split 7.2x included
- [x] Optical check: export a design for GNPy
- [x] More validation rules, each with its standard reference
- [x] Guided tour and Arabic interface

## v2.0: Reach

**Status: in progress. Items are released one at a time.**

- [ ] AI assistant, optional and off by default: private on-device mode and connected mode (MCP server)
- [x] Visio (`.vsdx`) import and export
- [ ] Draft router configurations
- [ ] Nephio deployment templates

The AI assistant will write the tool's own DSL, and the standards validator will check the result before it reaches the canvas.

## Quality audit, December 2026

Done. This is extra work, not one of the 31 roadmap items. The full report is in [docs/QA-AUDIT.md](docs/QA-AUDIT.md).

- [x] Every field, button, menu and dialog tested, and about 30 defects fixed
- [x] Every input reaches the reports, and CSV carries nodes and links in both directions
- [x] Real rack elevations and a version compare that covers every field
- [x] 12 new engine tests, including 60 random sessions

## Draggable links, December 2026

Done. This is extra work, not one of the 31 roadmap items.

- [x] Drag any line or its label with the mouse, with one-step undo and a Reset line button
- [x] The line follows its boxes and is kept in every drawing export

## Not planned

Live network discovery and real-time co-editing need a server that holds or reaches your network data. Today designs stay in your browser, which is the main strength of the tool.

## Suggest something

Open an [issue](https://github.com/RamyRedaM/NetArch-Studio-4-Teleco-E2E/issues) and describe the task you are trying to do.
