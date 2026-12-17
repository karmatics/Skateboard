/**
 * MidiSculpt3D — 3D Curve & Flying-Buttress Sculpting via DJ-Tech MIX-101 + View-Wobble Parallax
 * -----------------------------------------------------------------------------------------------
 * Designed as a self-contained Lego module (built in Skateboard first, ready to promote to Library/cad).
 * Combines:
 *   1. Floating 2D SVG DJ-Tech MIX-101 Overlay (default) + Pop-Up Interactive 3D Hardware Dialog.
 *   2. Real-time 3D Depth Scrubbing (Sightline Eye-Ray, Plane Normal, World X/Y/Z) via Jog/Fader/Encoders.
 *   3. View-Wobble Parallax Coupling: keeps AccuDraw projecting live onto a world-anchored depth plane
 *      as the camera wobbles (plus manual Wobble Phase Scratch via Crossfader), so a point converges to
 *      zero parallax swim ONLY when its 3D depth matches the target landmark!
 *   4. 4 Selectable 3D Visual Feedback Models (Laser+Gauge, Parallax Bullseye, Spline Curvature Comb, Minimal).
 *   5. X-Mirror Symmetry preview/commit & Official Skateboard Buttress Curve storage/export.
 */
class MidiSculpt3D {
  static FEEDBACK_MODES = [
    { id: 'laser',    label: 'Laser + Gauge',     desc: 'Sightline laser ray, mm depth ticks, X=0/Y=0 drop lines & mirror bead' },
    { id: 'parallax', label: 'Parallax Bullseye', desc: 'Tracks wobble convergence trail — shrinks to tight bullseye at exact 3D depth' },
    { id: 'comb',     label: 'Curvature Comb',    desc: 'Live Bezier tangent handles, curvature normal comb & X-mirror ghost spline' },
    { id: 'minimal',  label: 'Minimal Bead',      desc: 'Clean glowing bead + thin drop ticks for unobstructed blueprint tracing' }
  ];

  static DEPTH_MODES = [
    { id: 'sightline', label: 'Sightline (Ray)' },
    { id: 'normal',    label: 'Plane Normal' },
    { id: 'x',         label: 'World X (Sym)' },
    { id: 'y',         label: 'World Y (Height)' },
    { id: 'z',         label: 'World Z (Fore/Aft)' }
  ];

  static OFFICIAL_STORAGE_KEY = 'skateboard:official_buttress_curves_v1';

  constructor(skateboardApp, options = {}) {
      this.sk = skateboardApp;
      this.options = options;
      this.slice = null;
      this.adapter = null;

      // DJ Controller state (2D SVG default + pop-up 3D dialog)
      this.djActive = false;
      this.djViewMode = '2d'; // '2d' | '3d'
      this.djCtrl2D = null;
      this.djCtrl3D = null;
      this.djDialog3D = null;
      this._djScriptsLoaded = false;

      // 3D Sculpting & Wobble state
      this.sculptEnabled = true;
      this.depthMode = 'sightline';      // 'sightline' | 'normal' | 'x' | 'y' | 'z'
      this.feedbackMode = 'minimal';     // 'minimal' | 'laser' | 'comb' | 'parallax'
      this.mirrorX = false;
      this.depthOffsetMM = 0;            // Relative mm offset along active depth axis
      this.depthStepMM = 0.75;           // mm per jog tick
      this.wobbleAmp = 0.085;            // radians (~4.8 deg)
      this.wobbleSpeed = 0.42;           // cycles/sec
      this.manualPhaseMode = false;
      this.manualPhaseRad = 0;

      // Sightline base-frame anchor
      this._sightAnchor = null;
      this._sightForward = null;
      this._baseOriginSnapshot = null;

      // 3D Visual Feedback objects
      this.fxGroup = null;
      this._fx = {};
      this._parallaxHistory = [];
      this._lastPointStr = '';
      this._hudEl = null;
      this._onUiSync = typeof options.onUiSync === 'function' ? options.onUiSync : null;

      // Curvature/Balance defaults
      this.curvature = 1.0;
      this.balance = 1.0;
      this.inkHue = 155;
      this._planeCycle = ['top', 'front', 'side', 'view'];
      this._planeIdx = 0;
      this._origControlsUpdate = null;
      this._manualPhaseInstalled = false;
    }
  // =========================================================================
  // LAZY SCRIPT LOADING & DJ CONTROLLER (2D SVG DEFAULT + POP-UP 3D)
  // =========================================================================
  async ensureDjScriptsLoaded() {
    if (this._djScriptsLoaded && typeof globalThis.DjController === 'function' && typeof globalThis.ControllerSurface2D === 'function') {
      return true;
    }

    const loadLib = async (libPath, globalName) => {
      if (globalName && typeof globalThis[globalName] !== 'undefined') return true;
      if (typeof globalThis.LunoLoader !== 'undefined' && typeof globalThis.LunoLoader.lazyLoad === 'function') {
        await globalThis.LunoLoader.lazyLoad([libPath]);
        if (!globalName || typeof globalThis[globalName] !== 'undefined') return true;
      }
      if (typeof globalThis.CadModules !== 'undefined') {
        await globalThis.CadModules._loadScriptOnce({ lib: libPath, cls: globalName });
      }
      return !globalName || typeof globalThis[globalName] !== 'undefined';
    };

    const loadAppFile = async (relPath, globalName) => {
      if (globalName && typeof globalThis[globalName] !== 'undefined') return true;
      if (typeof globalThis.CadModules !== 'undefined') {
        await globalThis.CadModules._loadScriptOnce({ path: relPath, cls: globalName });
      } else if (typeof globalThis.ThreeJSLoader !== 'undefined') {
        await globalThis.ThreeJSLoader.loadScript(globalThis.ThreeJSLoader.resolveAppUrl(relPath));
      }
      return !globalName || typeof globalThis[globalName] !== 'undefined';
    };

    await loadLib('Library/MidiInputHandler.js', 'MidiInputHandler');
    await loadLib('Library/PlaneDrag3D.js', 'PlaneDrag3D');
    await loadAppFile('DjController/src/ControllerSurface2D.js', 'ControllerSurface2D');
    await loadAppFile('DjController/src/DjController.js', 'DjController');

    this._djScriptsLoaded = Boolean(typeof globalThis.DjController === 'function');
    return this._djScriptsLoaded;
  }

