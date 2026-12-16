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
        '**Where We Left Off (All Verified & Live):** We now have a genuinely fluid **3D Sketching + Wobble Parallax + Latched MIDI Console** built on top of our calibrated **4-View Orthographic SVG (`orthographic_clean.svg`) → 3D Blueprint (`OrthographicBlueprint3D`) → Class-A Quad-Loft Baseplate & Steerable Hanger** pipeline! **SoftLine3D** lets you click on the active plane or press-and-drag to pull a perpendicular colored 3D box face (`X=Red, Y=Green, Z=Blue`), hold **`Shift`** to keep AccuDraw’s compass fixed (flipping `keepOriginFixed`), hold **`Ctrl/Meta`** to flip drag mode (`Z-Pull ↔ View Orbit`), right-click to cascade Reset → Finish → Exit Tool, tentative-snap (`MMB`, `LMB+RMB` / `RMB+LMB`, or `` ` `` / `\`) right onto `Line2` endpoints/wireframes/landmarks, and press **`G`** even from Orbit mode to jump AccuDraw there and immediately start drawing! **Spacebar** holds toggle cursor-anchored spiral wobble with smooth brake-in-place (zero jump on press or release), and the **MIX-101 (2D SVG / 3D Hardware) + `LiveParamRack`** now share one unified latched console with bidirectional highlights and full AccuDraw/SoftLine MIDI control.',
        '**Exact Next Step:** Sculpt and save the Official Flying-Buttress Curves (`💾 Official`) with `SoftLine3D` + Spacebar Wobble + `LiveParamRack`, then loft the remaining Class-A Quad-Flow Hanger patches directly from those verified curves inside `steeringRigOffset` and assemble the full 7-ply concave `SkateboardDeckBuilder`!'
      ];
    }

  static sidebar_roadmap_steps() {
        return [
          'Session Accomplishments (Steps 1–12):\n' +
          '✓ Steps 1–7: Midline/Construction layers, SkateboardDeckBuilder, calibrated 4-View SVG Blueprint, Ortho Cam, and Class-A Quad-Loft Baseplate.\n' +
          '✓ Steps 8–9: Hanger 3D Curves + Pivot-to-Bushing Steering Rig + Procedural EDM Plasma Showreel + DjController/MidiSculpt3D.\n' +
          '✓ Step 10: Cursor-anchored spiral ease-in & brake-in-place Spacebar Wobble + ViewDepth3D anchoring on point placement.\n' +
          '✓ Step 11: SoftLine3D Shift (Origin-Anchor) & Ctrl/Meta (Drag-Mode) flips, Line2 endpoint-jump Tentative Snap, RMB exit, G-to-start, crisp HTML/CSS HUD (with key-in coords even when UI box is hidden), & auto-save.\n' +
          '✓ Step 12: Unified latched MIX-101 + LiveParamRack console with bidirectional slider/MIDI highlights & full AccuDraw controls (through-mesh depthTest, hue, alpha, size, indexing).\n\n' +
          'Next Steps:\n' +
          '→ Loft final Class-A Quad-Flow Hanger patches from saved Official Curves inside steeringRigOffset.\n' +
          '• Promote SoftLine3D + MidiSculpt3D + LiveParamRack into Library/cad/ as universal Lego.'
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
          'SoftLine 3D, Wobble & AccuDraw Hotkeys:\n' +
          '• C+3: SoftLine 3D • RMB Tap: Reset → Finish → Exit Tool • G: Go to Snap/Cursor & Start SoftLine\n' +
          '• LMB Click = Point • LMB Drag = 3D Perpendicular Face Pull • Ctrl/⌘+Drag = Flip Pull ↔ Orbit\n' +
          '• Shift+Click/Pull = Keep Origin Fixed (or Flip) • Shift+Hover = Edit/Split(◆)/Extend(◎) • Shift+Del = Delete\n' +
          '• MMB / LMB+RMB / ` / \\: Tentative Snap (jumps to near line ends; tap again to cycle)\n' +
          '• Spacebar (Hold): Smooth Spiral Wobble Toggle (brakes in place on release)\n' +
          '• Type numbers + Tab / Enter / X / Y / Z / P (Rect/Polar) / B (Index) / U (Box)\n' +
          '• T / F / S / V+P: Top, Front, Side, View Plane • E+W / E+X / E+M: Wire, X-Ray, Midline'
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