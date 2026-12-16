/**
 * SvgParamSlider & LiveParamRack — Unified Latched DJ Controller + Live 3D Parameter Console
 * --------------------------------------------------------------------------------------------
 * Latches the DJ-Tech MIX-101 (2D SVG or 3D Hardware View) directly above the color-coded
 * SVG parameter sliders & AccuDraw toggle strip inside one cohesive console window:
 *   • Bidirectional visual highlight & activity pulse: moving MIDI / DJ controls highlights
 *     the paired slider; dragging any slider animates & pulses the paired MIX-101 control!
 *   • Relative micro-drag anywhere on SVG tracks (never jumps on click!)
 *   • Vertical drag or Shift = 5x fine precision; double-click track = smooth glide
 *   • Double-click numeric badge = inline typing; Mouse-wheel fine nudge
 *   • Hold "+ MIDI" pill & twist ANY physical MIX-101 knob/fader/jog to bind + auto-color-sync
 *   • Wires all AccuDraw & SoftLine3D settings (through-surfaces depthTest, color, opacity,
 *     size, indexing, offset box/HUD opacity, Z-plane, capsule radius, wobble, drag & origin defaults)
 */
class SvgParamSlider {
  constructor(options = {}) {
    this.id = options.id || ('param_' + Math.random().toString(36).slice(2, 7));
    this.label = options.label || this.id;
    this.min = Number.isFinite(Number(options.min)) ? Number(options.min) : 0;
    this.max = Number.isFinite(Number(options.max)) ? Number(options.max) : 1;
    if (this.max === this.min) this.max = this.min + 1;
    this.step = Number.isFinite(Number(options.step)) ? Number(options.step) : 0.01;
    this.unit = options.unit || '';
    this.color = options.color || '#00f2fe';
    this.midiControl = options.midi || null;
    this.value = this._clamp(options.value !== undefined ? Number(options.value) : (this.min + this.max) * 0.5);
    this.hwGhostNorm = null;
    this.onChange = typeof options.onChange === 'function' ? options.onChange : null;
    this.onUserChange = typeof options.onUserChange === 'function' ? options.onUserChange : null;
    this.onAssignHold = typeof options.onAssignHold === 'function' ? options.onAssignHold : null;

    this.root = null;
    this._svg = null;
    this._fillRect = null;
    this._thumbGroup = null;
    this._ghostLine = null;
    this._valEl = null;
    this._midiBtn = null;
    this._learning = false;
    this._glideRaf = 0;
    this._flashTimer = 0;

    this._build();
  }

  _clamp(v) {
    const n = Number.isFinite(v) ? v : this.min;
    const clamped = Math.max(this.min, Math.min(this.max, n));
    if (this.step > 0) {
      const snapped = this.min + Math.round((clamped - this.min) / this.step) * this.step;
      return Math.max(this.min, Math.min(this.max, Number(snapped.toFixed(6))));
    }
    return clamped;
  }

  getNorm() {
    return Math.max(0, Math.min(1, (this.value - this.min) / (this.max - this.min)));
  }

  setNorm(t, fire = true, fromUser = false) {
    const clampedT = Math.max(0, Math.min(1, Number(t) || 0));
    const raw = this.min + clampedT * (this.max - this.min);
    this.setValue(raw, fire, fromUser);
  }

  setValue(val, fire = true, fromUser = false) {
    const next = this._clamp(Number(val));
    const changed = Math.abs(next - this.value) > 1e-7;
    this.value = next;
    this._renderVisual();
    if (fire && changed) {
      this.onChange?.(this.value, this);
      if (fromUser) {
        this.flashActive();
        this.onUserChange?.(this);
      }
    }
  }

  flashActive(scroll = false) {
    if (!this.root) return;
    this.root.classList.add('active');
    this.root.style.borderColor = this.color;
    this.root.style.boxShadow = `0 0 12px ${this.color}55`;
    if (scroll && typeof this.root.scrollIntoView === 'function') {
      try { this.root.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
    }
    clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => {
      if (!this.root) return;
      this.root.classList.remove('active');
      this.root.style.borderColor = '';
      this.root.style.boxShadow = '';
    }, 420);
  }

  setColor(hex) {
    this.color = hex || '#00f2fe';
    if (this._accentBar) this._accentBar.style.background = this.color;
    if (this._fillRect) this._fillRect.setAttribute('fill', this.color);
    if (this._glowBar) this._glowBar.setAttribute('fill', this.color);
    if (this._thumbRing) this._thumbRing.setAttribute('stroke', this.color);
    if (this._valEl) this._valEl.style.color = this.color;
    this._renderMidiBadge();
  }

  setMidiBinding(ctrlId, ghostNorm = null) {
    this.midiControl = ctrlId || null;
    this.hwGhostNorm = ghostNorm;
    this._renderMidiBadge();
    this._renderVisual();
  }

  setHardwareGhost(ghostNorm) {
    this.hwGhostNorm = ghostNorm;
    this._renderVisual();
  }

  setLearning(isLearning) {
    this._learning = Boolean(isLearning);
    if (this.root) this.root.classList.toggle('learning', this._learning);
    this._renderMidiBadge();
  }

  _formatVal(v = this.value) {
    const dec = this.step >= 1 ? 0 : (this.step >= 0.1 ? 1 : (this.step >= 0.01 ? 2 : 3));
    return `${Number(v).toFixed(dec)}${this.unit}`;
  }