  getMix101ColorProfile() {
        const cmdName = this.adapter?.activeCommand?.constructor?.name;
        if (cmdName === 'BallSculptCommand') {
          const colorMap = {
            jog:        '#00f2fe',
            faderA:     '#34d399',
            faderB:     '#c084fc',
            crossfader: '#fb923c',
            enc1:       '#00f2fe',
            encLoad:    '#facc15',
            enc2:       '#a3e635',
            gainA:      '#a3e635',
            hiA:        '#38bdf8',
            midA:       '#60a5fa',
            lowA:       '#fbbf24',
            gainB:      '#f472b6',
            hiB:        '#fb7185',
            midB:       '#ef4444',
            lowB:       '#818cf8',
            play:       '#34d399',
            fx2:        '#00f2fe',
            cue:        '#f59e0b',
            ab:         '#facc15',
            fx1:        '#c084fc',
            pflA:       '#38bdf8',
            pflB:       '#a3e635'
          };
          const labelsMap = {
            jog:        'Jog → Hands-Free 3D View Orbit',
            faderA:     'Fader A → Unified Reach (0=Draw, 50=Coral, 100=Mag Spray)',
            faderB:     'Fader B → Wobble Parallax Amp (0–12°)',
            crossfader: 'Crossfader → Bipolar Sandblast (−) / Off / Spray (+)',
            enc1:       'Enc 1 → Fine Z-Plane Elevation Nudge',
            encLoad:    'Enc Load → Flip AccuDraw Plane (T/F/S/V)',
            enc2:       'Enc 2 → Fine Ball Radius Nudge (±0.15mm)',
            gainA:      'Gain A → Ball Radius (0.6–9.0mm live taper)',
            hiA:        'Hi A → Spray Aim Yaw (−80..+80°)',
            midA:       'Mid A → Spray Aim Pitch (−80..+80°)',
            lowA:       'Low A → Spray Spread Cone (0–45°)',
            gainB:      'Gain B → Nozzle Standoff (6–65mm)',
            hiB:        'Hi B → Emission Rate (15–450/s)',
            midB:       'Mid B → Sandblast Power (5–75%)',
            lowB:       'Low B → Truck Armature Opacity',
            play:       'Play → Toggle Crossfader Auto-Fire',
            fx2:        'FX2 → Commit All Spheres to Roots',
            cue:        'Cue → Rescue Fading Orphans',
            ab:         'A/B → Toggle X=0 Symmetry Mirror (±X)',
            fx1:        'FX1 → Toggle Wobble ON/OFF',
            pflA:       'PFL A → Toggle Truck Armature Collision',
            pflB:       'PFL B → Quick Flip Reach (Draw ↔ Spray)'
          };
          return { colorMap, labelsMap, profileTitle: 'Ball Sculpt 3D' };
        }

        if (cmdName === 'SoftLine3DCommand') {
          const colorMap = {
            jog:        '#00f2fe',
            faderA:     '#38bdf8',
            faderB:     '#c084fc',
            crossfader: '#f472b6',
            encLoad:    '#facc15',
            enc1:       '#38bdf8',
            enc2:       '#a3e635',
            gainA:      '#2dd4bf',
            hiA:        '#a3e635',
            midA:       '#fbbf24',
            lowA:       '#fb923c',
            gainB:      '#34d399',
            hiB:        '#818cf8',
            play:       '#00f2fe',
            ab:         '#facc15',
            fx1:        '#c084fc',
            fx2:        '#84cc16',
            cue:        '#ef4444',
            pflA:       '#38bdf8',
            pflB:       '#a3e635'
          };
          const labelsMap = {
            jog:        'Jog → Orbit View Yaw',
            faderA:     'Fader A → Z-Plane (±45mm)',
            faderB:     'Fader B → Wobble Amp (0–12°)',
            crossfader: 'Crossfader → Wobble Phase',
            encLoad:    'Enc Load → Plane (T/F/S/V)',
            enc1:       'Enc 1 → Fine Z-Plane Nudge',
            enc2:       'Enc 2 → Line Width (1–10px)',
            gainA:      'Gain A → Wobble Speed',
            hiA:        'Hi A → Capsule Pipe Radius',
            midA:       'Mid A → Offset Box Alpha',
            lowA:       'Low A → Protractor/Dims Alpha',
            gainB:      'Gain B → 4-View SVG Opacity',
            hiB:        'Hi B → Truck Surface Opacity',
            play:       'Play → Toggle Drag (Z-Pull/Orbit)',
            ab:         'A/B → Toggle Origin (Float/Fixed)',
            fx1:        'FX1 → Toggle Wobble ON/OFF',
            fx2:        'FX2 → Finish / Commit Line',
            cue:        'Cue → Undo Last Vertex',
            pflA:       'PFL A → Reset Z-Plane = 0mm',
            pflB:       'PFL B → Toggle Capsule Pipe'
          };
          return { colorMap, labelsMap, profileTitle: 'SoftLine 3D' };
        }

        const colorMap = {
          jog:        '#00f2fe',
          faderA:     '#38bdf8',
          faderB:     '#c084fc',
          crossfader: '#f472b6',
          enc1:       '#a3e635',
          encLoad:    '#facc15',
          enc2:       '#fb923c',
          gainA:      '#2dd4bf',
          hiA:        '#a78bfa',
          midA:       '#818cf8',
          lowA:       '#38bdf8',
          gainB:      '#f43f5e',
          hiB:        '#fbbf24',
          midB:       '#34d399',
          lowB:       '#00ff88',
          play:       '#84cc16',
          cue:        '#ef4444',
          ab:         '#facc15',
          fx1:        '#38bdf8',
          fx2:        '#38bdf8',
          pflA:       '#38bdf8',
          pflB:       '#38bdf8'
        };
        const labelsMap = {
          jog:        'Jog → 3D Depth Scrub',
          faderA:     'Fader A → Depth Offset (±45mm)',
          faderB:     'Fader B → Wobble Amplitude',
          crossfader: 'Crossfader → Wobble Phase Scratch',
          enc1:       'Enc 1 → Visual Feedback Model',
          encLoad:    'Enc Load → Depth Axis Mode',
          enc2:       'Enc 2 → Nudge Last Point Depth',
          gainA:      'Gain A → Wobble Speed',
          hiA:        'Hi A → Curve Fullness',
          midA:       'Mid A → Curve Balance',
          lowA:       'Low A → Depth Sensitivity',
          gainB:      'Gain B → Truck Surface Opacity',
          hiB:        'Hi B → Blueprint Opacity',
          midB:       'Mid B → Hanger Steer Angle',
          lowB:       'Low B → Ink Hue',
          play:       'Play → Toggle SoftLine / Curve',
          cue:        'Cue → Undo Last Vertex',
          ab:         'A/B → Toggle X-Mirror (±X)',
          fx1:        'FX1 → Toggle Wobble ON/OFF',
          fx2:        'FX2 → Finish / Commit Curve',
          pflA:       'PFL A → Save Official Curves',
          pflB:       'PFL B → Flip Plane (T/F/S/V)'
        };
        return { colorMap, labelsMap, profileTitle: 'Skateboard 3D' };
      }
  async openDjSurface(mode = null) {
    const ok = await this.ensureDjScriptsLoaded();
    if (!ok) {
      this.sk._setStatus?.('Could not load DjController scripts.');
      return null;
    }

    await this.attachToAccuDraw();

    const targetMode = mode || this.djViewMode || '2d';
    this.djActive = true;
    this.djViewMode = targetMode;

    if (targetMode === '3d') {
      this._close2DOverlay();
      await this._open3DPopup();
    } else {
      this._close3DPopup(false);
      await this._open2DOverlay();
    }

    this._ensureStageHud();
    this._syncUi();
    return targetMode === '3d' ? this.djCtrl3D : this.djCtrl2D;
  }

  async toggleDjSurface() {
    if (this.djActive) {
      this.closeDjSurface();
      return false;
    }
    await this.openDjSurface('2d');
    return true;
  }

  closeDjSurface() {
    this.djActive = false;
    this._close2DOverlay();
    this._close3DPopup(false);
    this._syncUi();
    this.sk._setStatus?.('DJ MIDI surface closed.');
  }

  async _open2DOverlay() {
      if (this.djCtrl2D?._surface2D) {
        this._syncControllerVisualState(this.djCtrl2D);
        this.bezierHalo?.rebuildForActiveTool?.();
        return this.djCtrl2D;
      }

      const host = this.sk._stageWrap || document.body;
      const ctrl = await globalThis.DjController.mount2DInto(host, {
        width: 260,
        minWidth: 165,
        maxWidth: 720,
        show3DToggle: true,
        midiEnabled: true,
        onControlEvent: (evt) => {
          this._handleDjControlEvent(evt);
          this.bezierHalo?.pulseControl?.(evt.controlId);
        },
        onStatusChange: (msg) => this.sk._setStatus?.(msg),
        onModeChange: (nextMode) => {
          if (nextMode === '3d') {
            this.openDjSurface('3d');
          }
        }
      });

      this.djCtrl2D = ctrl;
      this._syncControllerVisualState(ctrl);

      // Mount the dynamic Orbiting Dashed-Bezier Callout Halo around the 2D SVG controller!
      if (this.bezierHalo) {
        try { this.bezierHalo.destroy(); } catch (e) {}
        this.bezierHalo = null;
      }
      if (typeof globalThis.MidiBezierHalo !== 'undefined' && ctrl?._surface2D) {
        this.bezierHalo = new globalThis.MidiBezierHalo(this.sk, ctrl._surface2D, {
          container: host,
          mode: 'halo'
        });
      }

      this.sk._setStatus?.('🎛️ MIX-101 2D SVG + Dashed-Bezier Halo ready — drag controller into any corner to watch chips cluster!');
      return ctrl;
    }

  _close2DOverlay() {
      if (this.bezierHalo) {
        try { this.bezierHalo.destroy(); } catch (e) {}
        this.bezierHalo = null;
      }
      if (this.djCtrl2D) {
        try { this.djCtrl2D.destroyEmbedded?.(); } catch (e) {}
        this.djCtrl2D = null;
      }
    }
  async _open3DPopup() {
    if (this.djDialog3D?.element && document.body.contains(this.djDialog3D.element)) {
      this.djDialog3D.bringToFront?.();
      this._syncControllerVisualState(this.djCtrl3D);
      return this.djCtrl3D;
    }

    const mount = document.createElement('div');
    mount.style.cssText = 'position:relative;width:100%;height:100%;min-height:220px;border-radius:6px;overflow:hidden;';

    const back2DBtn = document.createElement('button');
    back2DBtn.type = 'button';
    back2DBtn.textContent = '🎛️ 2D SVG';
    back2DBtn.title = 'Switch back to compact translucent 2D SVG overlay';
    back2DBtn.style.cssText = [
      'position:absolute', 'top:8px', 'right:8px', 'z-index:20',
      'padding:4px 8px', 'border-radius:5px', 'border:1px solid #00f2fe88',
      'background:rgba(12, 34, 56, 0.90)', 'color:#00f2fe',
      'font-family:monospace', 'font-size:10.5px', 'font-weight:700', 'cursor:pointer'
    ].join(';');
    back2DBtn.onclick = () => this.openDjSurface('2d');
    mount.appendChild(back2DBtn);

    const w = Math.min(410, (window.innerWidth || 1000) - 24);
    const h = 305;
    const posX = Math.max(12, (window.innerWidth || 1000) - w - 16);
    const posY = Math.max(54, (window.innerHeight || 700) - h - 18);

    this.djDialog3D = globalThis.UITools.makeDialog({
      env: this.sk.env,
      title: '🎛️ DJ-Tech MIX-101 • 3D Hardware View',
      contentElement: mount,
      size: [w, h],
      position: [posX, posY],
      noPadding: true,
      transparent: true,
      onClose: () => {
        if (this.djCtrl3D) {
          try { this.djCtrl3D.destroy(); } catch (e) {}
          this.djCtrl3D = null;
        }
        this.djDialog3D = null;
        if (this.djActive && this.djViewMode === '3d') {
          this.openDjSurface('2d');
        }
      }
    });

    const dj3d = new globalThis.DjController({ mode: '3d' });
    this.djCtrl3D = dj3d;
    await dj3d.run(
      { container: mount, hideUi: true },
      {
        mode: '3d',
        hideUi: true,
        midiEnabled: true,
        onControlEvent: (evt) => this._handleDjControlEvent(evt),
        onStatusChange: (msg) => this.sk._setStatus?.(msg)
      }
    );
    this._syncControllerVisualState(dj3d);
    this.sk._setStatus?.('🧊 MIX-101 3D Pop-Up ready! Physical MIDI & 3D drags sculpt Skateboard live.');
    return dj3d;
  }

  _close3DPopup(restore2D = false) {
    if (this.djCtrl3D) {
      try { this.djCtrl3D.destroy(); } catch (e) {}
      this.djCtrl3D = null;
    }
    if (this.djDialog3D) {
      const dlg = this.djDialog3D;
      this.djDialog3D = null;
      try { dlg.close(); } catch (e) {}
    }
    if (restore2D && this.djActive) {
      this._open2DOverlay();
    }
  }

