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
        '**Where We Left Off (Association for AI Rights Conference Build):** We cleaned up the skateboard truck into a precision CAD armature ready for sculptural ball-spraying: (1) **Baseplate (`_buildUnifiedBaseplateSDF`)** is 100% intact; (2) **Old messy sculptural hanger surfaces** are archived as `obsolete-parametric` / `obsolete-sdf` in `TruckBlockout.js` (kept in code, hidden by default); (3) **Clean Revolved Hanger Armature (`_buildCleanHangerArmature`)** exposes only pure non-sculptural surfaces of revolution — **`Hanger_KingpinRing120`** (~120° outer/front arc sticking out furthest from the kingpin, with radial end-caps and live `kingpinRingArcDeg` slider), **`Hanger_AxleTube`**, and **`Hanger_PivotPin`** — all steering cleanly around the true Pivot-to-Bushing axis; (4) **4-View Orthographic SVGs (`OrthographicBlueprint3D.js`)** now render with a crisp ~50% translucent per-view colored fill (`Path2D` canvas quads aligned 1:1 with the snappable vector lines); (5) **Rigid-Quaternion Wobble (`CameraViewTools.installCameraWobble`)** + `_withSteadyCamera()` keeps the 3D cursor mathematically pinned to the exact screen pixel during wobble, plane flips (`T`/`F`/`S`), and `SoftLine3D` LMB-Drag Z-Pull; and (6) **True MicroStation AccuDraw Tentative Points & Nested Reset (`RMB`)** are hardened across `EventHandlers.js`, `TentativePointHandler.js`, `SoftLine3D.js`, and `TruckBlockout.getSnapPoints()`.',
        '**Canonical MicroStation AccuDraw Spec (for all future threads):** (a) `LMB+RMB` chord (240ms window + full both-button release suppression) or `Middle-Click` snaps a Tentative Point to ANY CAD vertex/midpoint, truck armature landmark (`KingpinRing120` arc ends/apex/bore, `AxleTube` stations/quadrants, `PivotPin`, Baseplate corners/bolts), dense 4-View SVG segment, or mesh surface. (b) A regular **Data Point (`LMB` click anywhere on the viewport)** unconditionally accepts an active Tentative Point (never hijacked by orbit or Z-pull drag). (c) **Nested `RMB` Reset** always peels off the innermost active state first: `1) Tentative Point / Snap Overlay -> 2) Active Drag -> 3) AccuDraw Locks -> 4) In-Progress Element -> 5) Idle Exit to Orbit` (and clears Tentative Points even in View/Orbit mode).',
        '**Next Phase (Multi-Surface Axle + ZBrush-Lite Ball Sculpting + Full 12-Input MIDI):** Eventually we will split `Hanger_AxleTube` into minimal inner cuttable surfaces while keeping the outer bearing ends as pure surfaces of revolution inside the smooth flying buttresses. Next up: review screenshots & Claude’s ball-sculpting notes, then build a Luno-native **`BallSculpt3D`** Lego module (spray + sandblast + draw + smooth clay spheres directly onto our clean truck armature, with full 12-control DJ-Tech MIX-101 MIDI mapping + Jog orbit + AccuDraw 3D camera drag) for the **Association for AI Rights** annual conference presentation.'
      ];
    }

  static sidebar_roadmap_steps() {
      return [
        'Completed (Steps 1–13):\n' +
        '✓ Baseplate Class-A Quad-Loft (intact) + Pivot-to-Bushing Steering Rig.\n' +
        '✓ Clean Non-Sculptural Hanger Armature: ~120° Kingpin Ring, Axle Tube, Pivot Pin (old sculptural surfaces archived as OBSOLETE).\n' +
        '✓ 4-View Orthographic SVG Blueprints with ~50% translucent per-view colored fill.\n' +
        '✓ Rigid-Quaternion Wobble + _withSteadyCamera() zero-drift plane projection & SoftLine3D Z-Pull.\n' +
        '✓ MicroStation Tentative Point (accept-anywhere Data Click + chord cooldown) & 5-level Nested RMB Reset + rich armature snap points.\n\n' +
        'Upcoming (Conference Showcase):\n' +
        '→ Review Ball Sculpt screenshots & Claude notes.\n' +
        '→ Design & build Luno-native BallSculpt3D (Spray/Sandblast/Draw + full 12-control MIDI + Jog orbit + AccuDraw 3D drag).\n' +
        '→ Multi-surface Axle Tube split so inner cut zone stays minimal inside sculpted flying buttresses.'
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