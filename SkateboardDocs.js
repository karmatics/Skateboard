/**
 * SkateboardDocs — Living Documentation & Tomorrow-Ready Handoff for Skateboard CAD Studio
 * ----------------------------------------------------------------------------------------
 * Captures the complete state of our 3D Lego integration, calibrated 4-View Orthographic SVG
 * workflow, Class-A Quad-Loft Baseplate, Hanger Flying-Buttress 3D Curves, Real Truck Steering
 * Axis kinematics, and EDM Plasma Showreel so any fresh thread can pick up instantaneously.
 */
class SkateboardDocs {
  static getMeta() {
    return {
      kicker: 'Skateboard CAD • 3D Lego Tip-of-the-Spear Handoff',
      title: '🛹 Skateboard — Class-A Quad CAD, 4-View Blueprint & Steering Rig',
      subtitle: 'Complete session handoff: calibrated 4-view orthographic SVG projection, Class-A quad-loft baseplate, tangent flying-buttress 3D curves, true Pivot-to-Bushing steering axis, and procedural EDM Plasma Showreel.'
    };
  }

  static manifest() {
    return [
      {
        section: 'session_handoff',
        partLabel: 'Section 1 • Tomorrow-Ready Handoff',
        title: 'Where We Left Off & Exact Starting Point for Next Thread',
        blocks: [
          { id: 'p_roadmap_status', type: 'p' },
          { id: 'sidebar_roadmap_steps', type: 'sidebar', kicker: 'Execution Tracker', title: 'Completed Steps (1–8c) & Tomorrow’s Step 9' }
        ]
      },
      {
        section: 'cad_geometry_specs',
        partLabel: 'Section 2 • Verified Ruckus Truck Millimeter Geometry & Kinematics',
        title: 'Scraped 4-View Dimensions, G1-Tangent Baseplate, Hanger Curves & Steering Axis',
        blocks: [
          { id: 'p_geometry_details', type: 'p' },
          { id: 'p_steering_kinematics', type: 'p' },
          { id: 'sidebar_shortcuts', type: 'sidebar', kicker: 'AccuDraw & Layer Hotkeys', title: 'Drafting, Ortho Blueprint & View Commands' }
        ]
      },
      {
        section: 'lego_architecture',
        partLabel: 'Section 3 • Reusable 3D ↔ Luno Lego Stack',
        title: 'Library Plug-Ins, RUN: CLIENT Live 3D API & Cross-Pipeline Harmony',
        blocks: [
          { id: 'p_layers', type: 'p' },
          { id: 'p_live_api', type: 'p' },
          { id: 'sidebar_lazy_slices', type: 'sidebar', kicker: 'Standardized Lego Slices', title: 'Plug-and-Play Library Modules' }
        ]
      }
    ];
  }

  static p_roadmap_status() {
      return [
        '**Where We Left Off (Fresh-Thread Handoff):** We now have the full **Skateboard CAD + SoftLine 3D + DJ-Tech MIX-101 + SVG Parameter Rack** Lego stack wired in: (1) Calibrated **4-View Orthographic SVG Blueprint** (`orthographic_clean.svg` + `OrthographicBlueprint3D.js` with `blueprintGroup.userData.getSnapPoints()` registration landmarks); (2) **Class-A Quad-Loft Baseplate** + **Hanger 3D Construction Curves** + **Real Pivot-to-Bushing Steering Rig** (`setSteerAngle`) + **EDM Plasma Showreel**; (3) **DJ-Tech MIX-101 (`DjController`)** floating 2D SVG overlay + pop-up 3D hardware view; (4) **`LiveParamRack.js`** (`SvgParamSlider` with relative micro-drag, soft-takeover `SceneControlRouter.applySmartSlider`, hold-pill MIDI learn, color-synced onto the 2D/3D DJ controller, plus `api.showRack(spec)` / `LunoLiveRack.show(spec)` for instant `RUN: CLIENT` UIs); and (5) **`SoftLine3DCommand` (`SoftLine3D.js`)** featuring **Hover Base Plane -> LMB Press & Drag to Pull Perpendicular Colored Box Face (Red=X, Green=Y, Blue=Z) -> Release to Place 3D Point**, native `LMB+RMB` Tentative Snapping (`TentativePointHandler`), MicroStation `RMB Tap` Reset (2x exits to Orbit cleanly), `Shift+Click` Origin-Invert (`M+O` toggles default), `Shift+Hover` Vertex/Midpoint-Split(`◆`)/Endpoint(`◎`) editing, Capsule Pipe mode, and tiny 3D Jack Crosshair + Clear-Protractor Box.',
        '**Exact Next Steps for the New Thread:** (1) Test `SoftLine 3D` (`C+3`), Tentative Snap (`LMB+RMB`), `RMB` Reset, `LMB-Drag` Z-Pull, `🎚️ SoftLine Rack`, and cursor-centered Wobble (`M+W` + `_stickyWobbleInstant`); note if `LiveParamRack.js` needs any restore/check since the previous multi-turn paste showed `-502 LOC` on `LiveParamRack.js`. (2) Drop in your updated, artifact-free 4-view orthographic SVGs (fixing the kingpin-above-axle mismatch in the original Nano Banana drawing). (3) Use `SoftLine 3D` / `DrawCurve` + MIDI to sculpt & save the **Official Flying-Buttress Curves**, then loft the **Class-A Quad-Flow Hanger Surface** inside `steeringRigOffset` and assemble the full dual-truck concave Skateboard!'
      ];
    }