  _syncControllerVisualState(ctrl) {
        if (!ctrl) return;
        if (this.sk.paramRack?.dialog) {
          this.sk.paramRack.syncToDjController();
          return;
        }
        const { colorMap, labelsMap, profileTitle } = this.getMix101ColorProfile();
        ctrl.setControlColors?.(colorMap, labelsMap, profileTitle || 'Skateboard 3D');

        const cmdName = this.adapter?.activeCommand?.constructor?.name;
        const ballCmd = cmdName === 'BallSculptCommand' ? this.adapter.activeCommand : null;
        const soft = cmdName === 'SoftLine3DCommand' ? this.adapter.activeCommand : null;
        const bs = this.sk.ballSculpt;

        if (ballCmd && bs) {
          const p = bs.params;
          ctrl.setControlValue?.('faderA', Math.max(0, Math.min(1, p.reach || 0)));
          ctrl.setControlValue?.('faderB', Math.max(0, Math.min(1, (this.sk._viewSettings?.oscillationEnabled ? this.wobbleAmp : 0) / 0.22)));
          ctrl.setControlValue?.('crossfader', Math.max(0, Math.min(1, 0.5 + (p.bipolar || 0) * 0.5)));
          ctrl.setControlValue?.('gainA', Math.max(0, Math.min(1, ((p.ballRadiusMM || 2.6) - 0.6) / 8.4)));
          ctrl.setControlValue?.('hiA', Math.max(0, Math.min(1, ((p.aimYawDeg || 0) + 80) / 160)));
          ctrl.setControlValue?.('midA', Math.max(0, Math.min(1, ((p.aimPitchDeg || 0) + 80) / 160)));
          ctrl.setControlValue?.('lowA', Math.max(0, Math.min(1, (p.spreadDeg || 9) / 45)));
          ctrl.setControlValue?.('gainB', Math.max(0, Math.min(1, ((p.standoffMM || 24) - 6) / 59)));
          ctrl.setControlValue?.('hiB', Math.max(0, Math.min(1, ((p.rate || 165) - 15) / 435)));
          ctrl.setControlValue?.('midB', Math.max(0, Math.min(1, ((p.blastPower || 0.34) - 0.05) / 0.70)));
          ctrl.setControlValue?.('lowB', Math.max(0, Math.min(1, this.sk.layerManager?.getLayer('surfaces')?.opacity ?? 1.0)));
        } else if (soft) {
          ctrl.setControlValue?.('faderA', Math.max(0, Math.min(1, 0.5 + (soft.zOffsetMM || 0) / 90)));
          ctrl.setControlValue?.('faderB', Math.max(0, Math.min(1, (this.sk._viewSettings?.oscillationEnabled ? this.wobbleAmp : 0) / 0.22)));
          ctrl.setControlValue?.('crossfader', 0.5 + (this.manualPhaseRad / (Math.PI * 1.3)));
          ctrl.setControlValue?.('gainA', Math.max(0, Math.min(1, (this.wobbleSpeed - 0.1) / 1.1)));
          ctrl.setControlValue?.('hiA', Math.max(0, Math.min(1, (soft.capsuleEnabled ? soft.capsuleRadiusMM : 0) / 6)));
          ctrl.setControlValue?.('midA', Math.max(0, Math.min(1, (soft.boxOpacity ?? 0.22) / 0.6)));
          ctrl.setControlValue?.('lowA', Math.max(0, Math.min(1, soft.dimOpacity ?? 0.78)));
          ctrl.setControlValue?.('gainB', Math.max(0, Math.min(1, this.sk.layerManager?.getLayer('blueprint_4view')?.opacity ?? 0.55)));
          ctrl.setControlValue?.('hiB', Math.max(0, Math.min(1, this.sk.layerManager?.getLayer('surfaces')?.opacity ?? 1.0)));
        } else {
          const faderANorm = Math.max(0, Math.min(1, 0.5 + this.depthOffsetMM / 90));
          const faderBNorm = Math.max(0, Math.min(1, (this.sk._viewSettings?.oscillationEnabled ? this.wobbleAmp : 0) / 0.22));
          ctrl.setControlValue?.('faderA', faderANorm);
          ctrl.setControlValue?.('faderB', faderBNorm);
          ctrl.setControlValue?.('crossfader', 0.5 + (this.manualPhaseRad / (Math.PI * 2)));
          ctrl.setControlValue?.('gainA', Math.max(0, Math.min(1, (this.wobbleSpeed - 0.1) / 1.1)));
          ctrl.setControlValue?.('hiA', Math.max(0, Math.min(1, (this.curvature - 0.1) / 2.4)));
          ctrl.setControlValue?.('midA', Math.max(0, Math.min(1, (this.balance - 0.1) / 1.8)));
          ctrl.setControlValue?.('lowA', Math.max(0, Math.min(1, (this.depthStepMM - 0.15) / 2.35)));
          ctrl.setControlValue?.('midB', Math.max(0, Math.min(1, 0.5 + (this.sk.truckBuilder?.steerAngleDeg || 0) / 40)));
          ctrl.setControlValue?.('lowB', Math.max(0, Math.min(1, this.inkHue / 360)));
        }

        if (this.bezierHalo) {
          this.bezierHalo.rebuildForActiveTool();
        }
      }
  async attachToAccuDraw(slice = null) {
      const targetSlice = slice || this.sk._accuDrawSlice || await this.sk._ensureAccuDrawLoaded?.();
      if (!targetSlice || !targetSlice.adapter) return null;
      if (this.adapter === targetSlice.adapter) return this;

      this.slice = targetSlice;
      this.adapter = targetSlice.adapter;

      const sk = this.sk;
      const THREE = sk.app.THREE;

      this._installViewHooks();
      this._installAccuDrawCommandHooks();
      this._buildVisualFeedbackGroup();
      this._ensureStageHud();

      if (sk._viewSettings) {
        this.wobbleAmp = sk._viewSettings.oscillationRadius ?? 0.085;
        this.wobbleSpeed = sk._viewSettings.oscillationSpeed ?? 0.42;
      }

      if (this.adapter.keyScope && !this._keysInstalled) {
        this._keysInstalled = true;
        this.adapter.keyScope.addKeyCommand('&midi', '&wobble', 'MW: Toggle View Wobble for 3D depth sculpting', (type) => {
          if (type === 'command') {
            this.toggleWobble();
            return this.isWobbleEnabled() ? 'Wobble ON' : 'Wobble OFF';
          }
          if (type === 'queryactive') return true;
          if (type === 'querystate') return this.isWobbleEnabled();
        });
        this.adapter.keyScope.addKeyCommand('&midi', '&zpull', 'MZ: Toggle LMB-Drag Mode (Z-Pull 3D Box Face vs Orbit View; Shift inverts)', (type) => {
          const cmd = this.adapter.activeCommand;
          const isSoft = Boolean(cmd && cmd.constructor?.name === 'SoftLine3DCommand');
          if (type === 'command' && isSoft) {
            cmd.lmbDragMode = cmd.lmbDragMode === 'zpull' ? 'orbit' : 'zpull';
            cmd._updateCheatBar?.();
            return cmd.lmbDragMode === 'zpull' ? 'Drag: Z-PULL (Shift=Orbit)' : 'Drag: ORBIT (Shift=Z-Pull)';
          }
          if (type === 'queryactive') return isSoft;
          if (type === 'querystate') return isSoft && cmd.lmbDragMode === 'zpull';
        });
        this.adapter.keyScope.addKeyCommand('&midi', '&origin float', 'MO: Toggle Floating vs Fixed AccuDraw Origin (Shift inverts per-click)', (type) => {
          if (type === 'command') {
            this.adapter.floatingOrigin = !this.adapter.floatingOrigin;
            const cmd = this.adapter.activeCommand;
            if (cmd && typeof cmd._updateCheatBar === 'function') cmd._updateCheatBar();
            return this.adapter.floatingOrigin ? 'Origin: FLOAT (Shift=Keep)' : 'Origin: FIXED (Shift=Move)';
          }
          if (type === 'queryactive') return true;
          if (type === 'querystate') return Boolean(this.adapter.floatingOrigin);
        });
        this.adapter.keyScope.addKeyCommand('&midi', '&feedback', 'MF: Cycle 3D Visual Feedback Model', (type) => {
          if (type === 'command') {
            const m = this.cycleFeedbackMode(1);
            return `Feedback: ${m.label}`;
          }
          if (type === 'queryactive') return true;
        });
        this.adapter.keyScope.addKeyCommand('&midi', '&depthmode', 'MD: Cycle MIDI Depth Axis Mode', (type) => {
          if (type === 'command') {
            const m = this.cycleDepthMode(1);
            return `Depth Axis: ${m.label}`;
          }
          if (type === 'queryactive') return true;
        });
        this.adapter.keyScope.addKeyCommand('&midi', '&mirror', 'MX: Toggle X-Mirror Symmetry (±X)', (type) => {
          if (type === 'command') {
            this.mirrorX = !this.mirrorX;
            this._updateVisualFeedback();
            this._syncUi();
            return this.mirrorX ? 'Mirror-X ON' : 'Mirror-X OFF';
          }
          if (type === 'queryactive') return true;
          if (type === 'querystate') return this.mirrorX;
        });
      }

      if (THREE && !this._sightAnchor) {
        this._captureSightlineAnchor();
      }

      return this;
    }
  _installViewHooks() {
    const sk = this.sk;
    const controls = sk.app?.controls;
    const THREE = sk.app?.THREE;
    if (!controls || !THREE) return;

    // Listen for manual user orbit/pan so the un-wobbled sightline anchor updates cleanly
    if (!this._controlsStartBound) {
      this._controlsStartBound = () => {
        if (this.manualPhaseMode) {
          this.manualPhaseMode = false;
          this.manualPhaseRad = 0;
        }
      };
      controls.addEventListener('start', this._controlsStartBound);
    }

    // Wrap controls.update to support Manual Wobble Phase Scratch (Crossfader) cleanly on top of wobble!
    if (!this._manualPhaseInstalled && typeof controls.update === 'function') {
      const prevUpdate = controls.update.bind(controls);
      const cam = sk.app.camera;
      const forward = new THREE.Vector3();
      const right = new THREE.Vector3();
      const up = new THREE.Vector3();
      const qYaw = new THREE.Quaternion();
      const qWobble = new THREE.Quaternion();
      const scratchCamDelta = new THREE.Vector3();
      const scratchTgtDelta = new THREE.Vector3();

      controls.update = () => {
        if (scratchCamDelta.lengthSq() > 0) {
          cam.position.sub(scratchCamDelta);
          scratchCamDelta.set(0, 0, 0);
        }
        if (scratchTgtDelta.lengthSq() > 0) {
          controls.target.sub(scratchTgtDelta);
          scratchTgtDelta.set(0, 0, 0);
        }

        const res = prevUpdate();

        if (this.manualPhaseMode && Math.abs(this.manualPhaseRad) > 1e-4) {
          const pivot = controls._stickyWobblePivot || controls.target;
          forward.copy(controls.target).sub(cam.position);
          const dist = forward.length();
          if (dist > 0.05) {
            forward.divideScalar(dist);
            right.crossVectors(forward, cam.up);
            if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
            else right.normalize();
            up.crossVectors(right, forward).normalize();

            const amp = Math.max(0.06, this.wobbleAmp || 0.10) * 1.45;
            qYaw.setFromAxisAngle(up, Math.sin(this.manualPhaseRad) * amp);
            const qPitch = new THREE.Quaternion().setFromAxisAngle(right, (1 - Math.cos(this.manualPhaseRad)) * amp * 0.45);
            qWobble.multiplyQuaternions(qYaw, qPitch).normalize();

            const newCam = cam.position.clone().sub(pivot).applyQuaternion(qWobble).add(pivot);
            const newTgt = controls.target.clone().sub(pivot).applyQuaternion(qWobble).add(pivot);
            scratchCamDelta.copy(newCam).sub(cam.position);
            scratchTgtDelta.copy(newTgt).sub(controls.target);

            cam.position.copy(newCam);
            controls.target.copy(newTgt);
            cam.lookAt(controls.target);
          }
        }
        return res;
      };
      this._manualPhaseInstalled = true;
    }

    // Hook into Skateboard's frame update so AccuDraw refreshes live while wobbling
    if (!this._frameHooked && sk.app) {
      this._frameHooked = true;
      const origOnUpdate = sk.app.onUpdateCallback;
      sk.app.onUpdateCallback = () => {
        if (typeof origOnUpdate === 'function') origOnUpdate();
        this.step();
      };
    }
  }

