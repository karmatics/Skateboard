/**
 * MidiBezierHalo — Dynamic Orbiting Compact MIDI Callout Chips + Dashed Bezier Connectors
 * ----------------------------------------------------------------------------------------
 * Attaches to a floating ControllerSurface2D (e.g. DJ-Tech MIX-101) inside a stage container:
 *   • Shows ONLY controls relevant to the active CAD tool / mode as ultra-compact color-coded
 *     numeric/state chips (horizontal micro-drag to scrub, double-click to type, click to toggle).
 *   • Connects each physical knob/fader/jog/button on the 2D SVG to its orbiting chip with a
 *     live dashed cubic Bezier curve in the control's accent color.
 *   • Viewport-aware corner clustering + AABB repulsion: drag the 2D controller into any corner
 *     and chips smoothly cluster inside the viewport along the open sides with zero overlap!
 */
class MidiBezierHalo {
  constructor(skateboardApp, surface2D, options = {}) {
    this.sk = skateboardApp;
    this.surface = surface2D;
    this.container = options.container || surface2D?.container || document.body;
    this.mode = options.mode || 'halo'; // 'halo' (all visible) | 'hover' (on hover / active MIDI) | 'off'
    this.items = []; // [{ controlId, label, color, kind, format, get, set, onClick, chipEl, valEl, pathEl, dotA, dotB, rect }]
    this._hoveredId = null;
    this._activePulseMap = new Map(); // controlId -> expireTs
    this._svg = null;
    this._chipLayer = null;
    this._toggleBtn = null;
    this._raf = 0;
    this._resizeObs = null;
    this._onWinResize = null;

    this._ensureStyles();
    this._buildDom();
    this._attachSurfaceHooks();
    this.rebuildForActiveTool();
  }

  _ensureStyles() {
    if (typeof applyCss === 'function') {
      applyCss(`
        .mbh-svg-layer {
          position: absolute; inset: 0; width: 100%; height: 100%;
          pointer-events: none; z-index: 98990; overflow: visible;
        }
        .mbh-chip-layer {
          position: absolute; inset: 0; width: 100%; height: 100%;
          pointer-events: none; z-index: 99010; overflow: hidden;
        }
        .mbh-chip {
          position: absolute; left: 0; top: 0;
          display: inline-flex; align-items: center; gap: 5px;
          padding: 2px 7px; border-radius: 999px;
          background: rgba(9, 14, 23, 0.88);
          border: 1px solid rgba(148, 163, 184, 0.35);
          backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px);
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 9.5px; line-height: 1.25; color: #e2e8f0;
          white-space: nowrap; pointer-events: auto; user-select: none;
          cursor: ew-resize; box-shadow: 0 3px 10px rgba(0,0,0,0.45);
          transition: opacity 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease, transform 0.08s ease;
        }
        .mbh-chip.is-btn { cursor: pointer; }
        .mbh-chip.is-hi {
          background: rgba(13, 22, 36, 0.96);
          box-shadow: 0 0 14px rgba(0, 242, 254, 0.38), 0 4px 12px rgba(0,0,0,0.6);
          z-index: 5;
        }
        .mbh-chip.is-dim { opacity: 0.42; }
        .mbh-chip.is-hidden { opacity: 0; pointer-events: none; }
        .mbh-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
        .mbh-lbl { color: #cbd5e1; font-weight: 600; }
        .mbh-val { font-weight: 800; }
        .mbh-edit {
          width: 44px; padding: 0 3px; border-radius: 4px;
          border: 1px solid #00f2fe; background: #070b12; color: #fff;
          font-family: inherit; font-size: 9.5px; font-weight: 700; text-align: right; outline: none;
        }
        @keyframes mbhDashFlow {
          from { stroke-dashoffset: 14; }
          to   { stroke-dashoffset: 0; }
        }
        .mbh-wire-hi { animation: mbhDashFlow 0.55s linear infinite; }
      `, 'midi-bezier-halo-styles');
    }
  }