  static sidebar_roadmap_steps() {
      return [
        'Completed (Steps 1–11):\n' +
        '✓ Steps 1–7: Layers, DeckBuilder, 4-View Orthographic SVG + Ortho Cam, Class-A Quad-Loft Baseplate.\n' +
        '✓ Step 8: Hanger 3D Curves, Pivot-Axis Steering Rig & Plasma EDM Showreel.\n' +
        '✓ Step 9: DjController (2D SVG default + 3D Pop-Up) + MidiSculpt3D.\n' +
        '✓ Step 10: SvgParamSlider & LiveParamRack (micro-drag, soft-takeover, color-coded MIDI sync, RUN: CLIENT DSL).\n' +
        '✓ Step 11: SoftLine3DCommand (LMB-Drag Z-Pull Colored Box Faces, 3D Jack Crosshair, Clear-Protractor Box, Capsule Pipe, Shift-Hover Move/Split/Extend, Tentative LMB+RMB, RMB Reset, Instant Cursor Wobble).\n\n' +
        'New Thread Starting Point:\n' +
        '→ 1. Smoke-test SoftLine3D + Tentative Snap + Z-Pull + Wobble + LiveParamRack (verify LiveParamRack.js intact).\n' +
        '→ 2. Swap in updated clean 4-view SVG drawings (kingpin below axle).\n' +
        '→ 3. Sculpt Official Buttress Curves & loft Class-A Quad-Flow Hanger inside steeringRigOffset.'
      ];
    }
  static p_geometry_details() {
    return [
      '**Verified Ruckus Truck Millimeter Blueprint (`orthographic_clean.svg`, bolt-calibrated `5.7705 px/mm`):** Baseplate `54.8 × 74.0 × 6.1 mm` (`baseCornerR = 4.2 mm`, sharp bottom bevel `rBot = 0.4 mm`, larger top round `rTop = 1.8 mm`), New School bolts `±20.6375 × ±26.9875 mm`, Kingpin `18.9°` (`kingpinBaseZ = -20.95 mm`, `kingpinSeatH = 17.2 mm`, `kingpinLength = 50.5 mm`), Pivot Cup `(0, 18.8, +23.0 mm)`, Axle `(0, 46.1, +12.2 mm)` with `140.0 mm` hanger (`R = 9.1 mm` straight across `X ∈ [-60..+60]`, stepping to `R = 7.8 mm` bearing shoulders at `±70 mm`). Note: Nano Banana slightly mismatched Front vs Back kingpin protrusion & wheel diameter; Side & Top views serve as the primary geometric ground truth.'
    ];
  }

  static p_steering_kinematics() {
    return [
      '**True Mechanical Steering Axis:** Inside `TruckBlockout.build()`, `steeringRigGroup` is anchored at `P_pivot = (0, 18.8, +23.0 mm)` with unit hinge axis `normalize(P_ring - P_pivot)` passing straight through the Bushing Collar Center `P_ring = (0, 36.0, -10.7 mm)` (`~27.0°` from the deck plane, visualized as the purple dashed `SteeringPivotAxis` line). Calling `truckBuilder.setSteerAngle(deg)` (or dragging the **Steer / Carve** slider, or `api.setSteerAngle(deg)`) rotates the entire upper assembly (`Axle`, `Speed Rings`, `Wheel Guides`, `Hanger 3D Curves`, and future Class-A Hanger) in real time at 60 FPS with zero geometry rebuild.'
    ];
  }