  _installAccuDrawCommandHooks() {
      const adapter = this.adapter;
      if (!adapter || this._adapterHooked) return;
      this._adapterHooked = true;

      const origSetCommand = adapter.setCommand.bind(adapter);
      adapter.setCommand = (newCommand) => {
        origSetCommand(newCommand);
        this._decorateActiveCommand(newCommand);
        this._parallaxHistory = [];
        this._updateVisualFeedback();
        this._syncUi();
      };

      const origRefresh = adapter.refreshMousePosition.bind(adapter);
      adapter.refreshMousePosition = () => {
        origRefresh();
        this._syncCursorWobblePivot();
        this._updateVisualFeedback();
      };

      const origStorePoint = adapter._storePoint.bind(adapter);
      adapter._storePoint = (pointData) => {
        origStorePoint(pointData);
        const pt = pointData?.pointData?.originProjectedPoint || adapter._lastWorldPoint;
        if (pt && this.sk.app?.controls && this.sk.app?.THREE) {
          this.sk.app.controls._stickyWobblePivot = new this.sk.app.THREE.Vector3(pt[0], pt[1], pt[2]);
          this._parallaxHistory = [];
        }
        this._updateVisualFeedback();
      };

      if (adapter.activeCommand) {
        this._decorateActiveCommand(adapter.activeCommand);
      }
    }
  _decorateActiveCommand(cmd) {
    if (!cmd || cmd._midiSculptDecorated) return;
    cmd._midiSculptDecorated = true;

    const self = this;
    const isCurve = cmd.constructor?.name === 'DrawCurveCommand';
    if (isCurve) {
      cmd.currentCurvature = this.curvature;
      cmd.currentBalance = this.balance;
    }

    // Mirror-X symmetry support on finalize!
    if (typeof cmd.finalizeCurve === 'function') {
      const origFin = cmd.finalizeCurve.bind(cmd);
      cmd.finalizeCurve = () => {
        const beforeLen = self.adapter.cadElements.length;
        origFin();
        if (self.mirrorX && self.adapter.cadElements.length > beforeLen) {
          const added = self.adapter.cadElements[self.adapter.cadElements.length - 1];
          self._spawnMirroredElement(added);
        }
        self._parallaxHistory = [];
        self._updateVisualFeedback();
        self.sk._accuDrawPanel?.refreshPartsAndMarkup?.();
      };
    }

    if (typeof cmd.finalizePath === 'function') {
      const origFinPath = cmd.finalizePath.bind(cmd);
      cmd.finalizePath = () => {
        const beforeLen = self.adapter.cadElements.length;
        origFinPath();
        if (self.mirrorX && self.adapter.cadElements.length > beforeLen) {
          const added = self.adapter.cadElements[self.adapter.cadElements.length - 1];
          self._spawnMirroredElement(added);
        }
        self._parallaxHistory = [];
        self._updateVisualFeedback();
        self.sk._accuDrawPanel?.refreshPartsAndMarkup?.();
      };
    }
  }

  _spawnMirroredElement(srcEl) {
    if (!srcEl || !this.adapter || typeof globalThis.ElementOperations === 'undefined') return null;
    const adapter = this.adapter;
    const mirrorPt = (pt) => [-(pt[0] || 0), pt[1] || 0, pt[2] || 0];

    let mir = null;
    if (srcEl.type === 'curve' && typeof globalThis.CurveElement !== 'undefined') {
      const verts = (srcEl.vertices || []).map(v => ({
        point: mirrorPt(v.point),
        curvature: v.curvature ?? 1.0,
        balance: v.balance ?? 1.0
      }));
      mir = new globalThis.CurveElement(verts);
      mir.color = srcEl.color;
      mir.lineWidth = srcEl.lineWidth;
      mir.author = srcEl.author || 'user';
      mir.name = (srcEl.name || 'Curve') + ' (Mirror)';
    } else if (srcEl.type === 'path' && typeof globalThis.PathElement !== 'undefined') {
      mir = new globalThis.PathElement();
      mir.color = srcEl.color;
      mir.lineWidth = srcEl.lineWidth;
      mir.closed = Boolean(srcEl.closed);
      mir.author = srcEl.author || 'user';
      mir.name = (srcEl.name || 'Path') + ' (Mirror)';
      mir.vertices = (srcEl.vertices || []).map(v => ({
        point: mirrorPt(v.point),
        radius: v.radius || 0,
        bulge: -(Number(v.bulge) || 0)
      }));
      mir.points = mir.vertices.map(v => [...v.point]);
      mir.updateDimensions?.();
    }

    if (mir) {
      adapter.cadElements.push(mir);
      globalThis.ElementOperations.rebuildPermanentVisual(adapter, mir);
    }
    return mir;
  }

  // =========================================================================
  // SIGHTLINE & DEPTH PLANE MANAGEMENT (WOBBLE + MIDI DEPTH)
  // =========================================================================
  _captureSightlineAnchor() {
    const sk = this.sk;
    const THREE = sk.app?.THREE;
    const cam = sk.app?.camera;
    const controls = sk.app?.controls;
    if (!THREE || !cam || !controls) return;

    // Unwrap any temporary wobble so the depth plane stays anchored in true 3D!
    controls._unwrapWobble?.();

    const tgt = controls.target.clone();
    const fwd = tgt.clone().sub(cam.position);
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    else fwd.normalize();

    this._sightAnchor = tgt.clone();
    this._sightForward = fwd.clone();
    this._baseOriginSnapshot = this.adapter?.origin ? this.adapter.origin.slice() : [tgt.x, tgt.y, tgt.z];

    if (this.depthMode === 'sightline' && this.adapter) {
      const vX = new THREE.Vector3();
      const vY = new THREE.Vector3();
      const up = new THREE.Vector3(0, 1, 0);
      vX.crossVectors(up, fwd);
      if (vX.lengthSq() < 1e-5) vX.set(1, 0, 0);
      else vX.normalize();
      vY.crossVectors(fwd, vX).normalize();
      const m = [
        [vX.x, vX.y, vX.z],
        [vY.x, vY.y, vY.z],
        [fwd.x, fwd.y, fwd.z]
      ];
      this.adapter.basePlaneMatrix = m.map(r => [...r]);
      this.adapter.rotationMatrix = m;
      this.adapter.accuDraw?.update?.({ rotationMatrix: m });
      this.adapter.accuDrawLogic?.setRotation?.(m);
    }
  }

  _getDepthAxisWorld() {
    if (this.depthMode === 'sightline') {
      if (!this._sightForward) this._captureSightlineAnchor();
      return this._sightForward
        ? [this._sightForward.x, this._sightForward.y, this._sightForward.z]
        : [0, 0, -1];
    }
    if (this.depthMode === 'x') return [1, 0, 0];
    if (this.depthMode === 'y') return [0, 1, 0];
    if (this.depthMode === 'z') return [0, 0, 1];
    // 'normal' = perpendicular to active AccuDraw plane
    const n = this.adapter?.rotationMatrix?.[2];
    return n ? [n[0], n[1], n[2]] : [0, 1, 0];
  }

  setDepthMode(modeId) {
    if (!MidiSculpt3D.DEPTH_MODES.some(d => d.id === modeId)) return this.depthMode;
    this.depthMode = modeId;
    this.depthOffsetMM = 0;
    this._baseOriginSnapshot = this.adapter?.origin ? this.adapter.origin.slice() : [0, 0.036, 0];
    if (modeId === 'sightline') {
      this._captureSightlineAnchor();
    }
    this._parallaxHistory = [];
    this.adapter?.refreshMousePosition?.();
    this._updateVisualFeedback();
    this._syncUi();
    return modeId;
  }

  cycleDepthMode(dir = 1) {
    const list = MidiSculpt3D.DEPTH_MODES;
    const idx = list.findIndex(d => d.id === this.depthMode);
    const next = list[((idx + dir) % list.length + list.length) % list.length];
    this.setDepthMode(next.id);
    this._toast(`Depth Axis: ${next.label}`);
    return next;
  }

  setFeedbackMode(modeId) {
    if (!MidiSculpt3D.FEEDBACK_MODES.some(f => f.id === modeId)) return this.feedbackMode;
    this.feedbackMode = modeId;
    this._parallaxHistory = [];
    this._updateVisualFeedback();
    this._syncUi();
    return modeId;
  }

