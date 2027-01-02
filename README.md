<div align="center">

<a href="https://netarch-studio-e2e.ai.studio/"><img src="docs/logo/netarch-studio-banner.webp" alt="NetArch Studio logo" width="100%" /></a>

# NetArch Studio 4 Teleco & E2E Designs

**Online Telecom, IP, Optical & Cloud HLD/LLD Architecture Studio**  
Design, validate, automate, and export end-to-end **2G–6G, Open RAN, AI-RAN, vRAN, IP/MPLS, SRv6, IMS, and MEF 3.0** architectures directly in your browser — **zero installation, zero cloud lock-in, zero external dependencies.**

### [Open NetArch Studio: netarch-studio-e2e.ai.studio](https://netarch-studio-e2e.ai.studio)
<sub>Click the link to start designing in your browser. There is nothing to download or install.</sub>

<br />

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-0284c7.svg)](./LICENSE)
[![Open the tool](https://img.shields.io/badge/Open-netarch--studio--e2e.ai.studio-059669.svg)](https://netarch-studio-e2e.ai.studio)
[![Package](https://img.shields.io/badge/Package-ghcr.io%2Framyredam%2Fnetarch--studio-2496ed.svg)](#package-run-your-own-copy)
[![Element Library](https://img.shields.io/badge/SVG%20Elements-168-6366f1.svg)](#highlights)
[![E2E Templates](https://img.shields.io/badge/E2E%20Templates-18-0ea5e9.svg)](#all-18-built-in-e2e-architecture-templates)
[![Standards](https://img.shields.io/badge/Standards-11%20SDO%20Rule%20Sets-a855f7.svg)](#standards-compliance-coverage)
[![Stack](https://img.shields.io/badge/Built%20With-React%2019%20%C2%B7%20TypeScript%20%C2%B7%20Vite-334155.svg)](#local-development--build)

<br />

[Why NetArch?](#why-netarch-studio-pro) ·
[What's New](#whats-new-december-2026) ·
[Simulations](#simulations--engineering-checks) ·
[Scenarios](#telco--e2e-ip-scenarios-light-mode-screenshots) ·
[Templates](#all-18-built-in-e2e-architecture-templates) ·
[Step-by-Step Guide](#step-by-step-user-guide) ·
[Import & Export](#import--export-matrix) ·
[Roadmap](#roadmap) ·
[Package](#package-run-your-own-copy) ·
[Local Build](#local-development--build) ·
[License](#license)

<br />

![NetArch Studio Pro — 5G SA E2E HLD in Print-Ready Light Mode](docs/screenshots/01-5g-sa-hld-light.png)

</div>

---

## Why NetArch Studio Pro?

Telecom and IP architects routinely juggle disconnected Visio/Draw.io drawings, Excel IPAM sheets, PowerPoint decks, and manual standards checklists. **NetArch Studio Pro** unifies them into a single online engineering workspace that keeps your designs in your browser:

| Pain Point | Generic Diagramming Tools | NetArch Studio Pro |
| :--- | :--- | :--- |
| **Telecom & IP stencils** | Unstandardized shapes or paid packs | **168 built-in inline SVG stencils** (2D Flat & 2.5D Isometric) |
| **Interface & plane accuracy** | Manual line labels & colors | **Auto-inferred 95+ interfaces** (`N2`, `N3`, `N4`, `N11`, `Open-FH 7.2x`, `E2`, `G.8275.1`, `MEF E-Line`) |
| **Standards compliance** | Manual PDF cross-checking | **Live 11-SDO validation engine** with **1-click Auto-Fix** |
| **HLD ↔ LLD consistency** | Separate files that drift apart | **Single source of truth** with HLD/LLD toggle, 5 perspectives & DC drill-down |
| **IPAM, VLAN & BOM tracking** | Maintained separately in Excel | **Built-in Auto-IPAM, Auto-VLAN/VRF, Link Matrix, BOM & Sizing, 42U Rack** |
| **Access & privacy** | SaaS login or cloud storage | **[Open the URL](https://netarch-studio-e2e.ai.studio) and design** — no account, designs stay in your browser, with full Visio/PDF/PPTX/XML/JSON I/O |

---

## What's New (December 2026)

### Move lines by hand (December 2026)

![N3, N2 and N6 moved by hand, with the Reset line button in the toolbar of the selected link](docs/screenshots/24-drag-links.png)

- **Drag any line, or its label.** Upright parts move left and right, level parts move up and down, and the line stays connected to both boxes.
- **It stays where you put it.** The line follows when you move the boxes, survives saving, and is kept in PDF, PowerPoint, Visio, Draw.io, XML and JSON.
- **Reset line** in the small toolbar puts it back, `Ctrl + Z` undoes the move, and **Auto-Layout** routes all lines again.

> LibreOffice draws its own route for some dragged lines in a PowerPoint file. The file follows the PowerPoint standard, but it was not opened in Microsoft PowerPoint.

### Quality audit (December 2026)

Every input, button and output was tested, and what was broken was fixed. [Read the full audit](docs/QA-AUDIT.md).

- **Reports print every field.** PDF, PowerPoint, Markdown and HTML gained tables for addressing, hardware, sites and racks, ports, service levels and zones.
- **Real rack elevations.** Each element stands at its own unit, in its own site and rack. Overlaps are shown in red and can be solved in one click.
- **Full version compare.** Every changed field of nodes, links, zones and notes is listed with its old and new value.
- **CSV in both directions.** A node table and a link table with all fields. Import them together to rebuild the design.
- **Safer text language (DSL).** Mistakes are reported with their line number, and nothing is applied until they are corrected.
- **More controls** for element type, custom fields, optical budget, colors, notes, zone details, confidentiality, grid and minimap.

### v2.0: Visio

![LLD page of the 5G SA template exported to Visio format, rendered in LibreOffice](docs/screenshots/20-v20-visio-export.png)

- **Visio import (`.vsdx`).** Choose a page and get a working design. Devices keep their names, IP addresses, Shape Data and port tags. Stencil icons such as routers, switches and firewalls become the matching element, containers become zones, and connectors become links. Lucidchart files in Visio format work too.
- **Visio Ethernet segments** are read as well. Devices attached with the yellow handles become links.
- **Visio export.** One HLD page and one LLD page with editable shapes, connectors glued to the nodes, and one layer for each network plane, so you can hide or show a plane in Visio.
- **Shape Data on every element and link:** hostname, addresses, VRF, VLANs, vendor, site, rack, capacity, MTU and more.
- **Full round trip.** Edit the exported file in Visio and import it again. Every engineering field comes back, together with the changes made in Visio.

> **Not tested in Microsoft Visio yet.** The files pass the published Visio schema and open in LibreOffice. The import was tested with public sample files made by Visio and Lucidchart. If Visio shows a problem, please [open an issue](https://github.com/RamyRedaM/NetArch-Studio-4-Teleco-E2E/issues).

### v1.3: Engineering depth

- **Real call flows.** 5G registration, PDU session, Xn handover, VoNR and 4G attach, with the main steps from the 3GPP specifications. Each message is checked against your drawing: click one to see its path, and see at once which element or link is missing. [See how it works](#call-flows).
- **Capacity calculator.** Enter subscribers and traffic, and get busy hour traffic, link sizes and the number of UPFs, with fronthaul split 7.2x included. It compares the result with the links on the canvas and can raise the small ones. [See how it works](#capacity-calculator).
- **Optical check with GNPy.** Export the DWDM, ROADM and OTN part of a design, and check its OSNR with the open source GNPy tool. Tested with GNPy 2.14.2.
- **17 more validation rules**, each with its standard reference, from missing E1, E2 and A1 interfaces to S-NSSAI format, optical loss and duplicate loopbacks.
- **Arabic interface.** Open the help menu (**?**) and choose **العربية**. The screen turns right to left. Protocol, interface and element names stay in English, and so do validation findings and exported files.
- **Guided tour.** Seven short steps through the main tools, offered on the first visit and always available in the help menu.
- **Auto-layout checks its own result** and moves nodes when a line would still run behind one.

![The interface in Arabic](docs/screenshots/19-v13-arabic.png)

### v1.2: Real network data

- **NetBox import and export.** Export a ZIP of CSV files for sites, racks, devices, cables, interfaces, IPs, VRFs and VLANs, with a README that gives the import order. Import the files that NetBox exports, or its REST API JSON, and get a finished diagram. Tested with NetBox 4.7.8.
- **Containerlab export.** Turn an IP design into a lab file. Routers and switches run Nokia SR Linux with the planned addresses, and other elements are Linux hosts that stand in for them.
- **Failure simulation.** Press `F`, then click a node, a link or a whole zone to switch it off. The tool shows what is cut off and lists the weakest points. [See how it works](#failure-simulation).
- **Better auto-layout.** It keeps your own zones, shortens the links, keeps lines from running behind nodes and gives shared paths separate lanes. Labels keep clear of nodes and of each other.
- **Start wizard.** Choose 5G, Open RAN, 4G, Private 5G or IP/MPLS, the number of sites, redundancy, core sites and voice, and get a complete, addressed first design.
- **Tablet and phone view.** Panels open over the canvas, the top bar shrinks to fit, and two fingers zoom.

### v1.1.2: HLD-style icons

- **Navy tiles with white symbols.** All 160 network elements now use the look of operator HLD slides: a loop for gateways and mobility functions, a cylinder for databases, four arrows for routers, a rack for baseband and controllers, a cloud, an antenna and a phone handset.
- **Same icons in exports.** PowerPoint, PDF, SVG and PNG use them too. Each tile keeps its short name and its element colour.

### v1.1.1: New look

- **One clear font everywhere.** IBM Plex Sans and IBM Plex Mono are built into the file, so the tool looks the same on every computer and still makes no web requests.
- **Deep violet top bar** in both light and dark mode. The **Validate** button turns solid red for errors and solid amber for warnings.

### v1.1: Trust and daily editing

![Several nodes selected, with the alignment bar and the bulk editor](docs/screenshots/14-v11-bulk-edit.png)

- **Project library.** Keep many projects in the browser, and create, open, duplicate or delete them from **Projects**.
- **Save to a real file.** `Ctrl/Cmd + S` saves to the same file each time in Chrome and Edge. Other browsers download a copy.
- **Edit faster.** Drag a box to select, then copy, paste, align, space evenly, or use **Edit all** to change vendor, site, VRF, redundancy and more in one step.
- **Results you can trust.** Auto-IPAM never repeats an address in a project. Single points of failure are found from the paths you draw. You are warned if work cannot be saved.
- **Reliable undo.** Moves can be undone, and undo stays on the canvas where you made the change.

> **Changed in v1.1:** dragging on empty canvas now selects. To pan, hold `Space` and drag, use the hand tool, or drag with the middle or right mouse button.

### v1.0.1: Import and export

![Editable PowerPoint slide (left) and vector PDF page (right) exported from the 5G SA template](docs/screenshots/13-pptx-pdf-exports.png)

- **PowerPoint and PDF import now work with real files.** Compressed files, which include decks saved by PowerPoint, used to stay on "Reading..." forever. Shapes, groups, connectors and labels are read, with a slide or page picker.
- **PowerPoint export is fully editable.** HLD and LLD slides use native shapes, icons and attached connectors instead of a picture, and the tables list every node, link and finding.
- **PDF export is vector.** Diagrams stay sharp at any zoom, non-Latin text such as Arabic is shown, and tables continue over as many pages as needed.
- **Import never invents topology.** A box becomes a node and a line becomes a link only if they are in the file.
- **More faithful round trips.** JSON restores the whole project, NetArch XML keeps all node, link, zone and note fields, Draw.io accepts compressed files, and CSV handles quoted fields.
- **Sharper validation.** Only user-plane tunnels (such as N3, N9, S1-U) are checked for GTP-U MTU. Control links (S11, S5/S8-C, N26) and HTTP/2 links (N33) are no longer flagged.
- **Clean install.** `npm install` works without extra flags, and `npm run build:offline` builds the whole app into one HTML file.

---

## Highlights

- **168 Standards-Recognized Elements** — Navy tile icons with white symbols across RAN/6G, Core/IMS, IP/MEF, Optical, Timing/Sync, Security, Cloud/K8s, AI-RAN GPU, and Zones (both **2D Flat** and **2.5D Isometric**).
- **18 Zero-Overlap E2E Templates** — Ready-to-edit operator blueprints from 2G GSM through 5G SA, 5G-Advanced, Open RAN, AI-RAN, vRAN/AnyRAN, VoNR, IP/MPLS & SRv6, MEF 3.0 + TSN, and 6G IMT-2030.
- **Hierarchical HLD → LLD Drill-Down** — Double-click zone containers (e.g., `5GC SBA Core DC`) to inspect and edit internal Clos EVPN leaf-spine fabrics, K8s CaaS, and storage nodes.
- **9 Integrated Engineering Tabs** — `Standards Validation`, `IP Plan & IPAM`, `Link Matrix`, `BOM & Sizing`, `DSL Sync`, `Capacity`, `Call Flows`, `42U Rack`, and `Versions`.
- **Automation & Conditional Overlays** — One-click **Auto-IPAM** (IPv4/IPv6 + `/31` links), **Auto-VLAN/VRF**, **Geo-HA Pair Duplicator**, **Auto-Layout**, **Failure Simulation**, milestone diffing, plus live overlays for **SPOF**, **MTU `< 1550B`**, **Lifecycle (`New`/`Swap`)**, and **High Utilization (`>80%`)**.
- **Dual CAD Themes** — Default **CAD Dark Mode** for engineering sessions and **Print-Ready Light Mode** (featured in all screenshots below) for RFPs, slide decks, and PDFs.
- **100% Client-Side Privacy** — Zero telemetry, zero backend calls, zero API keys, and full local browser persistence with Undo/Redo.

---

## Simulations & Engineering Checks

Test a design before anything is built. The first six run inside the tool. The last two export files for open source tools that you run yourself.

| Simulation | What it answers | Where to find it | Since |
| :--- | :--- | :--- | :---: |
| [Failure simulation](#failure-simulation) | What is cut off if this node, link or site fails? | Press `F`, or the lightning button | v1.2 |
| [Call flows](#call-flows) | Can this topology carry 5G registration, a PDU session, handover, VoNR or 4G attach? | **Call Flows** tab | v1.3 |
| [Capacity calculator](#capacity-calculator) | Are the links and UPFs large enough for the traffic? | **Capacity** tab | v1.3 |
| [Traffic flow animation](#traffic-flow-animation) | Which links carry each plane? | Play button on the canvas toolbar | v1.0 |
| [Rack elevation](#rack-elevation) | Does the equipment fit in its racks, without overlaps? | **42U Rack** tab | Dec 2026 audit |
| [Version compare](#version-compare) | What exactly changed since the approved version? | **Versions** tab | Dec 2026 audit |
| [Optical check with GNPy](#optical-check-and-ip-lab) | Is the OSNR of the DWDM lines good enough? | **Export → GNPy Optical Files** | v1.3 |
| [IP lab with Containerlab](#optical-check-and-ip-lab) | How does the IP design behave on real router software? | **Export → Containerlab Topology** | v1.2 |

### Failure simulation

![Failure simulation: UPF-PSA-01 is switched off and two nodes are cut off](docs/screenshots/15-v12-failure-simulation.png)

Click a node, a link or a whole zone to switch it off, and click it again to restore it. You see what is cut off, what still works and the weakest points of the design. Your design is never changed.

**Limits:** it follows the links you drew. A node marked 1+1 is treated as lost with both units. Routing, capacity and switchover time are not modelled.

### Call flows

![5G registration call flow, with the path of one message selected on the canvas](docs/screenshots/17-v13-call-flows.png)

| Procedure | Main steps from |
| :--- | :--- |
| 5G registration | 3GPP TS 23.502, 4.2.2.2 and TS 33.501, 6.1 |
| PDU session | 3GPP TS 23.502, 4.3.2.2.1 |
| Xn handover | 3GPP TS 23.502, 4.9.1.2.2 and TS 38.300, 9.2.3.2 |
| VoNR call | 3GPP TS 23.228, TS 24.229 and GSMA NG.114 |
| 4G attach | 3GPP TS 23.401, 5.3.2.1 |

Each message passes only when the drawn links connect its two ends. Click a message to select its path. Missing elements and links are named, and the diagram can be saved as SVG.

**Limits:** it checks the topology, not timers or message contents.

### Capacity calculator

![Capacity calculator with an undersized N3 link](docs/screenshots/18-v13-capacity.png)

Enter subscribers, data per month, busy hour share and radio settings. The result covers busy hour and peak traffic, cell peak rate, fronthaul (split 7.2x), backhaul, N3, N6 and the number of UPFs. Links on the canvas are marked **Fits** or **Too small**, and one click raises the small ones.

**Limits:** the starting values are examples, not a forecast, so replace them with your own. The radio part assumes 30 kHz spacing, 256QAM and 75% downlink TDD.

### Traffic flow animation

![User data path animated from the radio site to the external network](docs/screenshots/23-traffic-flow.png)

Animates the links of one plane: user data, control and SBA, IMS voice, O-RAN, AI-RAN or PTP sync, or all planes together. It is a visual aid for reviews and presentations, not a traffic model.

### Rack elevation

![Two racks in Dubai, with PE-01 and UPF-PSA-01 marked in red because they overlap](docs/screenshots/21-qa-rack-elevation.png)

Shows every rack of the design, by site and data center. Each element stands at its start unit with its real height. Overlaps, and equipment that does not fit in 42U, are marked in red. **Move to Free Units** moves only the equipment that clashes, and you can undo it.

**Limits:** it checks space only. Power, cooling and weight are not modelled. Software functions are drawn dashed and take no space.

### Version compare

![Version compare: two changed nodes and one removed link, with old and new values](docs/screenshots/22-qa-version-compare.png)

Save a milestone, then compare the design with it at any time. Every changed field of a node, link, zone or note is listed with its old and new value, and marked on the canvas. **Restore** brings the saved version back to its own canvas.

**Limits:** positions are not compared, because moving a box does not change the design.

### Optical check and IP lab

- **GNPy** calculates the OSNR of the exported DWDM, ROADM and OTN lines. Amplifier and fibre types are GNPy defaults, so replace them with your own equipment. The exported files were run with GNPy 2.14.2.
- **Containerlab** starts the IP design as a lab, with Nokia SR Linux routers on the planned addresses. The exported files pass the official Containerlab schema. The labs themselves have not been started in our tests.

---

## Standards Compliance Coverage

Every edit is continuously validated across **11 standards ecosystems** in the **Standards Validation** tray, with SDO filter chips and 1-click **Auto-Fix** actions:

| Ecosystem | Scope | Example Automated Checks & Auto-Fix Actions |
| :--- | :--- | :--- |
| **3GPP** | Rel-8 through Rel-20 | User-plane GTP-U MTU (`< 1550B` → `Set MTU 1600B`), 5GC SBA `NRF` presence (`Insert NRF-01 & Link`), N26/S1/N2/N3/N4/N6 sanity, missing E1, S6a and SMF links, S-NSSAI format |
| **ITU-T / ITU-R** | G.8271.1, G.8275.1, IMT-2030 | Missing `ePRTC/PTP Grandmaster` phase sync on 5G/6G TDD & Open RAN (`Insert PTP Grandmaster`), fibre loss above the optical budget, latency that is too low for the distance |
| **ETSI** | NFV, GS MEC 003 | Edge MEC breakout validation against Local UPF (`N6-MEC`) |
| **IEEE** | 802.1CM, 802.1Qbu, TSN | Fronthaul timing & TSN bridge consistency |
| **IETF** | RFC 8402 / 8986, IPAM | Duplicate management IPv4/IPv6 detection (`Re-run Auto-IPAM`), invalid addresses, repeated loopbacks, link ends outside one subnet, SRv6 transport hygiene |
| **O-RAN Alliance** | WG4.CUS, O1/O2, E2/A1 | Open-FH Split 7.2x latency budget (`> 0.25ms` → `Set 0.08ms Budget`), missing fronthaul, E2 and A1 |
| **AI-RAN Alliance** | AI-for / AI-on / AI-and-RAN | Shared GPU, `dApp-RT`, `AI-ORCH`, and Edge LLM breakout checks |
| **Cloud-RAN / vRAN / AnyRAN** | C-RAN, RT kernel, O2 Cloud | Accelerator, `PREEMPT_RT`, SR-IOV/DPDK, and multi-cloud adapter alignment |
| **MEF 3.0** | E-Line / E-LAN / LSO, MEF 70.1 | UNI/ENNI demarcation, and a committed rate (CIR) that fits the speed of the link |

---

## Telco & E2E IP Scenarios (Light Mode Screenshots)

### 1. 5G SA (3GPP SBA) — High-Level Design

Default blueprint modeling an end-to-end **3GPP Rel-17 5G Standalone** network across Cell Site (`UE`, `gNB`), SRv6 Transport & Sync (`PTP-GM`, `CSG`, `PE`), `5GC SBA Core DC` (`NRF`, `SCP`, `NSSF`, `AMF`, `SMF`, `PCF`, `AUSF`, `UDM`, `UPF-PSA`), and External Data Network (`N6-FW`, `ASBR`).

![5G SA HLD in Light Mode](docs/screenshots/01-5g-sa-hld-light.png)

### 2. 5G SA — Low-Level Design (LLD) & Node Inspector

Toggle **LLD** in the top bar to display management IPs, capacities, VLAN IDs, and MTUs directly on the topology. Click any element to launch its contextual mini-toolbar and right-hand **Inspector** (`Basics`, `IP & VLAN`, `Hardware & SDO`).

![5G SA LLD Mode with AMF-01 Inspector](docs/screenshots/02-5g-sa-lld-inspector.png)

### 3. HLD → LLD Drill-Down: Core DC Fabric & K8s CaaS

Double-click any container marked **`Double-click for LLD`** (such as `5GC SBA Core DC`) to open its internal **Clos EVPN Leaf-Spine**, **Telco K8s CaaS**, and **Ceph NVMe** LLD with breadcrumb navigation back to the E2E HLD.

![Core DC Drill-Down LLD — Clos EVPN Leaf-Spine and K8s CaaS](docs/screenshots/03-5g-sa-drilldown-dc.png)

### 4. 5G Open RAN (Disaggregated Split 7.2x)

Full **O-RAN Alliance** stack featuring `O-RU`, `TSN-SW` (IEEE 802.1CM), `PTP-GM` (ITU G.8275.1), `O-DU`, `O-CU-CP`, `O-CU-UP`, `O-Cloud`, `Near-RT RIC`, `Non-RT RIC`, `SMO`, and 5GC anchors — passing all 11 SDO rule sets with **0 issues**.

![5G Open RAN Disaggregated with Standards Validation Pass](docs/screenshots/05-5g-oran-disaggregated.png)

### 5. IP/MPLS & SRv6 Transport + IP Plan & IPAM

Access rings (`CSG`, `AGG`, `PTP-GM`), Metro/Core P (`PE`, `P-CORE`, `RR`), Optical DWDM (`DWDM`, `ROADM`), and DC Fabric (`DCGW`, `SPINE`, `LEAF`) paired with the live **IP Plan & IPAM** VRF prefix rollup and editable IPv4/loopback/VLAN/S-NSSAI table.

![IP/MPLS and SRv6 Transport in LLD Mode with IP Plan & IPAM](docs/screenshots/06-ip-mpls-srv6-ipam.png)

### 6. AI-RAN & Cloud-RAN Shared GPU

Blueprint for **AI-for-RAN**, **AI-on-RAN**, and **AI-and-RAN** connecting `O-RU`, `TSN-SW`, `PTP-GM`, MIG/SR-IOV `AI-GPU`, real-time `dApp-RT`, `C-RAN Pool`, `AI-ORCH`, `nRT-RIC`, and Edge LLM — with live **ETSI GS MEC 003** validation.

![AI-RAN & Cloud-RAN Shared GPU with ETSI MEC Validation](docs/screenshots/11-ai-ran-shared-gpu.png)

### 7. 6G AI-Native, ISAC & NTN (IMT-2030)

**ITU IMT-2030 / 3GPP Rel-20** reference design combining LEO NTN satellites, `6G XR`, `RIS` surfaces, `aNB`, `ISAC`, `dApp-RT`, `APF` AI-Plane Function, `SEM-GW`, `DTNC`, and `AI-ORCH` — flagging missing **ITU G.8271.1 / G.8275.1** timing with 1-click Grandmaster insertion.

![6G AI-Native, ISAC & NTN with ITU Sync Warning](docs/screenshots/07-6g-ai-native-ntn.png)

### 8. Private 5G Campus + DAS & BOM Sizing

Enterprise **3GPP NPN** serving `Factory AGV`, `RedCap` sensors, `IBS/DAS`, `5G SmallCell`, compact `AMF/SMF` + `Local UPF`, `Edge MEC`, `NGFW`, `SD-WAN`, and `Public Cloud` — with live **BOM & Sizing** rollup (`13 nodes · 112 vCPU · 448 GB RAM · 1 GPU · $178,340`).

![Private 5G Campus + DAS with BOM & Sizing Tab](docs/screenshots/12-private-5g-bom.png)

### 9. VoNR E2E + N26 EPS Fallback & Export Menu

Voice over New Radio (**VoNR**) with `N26` fallback to `MME-FB`, `PCF`, `NRF`, `UDM/HSS`, IMS Core (`P-CSCF`, `S-CSCF`, `TAS`, `ENUM/LI`), and `I-SBC` peer interconnect — shown with the export menu.

![VoNR E2E + N26 EPS Fallback and Export Menu](docs/screenshots/10-vonr-export-menu.png)

### 10. Converged 2G–6G + IMS Mega-Core & Live SDO Auto-Fix

Unified multi-RAT operator blueprint spanning 2G/3G, 4G, 5G O-RU, and 6G `aNB` over SRv6/DWDM into a combo core, IMS, and SMO. The validation tray highlights **3GPP TS 29.281** (MTU `< 1550B`), **3GPP TS 23.501 / 29.510** (missing NRF), and **O-RAN.WG4.CUS** (fronthaul latency `> 0.25ms`) with individual **Auto-Fix** actions and **Auto-Fix All Safe Issues**.

![Converged 2G-6G Mega-Core with Live 3GPP and O-RAN Auto-Fix](docs/screenshots/08-converged-mega-core.png)

---

## All 18 Built-in E2E Architecture Templates

Click **Templates** in the top bar to filter and load any blueprint using **Replace Canvas**, **Merge** (combine multiple domains side by side), or **Blank Canvas**.

![Templates Gallery — 18 E2E Architecture Blueprints](docs/screenshots/04-templates-gallery.png)

<details>
<summary><strong>View full table of all 18 templates</strong></summary>

| # | Template Name | Domain | Key Standards |
| ---: | :--- | :--- | :--- |
| 1 | 2G GSM / GPRS / EDGE E2E | Legacy Mobile | 3GPP Rel-99 |
| 2 | 3G UMTS / HSPA+ E2E | Legacy Mobile | 3GPP Rel-8 |
| 3 | 4G LTE / EPC E2E Network | 4G Mobile | 3GPP Rel-14, IETF |
| 4 | 5G NSA (Option 3x EN-DC) | 5G Transition | 3GPP Rel-15 |
| 5 | 5G SA (3GPP SBA) E2E *(default + DC drill-down)* | 5G Core & RAN | 3GPP Rel-17, ITU G.8275.1, IETF SRv6 |
| 6 | 5G-Advanced Slicing & Edge MEC | 5G-Advanced | 3GPP Rel-18, ETSI MEC |
| 7 | 6G AI-Native, ISAC & NTN | 6G IMT-2030 | ITU IMT-2030, 3GPP Rel-20, AI-RAN |
| 8 | 4G Open RAN (Split 7.2x) | Open RAN | O-RAN, IEEE 802.1CM, ITU G.8275.1 |
| 9 | 5G Open RAN (Disaggregated) | Open RAN | O-RAN, 3GPP, IEEE 802.1CM |
| 10 | VoLTE E2E Voice Architecture | Voice / IMS | 3GPP TS 23.228, GSMA IR.92 |
| 11 | VoNR E2E + N26 EPS Fallback | Voice / IMS | 3GPP Rel-16, TS 23.502 |
| 12 | IP/MPLS & SRv6 Transport | IP / Optical | IETF RFC 8402 / 8986, ITU G.8275.1 |
| 13 | Telco Cloud NFV & K8s CNF | Telco Cloud | ETSI NFV, O-RAN O2, CNCF |
| 14 | Private 5G Campus + DAS | Enterprise 5G | 3GPP NPN, ETSI MEC, MEF 70.1 |
| 15 | AI-RAN & Cloud-RAN Shared GPU | AI-RAN / C-RAN | AI-RAN Alliance, O-RAN, Cloud-RAN |
| 16 | vRAN & AnyRAN Multi-Cloud | vRAN / AnyRAN | vRAN, AnyRAN, O-RAN O2 |
| 17 | MEF 3.0 + IEEE 802.1CM TSN | Transport & Sync | MEF 3.0, IEEE 802.1CM, ITU G.8275.1 |
| 18 | Converged 2G–6G + IMS Mega-Core | Converged E2E | 3GPP, O-RAN, AI-RAN, ITU, ETSI, IEEE, IETF, MEF |

</details>

---

## Step-by-Step User Guide

### Step 1 — Open the Tool & Set Theme / Project Metadata
1. Open **[netarch-studio-e2e.ai.studio](https://netarch-studio-e2e.ai.studio)** in your browser.
2. Toggle **Sun / Moon** (top-right) to switch between **CAD Dark Mode** and **Print-Ready Light Mode**.
3. Click the project title next to **NetArch Studio Pro** (top-left) to set **Title, Subtitle, Project Code, Confidentiality, Customer, Revision, Author, and Date** — automatically stamped onto exported title blocks, PDFs, PPTX slides, and HTML reports.

### Step 2 — Use the Start Wizard, a Template or a Blank Canvas

![The start wizard with its questions](docs/screenshots/16-v12-start-wizard.png)

**Start wizard:** open **Automate > Start Wizard**, answer the questions and click **Create design**. You can undo it.

**Template:**
1. Click **Templates** in the top bar.
2. Filter by technology (e.g., `Open RAN`, `SRv6`, `VoNR`, `Shared GPU`, `Private 5G`, `IMT-2030`, `Mega-Core`).
3. Choose **Replace Canvas**, **Merge** (to append alongside existing domains), or **Blank Canvas**.

### Step 3 — Place, Connect & Organize Network Elements
1. Search the left **Element Library (168)** dock (or press `/`) by name, SDO, or alias; star frequent items into your **Scratchpad**.
2. **Drag** any element onto the canvas (or **double-click** to insert). Live compatibility hints guide placement.
3. **Connect nodes:**
   - Hover a node and drag from any **`+`** port handle to another node — standard interface names (`N2`, `N3`, `N4`, `N11`, `Open-FH 7.2x`, `E2`, `G.8275.1`, `MEF E-Line`), plane colors, capacities, and MTUs are inferred automatically.
   - Click a **`+`** port to launch **Smart Next-Hop** and spawn a compatible peer in one click.
4. Double-click any node, zone, or annotation to rename inline.
5. Use the floating canvas toolbar for **Select / Pan / Connect / 2.5D Isometric / Add Note / Auto-Layout / Flow Simulator / Zoom / Fit**.

### Step 4 — Switch HLD / LLD & Perspectives
- Toggle **HLD | LLD** in the top bar to switch between clean executive topology and IP/VLAN/capacity/MTU engineering annotations.
- Use the perspective pills at the top-left of the canvas: **Logical E2E**, **Physical Sites**, **Planes**, **Slices & VRFs**, and **Sync Chain**.

### Step 5 — Drill Down into Sub-Canvases
1. Double-click any zone labeled **`Double-click for LLD`** (e.g., `5GC SBA Core DC`).
2. Design the internal leaf-spine fabric, K8s CaaS, and storage LLD independently.
3. Click the parent name in the breadcrumb bar to return to the E2E HLD.

### Step 6 — Inspect & Edit Element Specs
Select any node, link, or container to edit details in the right-hand **Inspector**:
- **Node:** `Basics` (hostname, deployment, vendor, model, cloud platform, SDO ref, lifecycle), `IP & VLAN` (IPv4/v6, loopback, signaling/UP, ASN, VRF, VLANs, S-NSSAI), and `Hardware & SDO` (capacity, redundancy, vCPU, RAM, GPU, L1 accel, RT kernel, SR-IOV/DPDK, PTP class, rack/RU, unit cost).
- **Link:** `Interface`, `Capacity & SLA` (MTU, latency, optical budget, distance, QoS, MEF CIR/EIR), and `Ports & IPs`.
- **Container:** Label, zone type, color, region, VRF, and S-NSSAI metadata.

### Step 7 — Validate Compliance & Auto-Fix
1. Click **Validate** in the top bar (color-coded `Pass`, `warn`, or `err`).
2. Filter findings by SDO chip (`3GPP`, `ITU`, `ETSI`, `IEEE`, `IETF`, `O-RAN`, `AI-RAN`, `Cloud-RAN`, `vRAN`, `AnyRAN`, `MEF`).
3. Click individual **Auto-Fix** actions (e.g., `Set MTU 1600B`, `Insert NRF-01 & Link`, `Insert PTP Grandmaster`) or **Auto-Fix All Safe Issues**.

> The **6G AI-Native**, **AI-RAN Shared GPU** and **Mega-Core** templates open with findings on purpose, so you can try the validator. The other 15 open with none.

### Step 8 — Automate IPAM, VLAN/VRF, HA & Layout
Open **Automate** in the top bar to run:
- **Auto-IPAM CIDR Plan** — Conflict-free IPv4/IPv6 management, `/32` loopbacks, and `/31` point-to-point links.
- **Auto-VLAN & VRF Plan** — Standard plane VRFs and VLAN assignments.
- **Geo-HA Pair Duplicator** — Clones the selected node into a `1+1` redundant pair.
- **Auto-Layout**: arranges the canvas zone by zone and gives every link clear ports. A design without zones gets one zone per telecom domain.
- **Failure Simulation** (`F`): switch off nodes, links or zones and see what is cut off. It follows the links you drew. It does not model routing, capacity or switchover time, and it never changes the design.
- **Save Version Milestone** — Creates diffable snapshots for visual comparison and restore.
- **Conditional Formatting** — Toggle **SPOF**, **MTU `< 1550B`**, **Lifecycle Badges**, and **High Utilization (`>80%`)**.

### Step 9 — Review All 9 Engineering Tabs
Use the collapsible bottom tray: **Standards Validation**, **IP Plan & IPAM**, **Link Matrix**, **BOM & Sizing**, **DSL Sync** (bidirectional text-to-diagram), **Capacity**, **Call Flows**, **42U Rack**, and **Versions**.

- **Capacity:** the starting values are examples, not a forecast. Replace them with your own traffic figures. The radio part assumes 30 kHz spacing, 256QAM and 75% downlink TDD.
- **Call Flows:** choose a procedure and click a message to see its path. A message passes when the drawn links connect its two ends, so this checks the topology, not timers or message contents. **Drawn links** lists every link in drawing order.

### Step 10 — Import Existing Diagrams & Photos
Click **Import** (choose **Replace** or **Merge**). All parsing runs **100% locally in your browser**:

![Multi-Format Import Modal](docs/screenshots/09-import-modal.png)

- **Visio (`.vsdx`)**: Choose a page. Save old `.vsd` files as `.vsdx` first. If elements end up close together, run **Auto-Layout**. Unlabelled links get a default interface name, so check them.
- **PowerPoint (`.pptx`)**: Choose a slide. Labelled shapes become nodes, large shapes around them become zones, and connectors become links. Save old `.ppt` files as `.pptx` first.
- **PDF (`.pdf`)**: Choose a page. Boxes, lines and text become a topology, and scanned pages load as a trace image. The first 60 pages are read. Password-protected PDFs must be unlocked first.
- **JSON (`.netarch.json`)** — Full lossless restore including sub-canvases and milestones.
- **XML / Draw.io (`.xml`, `.drawio`)**: Import NetArch XML and `diagrams.net` files, compressed or plain (first page).
- **Photos (`.png`, `.jpg`, `.jpeg`, `.webp`)** — Use as a **calibrated trace underlay** or run **Canvas2D Auto-Vectorize**.
- **NetBox (`.csv`, `.json`, `.zip`)**: in NetBox, export **Devices**, **Cables**, **Interfaces** and **IP Addresses** with **Export > All Data (CSV)**, then choose the files together. Devices are required, and the others add links and addresses.
- **CSV / DSL (`.csv`, `.dsl`)**: Bulk-import a node inventory, a link matrix (`source,target,interface,capacity,mtu`), both files together, or a scripted topology.

Check element types after importing a third-party drawing: they are recognised from the labels, and unknown labels become a Provider Edge router.

### Step 11 — Export Final Deliverables
Click **Export** (or **All export options** for 4× PNG / JPEG quality controls) to generate **Visio**, **PPTX**, **multi-page PDF**, **NetArch XML**, **Draw.io XML**, **JSON**, **SVG**, **PNG/JPEG** (`Ctrl+Shift+C` clipboard), **CSV**, **Markdown LLD**, or a **Standalone HTML Report**.

- **Visio:** an HLD page and an LLD page. Open **View → Task Panes → Shape Data** in Visio to see and edit the engineering fields.
- **PPTX:** cover, editable HLD, editable LLD, inventory, link matrix and standards audit.
- **PDF:** vector HLD and LLD, inventory, link matrix and standards audit.
- **NetBox ZIP:** load the CSV files in number order, and try them on a test NetBox first. Cables are made only between two physical elements. Links between software functions become virtual interfaces that share a subnet.
- **GNPy ZIP:** needs at least two connected DWDM, ROADM or OTN elements. The README inside gives the command. Amplifiers and fibre types are GNPy defaults, so replace them with your own equipment before you rely on the result.
- **Containerlab:** the lab has links and addresses, but no routing protocols. Your lab host downloads the images.
- **Keep the JSON as your master file.** PPTX, PDF and Draw.io carry the diagram, but not every engineering field, such as loopback IPs and hardware specs.

---

## Import & Export Matrix

| Format | Import | Export | Fidelity & Notes |
| :--- | :---: | :---: | :--- |
| **JSON** (`.netarch.json`) | Yes | Yes | Full lossless state, drill-down sub-canvases & milestones |
| **XML** (`.netarch.xml` / `.drawio.xml`) | Yes | Yes | NetArch XML keeps every node, link, zone and note field of the open canvas. Draw.io files import compressed or plain (first page) |
| **PDF** (`.pdf`) | Yes | Yes | Vector HLD and LLD, full inventory, link matrix and audit. Imports boxes, lines and text from unencrypted PDFs, with a page picker; scanned pages load as a trace image |
| **Visio** (`.vsdx`) | Yes | Yes | Editable HLD and LLD pages with glued connectors, layers and Shape Data. Every node, link and zone field survives a round trip. Imports stencils, groups, containers, port tags and Ethernet segments, with a page picker |
| **PowerPoint** (`.pptx`) | Yes | Yes | Native editable shapes and glued connectors for HLD and LLD, plus full tables. Imports shapes, groups and connectors, with a slide picker |
| **Images** (`.png`, `.jpg`, `.jpeg`, `.webp`) | Yes | Yes | Trace underlay or Auto-Vectorize; 2×/4× PNG/JPEG & clipboard copy |
| **SVG** (`.svg`) | Yes | Yes | Infinite-resolution vector diagram with title block |
| **CSV** (`.csv`) | Yes | Yes | A node table and a link table, each with every field. Imports either one, or both together |
| **NetBox** (`.zip`, `.csv`, `.json`) | Yes | Yes | Bulk-import CSV files out. NetBox CSV exports or REST API JSON in |
| **Containerlab** (`.clab.yml`) | — | Yes | Topology with SR Linux routers, Linux hosts and planned addresses |
| **GNPy** (`.zip`) | — | Yes | Topology and services files for an OSNR check of the optical lines |
| **DSL** (`.dsl`) | Yes | Yes | Bidirectional text-to-diagram sync in the **DSL Sync** tab |
| **Markdown** (`.md`) | — | Yes | Structured LLD documentation for Git / Confluence |
| **Standalone HTML** (`.html`) | — | Yes | Interactive report in one file, opens in any browser |

---

## Roadmap

**Done: v1.1, v1.2 and v1.3. In progress: v2.0.** 28 of 31 items are complete. Work on each phase is tracked in the [milestones](https://github.com/RamyRedaM/NetArch-Studio-4-Teleco-E2E/milestones?state=all).

| Phase | Theme | Highlights | Items done | Status |
| :--- | :--- | :--- | :---: | :--- |
| **v1.1** | Trust and daily editing | Project library, Save to file, copy and paste, bulk edit, path-based SPOF check, unique Auto-IPAM, new font and top bar (v1.1.1), HLD-style icons (v1.1.2) | 16 of 16 | ✅ Done |
| **v1.2** | Real network data | NetBox import and export, Containerlab export, failure simulation, better auto-layout, start wizard, tablet and phone view | 6 of 6 | ✅ Done |
| **v1.3** | Engineering depth | 3GPP call flows, capacity calculator, optical check with GNPy, more rules, guided tour, Arabic interface | 5 of 5 | ✅ Done |
| **v2.0** | Reach | Optional AI assistant, Visio import and export, router configuration drafts, Nephio templates | 1 of 4 | 🔨 In progress |
| **Quality audit** | Reliability | Every input, button and output tested, about 30 defects fixed, 12 new tests. [Report](docs/QA-AUDIT.md) | Extra work, not counted in the 31 items | ✅ Done |
| **Draggable links** | Drawing | Move any line up, down, left and right with the mouse, kept in every drawing export. [See it](#move-lines-by-hand-december-2026) | Extra work, not counted in the 31 items | ✅ Done |

### Progress by phase

Overall: `██████████████████░░` **28 of 31 items (90%)**

<details>
<summary><strong>v1.1: Trust and daily editing</strong> (16 of 16, done)</summary>

- [x] Auto-IPAM gives every node and link a unique address across the whole project, drill-downs included
- [x] Single points of failure are found from the paths that are drawn, not from a label alone
- [x] The Call Flow tab is now called Link Sequence, because it lists links and is not a signalling procedure
- [x] A clear warning when work cannot be saved in the browser
- [x] Moving a node or zone can be undone in one step
- [x] Undo always acts on the canvas where the change was made
- [x] Moving a zone moves the nodes inside it
- [x] Copy, cut, paste, select all and box select
- [x] Align and space evenly
- [x] Edit many nodes, and the links between them, at once
- [x] Project library: create, open, duplicate and delete
- [x] Save to the same file with Ctrl/Cmd + S, and open with Ctrl/Cmd + O
- [x] Automated tests for the engine (`npm test`)
- [x] Built-in IBM Plex fonts, so the tool looks the same on every computer
- [x] Deep violet top bar, with clear red and amber validation states
- [x] Navy tile icons with white symbols for all 160 network elements, on screen and in exports

</details>

<details>
<summary><strong>v1.2: Real network data</strong> (6 of 6, done)</summary>

- [x] NetBox import and export: sites, racks, devices, cables, IPs and VLANs
- [x] Containerlab export, to turn an IP design into a runnable lab
- [x] Failure simulation: click a node or link and see what is cut off
- [x] Better automatic layout, with no overlapping labels on screen
- [x] Start wizard: pick technology, sites, vendor and redundancy, and get a first design
- [x] Tablet and phone view

</details>

<details open>
<summary><strong>v1.3: Engineering depth</strong> (5 of 5, done)</summary>

- [x] Real call flows: 5G registration, PDU session, handover and VoNR, checked against the topology
- [x] Capacity calculator: subscribers and traffic in, link and UPF sizes out, fronthaul split 7.2x included
- [x] Optical check: export a design for GNPy
- [x] More validation rules, each with its standard reference
- [x] Guided tour and Arabic interface

</details>

<details open>
<summary><strong>v2.0: Reach</strong> (1 of 4, in progress)</summary>

- [ ] AI assistant, optional and off by default: private on-device mode and connected mode (MCP server)
- [x] Visio (`.vsdx`) import and export
- [ ] Draft router configurations
- [ ] Nephio deployment templates

</details>

<details open>
<summary><strong>Quality audit, December 2026</strong> (done, extra to the 31 items)</summary>

- [x] Every field, button, menu and dialog tested in the real interface
- [x] Every input reaches the reports: 33 fields added to PDF, PowerPoint, Markdown and HTML
- [x] Broken functions repaired: trace picture, 42U rack, version compare, DSL text, undo after loading a template
- [x] Long random sessions with undo, redo and reload, in the engine and in the browser
- [x] The last saved project opens again if the browser loses track of it

</details>

<details open>
<summary><strong>Draggable links, December 2026</strong> (done, extra to the 31 items)</summary>

- [x] Drag a line or its label up, down, left and right, for all four line styles
- [x] The line stays connected and follows its boxes
- [x] Kept in PDF, PowerPoint, Visio, Draw.io, XML and JSON, and read back from them
- [x] Reset line button and one-step undo

</details>

**Next in v2.0:** draft router configurations, Nephio deployment templates and the optional AI assistant.

The same checklist, with notes, is in **[ROADMAP.md](./ROADMAP.md)**, or [suggest a feature](https://github.com/RamyRedaM/NetArch-Studio-4-Teleco-E2E/issues).

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl / Cmd + K` or `/` | Open Quick Insert & Command Palette |
| `Ctrl / Cmd + Z` / `Y` | Undo / Redo |
| `Ctrl / Cmd + S` / `O` | Save to a file / Open a file |
| `Ctrl / Cmd + A` | Select all nodes |
| `Ctrl / Cmd + C` / `X` / `V` | Copy / Cut / Paste, also between projects |
| `Ctrl / Cmd + D` | Duplicate the selection |
| Drag on canvas | Box select (`Shift` adds, and also works inside a zone) |
| `Space` + drag | Pan |
| Arrow keys | Nudge the selection (`Shift` for 1 px) |
| `Ctrl / Cmd + Shift + C` | Copy 2× PNG diagram to clipboard |
| `Delete` / `Backspace` | Delete selected element(s) |
| `[` / `]` | Toggle left library dock / right inspector |
| `Z` | Fit diagram to view |
| `Escape` | Close active modal or clear selection |
| `?` | Open Keyboard Shortcuts help |

---

## Package: Run Your Own Copy

Most people only need the [online tool](https://netarch-studio-e2e.ai.studio/). If your company does not allow hosted tools, run the same app on your own computer or server with Docker. The package is on [GitHub Packages](https://github.com/RamyRedaM/NetArch-Studio-4-Teleco-E2E/pkgs/container/netarch-studio), for Intel/AMD and ARM machines.

```bash
docker run --rm -p 8080:8080 ghcr.io/ramyredam/netarch-studio:latest
```

Then open `http://localhost:8080`. Designs stay in your browser, not in the container.

To build the container from the source code instead:

```bash
git clone https://github.com/RamyRedaM/NetArch-Studio-4-Teleco-E2E.git
cd NetArch-Studio-4-Teleco-E2E
docker build -t netarch-studio .
docker run --rm -p 8080:8080 netarch-studio
```

---

## Local Development & Build

Requires **Node.js 20.19+ or 22.12+**.

```bash
# 1. Get the code and install dependencies
git clone https://github.com/RamyRedaM/NetArch-Studio-4-Teleco-E2E.git
cd NetArch-Studio-4-Teleco-E2E
npm install

# 2. Start local dev server (http://localhost:3000)
npm run dev

# 3. Type-check with TypeScript and run the engine tests
npm run lint
npm test

# 4. Build production bundle (dist/)
npm run build

# 5. Build and bundle everything into one HTML file
npm run build:offline
# → Builds one HTML file (~1.01 MB). Live version: https://netarch-studio-e2e.ai.studio/

# 6. Preview production build locally
npm run preview
```

---

## Project Structure

Live app: **[netarch-studio-e2e.ai.studio](https://netarch-studio-e2e.ai.studio/)**

```text
├── ROADMAP.md                       # Phases and feature checklist
├── tests/                           # Engine tests (npm test)
├── LICENSE                          # Apache License 2.0
├── NOTICE                           # Copyright and attribution notice
├── Dockerfile                       # Container package (GitHub Packages)
├── licenses/                        # Licence of the built-in IBM Plex fonts
├── docs/screenshots/                # Light Mode screenshots featured in this README
├── scripts/
│   └── build-offline-html.mjs       # Inlines Vite JS/CSS bundle into one HTML file
├── src/
│   ├── components/
│   │   ├── TopBar.tsx               # Header, HLD/LLD toggle, Templates, Import, Automate, Validate, Export, Theme
│   │   ├── LibraryDock.tsx          # Searchable 168-element SVG library & favorites scratchpad
│   │   ├── CanvasViewport.tsx       # Pan/zoom CAD canvas, perspectives, drill-down, ports, mini-toolbar, minimap
│   │   ├── InspectorDrawer.tsx      # Context-sensitive Node, Link & Container editor
│   │   ├── BottomTray.tsx           # Validation, IPAM, Link Matrix, BOM, DSL, Capacity, Call Flows, 42U Rack, Versions
│   │   ├── SelectionBar.tsx         # Align, space, edit, duplicate & delete a multi-selection
│   │   ├── BulkEditor.tsx           # Edits many nodes at once
│   │   ├── ProjectsModal.tsx        # Project library
│   │   ├── WizardModal.tsx          # Start wizard
│   │   ├── FailurePanel.tsx         # Failure simulation results
│   │   ├── CallFlowPanel.tsx        # Call flows checked against the drawing
│   │   ├── CapacityPanel.tsx        # Capacity calculator
│   │   ├── Tour.tsx                 # Guided tour
│   │   └── Modals.tsx               # Templates Gallery, Import, Export, Command Palette & Shortcuts
│   ├── data/
│   │   ├── library.ts               # 168 telecom/IP/cloud/AI/RAN element definitions
│   │   ├── svgIcons.ts              # Inline SVG generator (2D & 2.5D isometric)
│   │   ├── interfaces.ts            # Plane styles, 95+ interface presets & compatibility rules
│   │   └── templates.ts             # 18 end-to-end architecture blueprints + Core DC drill-down
│   ├── engine/
│   │   ├── router.ts                # Orthogonal / bezier / straight / SBA bus link router
│   │   ├── ipam.ts                  # Unique address planning (Auto-IPAM)
│   │   ├── resilience.ts            # Finds single points of failure from the drawn paths
│   │   ├── layout.ts                # Auto-layout
│   │   ├── failure.ts               # Failure simulation
│   │   ├── wizard.ts                # Start wizard designs
│   │   ├── callflow.ts              # 3GPP procedures and path check
│   │   ├── capacity.ts              # Traffic, radio and link sizing
│   │   ├── edit.ts                  # Copy & paste, align, bulk edit, zone moves
│   │   ├── validator.ts             # 11-SDO compliance checker & 1-click Auto-Fix engine
│   │   ├── dsl.ts                   # Text language: design to text and back
│   │   ├── make.ts                  # New elements and links with library defaults
│   │   ├── rack.ts                  # Rack elevations and free units
│   │   └── workflows.ts             # Auto-VLAN/VRF & Geo-HA
│   ├── i18n/                        # Arabic interface text
│   └── io/
│       ├── projectStore.ts          # Project library, auto-save & Save to file
│       ├── importers.ts             # PPTX, PDF, XML/Draw.io, JSON, CSV & photo import
│       ├── importModel.ts           # Label recognition and completion of nodes, links & zones
│       ├── shapeGraph.ts            # Turns drawn shapes (PPTX/PDF) into nodes, links & zones
│       ├── pdfReader.ts             # PDF page reader: objects, fonts, text & paths
│       ├── exporters.ts             # XML/Draw.io, JSON, SVG, PNG/JPEG, CSV, MD & HTML export
│       ├── scene.ts                 # Shared diagram layout used by the SVG, PDF & PPTX exports
│       ├── pdfWriter.ts             # Vector PDF export
│       ├── pptxWriter.ts            # Editable PowerPoint export
│       ├── visioWriter.ts           # Visio export
│       ├── visioReader.ts           # Visio import
│       ├── netbox.ts                # NetBox import and export
│       ├── containerlab.ts          # Containerlab export
│       ├── gnpy.ts                  # GNPy export
│       ├── inflate.ts               # Native in-browser decompression
│       └── zipUtils.ts              # ZIP reader/writer
├── index.html
└── package.json
```

---

## Security & Privacy

- **100% Client-Side Execution:** Every import, validation check, layout pass, and export (Visio, PDF, PPTX, XML, JSON, HTML, PNG/SVG) runs locally in browser memory.
- **No Telemetry or Backend Calls:** The tool's code sends no design data anywhere. The page itself is hosted on Google AI Studio. If your policy does not allow hosted tools, run your own copy with the [package](#package-run-your-own-copy).
- **No Accounts or API Keys Required:** Projects persist locally in your browser's storage and can be archived anytime via `.netarch.json`.

---

## Contributing

Contributions are welcome — especially new **standards validation rules**, **element SVG stencils**, **E2E architecture templates**, and **import/export enhancements**.

1. Fork the repository and create a feature branch (`git checkout -b feat/my-improvement`).
2. Make your changes and verify `npm run lint`, `npm test` and `npm run build:offline`.
3. Open a pull request describing the scenario or standard reference covered.

---

## License

This project is open source and licensed under the **[Apache License 2.0](./LICENSE)**. If you share it or a modified version, keep the [NOTICE](./NOTICE) file with it. Versions up to v2.0.0 were released under the MIT License. The built-in IBM Plex fonts are licensed under the **[SIL Open Font License 1.1](./licenses/IBM-Plex-OFL-1.1.txt)**.

<sub>Copyright © 2026 Ramy Reda and NetArch Studio contributors</sub>