  _svgEl(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) el.setAttribute(k, String(v));
    }
    return el;
  }

  _build() {
    const row = document.createElement('div');
    row.className = 'lpr-row';

    const accentBar = document.createElement('div');
    accentBar.className = 'lpr-accent';
    accentBar.style.background = this.color;
    this._accentBar = accentBar;

    const topLine = document.createElement('div');
    topLine.className = 'lpr-top';

    const lbl = document.createElement('span');
    lbl.className = 'lpr-lbl';
    lbl.textContent = this.label;

    const rightMeta = document.createElement('div');
    rightMeta.className = 'lpr-meta';

    const valEl = document.createElement('span');
    valEl.className = 'lpr-val';
    valEl.style.color = this.color;
    valEl.title = 'Double-click to type an exact value';
    valEl.textContent = this._formatVal();
    this._valEl = valEl;

    const midiBtn = document.createElement('button');
    midiBtn.type = 'button';
    midiBtn.className = 'lpr-midi-pill';
    midiBtn.title = 'Hold (or click) & twist any physical MIX-101 knob/fader/jog to bind!';
    this._midiBtn = midiBtn;

    rightMeta.append(valEl, midiBtn);
    topLine.append(lbl, rightMeta);

    const svg = this._svgEl('svg', {
      viewBox: '0 0 240 24',
      preserveAspectRatio: 'none',
      class: 'lpr-svg'
    });
    this._svg = svg;

    svg.appendChild(this._svgEl('rect', {
      x: 8, y: 9, width: 224, height: 6, rx: 3,
      fill: '#080c14',
      stroke: 'rgba(148, 163, 184, 0.22)',
      'stroke-width': '1'
    }));

    for (let i = 0; i <= 10; i++) {
      const tx = 8 + (i / 10) * 224;
      const major = i === 0 || i === 5 || i === 10;
      svg.appendChild(this._svgEl('line', {
        x1: tx, y1: major ? 17 : 18,
        x2: tx, y2: 21,
        stroke: major ? 'rgba(148,163,184,0.45)' : 'rgba(148,163,184,0.2)',
        'stroke-width': major ? '1.2' : '0.8'
      }));
    }

    if (this.min < 0 && this.max > 0) {
      const zeroT = (0 - this.min) / (this.max - this.min);
      const zx = 8 + zeroT * 224;
      svg.appendChild(this._svgEl('line', {
        x1: zx, y1: 4, x2: zx, y2: 20,
        stroke: 'rgba(255, 255, 255, 0.35)',
        'stroke-width': '1.2',
        'stroke-dasharray': '2 2'
      }));
    }

    const glowBar = this._svgEl('rect', {
      x: 8, y: 8, width: 0, height: 8, rx: 4,
      fill: this.color, opacity: '0.24'
    });
    const fillRect = this._svgEl('rect', {
      x: 8, y: 9.5, width: 0, height: 5, rx: 2.5,
      fill: this.color, opacity: '0.92'
    });
    this._glowBar = glowBar;
    this._fillRect = fillRect;

    const ghostLine = this._svgEl('line', {
      x1: 8, y1: 4, x2: 8, y2: 20,
      stroke: '#ffffff',
      'stroke-width': '1.8',
      'stroke-dasharray': '2 2',
      opacity: '0'
    });
    this._ghostLine = ghostLine;

    const thumbG = this._svgEl('g', { transform: 'translate(8, 12)' });
    const thumbRing = this._svgEl('circle', {
      cx: 0, cy: 0, r: 6.5,
      fill: '#0f172a',
      stroke: this.color,
      'stroke-width': '2.2'
    });
    const thumbDot = this._svgEl('circle', {
      cx: 0, cy: 0, r: 2.2,
      fill: '#ffffff'
    });
    thumbG.append(thumbRing, thumbDot);
    this._thumbGroup = thumbG;
    this._thumbRing = thumbRing;

    svg.append(glowBar, fillRect, ghostLine, thumbG);

    const body = document.createElement('div');
    body.className = 'lpr-body';
    body.append(topLine, svg);

    row.append(accentBar, body);
    this.root = row;

    this._bindInteractions();
    this._renderMidiBadge();
    this._renderVisual();
  }

  _renderMidiBadge() {
    if (!this._midiBtn) return;
    if (this._learning) {
      this._midiBtn.textContent = 'Twist!';
      this._midiBtn.style.borderColor = '#facc15';
      this._midiBtn.style.color = '#fde047';
      this._midiBtn.style.background = 'rgba(250, 204, 21, 0.22)';
      return;
    }
    if (this.midiControl) {
      this._midiBtn.textContent = `● ${this.midiControl}`;
      this._midiBtn.style.borderColor = this.color;
      this._midiBtn.style.color = this.color;
      this._midiBtn.style.background = 'rgba(15, 23, 42, 0.9)';
    } else {
      this._midiBtn.textContent = '+ MIDI';
      this._midiBtn.style.borderColor = 'rgba(148, 163, 184, 0.28)';
      this._midiBtn.style.color = '#94a3b8';
      this._midiBtn.style.background = 'rgba(15, 23, 42, 0.6)';
    }
  }

  _renderVisual() {
    const t = this.getNorm();
    const x = 8 + t * 224;

    if (this.min < 0 && this.max > 0) {
      const zt = (0 - this.min) / (this.max - this.min);
      const zx = 8 + zt * 224;
      const left = Math.min(zx, x);
      const w = Math.abs(x - zx);
      this._fillRect.setAttribute('x', left.toFixed(2));
      this._fillRect.setAttribute('width', w.toFixed(2));
      this._glowBar.setAttribute('x', left.toFixed(2));
      this._glowBar.setAttribute('width', w.toFixed(2));
    } else {
      const w = Math.max(0, x - 8);
      this._fillRect.setAttribute('x', '8');
      this._fillRect.setAttribute('width', w.toFixed(2));
      this._glowBar.setAttribute('x', '8');
      this._glowBar.setAttribute('width', w.toFixed(2));
    }

    this._thumbGroup.setAttribute('transform', `translate(${x.toFixed(2)}, 12)`);

    if (this.hwGhostNorm !== null && this.hwGhostNorm !== undefined) {
      const gx = 8 + Math.max(0, Math.min(1, this.hwGhostNorm)) * 224;
      this._ghostLine.setAttribute('x1', gx.toFixed(2));
      this._ghostLine.setAttribute('x2', gx.toFixed(2));
      this._ghostLine.setAttribute('opacity', Math.abs(this.hwGhostNorm - t) > 0.03 ? '0.85' : '0');
    } else {
      this._ghostLine.setAttribute('opacity', '0');
    }

    if (this._valEl) {
      this._valEl.textContent = this._formatVal();
    }
  }

  _glideToNorm(targetNorm) {
    if (this._glideRaf) cancelAnimationFrame(this._glideRaf);
    const startNorm = this.getNorm();
    const startTs = performance.now();
    const dur = 160;
    const step = (now) => {
      const u = Math.min(1, (now - startTs) / dur);
      const ease = 1 - Math.pow(1 - u, 3);
      this.setNorm(startNorm + (targetNorm - startNorm) * ease, true, true);
      if (u < 1) {
        this._glideRaf = requestAnimationFrame(step);
      } else {
        this._glideRaf = 0;
      }
    };
    this._glideRaf = requestAnimationFrame(step);
  }

  _bindInteractions() {
    const svg = this._svg;

    svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      if (this._glideRaf) {
        cancelAnimationFrame(this._glideRaf);
        this._glideRaf = 0;
      }

      const rect = svg.getBoundingClientRect();
      const widthPx = Math.max(80, rect.width);
      const startX = e.clientX;
      const startY = e.clientY;
      const startNorm = this.getNorm();

      this._thumbRing.setAttribute('r', '7.6');

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = Math.abs(ev.clientY - startY);
        const fineScale = ev.shiftKey ? 0.18 : (dy > 18 ? Math.max(0.16, 1 - (dy - 18) / 90) : 1.0);
        const deltaNorm = (dx / widthPx) * fineScale;
        this.setNorm(startNorm + deltaNorm, true, true);
      };

      const onUp = () => {
        this._thumbRing.setAttribute('r', '6.5');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    svg.addEventListener('dblclick', (e) => {
      const rect = svg.getBoundingClientRect();
      const padFrac = 8 / 240;
      const leftPx = rect.left + rect.width * padFrac;
      const spanPx = rect.width * (224 / 240);
      const targetNorm = Math.max(0, Math.min(1, (e.clientX - leftPx) / Math.max(1, spanPx)));
      this._glideToNorm(targetNorm);
    });

    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const dir = e.deltaY < 0 ? 1 : -1;
      const mult = e.shiftKey ? 0.25 : 1.0;
      const delta = this.step > 0 ? this.step * mult * dir : (this.max - this.min) * 0.015 * mult * dir;
      this.setValue(this.value + delta, true, true);
    }, { passive: false });

    this._valEl.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.value = String(this.value);
      inp.className = 'lpr-inline-edit';
      this._valEl.style.display = 'none';
      this._valEl.parentElement.insertBefore(inp, this._valEl);
      inp.focus();
      inp.select();

      const finish = (commit) => {
        if (commit) {
          const parsed = parseFloat(inp.value);
          if (Number.isFinite(parsed)) this.setValue(parsed, true, true);
        }
        inp.remove();
        this._valEl.style.display = '';
      };
      inp.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') { ke.preventDefault(); finish(true); }
        else if (ke.key === 'Escape') { ke.preventDefault(); finish(false); }
      });
      inp.addEventListener('blur', () => finish(true));
    });

    this._midiBtn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      this.onAssignHold?.(this, true, e);

      const onUp = () => {
        window.removeEventListener('pointerup', onUp);
        this.onAssignHold?.(this, false, e);
      };
      window.addEventListener('pointerup', onUp);
    });
  }
}