  _svgEl(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) el.setAttribute(k, String(v));
    }
    return el;
  }

  _buildDom() {
    this._svg = this._svgEl('svg', { class: 'mbh-svg-layer' });
    this._chipLayer = document.createElement('div');
    this._chipLayer.className = 'mbh-chip-layer';

    this.container.appendChild(this._svg);
    this.container.appendChild(this._chipLayer);

    // Compact Halo Mode Toggle button tucked on top-left of the 2D MIDI controller
    if (this.surface?.root) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.title = 'Cycle MIDI Bezier Callout Mode: Halo (all) -> Hover-Only -> Off';
      btn.style.cssText = [
        'position:absolute', 'top:4px', 'left:4px', 'z-index:6',
        'padding:1px 6px', 'font-size:9.5px', 'font-weight:700', 'font-family:monospace',
        'color:#00f2fe', 'background:rgba(12, 24, 38, 0.88)',
        'border:1px solid rgba(0, 242, 254, 0.45)', 'border-radius:4px', 'cursor:pointer'
      ].join(';');
      btn.addEventListener('pointerdown', (e) => e.stopPropagation());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.mode = this.mode === 'halo' ? 'hover' : (this.mode === 'hover' ? 'off' : 'halo');
        this._updateToggleBtn();
        this.updateLayout();
      });
      this.surface.root.appendChild(btn);
      this._toggleBtn = btn;
      this._updateToggleBtn();
    }
  }

  _updateToggleBtn() {
    if (!this._toggleBtn) return;
    const lbl = this.mode === 'halo' ? '◎ Halo' : (this.mode === 'hover' ? '◎ Hover' : '◎ Off');
    this._toggleBtn.textContent = lbl;
    this._toggleBtn.style.opacity = this.mode === 'off' ? '0.5' : '0.95';
  }

  _attachSurfaceHooks() {
    if (!this.surface) return;
    this.surface.onLayoutChange = () => this.scheduleLayout();
    this.surface.onControlHover = (ctrlId) => {
      this._hoveredId = ctrlId || null;
      this.updateLayout();
    };
    this._onWinResize = () => this.scheduleLayout();
    window.addEventListener('resize', this._onWinResize);
  }

  getActiveToolSpecs() {
      const sk = this.sk;
      const ms = sk.midiSculpt;
      const adapter = sk._accuDrawSlice?.adapter;
      const cmd = adapter?.activeCommand;
      const soft = (cmd && cmd.constructor?.name === 'SoftLine3DCommand') ? cmd : null;
      const ballCmd = (cmd && cmd.constructor?.name === 'BallSculptCommand') ? cmd : null;
      const bs = sk.ballSculpt;

      // 1. INSANO 22-CONTROL BALL SCULPT MODE (every MIX-101 control lit & connected via Bezier!)
      if (ballCmd && bs) {
        const p = bs.params;
        const syncSurf = (ctrlId, norm) => {
          this.surface?.setControlValue?.(ctrlId, Math.max(0, Math.min(1, norm)));
          ballCmd._updateCheatBar?.(true);
        };
        return [
          {
            controlId: 'jog', label: 'Orbit Jog', color: '#00f2fe', kind: 'action',
            format: () => 'Spin',
            onClick: () => sk.setCameraPreset('front-truck')
          },
          {
            controlId: 'faderA', label: 'Reach', color: '#34d399', kind: 'number',
            min: 0, max: 100, step: 2, unit: '%',
            get: () => Math.round((p.reach || 0) * 100),
            set: (v) => { p.reach = v / 100; syncSurf('faderA', p.reach); }
          },
          {
            controlId: 'faderB', label: 'Wobble', color: '#c084fc', kind: 'number',
            min: 0, max: 12, step: 0.2, unit: '°',
            get: () => ms?.isWobbleEnabled() ? ((ms.wobbleAmp * 180) / Math.PI) : 0,
            set: (v) => {
              ms?.setWobble(v > 0.15, (v * Math.PI) / 180, ms.wobbleSpeed);
              syncSurf('faderB', ((v * Math.PI) / 180) / 0.22);
            }
          },
          {
            controlId: 'crossfader', label: 'Blast/Spray', color: '#fb923c', kind: 'number',
            min: -100, max: 100, step: 4, unit: '%',
            get: () => Math.round((p.bipolar || 0) * 100),
            set: (v) => { p.bipolar = v / 100; syncSurf('crossfader', 0.5 + p.bipolar * 0.5); }
          },
          {
            controlId: 'gainA', label: 'Ball R', color: '#a3e635', kind: 'number',
            min: 0.6, max: 9.0, step: 0.2, unit: 'mm',
            get: () => p.ballRadiusMM || 2.6,
            set: (v) => { p.ballRadiusMM = v; syncSurf('gainA', (v - 0.6) / 8.4); }
          },
          {
            controlId: 'hiA', label: 'Aim Yaw', color: '#38bdf8', kind: 'number',
            min: -80, max: 80, step: 2, unit: '°',
            get: () => p.aimYawDeg || 0,
            set: (v) => { p.aimYawDeg = v; syncSurf('hiA', (v + 80) / 160); }
          },
          {
            controlId: 'midA', label: 'Aim Pitch', color: '#60a5fa', kind: 'number',
            min: -80, max: 80, step: 2, unit: '°',
            get: () => p.aimPitchDeg || 0,
            set: (v) => { p.aimPitchDeg = v; syncSurf('midA', (v + 80) / 160); }
          },
          {
            controlId: 'lowA', label: 'Spread', color: '#fbbf24', kind: 'number',
            min: 0, max: 45, step: 1, unit: '°',
            get: () => p.spreadDeg || 9,
            set: (v) => { p.spreadDeg = v; syncSurf('lowA', v / 45); }
          },
          {
            controlId: 'gainB', label: 'Standoff', color: '#f472b6', kind: 'number',
            min: 6, max: 65, step: 1, unit: 'mm',
            get: () => p.standoffMM || 24,
            set: (v) => { p.standoffMM = v; syncSurf('gainB', (v - 6) / 59); }
          },
          {
            controlId: 'hiB', label: 'Rate', color: '#fb7185', kind: 'number',
            min: 15, max: 450, step: 10, unit: '/s',
            get: () => p.rate || 165,
            set: (v) => { p.rate = v; syncSurf('hiB', (v - 15) / 435); }
          },
          {
            controlId: 'midB', label: 'Blast Pwr', color: '#ef4444', kind: 'number',
            min: 5, max: 75, step: 2, unit: '%',
            get: () => Math.round((p.blastPower || 0.34) * 100),
            set: (v) => { p.blastPower = v / 100; syncSurf('midB', (v - 5) / 70); }
          },
          {
            controlId: 'lowB', label: 'Truck α', color: '#818cf8', kind: 'number',
            min: 5, max: 100, step: 5, unit: '%',
            get: () => Math.round((sk.layerManager?.getLayer('surfaces')?.opacity ?? 1) * 100),
            set: (v) => {
              sk.layerManager?.setLayerState('surfaces', { opacity: v / 100 }, false);
              if (sk.layerManager?.getLayer('hanger_surface')) sk.layerManager.setLayerState('hanger_surface', { opacity: v / 100 }, false);
              sk.layerManager?.applyAll();
              syncSurf('lowB', v / 100);
            }
          },
          {
            controlId: 'enc1', label: 'Z-Plane', color: '#00f2fe', kind: 'number',
            min: -45, max: 45, step: 0.75, unit: 'mm',
            get: () => ballCmd.zOffsetMM || 0,
            set: (v) => { ballCmd.zOffsetMM = v; ballCmd._updateCheatBar?.(true); }
          },
          {
            controlId: 'encLoad', label: 'Plane', color: '#facc15', kind: 'action',
            format: () => (ms?._planeCycle?.[ms?._planeIdx || 0] || 'top').toUpperCase(),
            onClick: () => ms?._handleDjControlEvent({ controlId: 'encLoad', type: 'encoder', delta: 0.25 })
          },
          {
            controlId: 'play', label: 'AutoFire', color: '#34d399', kind: 'action',
            format: () => bs.crossfaderAutoFire ? 'LIVE' : 'OFF',
            onClick: () => { bs.crossfaderAutoFire = !bs.crossfaderAutoFire; ballCmd._updateCheatBar?.(true); }
          },
          {
            controlId: 'fx2', label: 'Commit', color: '#00f2fe', kind: 'action',
            format: () => `${bs.getStats().roots}R`,
            onClick: () => { bs.commitAllToRoots(); ballCmd._updateCheatBar?.(true); }
          },
          {
            controlId: 'cue', label: 'Rescue', color: '#f59e0b', kind: 'action',
            format: () => bs._orphanCount > 0 ? `!${bs._orphanCount}` : 'Safe',
            onClick: () => { bs.rescueOrphans(); ballCmd._updateCheatBar?.(true); }
          },
          {
            controlId: 'ab', label: 'Mirror', color: '#facc15', kind: 'action',
            format: () => p.mirrorX ? '±X' : '1X',
            onClick: () => { p.mirrorX = !p.mirrorX; ballCmd._updateCheatBar?.(true); }
          },
          {
            controlId: 'fx1', label: 'Wobble', color: '#c084fc', kind: 'action',
            format: () => ms?.isWobbleEnabled() ? 'ON' : 'OFF',
            onClick: () => ms?._handleDjControlEvent({ controlId: 'fx1', type: 'button' })
          },
          {
            controlId: 'pflA', label: 'TruckHit', color: '#38bdf8', kind: 'action',
            format: () => p.collideTruck ? 'ON' : 'OFF',
            onClick: () => { p.collideTruck = !p.collideTruck; ballCmd._updateCheatBar?.(true); }
          },
          {
            controlId: 'pflB', label: 'Draw/Spr', color: '#a3e635', kind: 'action',
            format: () => p.reach <= 0.04 ? 'DRAW' : 'SPRAY',
            onClick: () => {
              p.reach = p.reach <= 0.04 ? 0.86 : 0.0;
              syncSurf('faderA', p.reach);
            }
          }
        ];
      }

      if (soft) {
        return [
          {
            controlId: 'jog', label: 'Orbit Jog', color: '#00f2fe', kind: 'action',
            format: () => 'Spin',
            onClick: () => sk.setCameraPreset('front-truck')
          },
          {
            controlId: 'faderA', label: 'Z-Plane', color: '#38bdf8', kind: 'number',
            min: -45, max: 45, step: 0.5, unit: 'mm',
            get: () => soft.zOffsetMM || 0,
            set: (v) => {
              soft.zOffsetMM = v;
              adapter?.refreshMousePosition?.();
              soft._updateCheatBar?.();
              this.surface?.setControlValue?.('faderA', 0.5 + v / 90);
            }
          },
          {
            controlId: 'faderB', label: 'Wobble', color: '#c084fc', kind: 'number',
            min: 0, max: 12, step: 0.2, unit: '°',
            get: () => ms?.isWobbleEnabled() ? ((ms.wobbleAmp * 180) / Math.PI) : 0,
            set: (v) => {
              ms?.setWobble(v > 0.15, (v * Math.PI) / 180, ms.wobbleSpeed);
              soft._updateCheatBar?.();
              this.surface?.setControlValue?.('faderB', Math.min(1, ((v * Math.PI) / 180) / 0.22));
            }
          },
          {
            controlId: 'crossfader', label: 'Phase', color: '#f472b6', kind: 'number',
            min: -100, max: 100, step: 2, unit: '%',
            get: () => Math.round(((ms?.manualPhaseRad || 0) / (Math.PI * 0.65)) * 100),
            set: (v) => {
              const norm = 0.5 + (v / 200);
              ms?._handleDjControlEvent({ controlId: 'crossfader', value: norm });
              this.surface?.setControlValue?.('crossfader', norm);
            }
          },
          {
            controlId: 'gainA', label: 'Wob Spd', color: '#2dd4bf', kind: 'number',
            min: 0.1, max: 1.2, step: 0.05, unit: 'Hz',
            get: () => ms?.wobbleSpeed || 0.42,
            set: (v) => {
              ms?.setWobble(ms.isWobbleEnabled(), ms.wobbleAmp, v);
              this.surface?.setControlValue?.('gainA', (v - 0.1) / 1.1);
            }
          },
          {
            controlId: 'hiA', label: 'Pipe R', color: '#a3e635', kind: 'number',
            min: 0, max: 6, step: 0.1, unit: 'mm',
            get: () => soft.capsuleEnabled ? soft.capsuleRadiusMM : 0,
            set: (v) => {
              soft.capsuleEnabled = v > 0.08;
              if (v > 0.08) soft.capsuleRadiusMM = v;
              soft.refreshAllSoftLines();
              soft._updateCheatBar?.();
              this.surface?.setControlValue?.('hiA', v / 6);
            }
          },
          {
            controlId: 'midA', label: 'Box α', color: '#fbbf24', kind: 'number',
            min: 0, max: 60, step: 2, unit: '%',
            get: () => Math.round((soft.boxOpacity ?? 0.22) * 100),
            set: (v) => {
              soft.boxOpacity = v / 100;
              if (soft._lastHoverWorld) soft._renderOffsetBoxAndProtractor(soft._lastHoverWorld);
              this.surface?.setControlValue?.('midA', v / 60);
            }
          },
          {
            controlId: 'lowA', label: 'Dims α', color: '#fb923c', kind: 'number',
            min: 0, max: 100, step: 5, unit: '%',
            get: () => Math.round((soft.dimOpacity ?? 0.78) * 100),
            set: (v) => {
              soft.dimOpacity = v / 100;
              if (soft._lastHoverWorld) soft._renderOffsetBoxAndProtractor(soft._lastHoverWorld);
              this.surface?.setControlValue?.('lowA', v / 100);
            }
          },
          {
            controlId: 'gainB', label: 'SVG α', color: '#34d399', kind: 'number',
            min: 0, max: 100, step: 5, unit: '%',
            get: () => Math.round((sk.layerManager?.getLayer('blueprint_4view')?.opacity ?? 0.55) * 100),
            set: (v) => {
              sk.layerManager?.setLayerState('blueprint_4view', { visible: v > 3, opacity: v / 100 });
              this.surface?.setControlValue?.('gainB', v / 100);
            }
          },
          {
            controlId: 'hiB', label: 'Truck α', color: '#818cf8', kind: 'number',
            min: 5, max: 100, step: 5, unit: '%',
            get: () => Math.round((sk.layerManager?.getLayer('surfaces')?.opacity ?? 1) * 100),
            set: (v) => {
              sk.layerManager?.setLayerState('surfaces', { opacity: v / 100 }, false);
              if (sk.layerManager?.getLayer('hanger_surface')) sk.layerManager.setLayerState('hanger_surface', { opacity: v / 100 }, false);
              sk.layerManager?.applyAll();
              this.surface?.setControlValue?.('hiB', v / 100);
            }
          },
          {
            controlId: 'encLoad', label: 'Plane', color: '#facc15', kind: 'action',
            format: () => (ms?._planeCycle?.[ms?._planeIdx || 0] || 'top').toUpperCase(),
            onClick: () => ms?._handleDjControlEvent({ controlId: 'encLoad', type: 'encoder', delta: 0.25 })
          },
          {
            controlId: 'play', label: 'Drag', color: '#00f2fe', kind: 'action',
            format: () => soft.lmbDragMode === 'zpull' ? 'Z-PULL' : 'ORBIT',
            onClick: () => ms?._handleDjControlEvent({ controlId: 'play', type: 'button' })
          },
          {
            controlId: 'ab', label: 'Origin', color: '#facc15', kind: 'action',
            format: () => adapter?.floatingOrigin ? 'FLOAT' : 'FIXED',
            onClick: () => ms?._handleDjControlEvent({ controlId: 'ab', type: 'button' })
          },
          {
            controlId: 'fx1', label: 'Wobble', color: '#c084fc', kind: 'action',
            format: () => ms?.isWobbleEnabled() ? 'ON' : 'OFF',
            onClick: () => ms?._handleDjControlEvent({ controlId: 'fx1', type: 'button' })
          },
          {
            controlId: 'pflA', label: 'Z=0', color: '#38bdf8', kind: 'action',
            format: () => 'Reset',
            onClick: () => ms?._handleDjControlEvent({ controlId: 'pflA', type: 'button' })
          }
        ];
      }

      // Default / Curve / Sculpt mode focused subset
      return [
        {
          controlId: 'faderA', label: 'Depth', color: '#38bdf8', kind: 'number',
          min: -45, max: 45, step: 0.5, unit: 'mm',
          get: () => ms?.depthOffsetMM || 0,
          set: (v) => { ms?.setDepthAbsoluteMM(v); this.surface?.setControlValue?.('faderA', 0.5 + v / 90); }
        },
        {
          controlId: 'faderB', label: 'Wobble', color: '#c084fc', kind: 'number',
          min: 0, max: 12, step: 0.2, unit: '°',
          get: () => ms?.isWobbleEnabled() ? ((ms.wobbleAmp * 180) / Math.PI) : 0,
          set: (v) => { ms?.setWobble(v > 0.15, (v * Math.PI) / 180, ms.wobbleSpeed); this.surface?.setControlValue?.('faderB', Math.min(1, ((v * Math.PI) / 180) / 0.22)); }
        },
        {
          controlId: 'hiA', label: 'Curve', color: '#a78bfa', kind: 'number',
          min: 0.1, max: 2.5, step: 0.05, unit: '',
          get: () => ms?.curvature || 1.0,
          set: (v) => { ms?._handleDjControlEvent({ controlId: 'hiA', value: (v - 0.1) / 2.4 }); }
        },
        {
          controlId: 'midB', label: 'Steer', color: '#34d399', kind: 'number',
          min: -20, max: 20, step: 0.5, unit: '°',
          get: () => sk.truckBuilder?.steerAngleDeg || 0,
          set: (v) => { sk.truckBuilder?.setSteerAngle(v); this.surface?.setControlValue?.('midB', 0.5 + v / 40); }
        },
        {
          controlId: 'play', label: 'BallSculpt', color: '#fb923c', kind: 'action',
          format: () => '🫧 Go',
          onClick: () => sk._selectCadTool?.('ballsculpt')
        }
      ];
    }
  rebuildForActiveTool() {
    this._clearItems();
    const specs = this.getActiveToolSpecs();

    for (const sp of specs) {
      const chip = document.createElement('div');
      chip.className = 'mbh-chip' + (sp.kind === 'action' ? ' is-btn' : '');
      chip.style.borderColor = sp.color + '88';

      const dot = document.createElement('span');
      dot.className = 'mbh-dot';
      dot.style.background = sp.color;

      const lbl = document.createElement('span');
      lbl.className = 'mbh-lbl';
      lbl.textContent = sp.label;

      const valEl = document.createElement('span');
      valEl.className = 'mbh-val';
      valEl.style.color = sp.color;

      chip.append(dot, lbl, valEl);
      this._chipLayer.appendChild(chip);

      const pathEl = this._svgEl('path', {
        fill: 'none',
        stroke: sp.color,
        'stroke-width': '1.35',
        'stroke-dasharray': '4 3',
        'stroke-linecap': 'round',
        opacity: '0.62'
      });
      const dotA = this._svgEl('circle', { r: '2.4', fill: sp.color, opacity: '0.85' });
      const dotB = this._svgEl('circle', { r: '2.2', fill: sp.color, opacity: '0.85' });
      this._svg.append(pathEl, dotA, dotB);

      const item = { ...sp, chipEl: chip, valEl, pathEl, dotA, dotB };
      this._bindChipEvents(item);
      this.items.push(item);
    }

    this.refreshValues();
    this.scheduleLayout();
  }

  _formatItemValue(item) {
    if (typeof item.format === 'function') return String(item.format());
    const v = Number(item.get?.() ?? 0);
    const step = item.step || 0.1;
    const dec = step >= 1 ? 0 : (step >= 0.1 ? 1 : 2);
    return `${v.toFixed(dec)}${item.unit || ''}`;
  }

  _bindChipEvents(item) {
    const chip = item.chipEl;
    chip.addEventListener('pointerenter', () => {
      this._hoveredId = item.controlId;
      this.updateLayout();
    });
    chip.addEventListener('pointerleave', () => {
      if (this._hoveredId === item.controlId) {
        this._hoveredId = null;
        this.updateLayout();
      }
    });

    if (item.kind === 'action') {
      chip.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        item.onClick?.();
        this.pulseControl(item.controlId);
        this.refreshValues();
      });
      return;
    }

    // Compact horizontal micro-drag scrubbing (no slider track needed!)
    chip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.tagName === 'INPUT') return;
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startVal = Number(item.get?.() ?? 0);
      const span = (item.max - item.min) || 1;
      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const scale = ev.shiftKey ? 0.2 : 1.0;
        let next = startVal + (dx / 130) * span * scale;
        next = Math.max(item.min, Math.min(item.max, next));
        if (item.step > 0) next = item.min + Math.round((next - item.min) / item.step) * item.step;
        item.set?.(Number(next.toFixed(4)));
        this.pulseControl(item.controlId);
        this.refreshValues();
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    // Mouse-wheel fine nudge
    chip.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const dir = e.deltaY < 0 ? 1 : -1;
      const cur = Number(item.get?.() ?? 0);
      const step = item.step || ((item.max - item.min) * 0.02);
      const next = Math.max(item.min, Math.min(item.max, cur + dir * step * (e.shiftKey ? 0.25 : 1)));
      item.set?.(Number(next.toFixed(4)));
      this.pulseControl(item.controlId);
      this.refreshValues();
    }, { passive: false });

    // Double-click to type an exact number inline!
    chip.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'mbh-edit';
      inp.value = String(Number(item.get?.() ?? 0));
      item.valEl.style.display = 'none';
      chip.appendChild(inp);
      inp.focus();
      inp.select();
      const done = (commit) => {
        if (commit) {
          const parsed = parseFloat(inp.value);
          if (Number.isFinite(parsed)) {
            item.set?.(Math.max(item.min, Math.min(item.max, parsed)));
          }
        }
        inp.remove();
        item.valEl.style.display = '';
        this.refreshValues();
      };
      inp.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') { ke.preventDefault(); done(true); }
        else if (ke.key === 'Escape') { ke.preventDefault(); done(false); }
      });
      inp.addEventListener('blur', () => done(true));
    });
  }

  pulseControl(controlId) {
    this._activePulseMap.set(controlId, performance.now() + 900);
    this.refreshValues();
    this.scheduleLayout();
    clearTimeout(this._pulseClearTimer);
    this._pulseClearTimer = setTimeout(() => this.updateLayout(), 950);
  }

  refreshValues() {
    for (const item of this.items) {
      if (item.valEl) item.valEl.textContent = this._formatItemValue(item);
    }
  }

  scheduleLayout() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = 0;
      this.updateLayout();
    });
  }

  updateLayout() {
    if (!this._svg || !this._chipLayer || !this.surface?.root) return;
    const isOff = this.mode === 'off';
    this._svg.style.display = isOff ? 'none' : 'block';
    this._chipLayer.style.display = isOff ? 'none' : 'block';
    if (isOff) return;

    const hostRect = this.container.getBoundingClientRect();
    const ctrlRect = this.surface.root.getBoundingClientRect();
    if (hostRect.width <= 0 || hostRect.height <= 0 || ctrlRect.width <= 0) return;

    const W = hostRect.width;
    const H = hostRect.height;
    const cLeft = ctrlRect.left - hostRect.left;
    const cTop = ctrlRect.top - hostRect.top;
    const cRight = cLeft + ctrlRect.width;
    const cBottom = cTop + ctrlRect.height;
    const cCx = (cLeft + cRight) * 0.5;
    const cCy = (cTop + cBottom) * 0.5;

    const now = performance.now();
    const pad = 8;
    const topSafe = 34;
    const botSafe = 44;
    const marginFromCtrl = 14;

    // 1. Measure chips and compute exact knob screen anchor + ideal orbiting spot outside controller
    const nodes = [];
    for (const item of this.items) {
      const svgNode = this.surface._nodes?.get(item.controlId);
      if (!svgNode?.g) {
        item.chipEl.classList.add('is-hidden');
        item.pathEl.setAttribute('opacity', '0');
        item.dotA.setAttribute('opacity', '0');
        item.dotB.setAttribute('opacity', '0');
        continue;
      }

      const gRect = svgNode.g.getBoundingClientRect();
      const kx = (gRect.left + gRect.width * 0.5) - hostRect.left;
      const ky = (gRect.top + gRect.height * 0.5) - hostRect.top;
      const cw = item.chipEl.offsetWidth || 88;
      const ch = item.chipEl.offsetHeight || 20;

      // Project outward from controller center through knob to outside controller box
      let dx = kx - cCx;
      let dy = ky - cCy;
      if (Math.hypot(dx, dy) < 6) { dx = 0; dy = -1; }
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;

      // Ray intersection distance to controller padded bounding box
      const ex = ctrlRect.width * 0.5 + marginFromCtrl + cw * 0.5;
      const ey = ctrlRect.height * 0.5 + marginFromCtrl + ch * 0.5;
      const tx = Math.abs(ux) > 1e-4 ? ex / Math.abs(ux) : 1e6;
      const ty = Math.abs(uy) > 1e-4 ? ey / Math.abs(uy) : 1e6;
      const tHit = Math.min(tx, ty);

      let x = cCx + ux * tHit;
      let y = cCy + uy * tHit;

      // Clamp into viewport (automatically wraps into open sides when controller is dragged into a corner!)
      x = Math.max(pad + cw * 0.5, Math.min(W - pad - cw * 0.5, x));
      y = Math.max(topSafe + ch * 0.5, Math.min(H - botSafe - ch * 0.5, y));

      const isPulsed = (this._activePulseMap.get(item.controlId) || 0) > now;
      const isHovered = this._hoveredId === item.controlId;
      const isVisible = this.mode === 'halo' || isHovered || isPulsed;

      nodes.push({ item, kx, ky, cw, ch, x, y, isHovered, isPulsed, isVisible });
    }

    // 2. Fast Viewport-Aware Repulsion + Controller-Box Exclusion (zero overlap, clean corner clustering!)
    const exLeft = cLeft - 8;
    const exRight = cRight + 8;
    const exTop = cTop - 8;
    const exBottom = cBottom + 8;

    for (let iter = 0; iter < 22; iter++) {
      // Push chips out of the 2D MIDI controller box toward whichever open side has viewport room!
      for (const n of nodes) {
        if (!n.isVisible) continue;
        const hw = n.cw * 0.5, hh = n.ch * 0.5;
        if (n.x + hw > exLeft && n.x - hw < exRight && n.y + hh > exTop && n.y - hh < exBottom) {
          const candSides = [
            { x: exLeft - hw,  y: n.y, ok: (exLeft - hw) >= pad + hw },
            { x: exRight + hw, y: n.y, ok: (exRight + hw) <= W - pad - hw },
            { x: n.x, y: exTop - hh,    ok: (exTop - hh) >= topSafe + hh },
            { x: n.x, y: exBottom + hh, ok: (exBottom + hh) <= H - botSafe - hh }
          ].filter(s => s.ok);
          if (candSides.length > 0) {
            candSides.sort((a, b) => Math.hypot(a.x - n.kx, a.y - n.ky) - Math.hypot(b.x - n.kx, b.y - n.ky));
            n.x = candSides[0].x;
            n.y = candSides[0].y;
          }
        }
      }

      // Pairwise AABB repulsion so clustered corner chips spread cleanly without overlapping!
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        if (!a.isVisible) continue;
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          if (!b.isVisible) continue;
          const ox = (a.cw + b.cw) * 0.5 + 5 - Math.abs(a.x - b.x);
          const oy = (a.ch + b.ch) * 0.5 + 4 - Math.abs(a.y - b.y);
          if (ox > 0 && oy > 0) {
            if (oy <= ox) {
              const s = a.y <= b.y ? -1 : 1;
              a.y += s * oy * 0.52;
              b.y -= s * oy * 0.52;
            } else {
              const s = a.x <= b.x ? -1 : 1;
              a.x += s * ox * 0.52;
              b.x -= s * ox * 0.52;
            }
          }
        }
      }

      // Clamp back inside viewport every pass
      for (const n of nodes) {
        if (!n.isVisible) continue;
        const hw = n.cw * 0.5, hh = n.ch * 0.5;
        n.x = Math.max(pad + hw, Math.min(W - pad - hw, n.x));
        n.y = Math.max(topSafe + hh, Math.min(H - botSafe - hh, n.y));
      }
    }

    // 3. Position chips & draw smooth dashed cubic Bezier connectors from knob -> nearest chip edge!
    const anyHover = Boolean(this._hoveredId);
    for (const n of nodes) {
      const { item, kx, ky, cw, ch, x, y, isHovered, isPulsed, isVisible } = n;
      item.chipEl.classList.toggle('is-hidden', !isVisible);
      item.chipEl.classList.toggle('is-hi', isHovered || isPulsed);
      item.chipEl.classList.toggle('is-dim', anyHover && !isHovered && !isPulsed);

      if (!isVisible) {
        item.pathEl.setAttribute('opacity', '0');
        item.dotA.setAttribute('opacity', '0');
        item.dotB.setAttribute('opacity', '0');
        continue;
      }

      item.chipEl.style.transform = `translate(${(x - cw * 0.5).toFixed(1)}px, ${(y - ch * 0.5).toFixed(1)}px)`;

      // Find crisp anchor on chip border facing the knob
      const dx = kx - x;
      const dy = ky - y;
      const hw = cw * 0.5, hh = ch * 0.5;
      let ax = x, ay = y;
      if (Math.abs(dx) * hh > Math.abs(dy) * hw) {
        ax = x + Math.sign(dx) * hw;
        ay = y + (dy / Math.max(1, Math.abs(dx))) * hw * 0.35;
      } else {
        ay = y + Math.sign(dy) * hh;
        ax = x + (dx / Math.max(1, Math.abs(dy))) * hh * 0.35;
      }

      const dist = Math.hypot(ax - kx, ay - ky);
      const bend = Math.max(14, Math.min(58, dist * 0.42));
      const c1x = kx + ((ax - kx) * 0.25);
      const c1y = ky + Math.sign(ay - ky || -1) * bend * 0.6;
      const c2x = ax + Math.sign(kx - ax || 1) * bend * 0.55;
      const c2y = ay;

      item.pathEl.setAttribute('d', `M ${kx.toFixed(1)} ${ky.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${ax.toFixed(1)} ${ay.toFixed(1)}`);
      item.pathEl.setAttribute('stroke-width', (isHovered || isPulsed) ? '2.2' : '1.3');
      item.pathEl.setAttribute('opacity', (isHovered || isPulsed) ? '0.96' : (anyHover ? '0.18' : '0.58'));
      item.pathEl.classList.toggle('mbh-wire-hi', isHovered || isPulsed);

      item.dotA.setAttribute('cx', kx.toFixed(1));
      item.dotA.setAttribute('cy', ky.toFixed(1));
      item.dotA.setAttribute('opacity', (isHovered || isPulsed) ? '1' : (anyHover ? '0.2' : '0.75'));

      item.dotB.setAttribute('cx', ax.toFixed(1));
      item.dotB.setAttribute('cy', ay.toFixed(1));
      item.dotB.setAttribute('opacity', (isHovered || isPulsed) ? '1' : (anyHover ? '0.2' : '0.75'));
    }
  }

  _clearItems() {
    for (const it of this.items) {
      it.chipEl?.remove();
      it.pathEl?.remove();
      it.dotA?.remove();
      it.dotB?.remove();
    }
    this.items = [];
  }

  destroy() {
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = 0;
    }
    if (this._pulseClearTimer) {
      clearTimeout(this._pulseClearTimer);
      this._pulseClearTimer = null;
    }
    if (this._onWinResize) {
      window.removeEventListener('resize', this._onWinResize);
      this._onWinResize = null;
    }
    if (this.surface) {
      this.surface.onLayoutChange = null;
      this.surface.onControlHover = null;
    }
    this._clearItems();
    this._svg?.remove();
    this._chipLayer?.remove();
    this._toggleBtn?.remove();
    this._svg = null;
    this._chipLayer = null;
    this._toggleBtn = null;
  }
}

globalThis.MidiBezierHalo = MidiBezierHalo;
if (typeof window !== 'undefined') window.MidiBezierHalo = MidiBezierHalo;
if (typeof module !== 'undefined' && module.exports) module.exports = MidiBezierHalo;