  static sidebar_shortcuts() {
      return [
        'AccuDraw, SoftLine 3D & Layer Hotkeys (hover viewport):\n' +
        '• C+3: SoftLine 3D (Click=point, Drag=orbit, Jog=Z-Plane, Shift+Hover=Move/Split(◆)/Extend)\n' +
        '• C+L / C+B / C+A / C+R / C+C / C+P / C+N: Line, Curve, Arc, Rect, Circle, Capsule, Point A/B\n' +
        '• M+W / M+F / M+D / M+X: Toggle Wobble, Cycle Visual Feedback, Cycle Depth Axis, Mirror-X\n' +
        '• T / F / S / V+P: Top, Front, Side (X=0 Midline!), View Plane\n' +
        '• B: Toggle Axis Auto-Index ON/OFF • LMB+RMB (or Mid-Click): Tentative Snap\n' +
        '• E+W / E+X / E+M: Wire Surfaces, X-Ray Ghost, Toggle Midline\n' +
        '• E+J / E+I / E+4 / E+S: Copy Sketch JSON, Import/Overlay, 4-View, Snapshot'
      ];
    }
  static p_layers() {
    return [
      '**Class-A CAD Quad Wireframe Lego (`Library/cad/CadLayerManager.js`):** Any structured mesh can attach `mesh.userData.cadQuadWireGeometry` (pure U/V iso-lines with zero triangle diagonals). Switching that layer to `wireframe` renders crisp Rhino/SolidWorks-style quad lines; switching to `solid` restores the physical satin cast-aluminum material instantaneously. `ThreeJSLoader` natively supports `alpha: true`, `preserveDrawingBuffer: true`, and `OrthographicCamera` resizing.'
    ];
  }

  static p_live_api() {
      return [
        '**Live 3D ↔ LLM Control (`globalThis._activeSkateboard.api` & `LunoLiveRack`):** Exposes `showRack(spec)` (conjures a floating dialog of custom color-coded `SvgParamSlider`s mapped directly to the 2D SVG / 3D MIX-101 with `SceneControlRouter.applySmartSlider` soft-takeover — callable live via `RUN: CLIENT` without writing files!), `openDj("2d"|"3d")`, `setWobble(on, amp, spd)`, `setFeedbackMode(mode)`, `setDepthMode(mode)`, `saveOfficialCurves()`, `getSummary()`, `setSteerAngle(deg)`, `setLayer(id, state)`, `updateTruckParams(patch)`, `exportSketch()`, and `importSketch(json, asOverlay)`.'
      ];
    }
  static sidebar_lazy_slices() {
    return [
      'Reusable Lego Plug-Ins (Library/):\n' +
      '• Library/ThreeJSLoader.js — Alpha/PreserveDrawingBuffer WebGL + Ortho resize + Bloom\n' +
      '• Library/CadModules.js — Dynamic CAD slice (`blueprint`, `sketch`, `compass`, `drawing`)\n' +
      '• Library/cad/OrthographicBlueprint3D.js — 4-View calibrated SVG -> 3D Cage/Slice projector\n' +
      '• Library/cad/CadLayerManager.js — Multi-root per-layer/part + Class-A Quad Wireframe\n' +
      '• Library/cad/ui/AccuDrawPanel.js — Shared CAD tools, layers, parts & Sketch JSON panel\n' +
      '• Library/cad/MeshCrossSection.js — Arbitrary plane slicer -> native snappable PathElements\n' +
      '• Library/CadSketchBridge.js — Canonical mm/m Sketch JSON + 4-View capture\n' +
      '• Skateboard/PlasmaShowreel.js — 5-Act Plasma FX + Truck Steering + Web Audio EDM Synth'
    ];
  }
}

globalThis.SkateboardDocs = SkateboardDocs;
if (typeof module !== 'undefined' && module.exports) module.exports = SkateboardDocs;