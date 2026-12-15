/**
 * SkateboardDocs — Living Documentation for Ruckus Skateboard Truck CAD & Sketch Studio
 */
class SkateboardDocs {
  static getMeta() {
    return {
      kicker: 'Skateboard Truck CAD • Modular Lego Architecture',
      title: '🛹 Skateboard — Photo Alignment, AccuDraw Midline Snapping & CAD Layers',
      subtitle: 'Composable Lego workflow combining ThreeJSLoader, CadModules + AccuDrawPanel, CadLayerManager (Wireframe Outer Surfaces + Construction/Midline), and CadSketchBridge.'
    };
  }

  static manifest() {
    return [
      {
        section: 'workflow',
        partLabel: 'Section 1 • Human + AI Iterative CAD Loop',
        title: 'Midline Snapping, Photo-Behind Alignment & AccuDraw Markup',
        blocks: [
          { id: 'p_loop_overview', type: 'p' },
          { id: 'sidebar_shortcuts', type: 'sidebar', kicker: 'AccuDraw & Layer Hotkeys', title: 'Essential Drafting, Midline & View Commands' }
        ]
      },
      {
        section: 'lego_architecture',
        partLabel: 'Section 2 • Composable 3D App Legos',
        title: 'How Any 3D App Plugs Into AccuDraw, Layers & Sketch Export',
        blocks: [
          { id: 'p_layers', type: 'p' },
          { id: 'sidebar_lazy_slices', type: 'sidebar', kicker: 'Standardized Lego Slices', title: 'Plug-and-Play Library Modules' }
        ]
      }
    ];
  }

  static p_loop_overview() {
    return [
      '**1. Align a Photo Behind 3D:** Drop or `Ctrl+V` a photo of the physical truck onto the viewport. Use `Behind 3D`, `Camera FOV`, and `Top / Side (X) / Inner (Z) / 3/4` presets until the 3D truck lines up with the photo.',
      '**2. Snap to the X=0 Midline & Construction Lines:** Switch **Layers & Wireframe** to `Wire+Const` (`E+W`) or `X-Ray+Mid` (`E+X`). Outer aluminum surfaces turn into see-through wireframe/X-ray while the **Midline (X=0)** spine/hanger profiles and **Construction** axes stay crisp. Use `LMB+RMB` (or `Middle-Click`) to tentative-snap directly to 45+ midline and contour landmarks, or press `S` (Side plane) to sketch right on the `X=0` midline!',
      '**3. Export to LLM & Compare:** Click **📋 Sketch JSON** (`E+J`) to copy your drawn curves + truck landmarks in canonical millimeter coordinates (`X=axle, Y=height from baseplate, Z=+nose`), plus **📸 Snap** (`E+S`) or **📐 4-View** (`E+4`). Paste back LLM JSON into **📥 Overlay** (`E+I`) to compare.'
    ];
  }

  static sidebar_shortcuts() {
    return [
      'AccuDraw & Layer Hotkeys (hover viewport):\n' +
      '• C+L / C+B / C+A / C+R / C+C / C+P: Line, Curve, Arc, Rect, Circle, Capsule\n' +
      '• C+M / C+T / C+S / C+D / C+G: Move, Rotate, Scale, Delete, 3D Gizmo\n' +
      '• T / F / S / V+P: Top, Front, Side (X=0 Midline!), View Plane\n' +
      '• LMB + RMB (or Mid-Click): Tentative Snap to midline/vertex/line\n' +
      '• E+W / E+X / E+M: Wire+Const, X-Ray+Midline, Toggle Midline\n' +
      '• E+J / E+I / E+4 / E+S: Copy Sketch JSON, Overlay, 4-View, Snapshot\n' +
      '• Q: Align Compass to surface normal • L: Smart Lock • G: Set Origin'
    ];
  }

  static p_layers() {
    return [
      '**Shared `CadLayerManager` Lego:** Models tag groups with `userData.cadLayer` (`surfaces`, `hardware`, `midline`, `construction`, `guides`) and expose `getLayerSpecs()` + `getSnapPoints(THREE)`.',
      '**Zero-Bloat `AccuDrawPanel` Lego:** Any 3D app passes its `CadLayerManager` and `app.loadAccuDraw(...)` slice into `Library/cad/ui/AccuDrawPanel.js` to immediately get tool buttons, active tool settings, per-layer visibility + `Solid / Wire / Edges / X-Ray` mode + opacity sliders, and Sketch-to-LLM export without duplicating UI code.'
    ];
  }

  static sidebar_lazy_slices() {
    return [
      'Reusable Lego Plug-Ins (Library/):\n' +
      '• Library/ThreeJSLoader.js — Alpha WebGL stage + studio lighting\n' +
      '• Library/cad/CadLayerManager.js — Per-layer Solid/Wire/Edges/X-Ray & opacity\n' +
      '• Library/cad/ui/AccuDrawPanel.js — Shared CAD tools, layers & Sketch JSON panel\n' +
      '• Library/CadSketchBridge.js — Canonical mm/m Sketch JSON + 4-View capture\n' +
      '• Library/AccuDrawManipulator.js — SmartPlane 3D gizmo + dial + resize\n' +
      '• Library/ViewDepth3D.js & CameraViewTools.js — Cursor zoom, Depth, Wobble'
    ];
  }
}

globalThis.SkateboardDocs = SkateboardDocs;
if (typeof module !== 'undefined' && module.exports) module.exports = SkateboardDocs;