class LiveParamRack {
  static PALETTE = [
    '#00f2fe', '#38bdf8', '#c084fc', '#f472b6', '#2dd4bf',
    '#a3e635', '#facc15', '#fb923c', '#34d399', '#f43f5e',
    '#a78bfa', '#60a5fa'
  ];

  static DEFAULT_SLOTS = [
    'jog', 'faderA', 'faderB', 'crossfader', 'gainA',
    'hiA', 'midA', 'lowA', 'gainB', 'hiB', 'midB', 'lowB'
  ];

  constructor(skateboardApp, options = {}) {
    this.sk = skateboardApp;
    this.options = options;
    this.dialog = null;
    this.sliders = [];
    this.midiToSlider = new Map();
    this.smartAnchors = new Map();
    this.learnSlider = null;
    this._learnTimer = null;
    this._preset = 'softline';
    this._djMode = '2d'; // '2d' | '3d' | 'none'
    this._djExpanded = true;
    this._djHostEl = null;
    this._togglesEl = null;
    this._listEl = null;
    this._statusEl = null;
    this._title = options.title || '🎛️ MIX-101 + Live 3D Console';
  }

  _getSoftCmd() {
    const c = this.sk._accuDrawSlice?.adapter?.activeCommand;
    if (c && c.constructor?.name === 'SoftLine3DCommand') return c;
    return this.sk._accuDrawSlice?.adapter?.commands?.softline || null;
  }

