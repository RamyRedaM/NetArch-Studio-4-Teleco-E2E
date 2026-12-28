# Full QA audit

Date: 28 December 2026. Browser: Google Chrome on Linux.

## What was tested

| Area | How | Result after the fixes |
| --- | --- | --- |
| Every field of a node, link, zone and note | Changed alone, then compared in 18 outputs (files, tables, rules, calculations) | Every field reaches a report. None is ignored |
| Every Inspector field | Filled in the real interface, and only the intended value may change | 74 of 74 |
| Every button, menu item and dialog | 241 different buttons pressed one by one | No error. Only choices that were already active did nothing |
| Interface behaviour | Undo, notes, zones, merge, racks, versions, text language, trace picture, view settings, traffic flows | 62 of 62 |
| Damaged files, full or lost browser storage, typing in number boxes | 13 bad files and 3 kinds of storage loss | 19 of 19 |
| Rules | Each checked rule just outside and just at its limit, and its automatic fix | Pass |
| Wizard | All 64 combinations of answers for every technology | No design with an error |
| Random sessions in the engine | 60 sessions of 60 actions | Pass |
| Random sessions in the browser | 20 sessions of 110 actions, then undo all, redo all, reload | Pass |
| PowerPoint, PDF and Visio round trips | 18 templates and one 128-node design | 19 of 19 for each format |
| Earlier browser checks | v1.1, v1.2 and v1.3 suites | 93 of 93 |
| Engine tests (`npm test`) | 31 before, 43 now | 43 of 43 |

## Defects that were found and fixed

**Work could be lost or damaged**
- If the browser lost its note of the open project, the app started a new one. It now opens the project saved last.
- Undo after loading a template, an import or a blank canvas did not bring back drill-down canvases or the title.
- A version saved from one canvas was restored over whichever canvas was open.
- Editing a note with several lines joined them into one.

**Broken functions**
- The trace picture was never visible. It also could not be moved, and its shape was forced to 960 x 540.
- The 42U Rack tab ignored the start unit, site, data center and any rack other than RACK-01 and RACK-02.
- Version compare looked at four node fields only. It now compares every field of nodes, links, zones and notes.
- The text language (DSL) ignored zone removal and wrong types, dropped links to unknown nodes, and gave every new link the same address.
- Notes could not be dragged, and the delete button inside a note did nothing.
- Typing 75 into "Highest load" in the Capacity tab gave 100.

**Inputs that reached no report, or had no control**
- 33 project, node, link and zone fields appeared only in raw files. PDF, PowerPoint, Markdown and HTML now print them all.
- CSV had no links and 16 node columns. It now has every node field, and a second file for links. Both import back.
- New controls: element type, subscribers, network cards, software version, custom fields, optical budget, line color, link notes, zone details, note style, project code, confidentiality, snap, grid size, minimap and title block.

**Wrong or misleading results**
- Merging a design duplicated names and addresses. New elements could land on top of others or not know their zone.
- Deleting a zone left its nodes pointing at it. Dragging into a zone inside another one chose the outer zone.
- The duplicate address rule missed signalling, user-plane, IPv6 and link addresses, and the same address with another mask.
- VLAN words and node VLANs were not checked. With more than 100 links in a plane, automatic VLANs ran into the next plane.
- The MEF rule asked for CIR not above EIR. The two are independent, so it now compares CIR with the link speed.
- The O-RAN traffic flow also lit S1 and S6a links. Geo-HA reported success with nothing to duplicate.

## Not tested

- Microsoft Visio and Microsoft PowerPoint themselves, Firefox, Safari, and the browser's own save dialog.
- Containerlab labs were not started. Router commands were not loaded on a device.
- Call flows check signalling against the drawn links only. The capacity results are planning estimates.
- On the canvas, LLD link labels show VLAN. In drawings they show MTU. The tables show both.