  cycleFeedbackMode(dir = 1) {
    const list = MidiSculpt3D.FEEDBACK_MODES;
    const idx = list.findIndex(f => f.id === this.feedbackMode);
    const next = list[((idx + dir) % list.length + list.length) % list.length];
    this.setFeedbackMode(next.id);
    this._toast(`Feedback: ${next.label}`);
    return next;
  }

  nudgeDepthMM(deltaMM) {
    if (!this.adapter || !Number.isFinite(deltaMM) || Math.abs(deltaMM) < 1e-5) return;
    const axis = this._getDepthAxisWorld();
    const curOrg = this.adapter.origin || [0, 0.036, 0];
    const dm = deltaMM * 0.001;
    const nextOrg = [
      curOrg[0] + axis[0] * dm,
      curOrg[1] + axis[1] * dm,
      curOrg[2] + axis[2] * dm
    ];
    this.depthOffsetMM = Math.max(-80, Math.min(80, this.depthOffsetMM + deltaMM));
    this.adapter.origin = nextOrg;
    this.adapter.accuDraw?.update?.({ center: nextOrg });
    this.adapter.accuDrawLogic?.setOrigin?.(nextOrg);
    this.adapter.refreshMousePosition?.();
    this._updateVisualFeedback();
    this._syncUi();
  }

  setDepthAbsoluteMM(targetMM) {
    const clamped = Math.max(-45, Math.min(45, Number(targetMM) || 0));
    const delta = clamped - this.depthOffsetMM;
    if (Math.abs(delta) > 1e-4) {
      this.nudgeDepthMM(delta);
    }
  }

  nudgeLastVertexDepthMM(deltaMM) {
    const cmd = this.adapter?.activeCommand;
    if (!cmd || !Array.isArray(cmd.vertices) || cmd.vertices.length === 0) {
      this._toast('Place a curve/line vertex first to sculpt its depth');
      return;
    }
    const axis = this._getDepthAxisWorld();
    const dm = deltaMM * 0.001;
    const lastIdx = cmd.vertices.length - 1;
    const v = cmd.vertices[lastIdx];
    if (!v || !Array.isArray(v.point)) return;
    v.point[0] += axis[0] * dm;
    v.point[1] += axis[1] * dm;
    v.point[2] += axis[2] * dm;

    if (Array.isArray(cmd.vertexDots) && cmd.vertexDots[lastIdx]) {
      cmd.vertexDots[lastIdx].position.set(v.point[0], v.point[1], v.point[2]);
    }
    if (typeof cmd.updatePermanentCurve === 'function') cmd.updatePermanentCurve();
    if (typeof cmd.updatePermanentPath === 'function') cmd.updatePermanentPath();
    if (this.adapter._lastWorldPoint && typeof cmd.updateDynamicPreview === 'function') {
      cmd.updateDynamicPreview(this.adapter._lastWorldPoint);
    }
    this._updateVisualFeedback();
    const mmPt = this.sk._worldToTruckMM(v.point);
    this._toast(`Nudged Pt #${lastIdx + 1}: (${mmPt[0]}, ${mmPt[1]}, ${mmPt[2]}) mm`);
  }

  isWobbleEnabled() {
    return Boolean(this.sk._viewSettings?.oscillationEnabled);
  }

  async setWobble(enabled, amp = null, speed = null) {
    await this.sk._ensureAdvancedViewLoaded?.();
    if (!this.sk._viewSettings) return;
    const next = Boolean(enabled);
    if (next && !this.sk._viewSettings.oscillationEnabled) {
      this._captureSightlineAnchor();
      if (this.adapter?._lastWorldPoint && this.sk.app?.controls) {
        const p = this.adapter._lastWorldPoint;
        this.sk.app.controls._stickyWobblePivot = new this.sk.app.THREE.Vector3(p[0], p[1], p[2]);
      }
    }
    this.sk._viewSettings.oscillationEnabled = next;
    if (amp !== null) {
      this.wobbleAmp = Math.max(0, Math.min(0.24, Number(amp) || 0));
      this.sk._viewSettings.oscillationRadius = this.wobbleAmp;
    }
    if (speed !== null) {
      this.wobbleSpeed = Math.max(0.08, Math.min(1.4, Number(speed) || 0.42));
      this.sk._viewSettings.oscillationSpeed = this.wobbleSpeed;
    }
    this.sk._renderAdvViewControls?.();
    this._syncUi();
  }

  async toggleWobble() {
    await this.setWobble(!this.isWobbleEnabled(), this.wobbleAmp, this.wobbleSpeed);
    this._toast(this.isWobbleEnabled() ? '🌊 Wobble Parallax ON' : 'Wobble OFF');
  }

  _handleDjControlEvent(evt) {
        if (!evt || !evt.controlId) return;
        const id = evt.controlId;
        const sk = this.sk;

        // 1. LiveParamRack priority (for bound or learning SVG sliders)
        if (sk.paramRack?.handleDjControlEvent?.(evt)) {
          return;
        }

        if (!this.adapter) {
          this.attachToAccuDraw().catch(() => {});
        }

        const activeCmd = this.adapter?.activeCommand;
        const cmdName = activeCmd?.constructor?.name;
        const ballCmd = cmdName === 'BallSculptCommand' ? activeCmd : null;
        const softCmd = cmdName === 'SoftLine3DCommand' ? activeCmd : null;

        // 2A. INSANO 22-CONTROL BALL SCULPT MIDI ROUTING!
        if (ballCmd && sk.ballSculpt) {
          const bs = sk.ballSculpt;
          const p = bs.params;
          if (id === 'jog') {
            const d = Number(evt.delta) || 0;
            if (Math.abs(d) > 1e-5 && sk.app?.camera && sk.app?.controls && sk.app?.THREE) {
              const THREE = sk.app.THREE;
              sk.app.controls._unwrapWobble?.();
              const pivot = sk.app.controls._stickyWobblePivot || sk.app.controls.target;
              const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -d * 0.85);
              sk.app.camera.position.sub(pivot).applyQuaternion(q).add(pivot);
              sk.app.controls.target.sub(pivot).applyQuaternion(q).add(pivot);
              sk.app.camera.lookAt(sk.app.controls.target);
              sk.app.controls.update();
              this.adapter?.accuDraw?.syncScaleToView?.(sk.app.camera, false);
            }
            return;
          }
          if (id === 'faderA') {
            p.reach = Math.max(0, Math.min(1, Number(evt.value) || 0));
            ballCmd._updateCheatBar?.(true);
            return;
          }
          if (id === 'crossfader') {
            p.bipolar = Math.max(-1, Math.min(1, (Number(evt.value ?? 0.5) - 0.5) * 2.0));
            ballCmd._updateCheatBar?.(true);
            return;
          }
          if (id === 'faderB') {
            const amp = evt.value * 0.22;
            this.wobbleAmp = amp;
            this.setWobble(evt.value > 0.03, amp, this.wobbleSpeed);
            ballCmd._updateCheatBar?.(true);
            return;
          }
          if (id === 'gainA') {
            p.ballRadiusMM = Number((0.6 + evt.value * 8.4).toFixed(2));
            ballCmd._updateCheatBar?.(false);
            return;
          }
          if (id === 'hiA') {
            p.aimYawDeg = Math.round((evt.value - 0.5) * 160);
            return;
          }
          if (id === 'midA') {
            p.aimPitchDeg = Math.round((evt.value - 0.5) * 160);
            return;
          }
          if (id === 'lowA') {
            p.spreadDeg = Number((evt.value * 45).toFixed(1));
            return;
          }
          if (id === 'gainB') {
            p.standoffMM = Number((6 + evt.value * 59).toFixed(1));
            return;
          }
          if (id === 'hiB') {
            p.rate = Math.round(15 + evt.value * 435);
            return;
          }
          if (id === 'midB') {
            p.blastPower = Number((0.05 + evt.value * 0.70).toFixed(2));
            return;
          }
          if (id === 'lowB') {
            const op = Math.max(0.05, Math.min(1, evt.value));
            sk.layerManager?.setLayerState('surfaces', { opacity: op }, false);
            if (sk.layerManager?.getLayer('hanger_surface')) sk.layerManager.setLayerState('hanger_surface', { opacity: op }, false);
            sk.layerManager?.applyAll();
            return;
          }
          if (id === 'enc1') {
            const d = Number(evt.delta) || 0;
            if (Math.abs(d) > 1e-5) {
              ballCmd.zOffsetMM = Math.max(-80, Math.min(80, Number((ballCmd.zOffsetMM - d * 12.0 * ballCmd.zStepMM).toFixed(2))));
              this.adapter.refreshMousePosition?.();
              ballCmd._updateCheatBar?.(true);
            }
            return;
          }
          if (id === 'enc2') {
            const d = Number(evt.delta) || 0;
            if (Math.abs(d) > 1e-5) {
              p.ballRadiusMM = Math.max(0.6, Math.min(9.0, Number((p.ballRadiusMM - d * 2.5).toFixed(2))));
              this.djCtrl2D?.setControlValue?.('gainA', (p.ballRadiusMM - 0.6) / 8.4);
            }
            return;
          }
          if (id === 'encLoad') {
            const dir = (evt.delta || 0) >= 0 ? 1 : -1;
            this._encLoadAcc = (this._encLoadAcc || 0) + Math.abs(evt.delta || 0.25);
            if (this._encLoadAcc >= 0.14) {
              this._encLoadAcc = 0;
              this._planeIdx = ((this._planeIdx + dir) % this._planeCycle.length + this._planeCycle.length) % this._planeCycle.length;
              const pl = this._planeCycle[this._planeIdx];
              this.slice?.setPlane?.(pl);
              this._toast(`BallSculpt Plane: ${pl.toUpperCase()}`);
            }
            return;
          }
          if (evt.type === 'button') {
            if (id === 'play') {
              bs.crossfaderAutoFire = !bs.crossfaderAutoFire;
              this._toast(bs.crossfaderAutoFire ? '🔥 Crossfader Auto-Fire ON' : 'Crossfader Auto-Fire OFF');
              ballCmd._updateCheatBar?.(true);
              return;
            }
            if (id === 'fx2') {
              bs.commitAllToRoots();
              ballCmd._updateCheatBar?.(true);
              return;
            }
            if (id === 'cue') {
              bs.rescueOrphans();
              ballCmd._updateCheatBar?.(true);
              return;
            }
            if (id === 'ab') {
              p.mirrorX = !p.mirrorX;
              this._toast(p.mirrorX ? 'X=0 Symmetry ON (±X)' : 'X=0 Symmetry OFF');
              ballCmd._updateCheatBar?.(true);
              return;
            }
            if (id === 'fx1') {
              this.toggleWobble().then(() => ballCmd._updateCheatBar?.(true));
              return;
            }
            if (id === 'pflA') {
              p.collideTruck = !p.collideTruck;
              this._toast(p.collideTruck ? 'Truck Armature Anchor ON' : 'Truck Armature Anchor OFF');
              ballCmd._updateCheatBar?.(true);
              return;
            }
            if (id === 'pflB') {
              p.reach = p.reach <= 0.04 ? 0.86 : 0.0;
              this.djCtrl2D?.setControlValue?.('faderA', p.reach);
              this._toast(p.reach <= 0.04 ? 'Reach → 0% (Draw Spine)' : 'Reach → 86% (Magnetic Spray)');
              ballCmd._updateCheatBar?.(true);
              return;
            }
          }
        }

