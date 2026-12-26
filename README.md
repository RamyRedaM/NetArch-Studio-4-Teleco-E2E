# NetArch Studio Pro

**Offline-first Telecom, IP, Optical & Cloud HLD/LLD Architecture Diagramming Tool** with built-in **3GPP, ITU, ETSI, IEEE, IETF, O-RAN, AI-RAN, Cloud-RAN, vRAN, AnyRAN, and MEF 3.0** standards compliance validation, automated IPAM/VLAN planning, and multi-format offline import/export.

Everything runs **100% locally in your browser** with zero external CDN dependencies—and exports a standalone single-file offline `.html` deliverable alongside PDF, PPTX, XML/Draw.io, JSON, SVG, PNG/JPEG, CSV, and Markdown LLD reports.

![NetArch Studio Pro — 5G SA E2E HLD in Print-Ready Light Mode](docs/screenshots/01-5g-sa-hld-light.png)

---

## Table of Contents

- [Highlights](#highlights)
- [Telco & E2E IP Scenarios (Light Mode Screenshots)](#telco--e2e-ip-scenarios-light-mode-screenshots)
  - [1. 5G SA (3GPP SBA) — High-Level Design](#1-5g-sa-3gpp-sba--high-level-design)
  - [2. 5G SA — Low-Level Design (LLD) & Inspector](#2-5g-sa--low-level-design-lld--inspector)
  - [3. HLD → LLD Drill-Down: Core DC Fabric & K8s CaaS](#3-hld--lld-drill-down-core-dc-fabric--k8s-caas)
  - [4. 5G Open RAN (Disaggregated Split 7.2x)](#4-5g-open-ran-disaggregated-split-72x)
  - [5. IP/MPLS & SRv6 Transport + IPAM Plan](#5-ipmpls--srv6-transport--ipam-plan)
  - [6. AI-RAN & Cloud-RAN Shared GPU](#6-ai-ran--cloud-ran-shared-gpu)
  - [7. 6G AI-Native, ISAC & NTN (IMT-2030)](#7-6g-ai-native-isac--ntn-imt-2030)
  - [8. Private 5G Campus + DAS & BOM Sizing](#8-private-5g-campus--das--bom-sizing)
  - [9. VoNR E2E + N26 EPS Fallback & Export Menu](#9-vonr-e2e--n26-eps-fallback--export-menu)
  - [10. Converged 2G–6G + IMS Mega-Core & SDO Auto-Fix](#10-converged-2g6g--ims-mega-core--sdo-auto-fix)
- [All 18 Built-in E2E Architecture Templates](#all-18-built-in-e2e-architecture-templates)
- [Step-by-Step User Guide](#step-by-step-user-guide)
- [Offline Import & Export Matrix](#offline-import--export-matrix)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [Local Development & Build](#local-development--build)
- [Project Structure](#project-structure)

---

## Highlights

| Capability | Details |
| :--- | :--- |
| **Element Library** | **168** standards-recognized inline SVG telecom, IP, optical, sync, cloud, AI, and RAN elements (2D Flat & 2.5D Isometric). |
| **Ready-to-Use Blueprints** | **18** end-to-end architecture templates spanning 2G, 3G, 4G EPC, 5G NSA/SA/Adv, 6G, Open RAN, VoLTE/VoNR, IP/MPLS & SRv6, Telco Cloud, Private 5G, AI-RAN, vRAN/AnyRAN, MEF 3.0 + TSN, and Converged Mega-Core. |
| **Standards Compliance** | Real-time rule engine covering **3GPP, ITU, ETSI, IEEE, IETF, O-RAN, AI-RAN, Cloud-RAN, vRAN, AnyRAN, and MEF 3.0** with **1-click Auto-Fix**. |
| **Dual Design Views** | Instant **HLD ↔ LLD** switch plus 5 perspectives (`Logical E2E`, `Physical Sites`, `Planes`, `Slices & VRFs`, `Sync Chain`) and hierarchical zone **drill-down** sub-canvases. |
| **Engineering Bottom Tray** | 8 integrated tabs: `Standards Validation`, `IP Plan & IPAM`, `Link Matrix`, `BOM & Sizing`, `DSL Sync`, `Call Flow`, `42U Rack`, and `Versions`. |
| **Offline Automation** | Auto-IPAM (IPv4/IPv6 + `/31` links), Auto-VLAN/VRF assignment, Geo-HA pair cloning, 6-column E2E Auto-Layout, milestone snapshots, and conditional formatting (SPOF, MTU `< 1550B`, lifecycle, utilization). |
| **100% Offline I/O** | **Import:** PDF, PPTX (slide picker), JSON, XML / Draw.io, Photos (PNG/JPG/WebP/SVG as trace underlay or auto-vectorized shapes), CSV, DSL. **Export:** Multi-page PDF, 4-slide PPTX, XML, Draw.io XML, JSON, SVG, PNG/JPEG (2×/4× + clipboard), CSV, Markdown LLD, Standalone Offline HTML. |
| **Dual CAD Themes** | Default **CAD Dark Mode** and **Print-Ready Light Mode** (shown throughout this README). |

---

## Telco & E2E IP Scenarios (Light Mode Screenshots)

### 1. 5G SA (3GPP SBA) — High-Level Design

The default blueprint models an end-to-end **3GPP Rel-17 5G Standalone** network across Cell Site (`UE`, `gNB`), SRv6 Transport & Sync (`PTP-GM`, `CSG`, `PE`), `5GC SBA Core DC` (`NRF`, `SCP`, `NSSF`, `AMF`, `SMF`, `PCF`, `AUSF`, `UDM`, `UPF-PSA`), and External Data Network (`N6-FW`, `ASBR`). Color-coded planes separate **Control**, **User**, **SBA**, **Sync**, **IMS**, **AI-Plane**, and **Optical** links.

![5G SA HLD in Light Mode](docs/screenshots/01-5g-sa-hld-light.png)

---

### 2. 5G SA — Low-Level Design (LLD) & Inspector

Toggle **LLD** in the top bar to reveal management IPs, interface capacities, VLAN IDs, and MTUs directly on the diagram. Selecting any node opens the floating contextual toolbar and the right-hand **Inspector** (`Basics`, `IP & VLAN`, and `Hardware & SDO` tabs).

![5G SA LLD Mode with AMF-01 Inspector](docs/screenshots/02-5g-sa-lld-inspector.png)

---

### 3. HLD → LLD Drill-Down: Core DC Fabric & K8s CaaS

Double-click any zone linked to a sub-canvas (such as **`5GC SBA Core DC (Double-click for LLD)`**) to step inside its physical and cloud fabric LLD—complete with breadcrumb navigation back to the E2E HLD (`5G SA E2E HLD > Region-1 Core DC — Fabric & K8s LLD`).

![Core DC Drill-Down LLD — Clos EVPN Leaf-Spine and K8s CaaS](docs/screenshots/03-5g-sa-drilldown-dc.png)

---

### 4. 5G Open RAN (Disaggregated Split 7.2x)

Models a full **O-RAN Alliance** disaggregated stack with `O-RU`, `TSN-SW` (IEEE 802.1CM), `PTP-GM` (ITU G.8275.1), `O-DU`, `O-CU-CP`, `O-CU-UP`, `O-Cloud`, `Near-RT RIC`, `Non-RT RIC`, `SMO`, and 5GC anchors (`AMF`, `SMF`, `UPF`, `NRF`). The bottom **Standards Validation** tray confirms all 11 SDO rule sets pass with 0 issues.

![5G Open RAN Disaggregated with Standards Validation Pass](docs/screenshots/05-5g-oran-disaggregated.png)

---

### 5. IP/MPLS & SRv6 Transport + IPAM Plan

Visualize access rings (`CSG`, `AGG`, `PTP-GM`), Metro/Core P (`PE`, `P-CORE`, `RR`), Optical DWDM (`DWDM`, `ROADM`), and DC Fabric (`DCGW`, `SPINE`, `LEAF`). Open the **IP Plan & IPAM** tray to review VRF prefix rollup bars, loopback `/32` addresses, management `/24` subnets, VLANs, and S-NSSAI slices.

![IP/MPLS and SRv6 Transport in LLD Mode with IP Plan & IPAM](docs/screenshots/06-ip-mpls-srv6-ipam.png)

---

### 6. AI-RAN & Cloud-RAN Shared GPU

Architecture blueprint for **AI-for-RAN**, **AI-on-RAN**, and **AI-and-RAN** workloads combining `O-RU`, `TSN-SW`, `PTP-GM`, MIG/SR-IOV `AI-GPU`, real-time `dApp-RT`, `C-RAN Pool`, `AI-ORCH`, `nRT-RIC`, and Edge LLM (`AI-on-RAN`). Notice how **Standards Validation** automatically flags the **ETSI GS MEC 003** warning when an Edge MEC host lacks a Local UPF (`N6-MEC`) breakout.

![AI-RAN & Cloud-RAN Shared GPU with ETSI MEC Validation](docs/screenshots/11-ai-ran-shared-gpu.png)

---

### 7. 6G AI-Native, ISAC & NTN (IMT-2030)

Forward-looking **ITU IMT-2030 / 3GPP Rel-20** blueprint covering LEO NTN satellites, `6G XR` endpoints, `RIS` reconfigurable surfaces, `aNB` AI-native base station, `ISAC` integrated sensing, `dApp-RT`, `APF` AI-Plane Function, `SEM-GW` semantic gateway, `DTNC` digital twin network controller, and `AI-ORCH`—with live **ITU G.8271.1 / G.8275.1** timing warnings and 1-click Grandmaster insertion.

![6G AI-Native, ISAC & NTN with ITU Sync Warning](docs/screenshots/07-6g-ai-native-ntn.png)

---

### 8. Private 5G Campus + DAS & BOM Sizing

Enterprise non-public network (**3GPP NPN**) connecting `Factory AGV`, `RedCap` sensors, `DAS Ant` / `IBS/DAS`, `5G SmallCell`, `Campus L3`, compact `AMF/SMF` + `Local UPF`, `Edge MEC`, `NGFW`, `SD-WAN`, and `Public Cloud`. Open **BOM & Sizing** to view live node counts, aggregate vCPU, RAM, GPU nodes, and estimated BOM cost.

![Private 5G Campus + DAS with BOM & Sizing Tab](docs/screenshots/12-private-5g-bom.png)

---

### 9. VoNR E2E + N26 EPS Fallback & Export Menu

End-to-end **Voice over New Radio (VoNR)** with `N26` fallback to `MME-FB`, `PCF`, `NRF`, `UDM/HSS`, IMS Voice Core (`P-CSCF`, `S-CSCF`, `TAS`, `ENUM/LI`), and `I-SBC` peer interconnect—shown with the quick **Export** dropdown listing all 11 offline export actions.

![VoNR E2E + N26 EPS Fallback and Export Menu](docs/screenshots/10-vonr-export-menu.png)

---

### 10. Converged 2G–6G + IMS Mega-Core & SDO Auto-Fix

Unified multi-RAT operator blueprint combining 2G/3G, 4G, 5G O-RU, and 6G `aNB` over SRv6/DWDM into a combo core, IMS, and SMO. The live **Standards Validation** engine immediately surfaces **3GPP TS 29.281** (GTP-U MTU `< 1550B`), **3GPP TS 23.501 / 29.510** (missing NRF registry), and **O-RAN.WG4.CUS** (Open-FH latency `> 0.25ms`)—each with a **1-click Auto-Fix** button plus **Auto-Fix All Safe Issues**.

![Converged 2G-6G Mega-Core with Live 3GPP and O-RAN Auto-Fix](docs/screenshots/08-converged-mega-core.png)

---

## All 18 Built-in E2E Architecture Templates

Open **Templates** from the top bar to filter and load any blueprint with **Replace Canvas** or **Merge** (to combine domains into one diagram).

![Templates Gallery — 18 E2E Architecture Blueprints](docs/screenshots/04-templates-gallery.png)

| # | Template Name | Domain | Key Standards |
| ---: | :--- | :--- | :--- |
| 1 | 2G GSM / GPRS / EDGE E2E | Legacy Mobile | 3GPP Rel-99 |
| 2 | 3G UMTS / HSPA+ E2E | Legacy Mobile | 3GPP Rel-8 |
| 3 | 4G LTE / EPC E2E Network | 4G Mobile | 3GPP Rel-14, IETF |
| 4 | 5G NSA (Option 3x EN-DC) | 5G Transition | 3GPP Rel-15 |
| 5 | 5G SA (3GPP SBA) E2E *(default, includes DC drill-down)* | 5G Core & RAN | 3GPP Rel-17, ITU G.8275.1, IETF SRv6 |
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

---

## Step-by-Step User Guide

### Step 1 — Launch & Switch to Print-Ready Light Mode
1. Open the app (it preloads the **5G SA (3GPP SBA) E2E** architecture).
2. Click the **Sun / Moon** icon at the top-right corner to switch between **CAD Dark Mode** and **Print-Ready Light Mode**.
3. Click the project title next to **NetArch Studio Pro** (top-left) to edit **Title, Subtitle, Customer, Revision, Author, and Date**—these automatically populate diagram title blocks and PDF/PPTX/HTML exports.

### Step 2 — Choose a Template or Start Blank
1. Click **Templates** in the top bar.
2. Search by domain or technology (e.g., `Open RAN`, `SRv6`, `VoNR`, `Shared GPU`, `Private 5G`, `IMT-2030`, `Mega-Core`).
3. Click **Replace Canvas** to load the blueprint cleanly, **Merge** to append it beside your current design, or **Blank Canvas** to start from scratch.

### Step 3 — Build & Connect Your Topology
1. Use the left **Element Library (168)** dock to browse categories (`All`, `RAN / 6G`, `Core / IMS`, `IP / MEF`, `Cloud / AI`, `Zones`), pin favorites to the **Scratchpad**, or press `/` to fuzzy-search by name, SDO, or alias.
2. **Drag** any stencil onto the canvas (or **double-click** to insert). Live compatibility hints appear as you drag near existing nodes.
3. **Connect nodes in two ways:**
   - Hover a node and drag from any of the four **`+`** port handles onto another node—the app automatically infers the standard interface (e.g., `N2`, `N3`, `N4`, `N11`, `Open-FH 7.2x`, `F1-C/U`, `E2`, `G.8275.1`, `MEF E-Line`), plane color, and default MTU/capacity.
   - Click a **`+`** port to open the **Smart Next-Hop** popover and spawn a standards-compatible peer in one click.
4. Double-click any node, zone, or annotation label to **rename inline**.
5. Use the floating bottom canvas toolbar to switch **Select / Pan / Connect / 2.5D Isometric / Add Note / Auto-Layout / Flow Simulator / Zoom / Fit to View**.

### Step 4 — Switch Between HLD, LLD & Perspectives
1. Use the **HLD | LLD** toggle in the top center bar:
   - **HLD:** Clean topology showing plane colors, interfaces, deployment type (`PNF` / `VNF` / `CNF`), and redundancy (`1+1`).
   - **LLD:** Adds management IPs, bandwidth capacities, VLAN IDs, and MTUs directly on nodes and links.
2. Use the perspective tabs at the top-left of the canvas: **Logical E2E**, **Physical Sites**, **Planes**, **Slices & VRFs**, and **Sync Chain**.

### Step 5 — Drill Down into Sub-Canvases
1. Double-click any zone badge labeled **`Double-click for LLD`** (for example, `5GC SBA Core DC` in the 5G SA template).
2. Edit the detailed leaf-spine fabric, K8s CaaS, and storage LLD independently.
3. Click the root name in the breadcrumb bar to return to the parent E2E HLD.

### Step 6 — Inspect & Edit Node, Link, or Zone Specs
1. Click any node, link, or container to select it (a contextual mini-toolbar also appears above the element).
2. In the right-hand **Inspector**:
   - **Node:** Edit `Basics` (hostname, deployment, vendor, model, cloud platform, SDO ref, lifecycle), `IP & VLAN` (IPv4/v6, loopback, signaling/UP IPs, ASN, VRF, VLANs, S-NSSAI), and `Hardware & SDO` (capacity, redundancy, vCPU, RAM, GPU, L1 accel, RT kernel, SR-IOV/DPDK, PTP class, rack/RU, unit cost).
   - **Link:** Edit `Interface`, `Capacity & SLA` (MTU, latency, optical budget, distance, QoS, MEF CIR/EIR), and `Ports & IPs`.
   - **Container:** Edit label, type, color, region, VRF, and S-NSSAI metadata.

### Step 7 — Validate Against Standards & Auto-Fix
1. Click **Validate** in the top bar (color-coded green `Pass`, amber `warn`, or red `err`).
2. Filter findings by SDO chip: `All`, `3GPP`, `ITU`, `ETSI`, `IEEE`, `IETF`, `O-RAN`, `AI-RAN`, `Cloud-RAN`, `vRAN`, `AnyRAN`, `MEF`.
3. Click any individual **Action** button (e.g., `Set MTU 1600B`, `Insert NRF-01 & Link`, `Insert PTP Grandmaster`, `Set 0.08ms Budget`) or click **Auto-Fix All Safe Issues** to remediate violations automatically.

### Step 8 — Automate Engineering Tasks
Open the **Automate** menu in the top bar to run:
- **Auto-IPAM CIDR Plan** — Generates conflict-free management IPv4/v6, loopback `/32`, and point-to-point `/31` link addresses.
- **Auto-VLAN & VRF Plan** — Applies standard telecom plane VRFs and VLAN IDs.
- **Geo-HA Pair Duplicator** — Clones the selected node into a redundant `1+1` HA pair.
- **E2E 6-Column Auto-Layout** — Cleanly arranges RAN → Transport → Core → IMS/DN domains.
- **Save Version Milestone** — Snapshots the current topology for visual diff comparison and restore.
- **Conditional Formatting** — Toggle overlays for **SPOF (Single Point of Failure)**, **MTU `< 1550B`**, **Lifecycle Badges (`New`/`Swap`)**, and **High Utilization (`>80%`)**.

### Step 9 — Use the Engineering Bottom Tray
Switch between all 8 tabs along the bottom edge:
- **Standards Validation** — SDO compliance audit with 1-click Auto-Fix.
- **IP Plan & IPAM** — VRF prefix utilization rollup and editable IP/VLAN/S-NSSAI table.
- **Link Matrix** — Full interface inventory (endpoints, plane, protocol, capacity, MTU, latency, VLAN, VRF).
- **BOM & Sizing** — Aggregated node count, total vCPU, RAM, GPU nodes, and estimated CAPEX cost.
- **DSL Sync** — Edit the diagram as concise text DSL and apply changes bidirectionally.
- **Call Flow** — Sequence view derived from your active topology interfaces.
- **42U Rack** — Physical RU elevation view for core/edge DC equipment.
- **Versions** — Compare and restore saved milestone snapshots.

### Step 10 — Import Existing Projects, PDFs, PPTX, XML & Photos Offline
Click **Import** in the top bar. All parsing runs **100% locally in your browser** in either **Replace** or **Merge** mode.

![Offline Multi-Format Import Modal](docs/screenshots/09-import-modal.png)

- **PowerPoint (`.pptx`)** — Inspects slides and lets you pick which slide to parse into editable nodes and links.
- **PDF (`.pdf`)** — Extracts FlateDecode text streams into a draft topology (with image preview fallback for scanned PDFs).
- **JSON (`.netarch.json`)** — Restores full projects including zones, drill-down sub-canvases, and milestones.
- **XML / Draw.io (`.xml`, `.drawio`)** — Imports both lossless NetArch XML and `diagrams.net` `mxGraphModel` files.
- **Photos (`.png`, `.jpg`, `.jpeg`, `.webp`)** — Import either as a **calibrated trace underlay** behind the canvas (with opacity/scale controls) or run **Canvas2D Auto-Vectorize** to detect boxes and convert them into nodes.
- **CSV / DSL (`.csv`, `.dsl`)** — Bulk-import inventories and scripted topologies.

### Step 11 — Export Deliverables Offline
Click **Export** in the top bar (or choose **All export options** for 4× PNG / JPEG quality controls) to generate slide-ready and engineering-ready deliverables directly in the browser:
- **PowerPoint (`.pptx`)** — Pure-JS OOXML 4-slide deck (Cover + HLD + LLD + editable table).
- **Multi-Page PDF (`.pdf`)** — Pure-JS A4 landscape PDF with diagrams and compliance audit sheet.
- **NetArch XML (`.xml`)** & **Draw.io XML (`.drawio.xml`)** — Lossless interchange and `diagrams.net` compatibility.
- **Project JSON (`.netarch.json`)** — Complete archive with metadata, sub-canvases, and milestones.
- **Vector SVG (`.svg`)** & **High-DPI PNG/JPEG (2×/4×)** — Crisp raster and infinite-resolution vector exports (plus `Ctrl+Shift+C` instant clipboard copy).
- **BOM & IP Plan (`.csv`)** — Spreadsheet / NetBox-friendly inventory.
- **Markdown LLD Report (`.md`)** — Ready for GitHub, GitLab, or Confluence.
- **Standalone Offline HTML (`.html`)** — Single-file portable interactive report with zero external requests.

---

## Offline Import & Export Matrix

| Format | Import | Export | Notes |
| :--- | :---: | :---: | :--- |
| **JSON** (`.netarch.json`) | Yes | Yes | Full lossless state, drill-down sub-canvases & milestones |
| **XML** (`.netarch.xml` / `.drawio.xml`) | Yes | Yes | Supports both NetArch XML and Draw.io / diagrams.net |
| **PDF** (`.pdf`) | Yes | Yes | Pure-JS multi-page A4 landscape PDF 1.4 export & offline import |
| **PowerPoint** (`.pptx`) | Yes | Yes | Multi-slide picker on import; Cover + HLD + LLD + `<a:tbl>` deck on export |
| **Images** (`.png`, `.jpg`, `.jpeg`, `.webp`) | Yes | Yes | Trace underlay or Auto-Vectorize on import; 2×/4× & clipboard on export |
| **SVG** (`.svg`) | Yes | Yes | Standalone vector graphic with title block |
| **CSV** (`.csv`) | Yes | Yes | BOM, hardware sizing & IP plan table |
| **DSL** (`.dsl`) | Yes | Yes | Bidirectional text-to-diagram sync in the **DSL Sync** tab |
| **Markdown** (`.md`) | — | Yes | Structured LLD documentation report |
| **Standalone HTML** (`.html`) | — | Yes | Single-file offline deliverable |

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl / Cmd + K` or `/` | Open Quick Insert & Command Palette |
| `Ctrl / Cmd + Z` / `Y` | Undo / Redo |
| `Ctrl / Cmd + D` | Duplicate selected node |
| `Ctrl / Cmd + Shift + C` | Copy 2× PNG diagram to clipboard |
| `Delete` / `Backspace` | Delete selected element(s) |
| `[` / `]` | Toggle left library dock / right inspector |
| `Z` | Zoom / fit diagram |
| `Escape` | Close active modal or clear selection |
| `?` | Open Keyboard Shortcuts help modal |

---

## Local Development & Build

Requires **Node.js 18+**.

```bash
# 1. Install dependencies
npm install

# 2. Start local dev server (http://localhost:3000)
npm run dev

# 3. Type-check with TypeScript
npm run lint

# 4. Build production bundle (dist/)
npm run build

# 5. Preview production build locally
npm run preview
```

---

## Project Structure

```text
├── docs/screenshots/          # Light Mode print screens used in this README
├── index.html                 # App entry point & metadata
├── src/
│   ├── components/
│   │   ├── TopBar.tsx         # Project header, HLD/LLD toggle, Templates, Import, Automate, Validate, Export, Theme
│   │   ├── LibraryDock.tsx    # Searchable 168-element SVG stencil library & favorites scratchpad
│   │   ├── CanvasViewport.tsx # Pan/zoom CAD canvas, perspectives, drill-down, ports, mini-toolbar, minimap
│   │   ├── InspectorDrawer.tsx# Context-sensitive Node, Link & Container editor
│   │   ├── BottomTray.tsx     # Validation, IPAM, Link Matrix, BOM, DSL, Call Flow, 42U Rack, Versions
│   │   └── Modals.tsx         # Templates Gallery, Offline Import, Export, Command Palette & Shortcuts
│   ├── data/
│   │   ├── library.ts         # 168 telecom/IP/cloud/AI/RAN element definitions
│   │   ├── svgIcons.ts        # Offline inline SVG generator (2D & 2.5D isometric)
│   │   ├── interfaces.ts      # Plane styles, 95+ interface presets & compatibility rules
│   │   └── templates.ts       # 18 end-to-end architecture blueprints + Core DC drill-down
│   ├── engine/
│   │   ├── router.ts          # Orthogonal / bezier / straight / SBA bus link router
│   │   ├── validator.ts       # 11-SDO compliance checker & 1-click Auto-Fix engine
│   │   └── workflows.ts       # Auto-IPAM, Auto-VLAN/VRF, Geo-HA, 6-column layout & DSL sync
│   └── io/
│       ├── zipUtils.ts        # Pure-JS ZIP reader/writer (STORE + Deflate)
│       ├── importers.ts       # Offline PDF, PPTX, XML/Draw.io, JSON, Photo, CSV & DSL importers
│       └── exporters.ts       # Offline PDF, PPTX, XML/Draw.io, JSON, SVG, PNG/JPEG, CSV, MD & HTML exporters
└── package.json
```