  resolveParamSpec(raw, idx = 0) {
      const sk = this.sk;
      const color = raw.color || LiveParamRack.PALETTE[idx % LiveParamRack.PALETTE.length];
      const midi = raw.midi !== undefined ? raw.midi : (LiveParamRack.DEFAULT_SLOTS[idx] || null);

      if (typeof raw.get === 'function' && typeof raw.set === 'function') {
        return {
          ...raw,
          color,
          midi,
          value: raw.value !== undefined ? raw.value : raw.get(sk),
          onChange: (v) => raw.set(v, sk)
        };
      }

      const path = String(raw.target || raw.id || '');
      const parts = path.split(':');

      if (parts[0] === 'softline' && parts[1]) {
        const key = parts[1];
        const getCmd = () => this._getSoftCmd();
        const presets = {
          zOffsetMM: {
            label: 'Z-Plane Elevation', min: -45, max: 45, step: 0.25, unit: 'mm',
            get: () => getCmd()?.zOffsetMM ?? 0,
            set: (v) => {
              const cmd = getCmd();
              if (!cmd) return;
              cmd.zOffsetMM = v;
              if (cmd._lastHoverWorld) cmd._renderOffsetBoxAndProtractor(cmd._lastHoverWorld);
              sk._accuDrawSlice?.adapter?.refreshMousePosition?.();
            }
          },
          capsuleRadiusMM: {
            label: '3D Capsule Radius', min: 0, max: 6.0, step: 0.1, unit: 'mm',
            get: () => {
              const cmd = getCmd();
              return cmd ? (cmd.capsuleEnabled ? cmd.capsuleRadiusMM : 0) : 0;
            },
            set: (v) => {
              const cmd = getCmd();
              if (!cmd) return;
              cmd.capsuleEnabled = v > 0.08;
              if (v > 0.08) cmd.capsuleRadiusMM = v;
              cmd.refreshAllSoftLines();
              this._renderToggles();
            }
          },
          boxOpacity: {
            label: '3D Offset Box Alpha', min: 0, max: 0.6, step: 0.02, unit: '',
            get: () => getCmd()?.boxOpacity ?? 0.22,
            set: (v) => {
              const cmd = getCmd();
              if (!cmd) return;
              cmd.boxOpacity = v;
              if (cmd._lastHoverWorld) cmd._renderOffsetBoxAndProtractor(cmd._lastHoverWorld);
            }
          },
          dimOpacity: {
            label: 'HUD & Protractor Alpha', min: 0, max: 1.0, step: 0.05, unit: '',
            get: () => getCmd()?.dimOpacity ?? 0.85,
            set: (v) => {
              const cmd = getCmd();
              if (!cmd) return;
              cmd.dimOpacity = v;
              if (cmd._lastHoverWorld) cmd._renderOffsetBoxAndProtractor(cmd._lastHoverWorld);
            }
          }
        }[key];
        if (presets) {
          return {
            ...presets,
            ...raw,
            color,
            midi,
            value: presets.get(),
            onChange: (v) => presets.set(v)
          };
        }
      }

      if (parts[0] === 'accudraw' && parts[1]) {
        const key = parts[1];
        const getAD = () => sk._accuDrawSlice?.accuDraw;
        const presets = {
          sizeMult: {
            label: 'AccuDraw Size', min: 0.3, max: 2.5, step: 0.05, unit: 'x',
            get: () => getAD()?.options?.userScaleMultiplier ?? 1.0,
            set: (v) => {
              const ad = getAD();
              if (!ad) return;
              ad.options.userScaleMultiplier = v;
              ad.syncScaleToView?.(sk.app?.camera, true);
            }
          },
          opacity: {
            label: 'AccuDraw Fill Alpha', min: 0.05, max: 0.95, step: 0.03, unit: '',
            get: () => getAD()?.options?.opacity ?? 0.35,
            set: (v) => {
              getAD()?.update?.({ opacity: v });
            }
          },
          hue: {
            label: 'AccuDraw Color Hue', min: 0, max: 360, step: 3, unit: '°',
            get: () => sk._accuDrawHue ?? 186,
            set: (v) => {
              sk._accuDrawHue = v;
              const hexStr = sk.midiSculpt?._hslToHex?.(v) || '#00f2fe';
              const hexInt = parseInt(hexStr.replace('#', ''), 16);
              getAD()?.update?.({ color: hexInt, outlineColor: hexInt });
            }
          }
        }[key];
        if (presets) {
          return {
            ...presets,
            ...raw,
            color,
            midi,
            value: presets.get(),
            onChange: (v) => presets.set(v)
          };
        }
      }

      if (parts[0] === 'truck' && parts[1] && sk.truckBuilder) {
        const key = parts[1];
        const presets = {
          steerAngleDeg:   { label: 'Truck Steer / Carve', min: -20, max: 20, step: 0.2, unit: '°' },
          kingpinAngleDeg: { label: 'Kingpin Angle', min: 10, max: 26, step: 0.2, unit: '°' },
          kingpinSeatH:    { label: 'Kingpin Pedestal H', min: 10, max: 24, step: 0.2, unit: 'mm' },
          kingpinBaseZ:    { label: 'Kingpin Base Z', min: -28, max: -12, step: 0.2, unit: 'mm' },
          axleHeight:      { label: 'Axle Height', min: 40, max: 56, step: 0.2, unit: 'mm' },
          axleOffsetZ:     { label: 'Axle Offset Z', min: 4, max: 20, step: 0.2, unit: 'mm' },
          hangerWidth:     { label: 'Hanger Width', min: 125, max: 160, step: 0.5, unit: 'mm' },
          baseWidth:       { label: 'Baseplate Width', min: 48, max: 64, step: 0.2, unit: 'mm' },
          baseLength:      { label: 'Baseplate Length', min: 66, max: 82, step: 0.2, unit: 'mm' },
          baseThick:       { label: 'Base Flange Thick', min: 4, max: 9, step: 0.1, unit: 'mm' },
          baseTopFilletR:  { label: 'Base Top Radius', min: 0.4, max: 3.5, step: 0.1, unit: 'mm' },
          towerBaseWidth:  { label: 'Spine Base Width', min: 18, max: 32, step: 0.5, unit: 'mm' },
          towerTopWidth:   { label: 'Spine Top Width', min: 14, max: 24, step: 0.5, unit: 'mm' },
          pivotCupZ:       { label: 'Pivot Cup Z', min: 16, max: 30, step: 0.2, unit: 'mm' },
          pivotCupY:       { label: 'Pivot Cup Y', min: 12, max: 26, step: 0.2, unit: 'mm' }
        }[key] || { label: key, min: 0, max: 100, step: 0.5, unit: '' };

        const merged = { ...presets, ...raw, color, midi };
        const isSteer = key === 'steerAngleDeg';
        return {
          ...merged,
          value: isSteer ? (sk.truckBuilder.steerAngleDeg || 0) : (sk.truckBuilder.params[key] ?? merged.min),
          onChange: (v) => {
            if (isSteer) {
              sk.truckBuilder.setSteerAngle(v);
            } else {
              sk.truckBuilder.updateParams({ [key]: v });
              if (sk._sliderBindings?.[key]) sk._sliderBindings[key].setValue(v);
              sk._rebuildTruck();
            }
          }
        };
      }

      if (parts[0] === 'sculpt' && parts[1]) {
        const key = parts[1];
        const ms = sk.midiSculpt;
        const presets = {
          depthOffsetMM: { label: '3D Depth Offset', min: -45, max: 45, step: 0.2, unit: 'mm', get: () => ms?.depthOffsetMM || 0, set: (v) => ms?.setDepthAbsoluteMM(v) },
          wobbleAmpDeg:  { label: 'Wobble Parallax', min: 0, max: 12, step: 0.2, unit: '°', get: () => ms?.isWobbleEnabled() ? ((ms.wobbleAmp * 180) / Math.PI) : 0, set: (v) => ms?.setWobble(v > 0.15, (v * Math.PI) / 180, ms.wobbleSpeed) },
          wobbleSpeed:   { label: 'Wobble Speed', min: 0.1, max: 1.4, step: 0.05, unit: 'Hz', get: () => ms?.wobbleSpeed || 0.42, set: (v) => ms?.setWobble(ms.isWobbleEnabled(), ms.wobbleAmp, v) },
          wobblePhaseDeg:{ label: 'Wobble Phase Scratch', min: -120, max: 120, step: 2, unit: '°', get: () => ((ms?.manualPhaseRad || 0) * 180) / Math.PI, set: (v) => { if (ms) { ms.manualPhaseMode = Math.abs(v) > 3; ms.manualPhaseRad = (v * Math.PI) / 180; sk.app?.controls?.update?.(); sk._accuDrawSlice?.adapter?.refreshMousePosition?.(); } } },
          curvature:     { label: 'Curve Fullness', min: 0.1, max: 2.5, step: 0.05, unit: '', get: () => ms?.curvature || 1.0, set: (v) => { if (ms) ms._handleDjControlEvent({ controlId: 'hiA', value: (v - 0.1) / 2.4 }); } },
          balance:       { label: 'Curve Balance', min: 0.1, max: 1.9, step: 0.05, unit: '', get: () => ms?.balance || 1.0, set: (v) => { if (ms) ms._handleDjControlEvent({ controlId: 'midA', value: (v - 0.1) / 1.8 }); } }
        }[key];
        if (presets) {
          return {
            ...presets,
            ...raw,
            color,
            midi,
            value: presets.get(),
            onChange: (v) => presets.set(v)
          };
        }
      }

      if (parts[0] === 'layer' && parts[1]) {
        const layerId = parts[1];
        const lyr = sk.layerManager?.getLayer?.(layerId);
        return {
          label: raw.label || `${layerId} Opacity`,
          min: 0, max: 100, step: 2, unit: '%',
          ...raw,
          color,
          midi,
          value: lyr ? Math.round(lyr.opacity * 100) : 100,
          onChange: (v) => {
            sk._syncLayerManager?.();
            if (sk.layerManager?.getLayer(layerId)) {
              sk.layerManager.setLayerState(layerId, { visible: v > 2, opacity: v / 100 });
            }
          }
        };
      }

      if (path === 'cam:fov') {
        return {
          label: raw.label || 'Camera FOV',
          min: 18, max: 70, step: 0.5, unit: '°',
          ...raw,
          color,
          midi,
          value: sk.app?.camera?.fov || 48,
          onChange: (v) => {
            sk.photoState.fov = v;
            if (sk._perspCamera) {
              sk._perspCamera.fov = v;
              sk._perspCamera.updateProjectionMatrix();
            }
          }
        };
      }

      if (path === 'blueprint:spread') {
        return {
          label: raw.label || '4-View Spread',
          min: 0, max: 180, step: 2, unit: 'mm',
          ...raw,
          color,
          midi,
          value: sk.blueprintSpreadMM || 85,
          onChange: (v) => {
            sk.blueprintSpreadMM = v;
            sk.blueprintMode = v < 1 ? 'slice' : 'cage';
            if (sk._blueprintParsed && sk.blueprintEnabled) {
              sk._rebuildBlueprintGroup?.();
              sk._syncLayerManager?.();
            }
          }
        };
      }

      return { ...raw, color, midi };
    }