        // 2B. Focused SoftLine3DCommand MIDI Routing
        if (softCmd) {
          if (id === 'jog') {
            const d = Number(evt.delta) || 0;
            if (Math.abs(d) > 1e-5 && sk.app?.camera && sk.app?.controls && sk.app?.THREE) {
              const THREE = sk.app.THREE;
              sk.app.controls._unwrapWobble?.();
              const pivot = sk.app.controls._stickyWobblePivot || sk.app.controls.target;
              const yaw = -d * 0.85;
              const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
              sk.app.camera.position.sub(pivot).applyQuaternion(q).add(pivot);
              sk.app.controls.target.sub(pivot).applyQuaternion(q).add(pivot);
              sk.app.camera.lookAt(sk.app.controls.target);
              sk.app.controls.update();
              this.adapter?.accuDraw?.syncScaleToView?.(sk.app.camera, false);
            }
            return;
          }
          if (id === 'faderA') {
            softCmd.zOffsetMM = Number(((evt.value - 0.5) * 90.0).toFixed(2));
            this.adapter.refreshMousePosition?.();
            softCmd._updateCheatBar?.();
            return;
          }
          if (id === 'enc1') {
            const d = Number(evt.delta) || 0;
            if (Math.abs(d) > 1e-5) {
              softCmd.zOffsetMM = Math.max(-80, Math.min(80, Number((softCmd.zOffsetMM - d * 12.0 * softCmd.zStepMM).toFixed(2))));
              this.adapter.refreshMousePosition?.();
              softCmd._updateCheatBar?.();
            }
            return;
          }
          if (id === 'hiA') {
            const rMM = Number((evt.value * 6.0).toFixed(2));
            softCmd.capsuleEnabled = rMM > 0.08;
            if (rMM > 0.08) softCmd.capsuleRadiusMM = rMM;
            softCmd.refreshAllSoftLines();
            softCmd._updateCheatBar?.();
            return;
          }
          if (id === 'midA') {
            softCmd.boxOpacity = Number((evt.value * 0.6).toFixed(2));
            if (softCmd._lastHoverWorld) softCmd._renderOffsetBoxAndProtractor(softCmd._lastHoverWorld);
            return;
          }
          if (id === 'lowA') {
            softCmd.dimOpacity = Number(evt.value.toFixed(2));
            if (softCmd._lastHoverWorld) softCmd._renderOffsetBoxAndProtractor(softCmd._lastHoverWorld);
            return;
          }
          if (id === 'gainB') {
            const op = Math.max(0.0, Math.min(1, evt.value));
            if (sk.layerManager?.getLayer('blueprint_4view')) {
              sk.layerManager.setLayerState('blueprint_4view', { visible: op > 0.03, opacity: op });
            }
            return;
          }
          if (id === 'hiB') {
            const op = Math.max(0.05, Math.min(1, evt.value));
            sk.layerManager?.setLayerState('surfaces', { opacity: op }, false);
            if (sk.layerManager?.getLayer('hanger_surface')) {
              sk.layerManager.setLayerState('hanger_surface', { opacity: op }, false);
            }
            sk.layerManager?.applyAll();
            return;
          }
          if (id === 'enc2') {
            const d = Number(evt.delta) || 0;
            if (Math.abs(d) > 1e-5) {
              const nextW = Math.max(1, Math.min(10, Math.round((this.adapter.lineWidth || 3) - d * 4)));
              this.slice?.setLineWidth?.(nextW);
              softCmd.refreshAllSoftLines();
            }
            return;
          }
          if (evt.type === 'button') {
            if (id === 'play') {
              softCmd.lmbDragMode = softCmd.lmbDragMode === 'zpull' ? 'orbit' : 'zpull';
              softCmd._updateCheatBar?.();
              softCmd._toast(softCmd.lmbDragMode === 'zpull' ? 'LMB-Drag = Z-Pull (Shift=Orbit)' : 'LMB-Drag = Orbit (Shift=Z-Pull)');
              return;
            }
            if (id === 'ab') {
              this.adapter.floatingOrigin = !this.adapter.floatingOrigin;
              softCmd._updateCheatBar?.();
              softCmd._toast(this.adapter.floatingOrigin ? 'Origin: FLOAT (Shift=Keep)' : 'Origin: FIXED (Shift=Move)');
              return;
            }
            if (id === 'pflA') {
              softCmd.zOffsetMM = 0;
              this.adapter.refreshMousePosition?.();
              softCmd._updateCheatBar?.();
              softCmd._toast('Z-Plane reset to 0.0mm');
              return;
            }
            if (id === 'pflB') {
              softCmd.capsuleEnabled = !softCmd.capsuleEnabled;
              softCmd.refreshAllSoftLines();
              softCmd._updateCheatBar?.();
              softCmd._toast(softCmd.capsuleEnabled ? `💊 3D Capsule Pipe ON (${softCmd.capsuleRadiusMM}mm)` : '📐 Linear Path Mode');
              return;
            }
            if (id === 'cue') {
              if (softCmd.tempElement?.vertices?.length > 0) {
                softCmd.tempElement.vertices.pop();
                softCmd.tempElement.points.pop();
                softCmd._rebuildElementVisual(softCmd.tempElement);
                this.adapter.refreshMousePosition?.();
                softCmd._toast('Undid last SoftLine vertex');
              }
              return;
            }
          }
        }

        // Shared controls
        if (id === 'jog') {
          const d = Number(evt.delta) || 0;
          if (Math.abs(d) > 1e-5) this.nudgeDepthMM(-d * 24.0 * this.depthStepMM);
          return;
        }
        if (id === 'faderA') { this.setDepthAbsoluteMM((evt.value - 0.5) * 90.0); return; }
        if (id === 'faderB') {
          const amp = evt.value * 0.22;
          this.wobbleAmp = amp;
          this.setWobble(evt.value > 0.03, amp, this.wobbleSpeed);
          softCmd?._updateCheatBar?.();
          return;
        }
        if (id === 'crossfader') {
          const offset = (evt.value - 0.5) * 2.0;
          this.manualPhaseMode = Math.abs(offset) > 0.04;
          this.manualPhaseRad = offset * Math.PI * 0.65;
          if (sk.app?.controls) sk.app.controls.update();
          this.adapter?.refreshMousePosition?.();
          this._syncUi();
          return;
        }
        if (id === 'enc1') {
          const dir = (evt.delta || 0) >= 0 ? 1 : -1;
          this._enc1Acc = (this._enc1Acc || 0) + Math.abs(evt.delta || 0.25);
          if (this._enc1Acc >= 0.14) { this._enc1Acc = 0; this.cycleFeedbackMode(dir); }
          return;
        }
        if (id === 'encLoad') {
          const dir = (evt.delta || 0) >= 0 ? 1 : -1;
          this._encLoadAcc = (this._encLoadAcc || 0) + Math.abs(evt.delta || 0.25);
          if (this._encLoadAcc >= 0.14) {
            this._encLoadAcc = 0;
            if (softCmd) {
              this._planeIdx = ((this._planeIdx + dir) % this._planeCycle.length + this._planeCycle.length) % this._planeCycle.length;
              const pl = this._planeCycle[this._planeIdx];
              this.slice?.setPlane?.(pl);
              this._toast(`SoftLine Plane: ${pl.toUpperCase()}`);
            } else {
              this.cycleDepthMode(dir);
            }
          }
          return;
        }
        if (id === 'enc2') {
          const d = Number(evt.delta) || 0;
          if (Math.abs(d) > 1e-5) this.nudgeLastVertexDepthMM(-d * 18.0 * this.depthStepMM);
          return;
        }
        if (id === 'gainA') {
          this.wobbleSpeed = 0.1 + evt.value * 1.1;
          if (sk._viewSettings) sk._viewSettings.oscillationSpeed = this.wobbleSpeed;
          this._syncUi();
          return;
        }
        if (id === 'hiA') {
          this.curvature = Number((0.1 + evt.value * 2.4).toFixed(2));
          const cmd = this.adapter?.activeCommand;
          if (cmd && cmd.constructor?.name === 'DrawCurveCommand') {
            cmd.currentCurvature = this.curvature;
            cmd.vertices?.forEach(v => { v.curvature = this.curvature; });
            cmd.updatePermanentCurve?.();
            if (this.adapter._lastWorldPoint) cmd.updateDynamicPreview?.(this.adapter._lastWorldPoint);
          }
          this._updateVisualFeedback();
          this._syncUi();
          return;
        }
        if (id === 'midA') {
          this.balance = Number((0.1 + evt.value * 1.8).toFixed(2));
          const cmd = this.adapter?.activeCommand;
          if (cmd && cmd.constructor?.name === 'DrawCurveCommand') {
            cmd.currentBalance = this.balance;
            cmd.vertices?.forEach(v => { v.balance = this.balance; });
            cmd.updatePermanentCurve?.();
            if (this.adapter._lastWorldPoint) cmd.updateDynamicPreview?.(this.adapter._lastWorldPoint);
          }
          this._updateVisualFeedback();
          this._syncUi();
          return;
        }
        if (id === 'lowA') { this.depthStepMM = Number((0.15 + evt.value * 2.35).toFixed(2)); this._syncUi(); return; }
        if (id === 'gainB') {
          const op = Math.max(0.05, Math.min(1, evt.value));
          sk.layerManager?.setLayerState('surfaces', { opacity: op }, false);
          if (sk.layerManager?.getLayer('hanger_surface')) sk.layerManager.setLayerState('hanger_surface', { opacity: op }, false);
          sk.layerManager?.applyAll();
          return;
        }
        if (id === 'hiB') {
          const op = Math.max(0.05, Math.min(1, evt.value));
          if (sk.layerManager?.getLayer('blueprint_4view')) sk.layerManager.setLayerState('blueprint_4view', { visible: op > 0.08, opacity: op });
          return;
        }
        if (id === 'midB') { sk.truckBuilder?.setSteerAngle?.((evt.value - 0.5) * 40.0); return; }
        if (id === 'lowB') {
          this.inkHue = Math.round(evt.value * 360);
          const hex = this._hslToHex(this.inkHue);
          sk.layerState.sketchColor = hex;
          this.slice?.setColor?.(hex);
          this.adapter?.refreshMousePosition?.();
          return;
        }

