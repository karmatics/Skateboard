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
      '**Where We Left Off (All Verified & Live):** We now have a genuinely smooth **2D Photo → Nano Banana Line Drawing → Cleaned 4-View Orthographic SVG (`orthographic_clean.svg`) → 3D Expanded Blueprint Layer (`OrthographicBlueprint3D`) → Class-A Parametric Quad-Loft CAD** pipeline! The **Baseplate** (`Baseplate_Flange` + `Baseplate_Spine`) is built with pure analytical quad-flow surfaces (zero voxel jitter, zero diagonal triangle clutter via `cadQuadWireGeometry`, sharp `0.4 mm` deck-contact bottom edge, larger `1.8 mm` top edge round, exact circle-tangent front & rear walls, and zero flat spot on the pivot crest). The **Hanger 3D Construction Curves** (`hanger_construction`) match the 4-view blueprints with a dead-straight horizontal grind bar, smooth tangent flying buttresses entering both Upper & Lower Orange Bushing Collar Rings, and a deep backward-carved Horseshoe Cutout clearing the kingpin locknut. Plus, the entire upper hanger/axle/wheel assembly now **carves realistically around the true mechanical Steering Pivot Axis** (`Pivot Cup Center → Bushing Ring Center`), showcased in `PlasmaShowreel.js` with a procedural Web Audio deep-fat EDM Reese synth bass & sparkle vortex!',
      '**Exact Next Step Tomorrow (Step 9):** Skin the **Class-A Analytical Quad-Flow Hanger Surface** directly off the verified `hanger_construction` curves (straight horizontal beam + shoulder steps + Kingpin-side flying buttresses + Horseshoe Nut Cove + Pivot-side triangular throat + Pivot Pin), mounted cleanly inside `steeringRigOffset` so the polished cast-aluminum hanger + axle + wheels carve smoothly on the true steering axis — then assemble the full 7-ply concave Skateboard (`SkateboardDeckBuilder`) with both steerable Ruckus trucks!'
    ];
  }

  static sidebar_roadmap_steps() {
      return [
        'Session Accomplishments (Steps 1–9):\n' +
        '✓ Step 1: Wired Midline/Construction layers + discoverParts() + part SmartPlane gizmos.\n' +
        '✓ Step 2: Built SkateboardDeckBuilder (7-ply concave deck + dual trucks + 4 lathe wheels).\n' +
        '✓ Step 3: Cleaned orthographic.svg -> orthographic_clean.svg (5.7705 px/mm) + Library/cad/OrthographicBlueprint3D.js + Ortho Cam.\n' +
        '✓ Step 4: Expanded 4-View Projection Box (Top View ABOVE truck, Blueprint Spread slider, projection rails, stripped label glyphs).\n' +
        '✓ Step 5: Native alpha/preserveDrawingBuffer/Ortho resize in ThreeJSLoader + CadModules blueprint slice + globalThis._activeSkateboard.api.\n' +
        '✓ Step 6: Analytical G1-tangent Baseplate construction lines (no pivot flat spot, circle-tangent front/rear rounds, exact 18.9° kingpin).\n' +
        '✓ Step 7: Class-A Analytical Quad-Loft Baseplate + zero-diagonal quad wireframe (cadQuadWireGeometry) + Polished Satin Cast Aluminum.\n' +
        '✓ Step 8: 4-View reconstructed Hanger 3D Curves & Tangent Flying Buttresses + Real Pivot-to-Bushing Steering Rig (setSteerAngle) + Procedural EDM Plasma Showreel!\n' +
        '✓ Step 9: Wired DjController (2D SVG overlay default + Pop-Up 3D MIX-101) & MidiSculpt3D (Jog/Fader/EQ 3D Depth Scrub + View-Wobble Parallax Bullseye + 4 Visual Feedback Models + ±X Mirror + Official Buttress Curve Save/Load)!\n\n' +
        'Next Steps:\n' +
        '→ Step 10: Sculpt & save the Official Flying-Buttress Curves with DJ MIDI + Wobble, then loft Class-A Quad-Flow Hanger patches directly from them.\n' +
        '• Step 11: Promote MidiSculpt3D into Library/cad/ so every AccuDraw 3D app gets Wobble-Parallax MIDI sculpting.'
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