  static getDefaultTruckRackParams() {
    return [
      { target: 'truck:steerAngleDeg',         midi: 'jog',        color: '#00f2fe' },
      { target: 'sculpt:depthOffsetMM',        midi: 'faderA',     color: '#38bdf8' },
      { target: 'sculpt:wobbleAmpDeg',         midi: 'faderB',     color: '#c084fc' },
      { target: 'sculpt:wobblePhaseDeg',       midi: 'crossfader', color: '#f472b6' },
      { target: 'sculpt:curvature',            midi: 'hiA',        color: '#a3e635' },
      { target: 'sculpt:balance',              midi: 'midA',       color: '#fb923c' },
      { target: 'truck:kingpinAngleDeg',       midi: 'gainA',      color: '#facc15' },
      { target: 'truck:axleHeight',            midi: 'lowA',       color: '#34d399' },
      { target: 'layer:surfaces:opacity',       label: 'Baseplate Opacity', midi: 'gainB', color: '#38bdf8' },
      { target: 'layer:hanger_surface:opacity', label: 'Hanger Opacity',    midi: 'hiB',   color: '#f472b6' },
      { target: 'blueprint:spread',            midi: 'midB',       color: '#a78bfa' },
      { target: 'cam:fov',                     midi: 'lowB',       color: '#60a5fa' }
    ];
  }

  static getSoftLineRackParams() {
    return [
      { target: 'softline:zOffsetMM',       midi: 'jog',        color: '#00f2fe' },
      { target: 'softline:capsuleRadiusMM', midi: 'faderA',     color: '#38bdf8' },
      { target: 'sculpt:wobbleAmpDeg',      midi: 'faderB',     color: '#c084fc' },
      { target: 'sculpt:wobblePhaseDeg',    midi: 'crossfader', color: '#f472b6' },
      { target: 'sculpt:wobbleSpeed',       midi: 'gainA',      color: '#2dd4bf' },
      { target: 'softline:boxOpacity',      midi: 'hiA',        color: '#a3e635' },
      { target: 'softline:dimOpacity',      midi: 'midA',       color: '#facc15' },
      { target: 'accudraw:sizeMult',        midi: 'lowA',       color: '#fb923c' },
      { target: 'accudraw:opacity',         midi: 'gainB',      color: '#34d399' },
      { target: 'accudraw:hue',             midi: 'hiB',        color: '#a78bfa' },
      { target: 'truck:steerAngleDeg',      midi: 'midB',       color: '#60a5fa' },
      { target: 'layer:surfaces:opacity',   label: 'Baseplate Opacity', midi: 'lowB', color: '#f43f5e' }
    ];
  }

  async open(spec = {}) {
      if (spec.preset === 'truck' || spec.preset === 'softline') {
        this._preset = spec.preset;
      } else if (!spec.params) {
        this._preset = 'softline';
      }
      if (spec.openDj === '3d' || spec.openDj === '2d' || spec.openDj === 'none') {
        this._djMode = spec.openDj;
      } else if (!this._djMode) {
        this._djMode = '2d';
      }

      this._title = spec.title || '🎛️ MIX-101 + Live 3D Console';
      const rawParams = Array.isArray(spec.params) && spec.params.length > 0
        ? spec.params
        : (this._preset === 'truck' ? LiveParamRack.getDefaultTruckRackParams() : LiveParamRack.getSoftLineRackParams());

      if (this.sk._ensureMidiSculptReady) {
        await this.sk._ensureMidiSculptReady();
      }

      this._ensureStyles();
      this._clearSliders();

      rawParams.forEach((p, idx) => {
        const resolved = this.resolveParamSpec(p, idx);
        const slider = new SvgParamSlider({
          ...resolved,
          onUserChange: (sl) => this._pushSliderToDj(sl),
          onAssignHold: (sl, holding) => this._handleAssignHold(sl, holding)
        });
        this.sliders.push(slider);
        if (slider.midiControl) {
          this.midiToSlider.set(slider.midiControl, slider);
        }
      });

      if (this.dialog?.element && this.dialog.element.isConnected) {
        this.dialog.setTitle?.(this._title);
        this._renderDialogBody();
        this.dialog.element.style.display = 'flex';
        this.dialog.bringToFront?.();
      } else {
        this._createDialog();
      }

      await this._mountLatchedDj(this._djMode);
      this.syncToDjController();
      return this;
    }

  _pushSliderToDj(slider) {
    const ms = this.sk.midiSculpt;
    const hwId = slider?.midiControl;
    if (!ms || !hwId) return;
    const norm = slider.getNorm();
    [ms.djCtrl2D, ms.djCtrl3D].forEach((ctrl) => {
      if (!ctrl) return;
      ctrl.setControlValue?.(hwId, norm, hwId === 'jog' ? (norm - 0.5) * 0.25 : 0);
      ctrl._surface2D?.pulseControl?.(hwId, 0.2);
      if (ctrl.viewMode === '3d') {
        ctrl._pulseControlActivity?.(hwId, 0.25, false);
      }
    });
  }

  _clearSliders() {
    this.sliders = [];
    this.midiToSlider.clear();
    this.smartAnchors.clear();
    this.learnSlider = null;
    if (this._learnTimer) {
      clearTimeout(this._learnTimer);
      this._learnTimer = null;
    }
  }