        if (evt.type === 'button') {
          if (id === 'play') {
            const cur = this.adapter?.activeCommand?.constructor?.name;
            const next = cur === 'SoftLine3DCommand' ? 'ballsculpt' : 'softline';
            sk._selectCadTool?.(next);
            this._toast(`Tool: ${next.toUpperCase()}`);
          } else if (id === 'cue') {
            const cmd = this.adapter?.activeCommand;
            if (cmd && Array.isArray(cmd.vertices) && cmd.vertices.length > 0) {
              cmd.vertices.pop();
              const dot = cmd.vertexDots?.pop?.();
              if (dot && this.adapter.view?.scene) { this.adapter.view.scene.remove(dot); cmd.disposeObject?.(dot); }
              cmd.updatePermanentCurve?.();
              cmd.updatePermanentPath?.();
              this.adapter.refreshMousePosition?.();
              this._toast('Undid last vertex');
            }
          } else if (id === 'ab') {
            this.mirrorX = !this.mirrorX;
            this._updateVisualFeedback();
            this._syncUi();
            this._toast(this.mirrorX ? 'X-Mirror (±X) ON' : 'X-Mirror OFF');
          } else if (id === 'fx1') {
            this.toggleWobble().then(() => softCmd?._updateCheatBar?.());
          } else if (id === 'fx2') {
            this.adapter?.activeCommand?.onRightClick?.();
            this._toast('Committed 3D line/curve');
          } else if (id === 'pflA') {
            this.saveOfficialCurves();
          } else if (id === 'pflB') {
            this._planeIdx = (this._planeIdx + 1) % this._planeCycle.length;
            const pl = this._planeCycle[this._planeIdx];
            this.slice?.setPlane?.(pl);
            this._toast(`Plane: ${pl.toUpperCase()}`);
          }
        }
      }

  step() {
        if (!this.adapter || !this.sk.app?.scene) return;
        const isDrawing = Boolean(this.adapter.accuDrawActive && !this.adapter.viewModeActive);
        const cmd = this.adapter.activeCommand;
        const cmdName = cmd?.constructor?.name;
        const ownsOwnCursor = cmdName === 'SoftLine3DCommand' || cmdName === 'BallSculptCommand';

        if (this.fxGroup) {
          this.fxGroup.visible = isDrawing && this.sculptEnabled && !ownsOwnCursor;
        }
        if (!isDrawing) return;

        if (ownsOwnCursor) {
          this._updateStageHud(cmd._lastHoverWorld || this.sk.ballSculpt?.targetWorld || this.adapter._lastWorldPoint);
          return;
        }

        this._updateVisualFeedback();
      }
  _buildVisualFeedbackGroup() {
      const THREE = this.sk.app?.THREE;
      const scene = this.sk.app?.scene;
      if (!THREE || !scene) return;

      if (this.fxGroup) {
        scene.remove(this.fxGroup);
        this.sk._disposeGroup?.(this.fxGroup);
      }

      const grp = new THREE.Group();
      grp.name = 'MidiSculpt3DFeedback';
      grp.userData.isPickable = false;
      grp.userData.isCompassPart = true;
      grp.renderOrder = 960;

      const noPick = (obj) => {
        obj.raycast = () => {};
        obj.userData.isPickable = false;
        return obj;
      };

      // Tiny crisp 3D Jack Crosshair (X=Red, Y=Green, Z=Blue) — never blocks view!
      const makeJack = (opacity = 0.95) => {
        const j = new THREE.Group();
        const s = 0.0022;
        const axes = [
          [[-s, 0, 0], [s, 0, 0], 0xff4d4f],
          [[0, -s, 0], [0, s, 0], 0x3fb950],
          [[0, 0, -s], [0, 0, s], 0x38bdf8]
        ];
        axes.forEach(([a, b, col]) => {
          const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]);
          const m = new THREE.LineBasicMaterial({ color: col, transparent: opacity < 1, opacity, depthTest: false });
          j.add(noPick(new THREE.Line(g, m)));
        });
        return noPick(j);
      };

      const bead = makeJack(0.96);
      const mirrorBead = makeJack(0.55);

      const laserGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0.05, 0)]);
      const laserLine = noPick(new THREE.Line(laserGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.48, depthTest: false })));

      const gaugeGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0.04, 0)]);
      const gaugeLine = noPick(new THREE.LineSegments(gaugeGeo, new THREE.LineBasicMaterial({ color: 0x00f2fe, transparent: true, opacity: 0.65, depthTest: false })));

      const dropGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]);
      const dropLines = noPick(new THREE.LineSegments(dropGeo, new THREE.LineDashedMaterial({ color: 0x34d399, dashSize: 0.003, gapSize: 0.002, transparent: true, opacity: 0.55, depthTest: false })));

      const combGeo = new THREE.BufferGeometry();
      const combLines = noPick(new THREE.LineSegments(combGeo, new THREE.LineBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.85, depthTest: false })));

      const mirCurveGeo = new THREE.BufferGeometry();
      const mirCurveLine = noPick(new THREE.Line(mirCurveGeo, new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.65, depthTest: false })));

      grp.add(bead, mirrorBead, laserLine, gaugeLine, dropLines, combLines, mirCurveLine);
      scene.add(grp);

      this.fxGroup = grp;
      this._fx = { bead, mirrorBead, laserLine, gaugeLine, dropLines, combLines, mirCurveLine };
    }

  _updateVisualFeedback() {
      if (!this.fxGroup || !this.adapter || !this.sk.app?.THREE) return;
      const THREE = this.sk.app.THREE;
      const cam = this.sk.app.camera;
      const cmd = this.adapter.activeCommand;

      // SoftLine3DCommand owns its own razor-clean 3D Jack Crosshair + Protractor Offset Box!
      if (cmd && cmd.constructor?.name === 'SoftLine3DCommand') {
        this.fxGroup.visible = false;
        this._updateStageHud(cmd._lastHoverWorld || this.adapter._lastWorldPoint);
        return;
      }

      const pt = this.adapter._lastWorldPoint;
      if (!pt || !cam) {
        this.fxGroup.visible = false;
        return;
      }

      const isDrawing = Boolean(this.adapter.accuDrawActive && !this.adapter.viewModeActive);
      this.fxGroup.visible = isDrawing && this.sculptEnabled;
      if (!isDrawing || !this.sculptEnabled) return;

      const pVec = new THREE.Vector3(pt[0], pt[1], pt[2]);
      const fx = this._fx;
      const mode = this.feedbackMode;
      const camDist = cam.position.distanceTo(pVec);
      const jackScale = Math.max(0.55, Math.min(2.5, camDist * 3.8));

      fx.bead.position.copy(pVec);
      fx.bead.scale.setScalar(jackScale);

      fx.mirrorBead.visible = Boolean(this.mirrorX && Math.abs(pt[0]) > 0.0004);
      if (fx.mirrorBead.visible) {
        fx.mirrorBead.position.set(-pt[0], pt[1], pt[2]);
        fx.mirrorBead.scale.setScalar(jackScale);
      }

      const dropPos = [
        pt[0], pt[1], pt[2],   pt[0], 0, pt[2],
        pt[0], pt[1], pt[2],   0, pt[1], pt[2]
      ];
      fx.dropLines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(dropPos, 3));
      fx.dropLines.computeLineDistances();
      fx.dropLines.visible = true;

      const axis = this._getDepthAxisWorld();
      const axisVec = new THREE.Vector3(axis[0], axis[1], axis[2]).normalize();
      fx.laserLine.visible = (mode === 'laser');
      fx.gaugeLine.visible = (mode === 'laser');
      if (mode === 'laser') {
        const rayStart = cam.position.clone().lerp(pVec, 0.55);
        const rayEnd = pVec.clone().addScaledVector(pVec.clone().sub(cam.position).normalize(), 0.028);
        fx.laserLine.geometry.setAttribute('position', new THREE.Float32BufferAttribute([
          rayStart.x, rayStart.y, rayStart.z, rayEnd.x, rayEnd.y, rayEnd.z
        ], 3));

        const gaugePts = [];
        const gA = pVec.clone().addScaledVector(axisVec, -0.02);
        const gB = pVec.clone().addScaledVector(axisVec, +0.02);
        gaugePts.push(gA.x, gA.y, gA.z, gB.x, gB.y, gB.z);
        const tickOrtho = new THREE.Vector3().crossVectors(axisVec, new THREE.Vector3(0, 1, 0));
        if (tickOrtho.lengthSq() < 1e-4) tickOrtho.set(1, 0, 0);
        tickOrtho.normalize();
        for (let tMM = -20; tMM <= 20; tMM += 5) {
          const c = pVec.clone().addScaledVector(axisVec, tMM * 0.001);
          const w = (tMM === 0 ? 0.003 : 0.0014);
          const t1 = c.clone().addScaledVector(tickOrtho, -w);
          const t2 = c.clone().addScaledVector(tickOrtho, +w);
          gaugePts.push(t1.x, t1.y, t1.z, t2.x, t2.y, t2.z);
        }
        fx.gaugeLine.geometry.setAttribute('position', new THREE.Float32BufferAttribute(gaugePts, 3));
      }

      const isCurveCmd = cmd && cmd.constructor?.name === 'DrawCurveCommand' && Array.isArray(cmd.vertices);
      const isPathCmd = cmd && cmd.constructor?.name === 'DrawPathCommand' && Array.isArray(cmd.vertices);

      fx.combLines.visible = (mode === 'comb' && isCurveCmd && cmd.vertices.length >= 1);
      fx.mirCurveLine.visible = Boolean(this.mirrorX && (isCurveCmd || isPathCmd) && cmd.vertices.length >= 1);

      if ((fx.combLines.visible || fx.mirCurveLine.visible) && (isCurveCmd || isPathCmd)) {
        const ptsWorld = cmd.vertices.map(v => [...v.point]);
        ptsWorld.push([...pt]);

        if (isCurveCmd && typeof globalThis.BezierVertex !== 'undefined' && typeof globalThis.UpdateControlPoints !== 'undefined') {
          const liveV = ptsWorld.map((pw, i) => {
            const bv = new globalThis.BezierVertex(pw, i === ptsWorld.length - 1 ? 'move' : 'click');
            bv.curvature = this.curvature;
            bv.balance = this.balance;
            return bv;
          });
          globalThis.UpdateControlPoints.run(liveV, 6);
          const splinePts = [];
          const combPts = [];
          for (let i = 0; i < liveV.length - 1; i++) {
            const v0 = liveV[i], v1 = liveV[i + 1];
            const bez = new THREE.CubicBezierCurve3(
              new THREE.Vector3(...v0.point),
              new THREE.Vector3(...(v0.controlPoints?.[1] || v0.point)),
              new THREE.Vector3(...(v1.controlPoints?.[0] || v1.point)),
              new THREE.Vector3(...v1.point)
            );
            const segs = bez.getPoints(18);
            segs.forEach((sp, k) => {
              splinePts.push(sp);
              if (fx.combLines.visible && k % 2 === 0) {
                const u = k / 18;
                const tan = bez.getTangent(u);
                const nrm = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0));
                if (nrm.lengthSq() < 1e-4) nrm.set(1, 0, 0);
                nrm.normalize();
                const tip = sp.clone().addScaledVector(nrm, 0.004);
                combPts.push(sp.x, sp.y, sp.z, tip.x, tip.y, tip.z);
              }
            });
          }
          if (fx.combLines.visible && combPts.length >= 6) {
            fx.combLines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(combPts, 3));
          }
          if (fx.mirCurveLine.visible && splinePts.length >= 2) {
            const mirPts = splinePts.flatMap(sp => [-sp.x, sp.y, sp.z]);
            fx.mirCurveLine.geometry.setAttribute('position', new THREE.Float32BufferAttribute(mirPts, 3));
          }
        } else if (fx.mirCurveLine.visible && ptsWorld.length >= 2) {
          const mirPts = ptsWorld.flatMap(pw => [-pw[0], pw[1], pw[2]]);
          fx.mirCurveLine.geometry.setAttribute('position', new THREE.Float32BufferAttribute(mirPts, 3));
        }
      }

      this._updateStageHud(pt);
    }
  _ensureStageHud() {
    if (this._hudEl || !this.sk._stageWrap) return;
    const el = document.createElement('div');
    el.style.cssText = [
      'position:absolute', 'left:50%', 'top:8px', 'transform:translateX(-50%)',
      'z-index:16', 'padding:4px 11px', 'border-radius:999px',
      'background:rgba(9, 14, 23, 0.86)', 'border:1px solid rgba(0, 242, 254, 0.42)',
      'color:#e6edf3', 'font-family:ui-monospace,monospace', 'font-size:10.5px',
      'pointer-events:none', 'white-space:nowrap', 'display:none',
      'box-shadow:0 4px 16px rgba(0,0,0,0.45)'
    ].join(';');
    this.sk._stageWrap.appendChild(el);
    this._hudEl = el;
  }

  _updateStageHud(pt) {
    if (!this._hudEl) return;
    const show = Boolean(this.adapter?.accuDrawActive && (this.djActive || this.isWobbleEnabled() || Math.abs(this.depthOffsetMM) > 0.05));
    this._hudEl.style.display = show ? 'block' : 'none';
    if (!show || !pt) return;
    const mm = this.sk._worldToTruckMM(pt);
    const fb = MidiSculpt3D.FEEDBACK_MODES.find(f => f.id === this.feedbackMode)?.label || this.feedbackMode;
    const dm = MidiSculpt3D.DEPTH_MODES.find(d => d.id === this.depthMode)?.label || this.depthMode;
    const wobStr = this.isWobbleEnabled() ? `🌊 ${Math.round((this.wobbleAmp * 180) / Math.PI)}°` : 'Steady';
    this._hudEl.innerHTML =
      `<strong style="color:#00f2fe">3D SCULPT</strong> (${mm[0]}, ${mm[1]}, ${mm[2]})mm` +
      ` | Depth: <strong style="color:#38bdf8">${dm} ${this.depthOffsetMM >= 0 ? '+' : ''}${this.depthOffsetMM.toFixed(1)}mm</strong>` +
      ` | Wobble: <strong style="color:#c084fc">${wobStr}</strong>` +
      ` | View: <strong style="color:#a3e635">${fb}</strong>` +
      (this.mirrorX ? ` | <strong style="color:#facc15">±X Mirror</strong>` : '');
  }

  // =========================================================================
  // OFFICIAL SKATEBOARD BUTTRESS CURVES STORAGE & EXPORT
  // =========================================================================
  saveOfficialCurves() {
    if (!this.sk) return null;
    const payload = this.sk.exportSketchPayload();
    const curves = (payload.elements || []).filter(el => el.type === 'curve' || el.type === 'path');
    const officialPayload = {
      ...payload,
      format: 'skateboard-official-buttress-curves-v1',
      savedAt: new Date().toISOString(),
      elements: curves
    };
    try {
      localStorage.setItem(MidiSculpt3D.OFFICIAL_STORAGE_KEY, JSON.stringify(officialPayload));
    } catch (e) {}
    try {
      globalThis.LunoAssets?.saveAsset?.('skateboard:official_buttress_curves', officialPayload);
    } catch (e) {}
    const json = JSON.stringify(officialPayload, null, 2);
    try { navigator.clipboard?.writeText?.(json); } catch (e) {}
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'luno:stage-outbox',
          title: `Official Buttress Curves (${curves.length} path/curve)`,
          data: officialPayload
        }, '*');
      }
    } catch (e) {}
    this._toast(`Saved & copied ${curves.length} Official Buttress Curve(s)!`);
    return officialPayload;
  }

  async loadOfficialCurves(asOverlay = false) {
    try {
      const raw = localStorage.getItem(MidiSculpt3D.OFFICIAL_STORAGE_KEY);
      if (!raw) {
        this._toast('No saved Official Curves yet — draw & click Save Official');
        return false;
      }
      await this.sk._loadSketchOrOverlayJson(raw, asOverlay);
      return true;
    } catch (e) {
      this._toast('Error loading Official Curves: ' + e.message);
      return false;
    }
  }

  _hslToHex(h, s = 92, l = 56) {
    const hn = ((h % 360) + 360) % 360;
    const sn = s / 100, ln = l / 100;
    const c = (1 - Math.abs(2 * ln - 1)) * sn;
    const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
    const m = ln - c / 2;
    let r = 0, g = 0, b = 0;
    if (hn < 60) { r = c; g = x; }
    else if (hn < 120) { r = x; g = c; }
    else if (hn < 180) { g = c; b = x; }
    else if (hn < 240) { g = x; b = c; }
    else if (hn < 300) { r = x; b = c; }
    else { r = c; b = x; }
    const toH = (v) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
    return '#' + toH(r) + toH(g) + toH(b);
  }

  _toast(msg) {
    this.sk._setStatus?.(msg);
    if (typeof globalThis.TentativePointHandler !== 'undefined' && typeof globalThis.TentativePointHandler._showSnapBadge === 'function' && this.adapter) {
      globalThis.TentativePointHandler._showSnapBadge(this.adapter, msg);
    }
  }

  _syncUi() {
    if (typeof this._onUiSync === 'function') {
      try { this._onUiSync(this); } catch (e) {}
    }
  }

  destroy() {
    this.closeDjSurface();
    if (this._hudEl && this._hudEl.parentElement) {
      this._hudEl.remove();
      this._hudEl = null;
    }
    if (this.fxGroup && this.sk?.app?.scene) {
      this.sk.app.scene.remove(this.fxGroup);
      this.sk._disposeGroup?.(this.fxGroup);
      this.fxGroup = null;
    }
    if (this._controlsStartBound && this.sk?.app?.controls) {
      this.sk.app.controls.removeEventListener('start', this._controlsStartBound);
      this._controlsStartBound = null;
    }
    this._fx = {};
    this._parallaxHistory = [];
  }

  _syncCursorWobblePivot() {
      const controls = this.sk.app?.controls;
      const THREE = this.sk.app?.THREE;
      const cmd = this.adapter?.activeCommand;
      const pt = (cmd?.constructor?.name === 'SoftLine3DCommand' && cmd._lastHoverWorld)
        ? cmd._lastHoverWorld
        : this.adapter?._lastWorldPoint;
      if (!controls || !THREE || !pt) return;
      if (!this.isWobbleEnabled()) return;

      if (!controls._stickyWobblePivot) {
        controls._stickyWobblePivot = new THREE.Vector3(pt[0], pt[1], pt[2]);
      } else {
        controls._stickyWobblePivot.set(pt[0], pt[1], pt[2]);
      }
    }
}

globalThis.MidiSculpt3D = MidiSculpt3D;
if (typeof window !== 'undefined') window.MidiSculpt3D = MidiSculpt3D;
if (typeof module !== 'undefined' && module.exports) module.exports = MidiSculpt3D;