  _ensureStyles() {
    applyCss(`
      .lpr-wrap { display:flex; flex-direction:column; gap:6px; font-family:system-ui,-apple-system,sans-serif; color:#e2e8f0; }
      .lpr-toolbar { display:flex; gap:4px; align-items:center; justify-content:space-between; flex-wrap:wrap; padding-bottom:4px; border-bottom:1px solid rgba(255,255,255,0.08); }
      .lpr-dj-host { width:100%; border-radius:8px; overflow:hidden; transition:all 0.16s ease; }
      .lpr-toggles { display:flex; flex-wrap:wrap; gap:4px; padding:4px; border-radius:7px; background:rgba(13, 17, 23, 0.72); border:1px solid rgba(48, 54, 61, 0.85); }
      .lpr-tog {
        padding:3px 6px; border-radius:5px; border:1px solid #30363d; background:#161b22; color:#94a3b8;
        font-size:10px; font-weight:700; cursor:pointer; white-space:nowrap; transition:all 0.12s ease;
      }
      .lpr-tog:hover { border-color:#00f2fe; color:#e2e8f0; }
      .lpr-tog.on { background:#0c2238; border-color:#00f2fe; color:#00f2fe; box-shadow:0 0 8px rgba(0,242,254,0.22); }
      .lpr-list { display:flex; flex-direction:column; gap:4px; max-height:360px; overflow-y:auto; padding-right:2px; }
      .lpr-row {
        display:flex; align-items:stretch; border-radius:7px;
        background:rgba(13, 17, 23, 0.82); border:1px solid rgba(48, 54, 61, 0.9);
        overflow:hidden; transition:border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
      }
      .lpr-row.active { background:rgba(18, 28, 44, 0.95); }
      .lpr-row.learning { border-color:#facc15; box-shadow:0 0 12px rgba(250, 204, 21, 0.35); }
      .lpr-accent { width:4px; flex-shrink:0; }
      .lpr-body { flex:1; min-width:0; padding:4px 8px 3px 8px; display:flex; flex-direction:column; gap:1px; }
      .lpr-top { display:flex; align-items:center; justify-content:space-between; gap:6px; }
      .lpr-lbl { font-size:10.5px; font-weight:700; color:#f1f5f9; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .lpr-meta { display:flex; align-items:center; gap:5px; flex-shrink:0; }
      .lpr-val { font-family:ui-monospace,monospace; font-size:10.5px; font-weight:700; cursor:text; padding:1px 4px; border-radius:4px; background:rgba(0,0,0,0.35); }
      .lpr-inline-edit { width:56px; font-family:ui-monospace,monospace; font-size:10.5px; background:#090d16; color:#fff; border:1px solid #00f2fe; border-radius:4px; padding:1px 4px; text-align:right; outline:none; }
      .lpr-midi-pill {
        font-family:ui-monospace,monospace; font-size:9px; font-weight:700;
        padding:1px 5px; border-radius:999px; border:1px solid rgba(148,163,184,0.28);
        cursor:pointer; white-space:nowrap; transition:all 0.12s ease;
      }
      .lpr-midi-pill:hover { transform:scale(1.06); }
      .lpr-svg { width:100%; height:22px; display:block; cursor:ew-resize; user-select:none; touch-action:none; }
      .lpr-status { font-family:ui-monospace,monospace; font-size:9.5px; color:#94a3b8; padding-top:2px; }
      .lpr-btn { padding:4px 7px; border-radius:5px; border:1px solid #30363d; background:#161b22; color:#e6edf3; font-size:10px; font-weight:700; cursor:pointer; }
      .lpr-btn:hover { border-color:#00f2fe; color:#00f2fe; }
      .lpr-btn.primary { background:#0c2238; border-color:#00f2fe88; color:#00f2fe; }
    `, 'live-param-rack-styles');
  }

  async _mountLatchedDj(mode) {
    const ms = this.sk.midiSculpt;
    if (!ms || !this._djHostEl) return;
    this._djMode = mode || '2d';

    if (!this._djExpanded || this._djMode === 'none') {
      this._djHostEl.style.display = 'none';
      this._djHostEl.innerHTML = '';
      ms.closeDjSurface?.();
      this._renderToolbarState();
      return;
    }

    this._djHostEl.style.display = 'block';
    this._djHostEl.innerHTML = '';

    await ms.ensureDjScriptsLoaded();
    await ms.attachToAccuDraw();

    if (this._djMode === '3d') {
      ms._close2DOverlay?.();
      if (ms.djDialog3D) {
        try { ms.djDialog3D.close(); } catch (e) {}
        ms.djDialog3D = null;
      }
      if (ms.djCtrl3D) {
        try { ms.djCtrl3D.destroy(); } catch (e) {}
        ms.djCtrl3D = null;
      }
      this._djHostEl.style.height = '195px';
      const dj3d = new globalThis.DjController({ mode: '3d' });
      ms.djCtrl3D = dj3d;
      ms.djActive = true;
      ms.djViewMode = '3d';
      await dj3d.run(
        { container: this._djHostEl, hideUi: true },
        {
          mode: '3d',
          hideUi: true,
          midiEnabled: true,
          onControlEvent: (evt) => ms._handleDjControlEvent(evt),
          onStatusChange: (msg) => {
            this.sk._setStatus?.(msg);
            if (this._statusEl) this._statusEl.textContent = msg;
          }
        }
      );
      this.syncToDjController();
    } else {
      if (ms.djCtrl3D) {
        try { ms.djCtrl3D.destroy(); } catch (e) {}
        ms.djCtrl3D = null;
      }
      ms._close2DOverlay?.();
      this._djHostEl.style.height = 'auto';
      const ctrl = await globalThis.DjController.mount2DInto(this._djHostEl, {
        width: 312,
        minWidth: 220,
        maxWidth: 640,
        embeddedInParent: true,
        show3DToggle: true,
        midiEnabled: true,
        onControlEvent: (evt) => ms._handleDjControlEvent(evt),
        onStatusChange: (msg) => {
          this.sk._setStatus?.(msg);
          if (this._statusEl) this._statusEl.textContent = msg;
        },
        onModeChange: (nextMode) => {
          if (nextMode === '3d') this._mountLatchedDj('3d');
        }
      });
      ms.djCtrl2D = ctrl;
      ms.djActive = true;
      ms.djViewMode = '2d';
      this.syncToDjController();
    }
    this._renderToolbarState();
    ms._syncUi?.();
  }

  _renderToolbarState() {
    if (this._btn2d) this._btn2d.classList.toggle('primary', this._djExpanded && this._djMode === '2d');
    if (this._btn3d) this._btn3d.classList.toggle('primary', this._djExpanded && this._djMode === '3d');
    if (this._btnPresetSoft) this._btnPresetSoft.classList.toggle('primary', this._preset === 'softline');
    if (this._btnPresetTruck) this._btnPresetTruck.classList.toggle('primary', this._preset === 'truck');
  }

  _renderToggles() {
    if (!this._togglesEl) return;
    this._togglesEl.innerHTML = '';
    const sk = this.sk;
    const adapter = sk._accuDrawSlice?.adapter;
    const ad = sk._accuDrawSlice?.accuDraw;
    const soft = this._getSoftCmd();

    const chips = [
      {
        label: ad?.options?.depthTest === false ? '👁 Thru-Mesh: ON' : '👁 Thru-Mesh: OFF',
        on: ad?.options?.depthTest === false,
        title: 'See AccuDraw compass through 3D surfaces vs behind surfaces (Button: PFL A)',
        click: () => {
          if (!ad) return;
          const nextDepthTest = ad.options.depthTest === false;
          ad.update({ depthTest: nextDepthTest });
          this._renderToggles();
        }
      },
      {
        label: adapter?.indexEnabled !== false ? '🧲 Index: ON' : '🧲 Index: OFF',
        on: adapter?.indexEnabled !== false,
        title: 'Axis auto-indexing (Hotkey: B, Button: SYNC)',
        click: () => {
          sk._accuDrawSlice?.toggleAxisIndex?.();
          this._renderToggles();
        }
      },
      {
        label: soft?.capsuleEnabled ? '💊 3D Pipe' : '📐 Line',
        on: Boolean(soft?.capsuleEnabled),
        title: 'Toggle 3D Capsule Pipe vs Linear Path (Button: PLAY)',
        click: () => {
          if (!soft) return;
          soft.capsuleEnabled = !soft.capsuleEnabled;
          soft.refreshAllSoftLines();
          this._renderToggles();
        }
      },
      {
        label: soft?.zPullDragEnabled !== false ? '📦 Drag: 3D Pull' : '🌀 Drag: Orbit',
        on: soft?.zPullDragEnabled !== false,
        title: 'Default LMB Drag mode (Ctrl/⌘ temporarily flips; Button: FX2)',
        click: () => {
          if (!soft) return;
          soft.zPullDragEnabled = !soft.zPullDragEnabled;
          this._renderToggles();
        }
      },
      {
        label: soft?.keepOriginFixed ? '⚓ Origin: Fixed' : '🧭 Origin: Float',
        on: Boolean(soft?.keepOriginFixed),
        title: 'Default Origin behavior on click (Shift temporarily flips; Button: SELECT)',
        click: () => {
          if (!soft) return;
          soft.keepOriginFixed = !soft.keepOriginFixed;
          this._renderToggles();
        }
      },
      {
        label: sk._baseWobbleEnabled ? '🌊 Wobble: ON' : '🌊 Wobble: OFF',
        on: Boolean(sk._baseWobbleEnabled),
        title: 'Base Wobble state (Hold Spacebar to temporarily flip; Button: FX1)',
        click: async () => {
          await sk._ensureAdvancedViewLoaded?.();
          sk._baseWobbleEnabled = !sk._baseWobbleEnabled;
          sk._syncEffectiveWobble?.();
          this._renderToggles();
        }
      },
      {
        label: sk.midiSculpt?.mirrorX ? '🪞 ±X Mirror' : '🪞 Mirror OFF',
        on: Boolean(sk.midiSculpt?.mirrorX),
        title: 'X-Mirror Symmetry (Button: A/B)',
        click: () => {
          if (!sk.midiSculpt) return;
          sk.midiSculpt.mirrorX = !sk.midiSculpt.mirrorX;
          if (soft) soft.mirrorX = sk.midiSculpt.mirrorX;
          sk.midiSculpt._updateVisualFeedback?.();
          this._renderToggles();
        }
      }
    ];

    for (const ch of chips) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lpr-tog' + (ch.on ? ' on' : '');
      btn.textContent = ch.label;
      btn.title = ch.title;
      btn.onclick = ch.click;
      this._togglesEl.appendChild(btn);
    }
  }

  _createDialog() {
    const wrap = document.createElement('div');
    wrap.className = 'lpr-wrap';

    const toolbar = document.createElement('div');
    toolbar.className = 'lpr-toolbar';

    const dj2dBtn = document.createElement('button');
    dj2dBtn.type = 'button';
    dj2dBtn.className = 'lpr-btn';
    dj2dBtn.textContent = '🎛️ 2D';
    dj2dBtn.onclick = () => {
      this._djExpanded = !(this._djExpanded && this._djMode === '2d');
      this._mountLatchedDj('2d');
    };
    this._btn2d = dj2dBtn;

    const dj3dBtn = document.createElement('button');
    dj3dBtn.type = 'button';
    dj3dBtn.className = 'lpr-btn';
    dj3dBtn.textContent = '🧊 3D';
    dj3dBtn.onclick = () => {
      this._djExpanded = !(this._djExpanded && this._djMode === '3d');
      this._mountLatchedDj('3d');
    };
    this._btn3d = dj3dBtn;

    const softTab = document.createElement('button');
    softTab.type = 'button';
    softTab.className = 'lpr-btn';
    softTab.textContent = '〰 SoftLine';
    softTab.onclick = () => this.open({ preset: 'softline' });
    this._btnPresetSoft = softTab;

    const truckTab = document.createElement('button');
    truckTab.type = 'button';
    truckTab.className = 'lpr-btn';
    truckTab.textContent = '🔧 Truck';
    truckTab.onclick = () => this.open({ preset: 'truck' });
    this._btnPresetTruck = truckTab;

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'lpr-btn';
    copyBtn.textContent = '📋 JSON';
    copyBtn.onclick = async () => {
      const out = {};
      this.sliders.forEach(s => { out[s.id] = { label: s.label, value: s.value, midi: s.midiControl }; });
      try { await navigator.clipboard.writeText(JSON.stringify(out, null, 2)); } catch (e) {}
      if (this._statusEl) this._statusEl.textContent = '✓ Copied live console values JSON!';
    };

    toolbar.append(dj2dBtn, dj3dBtn, softTab, truckTab, copyBtn);

    const djHost = document.createElement('div');
    djHost.className = 'lpr-dj-host';
    this._djHostEl = djHost;

    const togglesEl = document.createElement('div');
    togglesEl.className = 'lpr-toggles';
    this._togglesEl = togglesEl;

    const listEl = document.createElement('div');
    listEl.className = 'lpr-list';
    this._listEl = listEl;

    const statusEl = document.createElement('div');
    statusEl.className = 'lpr-status';
    statusEl.textContent = 'Latched Console • Drag sliders or twist MIX-101 hardware • Hold "+ MIDI" to rebind!';
    this._statusEl = statusEl;

    wrap.append(toolbar, djHost, togglesEl, listEl, statusEl);
    this._renderDialogBody();

    const w = 340;
    const posX = Math.max(16, (window.innerWidth || 1100) - w - 18);
    this.dialog = globalThis.UITools.makeDialog({
      env: this.sk.env,
      title: this._title,
      contentElement: wrap,
      size: [w, Math.min(720, Math.max(460, (window.innerHeight || 760) - 70))],
      position: [posX, 56],
      onClose: () => {
        this.dialog = null;
        this.learnSlider = null;
        this.sk.midiSculpt?.closeDjSurface?.();
        if (this.sk._rackBtn) this.sk._rackBtn.classList.remove('active');
        if (this.sk._djBtn) this.sk._djBtn.classList.remove('active');
      }
    });
  }

  _renderDialogBody() {
    this._renderToolbarState();
    this._renderToggles();
    if (!this._listEl) return;
    this._listEl.innerHTML = '';
    for (const s of this.sliders) {
      this._listEl.appendChild(s.root);
    }
  }

  _handleAssignHold(slider, holding) {
    if (this._learnTimer) {
      clearTimeout(this._learnTimer);
      this._learnTimer = null;
    }
    if (!holding) {
      this._learnTimer = setTimeout(() => {
        if (this.learnSlider === slider) {
          slider.setLearning(false);
          this.learnSlider = null;
          if (this._statusEl) this._statusEl.textContent = 'Ready.';
        }
      }, 6000);
      return;
    }
    if (this.learnSlider && this.learnSlider !== slider) {
      this.learnSlider.setLearning(false);
    }
    this.learnSlider = slider;
    slider.setLearning(true);
    if (this._statusEl) {
      this._statusEl.textContent = `Twist ANY physical MIX-101 knob/fader/jog to assign "${slider.label}"...`;
    }
  }

  handleDjControlEvent(evt) {
    if (!this.dialog || !evt || !evt.controlId) return false;
    const hwId = evt.controlId;

    // 1. MIDI Learn assignment
    if (this.learnSlider && evt.type !== 'button') {
      const target = this.learnSlider;
      const prev = this.midiToSlider.get(hwId);
      if (prev && prev !== target) {
        prev.setMidiBinding(null, null);
      }
      if (target.midiControl && this.midiToSlider.get(target.midiControl) === target) {
        this.midiToSlider.delete(target.midiControl);
      }
      this.smartAnchors.delete(hwId);
      target.setMidiBinding(hwId, null);
      this.midiToSlider.set(hwId, target);
      target.setLearning(false);
      this.learnSlider = null;
      if (this._learnTimer) {
        clearTimeout(this._learnTimer);
        this._learnTimer = null;
      }
      if (this._statusEl) {
        this._statusEl.textContent = `✓ Assigned ${hwId} → ${target.label} (${target.color})`;
      }
      this.syncToDjController();
      return true;
    }

    // 2. Button routing to toggle strip!
    if (evt.type === 'button') {
      const ad = this.sk._accuDrawSlice?.accuDraw;
      const soft = this._getSoftCmd();
      let handled = false;
      if (hwId === 'pflA' && ad) {
        ad.update({ depthTest: ad.options.depthTest === false });
        handled = true;
      } else if (hwId === 'sync') {
        this.sk._accuDrawSlice?.toggleAxisIndex?.();
        handled = true;
      } else if (hwId === 'select' && soft) {
        soft.keepOriginFixed = !soft.keepOriginFixed;
        handled = true;
      } else if (hwId === 'fx2' && soft) {
        soft.zPullDragEnabled = !soft.zPullDragEnabled;
        handled = true;
      } else if (hwId === 'play' && soft) {
        soft.capsuleEnabled = !soft.capsuleEnabled;
        soft.refreshAllSoftLines();
        handled = true;
      } else if (hwId === 'fx1') {
        this.sk._ensureAdvancedViewLoaded?.().then(() => {
          this.sk._baseWobbleEnabled = !this.sk._baseWobbleEnabled;
          this.sk._syncEffectiveWobble?.();
          this._renderToggles();
        });
        handled = true;
      } else if (hwId === 'ab' && this.sk.midiSculpt) {
        this.sk.midiSculpt.mirrorX = !this.sk.midiSculpt.mirrorX;
        if (soft) soft.mirrorX = this.sk.midiSculpt.mirrorX;
        this.sk.midiSculpt._updateVisualFeedback?.();
        handled = true;
      }
      if (handled) {
        this._renderToggles();
        return true;
      }
      return false;
    }

    // 3. Encoder routing (enc1 = surface mode, encLoad = plane, enc2 = line width)
    if (hwId === 'enc1' || hwId === 'encLoad' || hwId === 'enc2') {
      const dir = (evt.delta || 0) >= 0 ? 1 : -1;
      this._encAcc ||= {};
      this._encAcc[hwId] = (this._encAcc[hwId] || 0) + Math.abs(evt.delta || 0.2);
      if (this._encAcc[hwId] >= 0.14) {
        this._encAcc[hwId] = 0;
        if (hwId === 'encLoad') {
          const planes = ['top', 'front', 'side', 'view'];
          this._plIdx = ((this._plIdx || 0) + dir + planes.length) % planes.length;
          this.sk._accuDrawSlice?.setPlane?.(planes[this._plIdx]);
          if (this._statusEl) this._statusEl.textContent = `Plane → ${planes[this._plIdx].toUpperCase()}`;
        } else if (hwId === 'enc1') {
          const modes = ['wireframe', 'solid', 'xray', 'edges'];
          this._sfIdx = ((this._sfIdx || 0) + dir + modes.length) % modes.length;
          const m = modes[this._sfIdx];
          this.sk.layerManager?.setLayerState('surfaces', { visible: true, mode: m }, false);
          if (this.sk.layerManager?.getLayer('hanger_surface')) {
            this.sk.layerManager.setLayerState('hanger_surface', { visible: true, mode: m }, false);
          }
          this.sk.layerManager?.applyAll();
          if (this._statusEl) this._statusEl.textContent = `Truck Surface → ${m.toUpperCase()}`;
        } else if (hwId === 'enc2') {
          const adapter = this.sk._accuDrawSlice?.adapter;
          const nextW = Math.max(1, Math.min(10, Math.round((adapter?.lineWidth || 3) - dir)));
          this.sk._accuDrawSlice?.setLineWidth?.(nextW);
          this._getSoftCmd()?.refreshAllSoftLines?.();
          if (this._statusEl) this._statusEl.textContent = `Sketch Line Width → ${nextW}px`;
        }
      }
      return true;
    }

    const slider = this.midiToSlider.get(hwId);
    if (!slider) return false;

    if (evt.type === 'encoder' || evt.type === 'jog') {
      const d = Number(evt.delta) || 0;
      if (Math.abs(d) > 1e-5) {
        const curN = slider.getNorm();
        const stepScale = evt.type === 'jog' ? 0.16 : 0.20;
        slider.setNorm(curN - d * stepScale, true, false);
        slider.setHardwareGhost(null);
        slider.flashActive(true);
      }
      return true;
    }

    if (evt.type === 'pot' || evt.type === 'fader' || evt.type === 'crossfader') {
      const hwVal = Math.max(0, Math.min(1, Number(evt.value ?? 0.5)));
      const curN = slider.getNorm();
      const smartN = (typeof globalThis.SceneControlRouter !== 'undefined' && globalThis.SceneControlRouter.applySmartSlider)
        ? globalThis.SceneControlRouter.applySmartSlider(this.smartAnchors, hwId, hwVal, curN)
        : hwVal;
      const anc = this.smartAnchors.get(hwId);
      slider.setHardwareGhost(anc && !anc.latched ? hwVal : null);
      slider.setNorm(smartN, true, false);
      slider.flashActive(true);
      return true;
    }

    return false;
  }

  syncToDjController() {
    const ms = this.sk.midiSculpt;
    if (!ms) return;
    const base = ms.getMix101ColorProfile();
    const colorMap = { ...base.colorMap };
    const labelsMap = { ...base.labelsMap };

    for (const [hwId, slider] of this.midiToSlider.entries()) {
      colorMap[hwId] = slider.color;
      labelsMap[hwId] = `${hwId} → ${slider.label}`;
    }

    [ms.djCtrl2D, ms.djCtrl3D].forEach((ctrl) => {
      if (!ctrl) return;
      ctrl.setControlColors?.(colorMap, labelsMap, 'MIX-101 + Live 3D');
      for (const [hwId, slider] of this.midiToSlider.entries()) {
        ctrl.setControlValue?.(hwId, slider.getNorm());
      }
    });
  }

  destroy() {
    this._clearSliders();
    if (this.dialog?.close) {
      try { this.dialog.close(); } catch (e) {}
      this.dialog = null;
    }
  }
}

globalThis.SvgParamSlider = SvgParamSlider;
globalThis.LiveParamRack = LiveParamRack;
if (typeof window !== 'undefined') {
  window.SvgParamSlider = SvgParamSlider;
  window.LiveParamRack = LiveParamRack;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SvgParamSlider, LiveParamRack };
}