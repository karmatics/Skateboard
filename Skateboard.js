/**
 * Skateboard — 3D Skateboard Truck CAD + AccuDraw Sketching & Photo-Behind Alignment Studio
 * ---------------------------------------------------------------------------
 * Lazy-loads AccuDraw (SmartLine/Path, Curve, Arc, Circle, Rect, Move/Rotate/Scale/Delete +
 * full keyboard shortcuts + tentative snap), AccuDrawManipulator (3D SmartPlane/Dial/Scale),
 * and CameraViewTools / ViewDepth3D (Depth-at-Cursor, Cursor Zoom, Wobble, Frame).
 * Includes independent Truck Model & Sketch/Comparison Layer visibility + opacity controls
 * and millimeter-space Sketch JSON export/import for human <-> LLM iterative CAD sculpting.
 */
class Skateboard {

  constructor() {
        this.enable3D = true;

        this.env = null;
        this.meta = null;
        this.rootElement = null;
        this.rootGroup = null;
        this.activeView = 'stage'; // 'stage' | 'docs'

        // 3D state
        this.app = null;
        this.truckBuilder = new TruckBlockout();
        this.meshes = [];
        this.grid = null;
        this.loadedModel = null;
        this.envEnabled = true;
        this.raycastingEnabled = true;
        this.intersected = null;

        // Shared Lego Layer Manager & Sketch Appearance
        this.layerManager = null;
        this._accuDrawPanel = null;
        this.layerState = {
          sketchColor: '#00ff88',
          sketchLineWidth: 3,
          filletRadiusMM: 0
        };
        this.comparisonGroup = null;

        // Lazy AccuDraw / Manipulator / View state
        this._accuDrawSlice = null;
        this._cadToolsLoaded = false;
        this._activeCadTool = 'orbit';
        this._manipulator = null;
        this._advancedViewLoaded = false;
        this._flyState = null;
        this._viewSettings = {
          oscillationEnabled: false,
          oscillationRadius: 0.06,
          oscillationSpeed: 0.35
        };
        this._wobbleCleanup = null;
        this._cursorZoomCleanup = null;

        // Reference Photo state (fills viewport cleanly behind transparent 3D!)
        this.photoState = {
          dataUrl: null,
          fileName: '',
          visible: true,
          layer: 'behind', // 'behind' | 'over'
          fit: 'contain',  // 'contain' | 'cover'
          opacity: 1.0,
          scale: 1.0,
          offsetX: 0,
          offsetY: 0,
          rotation: 0,
          fov: 60
        };
        this._photoOverlayEl = null;
        this._photoImgEl = null;
        this._dropBannerEl = null;
        this._hudEl = null;
        this._uiHidden = false;
        this._sliderBindings = {};

        // UI & Docs state
        this.controlsDialog = null;
        this.extraDialogs = [];
        this.reader = null;
        this.sidePanel = null;
        this.aardvark = null;
        this._cleanupFns = [];
      }
  async run(env) {
      if (this.rootElement) this.destroy();
      if (!env || !env.container) {
        throw new Error('[Skateboard] run() requires an env object with a valid container.');
      }

      if (typeof DomBasics !== 'undefined' && typeof DomBasics.run === 'function') {
        DomBasics.run();
      }

      this.env = env;
      this.meta = env.meta || { name: 'Skateboard' };
      globalThis._starterTemplateMeta = this.meta;

      const appTitle = this.meta.title || this.meta.name || 'Skateboard';
      if (typeof document !== 'undefined') {
        document.title = appTitle;
      }

      applyCss(`
        .sk-ctrl-group { display: flex; flex-direction: column; gap: 7px; font-size: 12px; color: #c9d1d9; }
        .sk-section {
          display: flex; flex-direction: column; gap: 6px;
          padding: 8px; border-radius: 8px;
          background: rgba(13, 17, 23, 0.62); border: 1px solid #21262d;
        }
        .sk-section-title {
          font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em;
          color: #00f2fe; display: flex; align-items: center; justify-content: space-between;
        }
        .sk-row { display: flex; align-items: center; justify-content: space-between; gap: 5px; }
        .sk-grid-tools { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
        .sk-slider-row { display: flex; flex-direction: column; gap: 1px; }
        .sk-slider-hdr { display: flex; justify-content: space-between; font-size: 11px; color: #8b949e; }
        .sk-slider-val { font-family: ui-monospace, monospace; color: #f0f6fc; font-size: 11px; }
        .sk-range { width: 100%; accent-color: #00f2fe; cursor: pointer; height: 14px; }
        .sk-btn-sm {
          padding: 5px 6px; border-radius: 6px; border: 1px solid #30363d;
          background: #21262d; color: #f0f6fc; font-weight: 600; font-size: 10.5px; cursor: pointer;
          flex: 1; text-align: center; white-space: nowrap;
        }
        .sk-btn-sm:hover { background: #2d333b; border-color: #00f2fe; }
        .sk-btn-sm.active { background: #0d2818; border-color: #3fb950; color: #7ee787; }
        .sk-btn-sm.primary { background: #1f6feb; border-color: #58a6ff; color: #ffffff; }
        .sk-btn-sm.primary:hover { background: #388bfd; }
        .sk-btn-sm.danger { border-color: #6e2b2b; color: #ff7b72; }
        .sk-chk-row { display: flex; align-items: center; gap: 6px; font-size: 11px; cursor: pointer; user-select: none; color: #c9d1d9; }
        .sk-chk-row input { accent-color: #00f2fe; cursor: pointer; }
        .sk-swatch {
          width: 18px; height: 18px; border-radius: 4px; border: 1.5px solid rgba(255,255,255,0.25);
          cursor: pointer; transition: transform 0.1s;
        }
        .sk-swatch.active { border-color: #ffffff; transform: scale(1.14); box-shadow: 0 0 8px rgba(0,242,254,0.6); }
        .sk-drop-zone {
          border: 1.5px dashed #30363d; border-radius: 8px; padding: 8px; text-align: center;
          font-size: 11px; color: #8b949e; background: rgba(13, 17, 23, 0.72);
          cursor: pointer; transition: all 0.15s ease;
        }
        .sk-drop-zone:hover, .sk-drop-zone.dragover {
          border-color: #00f2fe; background: rgba(0, 242, 254, 0.12); color: #00f2fe;
        }
        .sk-status { font-family: ui-monospace, monospace; font-size: 10.5px; color: #7ee787; min-height: 1.2em; word-break: break-word; }
        .sk-hint { font-family: ui-monospace, monospace; font-size: 9.5px; color: #8b949e; line-height: 1.35; }
        .st-stage-3d { z-index: 4; background: transparent !important; outline: none; }
        .st-stage-3d canvas { background: transparent !important; outline: none; }
        .sk-photo-overlay {
          position: absolute; inset: 0; pointer-events: none; z-index: 2;
          display: flex; align-items: center; justify-content: center; overflow: hidden;
        }
        .sk-photo-overlay.layer-over { z-index: 8; }
        .sk-photo-overlay img {
          width: 100%; height: 100%; object-fit: contain;
          transform-origin: center center; user-select: none; pointer-events: none;
          will-change: transform, opacity;
        }
        .sk-photo-overlay.fit-cover img { object-fit: cover; }
        .sk-stage-drop-banner {
          position: absolute; inset: 14px; z-index: 30; pointer-events: none;
          border: 2.5px dashed #00f2fe; border-radius: 14px;
          background: rgba(0, 242, 254, 0.10);
          display: none; align-items: center; justify-content: center;
          font-size: 16px; font-weight: 700; color: #00f2fe; text-shadow: 0 2px 8px #000;
        }
        .sk-stage-drop-banner.show { display: flex; }
        .sk-hud {
          position: absolute; right: 12px; bottom: 10px; z-index: 12; pointer-events: none;
          padding: 6px 9px; border-radius: 6px; background: rgba(13, 17, 23, 0.80);
          border: 1px solid rgba(48, 54, 61, 0.9); font-family: ui-monospace, monospace;
          font-size: 10.5px; color: #8b949e; line-height: 1.4; text-align: right;
        }
        .sk-hud strong { color: #00f2fe; }
        details.sk-details summary {
          cursor: pointer; font-size: 11px; font-weight: 700; color: #58a6ff;
          user-select: none; list-style: none; padding: 2px 0;
        }
        details.sk-details summary::-webkit-details-marker { display: none; }
        details.sk-details[open] summary { margin-bottom: 6px; }
      `, 'skateboard-studio-styles');

      const parent = env.container;
      parent.innerHTML = '';

      this._brandBadge = makeElement('span', { className: 'st-brand-badge' }, 'Ruckus CAD + AccuDraw');

      this._stageBtn = makeElement('button', {
        className: 'st-btn active',
        onclick: () => this.switchView('stage')
      }, '🛹 Stage');

      this._captureBtn = makeElement('button', {
        className: 'st-btn',
        title: 'Export composite PNG of Reference Photo + 3D Truck + Sketch Layer',
        onclick: () => this.captureAlignmentPng()
      }, '📸 Snapshot');

      this._controlsBtn = makeElement('button', {
        className: 'st-btn active',
        onclick: () => this.toggleControlsDialog()
      }, '🎛️ Controls');

      this._docsBtn = makeElement('button', {
        className: 'st-btn',
        onclick: () => this.switchView('docs')
      }, '📖 Docs');

      const topBar = makeElement('div', { className: 'st-topbar' }, [
        makeElement('div', { className: 'st-brand' }, [
          makeElement('span', {}, appTitle),
          this._brandBadge
        ]),
        makeElement('div', { className: 'st-nav' }, [
          this._stageBtn,
          this._captureBtn,
          this._controlsBtn,
          this._docsBtn
        ])
      ]);

      this._stage3dEl = makeElement('div', { className: 'st-stage-3d', tabIndex: 0 });
      this._photoImgEl = makeElement('img', { alt: 'Reference truck photo', style: { display: 'none' } });
      this._photoOverlayEl = makeElement('div', { className: 'sk-photo-overlay' }, [this._photoImgEl]);
      this._dropBannerEl = makeElement('div', { className: 'sk-stage-drop-banner' }, '📷 Drop truck photo here (fills screen behind clear 3D lines)');
      this._hudEl = makeElement('div', { className: 'sk-hud' }, 'Loading 3D + AccuDraw...');
      this._stage2dEl = makeElement('div', { className: 'st-stage-2d' });
      this._stageDocsEl = makeElement('div', { className: 'st-stage-docs' });

      this._stageWrap = makeElement('div', { className: 'st-stage-wrap' }, [
        this._photoOverlayEl,
        this._stage3dEl,
        this._dropBannerEl,
        this._hudEl,
        this._stage2dEl,
        this._stageDocsEl
      ]);

      this.rootElement = makeElement('div', { className: 'st-shell' }, [topBar, this._stageWrap]);
      parent.appendChild(this.rootElement);

      this._installStageDropAndPaste();
      await this._init3D();

      if (!env.hideUi) {
        this._openControlsDialog();
      }

      // Lazy-boot AccuDraw + Advanced View smoothly right after first 3D frame so keyboard shortcuts work immediately
      Promise.all([
        this._ensureAccuDrawLoaded(),
        this._ensureAdvancedViewLoaded()
      ]).then(() => {
        if (this._renderCadControls) this._renderCadControls();
        if (this._renderAdvViewControls) this._renderAdvViewControls();
        this._setStatus('AccuDraw & View Depth ready! Press K for shortcuts or pick a tool.');
      }).catch((err) => {
        console.warn('[Skateboard] Background lazy tools warning:', err);
      });

      globalThis._activeStarterTemplate = this;
      globalThis._activeSkateboard = this;
      return this;
    }

  // =========================================================================
  // REFERENCE PHOTO DRAG-DROP, CLIPBOARD PASTE & BEHIND/OVER LAYER CONTROL
  // =========================================================================
  _installStageDropAndPaste() {
    const wrap = this._stageWrap;
    let dragCounter = 0;

    const onDragEnter = (e) => {
      e.preventDefault();
      dragCounter++;
      this._dropBannerEl.classList.add('show');
    };
    const onDragOver = (e) => { e.preventDefault(); };
    const onDragLeave = (e) => {
      e.preventDefault();
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) this._dropBannerEl.classList.remove('show');
    };
    const onDrop = (e) => {
      e.preventDefault();
      dragCounter = 0;
      this._dropBannerEl.classList.remove('show');
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name)) {
        this._loadReferenceImageFile(file);
      } else if (file.name.toLowerCase().endsWith('.glb')) {
        this._loadGLB(file, this._feedbackEl);
      } else if (file.name.toLowerCase().endsWith('.json')) {
        file.text().then(txt => this._loadSketchOrOverlayJson(txt));
      }
    };

    const onPaste = (e) => {
      if (this.activeView !== 'stage') return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            this._loadReferenceImageFile(blob, 'pasted-reference.png');
            e.preventDefault();
            break;
          }
        }
      }
    };

    const onKeyDown = (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.key === 'h' || e.key === 'H') {
        if (!this._accuDrawSlice?.isActive?.()) {
          this._toggleCleanScreenshotMode();
        }
      }
    };

    wrap.addEventListener('dragenter', onDragEnter);
    wrap.addEventListener('dragover', onDragOver);
    wrap.addEventListener('dragleave', onDragLeave);
    wrap.addEventListener('drop', onDrop);
    window.addEventListener('paste', onPaste);
    window.addEventListener('keydown', onKeyDown);

    this._cleanupFns.push(() => {
      wrap.removeEventListener('dragenter', onDragEnter);
      wrap.removeEventListener('dragover', onDragOver);
      wrap.removeEventListener('dragleave', onDragLeave);
      wrap.removeEventListener('drop', onDrop);
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('keydown', onKeyDown);
    });
  }

  _toggleCleanScreenshotMode() {
    this._uiHidden = !this._uiHidden;
    if (this.controlsDialog?.element) {
      this.controlsDialog.element.style.display = this._uiHidden ? 'none' : 'flex';
    }
    if (this._hudEl) {
      this._hudEl.style.display = this._uiHidden ? 'none' : 'block';
    }
    this._setStatus(this._uiHidden ? 'UI hidden (press H to restore)' : 'UI restored');
  }

  _loadReferenceImageFile(file, fallbackName = 'reference.png') {
    const reader = new FileReader();
    reader.onload = () => {
      this.photoState.dataUrl = reader.result;
      this.photoState.fileName = file.name || fallbackName;
      this.photoState.visible = true;
      this._applyPhotoOverlayTransform();
      this._setStatus(`Photo loaded (${this.photoState.layer}): ${this.photoState.fileName}`);
      if (this._photoLabelEl) {
        this._photoLabelEl.textContent = `📷 ${this.photoState.fileName} (click or drop to replace)`;
      }
    };
    reader.readAsDataURL(file);
  }

  _clearReferenceImage() {
    this.photoState.dataUrl = null;
    this.photoState.fileName = '';
    this.photoState.offsetX = 0;
    this.photoState.offsetY = 0;
    this.photoState.scale = 1.0;
    this.photoState.rotation = 0;
    this._applyPhotoOverlayTransform();
    if (this._photoLabelEl) {
      this._photoLabelEl.textContent = 'Drop photo here, click to browse, or Ctrl+V';
    }
    this._setStatus('Reference photo cleared.');
  }

  _applyPhotoOverlayTransform() {
      if (!this._photoImgEl || !this._photoOverlayEl) return;
      const st = this.photoState;
      this._photoOverlayEl.classList.toggle('layer-over', st.layer === 'over');
      this._photoOverlayEl.classList.toggle('fit-cover', st.fit === 'cover');

      if (!st.dataUrl || !st.visible) {
        this._photoImgEl.style.display = 'none';
        return;
      }
      if (this._photoImgEl.src !== st.dataUrl) {
        this._photoImgEl.src = st.dataUrl;
      }
      this._photoImgEl.style.display = 'block';
      this._photoImgEl.style.opacity = String(st.opacity);
      this._photoImgEl.style.transform =
        `translate(${st.offsetX}px, ${st.offsetY}px) scale(${st.scale}) rotate(${st.rotation}deg)`;
    }

  async captureAlignmentPng() {
        if (!this.app?.renderer || !this.app?.scene || !this.app?.camera) return;

        this.app.renderer.render(this.app.scene, this.app.camera);
        const glCanvas = this.app.renderer.domElement;
        const w = glCanvas.width || glCanvas.clientWidth || 1280;
        const h = glCanvas.height || glCanvas.clientHeight || 720;

        const out = document.createElement('canvas');
        out.width = w;
        out.height = h;
        const ctx = out.getContext('2d');

        ctx.fillStyle = '#0d1117';
        ctx.fillRect(0, 0, w, h);

        const st = this.photoState;
        const drawPhoto = () => {
          if (!st.dataUrl || !st.visible || !this._photoImgEl || !this._photoImgEl.naturalWidth) return;
          const img = this._photoImgEl;
          const dpr = w / Math.max(1, glCanvas.clientWidth || w);
          const fitScale = st.fit === 'cover'
            ? Math.max(w / img.naturalWidth, h / img.naturalHeight)
            : Math.min(w / img.naturalWidth, h / img.naturalHeight);
          const drawW = img.naturalWidth * fitScale;
          const drawH = img.naturalHeight * fitScale;
          ctx.save();
          ctx.globalAlpha = st.opacity;
          ctx.translate(w * 0.5 + st.offsetX * dpr, h * 0.5 + st.offsetY * dpr);
          ctx.scale(st.scale, st.scale);
          ctx.rotate((st.rotation * Math.PI) / 180);
          ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
          ctx.restore();
        };

        if (st.layer === 'behind') {
          drawPhoto();
          ctx.drawImage(glCanvas, 0, 0, w, h);
        } else {
          ctx.drawImage(glCanvas, 0, 0, w, h);
          drawPhoto();
        }

        const p = this.truckBuilder.params;
        const cam = this.app.camera.position;
        const tgt = this.app.controls?.target || { x: 0, y: 0, z: 0 };
        const sketchCount = (this._accuDrawSlice?.adapter?.cadElements || []).filter(e => !e.isTemporary).length;
        const lines = [
          `Ruckus Truck CAD | FOV ${Math.round(this.app.camera.fov)}° | ${p.renderMode} | ${p.flippedForPhoto ? 'Upside-Down' : 'Upright'} | Sketch:${sketchCount}`,
          `Axle H:${p.axleHeight} Z:${p.axleOffsetZ} | Piv Z:${p.pivotCupZ} Y:${p.pivotCupY} | Pedestal:${p.kingpinSeatH} | KP Ang:${p.kingpinAngleDeg}° Z:${p.kingpinBaseZ}`,
          `Bush:${p.bottomBushingH}/${p.topBushingH} RingT:${this.truckBuilder.getComputedRingCenterT().toFixed(1)} | Hanger:${p.hangerWidth} WingX:${p.wingSpanX} | Wheel:${p.wheelDiameter}x${p.wheelWidth} @${p.wheelCenterOffsetX}`,
          `Cam(${cam.x.toFixed(3)},${cam.y.toFixed(3)},${cam.z.toFixed(3)})->(${tgt.x.toFixed(3)},${tgt.y.toFixed(3)},${tgt.z.toFixed(3)})`
        ];
        const fontSize = Math.max(11, Math.round(h * 0.0145));
        ctx.font = `600 ${fontSize}px ui-monospace, monospace`;
        const pad = 9;
        const lineH = fontSize * 1.35;
        const maxW = Math.max(...lines.map(l => ctx.measureText(l).width));
        const boxW = maxW + pad * 2;
        const boxH = lines.length * lineH + pad * 1.5;
        ctx.fillStyle = 'rgba(13, 17, 23, 0.85)';
        ctx.fillRect(w - boxW - 10, h - boxH - 10, boxW, boxH);
        ctx.fillStyle = '#00f2fe';
        lines.forEach((line, idx) => {
          ctx.fillText(line, w - boxW - 10 + pad, h - boxH - 10 + pad + fontSize + idx * lineH);
        });

        // Optionally persist a transparent WebGL thumbnail to shared LunoAssets registry
        try {
          if (typeof globalThis.LunoAssets === 'undefined' && typeof LunoLoader !== 'undefined' && typeof LunoLoader.loadSlice === 'function') {
            LunoLoader.loadSlice('assets').then(() => {
              globalThis.LunoAssets?.saveAsset('skateboard:last_snapshot', {
                kind: 'snapshot',
                data: glCanvas.toDataURL('image/png'),
                meta: { source: 'Skateboard', truckParams: this.truckBuilder.getGeometrySummary() }
              }).catch(() => {});
            }).catch(() => {});
          } else {
            globalThis.LunoAssets?.saveAsset('skateboard:last_snapshot', {
              kind: 'snapshot',
              data: glCanvas.toDataURL('image/png'),
              meta: { source: 'Skateboard', truckParams: this.truckBuilder.getGeometrySummary() }
            }).catch(() => {});
          }
        } catch (e) {}

        const filename = `skateboard-truck-match-${Date.now()}.png`;
        out.toBlob(async (blob) => {
          if (!blob) return;
          let copied = false;
          try {
            if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
              await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
              copied = true;
            }
          } catch (e) {}

          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
          this._setStatus(copied ? 'Snapshot downloaded + copied to clipboard!' : `Snapshot saved: ${filename}`);
        }, 'image/png');
      }
  // =========================================================================
  // 3D SCENE INITIALIZATION (TRANSPARENT ALPHA WEBGL + TRUCK BUILD)
  // =========================================================================
  async _init3D() {
    if (typeof ThreeJSLoader === 'undefined' || typeof ModelLoader === 'undefined') {
      if (typeof LunoLoader !== 'undefined' && typeof LunoLoader.lazyLoad === 'function') {
        await LunoLoader.lazyLoad(['Library/ThreeJSLoader.js', 'Library/ModelLoader.js']);
      }
    }
    if (typeof ThreeJSLoader === 'undefined') {
      throw new Error('[Skateboard] ThreeJSLoader could not be loaded.');
    }

    const canvasId = 'sk-3d-' + Math.random().toString(36).slice(2, 8);
    this._stage3dEl.id = canvasId;

    this.app = new ThreeJSLoader(canvasId, {
      cameraPos: { x: 0.20, y: 0.12, z: -0.17 },
      enableControls: true,
      useThickLines: true,
      useRaycaster: true,
      commonLoaders: true,
      lighting: true,
      environment: this.envEnabled
    });

    await this.app.init(this._stage3dEl);

    const THREE = this.app.THREE;
    const attrs = this.app.renderer?.getContextAttributes?.();
    if (!attrs || !attrs.alpha) {
      const oldRenderer = this.app.renderer;
      const newRenderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true
      });
      newRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      newRenderer.setSize(
        this._stage3dEl.clientWidth || 800,
        this._stage3dEl.clientHeight || 600
      );
      if (oldRenderer.toneMapping !== undefined) newRenderer.toneMapping = oldRenderer.toneMapping;
      if (oldRenderer.toneMappingExposure !== undefined) newRenderer.toneMappingExposure = oldRenderer.toneMappingExposure;
      if (oldRenderer.shadowMap) {
        newRenderer.shadowMap.enabled = oldRenderer.shadowMap.enabled;
        newRenderer.shadowMap.type = oldRenderer.shadowMap.type;
      }

      const oldCanvas = oldRenderer.domElement;
      if (oldCanvas && oldCanvas.parentElement) {
        oldCanvas.parentElement.replaceChild(newRenderer.domElement, oldCanvas);
      }
      oldRenderer.dispose();
      this.app.renderer = newRenderer;

      if (this.app.controls) {
        const ControlsCtor = this.app.controls.constructor;
        const oldTarget = this.app.controls.target.clone();
        this.app.controls.dispose();
        this.app.controls = new ControlsCtor(this.app.camera, newRenderer.domElement);
        this.app.controls.target.copy(oldTarget);
      }
    }

    this.app.scene.background = null;
    this.app.renderer.setClearColor(0x000000, 0);

    if (this.app.camera) {
      this.app.camera.near = 0.002;
      this.app.camera.far = 25;
      this.app.camera.fov = this.photoState.fov;
      this.app.camera.updateProjectionMatrix();
    }
    if (this.app.controls) {
      this.app.controls.target.set(0, 0.036, 0.004);
      this.app.controls.minDistance = 0.04;
      this.app.controls.maxDistance = 2.0;
      this.app.controls.enableDamping = true;
      this.app.controls.update();
    }

    this.grid = new THREE.GridHelper(0.36, 36, 0x00f2fe, 0x21262d);
    this.grid.position.y = -0.001;
    this.grid.userData.isPickable = false;
    this.grid.visible = false;
    this.app.scene.add(this.grid);

    this.comparisonGroup = new THREE.Group();
    this.comparisonGroup.name = 'SkateboardComparisonOverlay';
    this.app.scene.add(this.comparisonGroup);

    this._rebuildTruck();
    this._setupRaycasting();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        if (this.app && typeof this.app.resize === 'function') this.app.resize();
      });
      ro.observe(this._stage3dEl);
      this._cleanupFns.push(() => ro.disconnect());
    }
  }

  _rebuildTruck() {
      if (!this.app?.THREE || !this.app?.scene) return;
      if (this.rootGroup) {
        this.app.scene.remove(this.rootGroup);
        this._disposeGroup(this.rootGroup);
        this.rootGroup = null;
      }
      this.intersected = null;
      this.rootGroup = this.truckBuilder.build(this.app.THREE);
      this.meshes = this.truckBuilder.meshes;
      this.app.scene.add(this.rootGroup);
      this._syncLayerManager();
    }

  _applyLayerAppearance() {
      if (this.layerManager) {
        this.layerManager.applyAll();
      }
    }
  _disposeGroup(group) {
      if (!group) return;
      group.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(m => {
            if (!m) return;
            ['map', 'bumpMap', 'roughnessMap', 'normalMap'].forEach(k => {
              if (m[k] && !m[k].userData?.sharedCache) m[k].dispose?.();
            });
            m.dispose?.();
          });
        }
      });
    }

  setCameraPreset(preset) {
        if (!this.app?.camera || !this.app?.controls) return;
        const isFlipped = this.truckBuilder.params.flippedForPhoto;
        const cy = isFlipped ? 0.036 : 0.044;
        const t = this.app.controls.target;
        const c = this.app.camera.position;

        t.set(0, cy, 0.002);
        if (preset === 'top') {
          c.set(0, cy + 0.30, 0.0021);
        } else if (preset === 'side') {
          c.set(-0.28, cy, 0.002);
        } else if (preset === 'inner') {
          c.set(0, cy, -0.28);
        } else if (preset === 'front') {
          c.set(0, cy, 0.28);
        } else if (preset === 'iso') {
          c.set(0.20, cy + 0.14, 0.20);
        } else {
          c.set(0.18, cy + 0.085, -0.17);
        }
        this.app.controls.update();
        this._accuDrawSlice?.adapter?.refreshMousePosition?.();
        this._setStatus(`Camera preset: ${preset}`);
      }
  _setupRaycasting() {
    if (!this.app || !this.app.raycaster) return;
    const THREE = this.app.THREE;
    this.pointer = new THREE.Vector2(-9, -9);

    const onPointerMove = (event) => {
      if (!this.raycastingEnabled || !this.app?.renderer) return;
      const rect = this.app.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const domEl = this.app.renderer.domElement;
    domEl.addEventListener('pointermove', onPointerMove);
    this._cleanupFns.push(() => domEl.removeEventListener('pointermove', onPointerMove));

    let lastFrameMs = performance.now();
    this.app.onUpdateCallback = () => {
      const nowMs = performance.now();
      const dtMs = Math.min(80, Math.max(1, nowMs - lastFrameMs));
      lastFrameMs = nowMs;

      if (this._flyState && typeof globalThis.CameraViewTools !== 'undefined') {
        const dtStep = this._flyState.duration > 10 ? dtMs : dtMs / 1000;
        const stillFlying = globalThis.CameraViewTools.stepCameraFly(
          this.app.THREE,
          this.app.camera,
          this.app.controls,
          this._flyState,
          dtStep
        );
        if (!stillFlying) this._flyState = null;
      }

      // Keep camera wobble running smoothly even while AccuDraw pauses OrbitControls
      if (this.app.controls?._accuCadPaused && this._viewSettings?.oscillationEnabled) {
        this.app.controls.update();
      }

      if (this._manipulator && typeof this._manipulator.update === 'function') {
        this._manipulator.update(dtMs / 1000);
      }

      this._updateRaycasting();
      this._updateHud();
    };
  }

  _updateHud() {
    if (!this._hudEl || !this.app?.camera) return;
    const hovered = this.intersected?.userData?.partName || '—';
    const fov = Math.round(this.app.camera.fov);
    const hasPhoto = Boolean(this.photoState.dataUrl && this.photoState.visible);
    const layerTxt = this.photoState.layer === 'behind' ? 'Behind' : 'Over';
    const toolTxt = this._activeCadTool === 'orbit' ? 'View' : `CAD:${this._activeCadTool.toUpperCase()}`;
    const skCount = (this._accuDrawSlice?.adapter?.cadElements || []).filter(e => !e.isTemporary).length;
    this._hudEl.innerHTML =
      `<strong>${toolTxt}</strong> | Sketch: <strong>${skCount}</strong> | Part: <strong>${hovered}</strong> | FOV: <strong>${fov}°</strong>` +
      (hasPhoto ? ` | Photo(${layerTxt}): <strong>${Math.round(this.photoState.opacity * 100)}%</strong>` : '');
  }

  _updateRaycasting() {
    if (this._cadToolsLoaded && this._activeCadTool !== 'orbit' && this._activeCadTool !== 'manipulate') {
      if (this.intersected) {
        this._unhighlight(this.intersected);
        this.intersected = null;
      }
      return;
    }

    if (!this.app?.raycaster || !this.raycastingEnabled || this.meshes.length === 0) {
      if (this.intersected) {
        this._unhighlight(this.intersected);
        this.intersected = null;
      }
      return;
    }

    this.app.raycaster.setFromCamera(this.pointer, this.app.camera);
    const hits = this.app.raycaster.intersectObjects(this.meshes.filter(o => o && o.visible), false);
    const hitObj = hits.length > 0 ? hits[0].object : null;

    if (this.intersected !== hitObj) {
      this._unhighlight(this.intersected);
      this.intersected = hitObj;
      this._highlight(this.intersected);
    }
  }

  _highlight(object) {
    if (!object || !object.isMesh || !object.material?.emissive) return;
    object.userData._origEmissive = object.material.emissive.getHex();
    object.material.emissive.setHex(0x1f3a4d);
  }

  _unhighlight(object) {
    if (!object || !object.isMesh || !object.material?.emissive) return;
    if (object.userData._origEmissive !== undefined) {
      object.material.emissive.setHex(object.userData._origEmissive);
    }
  }

  _setStatus(msg) {
    if (this._feedbackEl) this._feedbackEl.textContent = msg;
  }

  _loadGLB(file, feedbackEl) {
    if (typeof ModelLoader === 'undefined' || !this.app) {
      if (feedbackEl) feedbackEl.textContent = 'ModelLoader unavailable.';
      return;
    }
    ModelLoader.loadGLB(file, this.app, feedbackEl, (loadedModel) => {
      if (this.loadedModel) this.app.scene.remove(this.loadedModel);
      this.loadedModel = loadedModel;
      this.app.add(loadedModel);
    });
  }

  async _ensureAccuDrawLoaded() {
        if (!this.app) return null;
        if (!this._accuDrawSlice && typeof this.app.loadAccuDraw === 'function') {
          const cy = this.truckBuilder.params.flippedForPhoto ? 0.036 : 0.044;
          this._accuDrawSlice = await this.app.loadAccuDraw({
            size: 0.04,
            center: [0, cy, 0.004],
            initialPlane: 'top',
            units: 'mm',
            autoShowUi: true,
            showUi: false,
            keyboard: true,
            snapping: true,
            active: false,
            pauseKeyboardWhenInactive: false,
            viewMode: 'smart-background',
            wheelZoomMode: 'always',
            wheelZoomWhenInactive: false,
            currentColor: this.layerState.sketchColor,
            lineWidth: this.layerState.sketchLineWidth,
            commandControlValue: this.layerState.filletRadiusMM * 0.001,
            keyboardContainer: this._stage3dEl,
            extraContainers: this.controlsDialog?.element ? [this.controlsDialog.element] : [],
            formatWorldPointForDisplay: (pt) => this._worldToTruckMM(pt),
            onBeforeActivateAccuDraw: () => {
              if (this._manipulator) {
                try { this._manipulator.dispose?.(); } catch (e) {}
                this._manipulator = null;
              }
            },
            onRequestManipulator: () => this._selectCadTool('manipulate'),
            onExportSketchJson: () => this._copySketchJsonForLlm(),
            onImportSketchJson: () => {
              const raw = window.prompt('Paste Sketch JSON (loads comparison overlay or truck params):');
              if (raw) this._loadSketchOrOverlayJson(raw, true);
            },
            onFourViewCapture: () => this._openFourViewInspector(),
            onSnapshotCapture: () => this.captureAlignmentPng(),
            onToolChange: (cmd) => {
              const adapter = this._accuDrawSlice?.adapter;
              if (!cmd) {
                if (this._activeCadTool !== 'manipulate') this._activeCadTool = 'orbit';
              } else {
                if (this._manipulator) {
                  try { this._manipulator.dispose?.(); } catch (e) {}
                  this._manipulator = null;
                }
                if (adapter?.commands) {
                  const match = Object.keys(adapter.commands).find(k => adapter.commands[k] === cmd);
                  if (match) this._activeCadTool = match;
                }
              }
              this._accuDrawPanel?.refresh();
              this._applyLayerAppearance();
            },
            onActiveChange: (isActive) => {
              if (!isActive && this._activeCadTool !== 'manipulate') {
                this._activeCadTool = 'orbit';
              }
              this._accuDrawPanel?.refresh();
              this._applyLayerAppearance();
            }
          });

          const adapter = this._accuDrawSlice?.adapter;
          if (adapter) {
            adapter.onOpenMidiPanel = () => this._openMidiPanel();
          }

          if (adapter?.keyScope) {
            adapter.keyScope.addKeyCommand('view', 'depth', 'set view depth at cursor/truck', (type) => {
              if (type === 'command') {
                this.setViewDepthAtCursor();
                return 'View Depth Set';
              }
              if (type === 'queryactive') return true;
            });
            adapter.keyScope.addKeyCommand('view', 'oscillate', 'toggle camera wobble', (type) => {
              if (type === 'command') {
                this._viewSettings.oscillationEnabled = !this._viewSettings.oscillationEnabled;
                if (this._renderAdvViewControls) this._renderAdvViewControls();
                return this._viewSettings.oscillationEnabled ? 'Wobble ON' : 'Wobble OFF';
              }
              if (type === 'queryactive') return true;
              if (type === 'querystate') return Boolean(this._viewSettings.oscillationEnabled);
            });
            adapter.keyScope.addKeyCommand('view', 'center', 'frame truck', (type) => {
              if (type === 'command') {
                this.flyToTarget(this.rootGroup);
                return 'Framed Truck';
              }
              if (type === 'queryactive') return true;
            });
            adapter.keyScope.addKeyCommand('&export', '&wire+const', 'EW: Wireframe outer surfaces + show construction/midline', (type) => {
              if (type === 'command') {
                this._syncLayerManager();
                this.layerManager?.applyPreset('wire-construction');
                return 'Wireframe + Construction';
              }
              if (type === 'queryactive') return Boolean(this.layerManager);
            });
            adapter.keyScope.addKeyCommand('&export', '&xray+mid', 'EX: X-Ray surfaces + highlight midline', (type) => {
              if (type === 'command') {
                this._syncLayerManager();
                this.layerManager?.applyPreset('xray-midline');
                return 'X-Ray + Midline';
              }
              if (type === 'queryactive') return Boolean(this.layerManager);
            });
            adapter.keyScope.addKeyCommand('&export', '&midline toggle', 'EM: Toggle X=0 Midline plane & profile', (type) => {
              if (type === 'command' && this.layerManager) {
                const cur = this.layerManager.getLayer('midline');
                if (cur) {
                  this.layerManager.setLayerState('midline', { visible: !cur.visible });
                  return !cur.visible ? 'Midline ON' : 'Midline OFF';
                }
              }
              if (type === 'queryactive') return Boolean(this.layerManager?.getLayer('midline'));
            });
          }

          this._syncLayerManager();

          if (localStorage.getItem('midi-controller-enabled') === 'true' && typeof globalThis.CadModules !== 'undefined') {
            globalThis.CadModules.attachMidiBridge(this._accuDrawSlice, {
              autoConnect: true,
              onColorChange: (hex) => { this.layerState.sketchColor = hex; },
              onLineWidthChange: (w) => { this.layerState.sketchLineWidth = w; },
              onRadiusChange: (mmVal) => { this.layerState.filletRadiusMM = mmVal; },
              onSetModelOpacity: (op) => {
                this.layerManager?.setLayerState('surfaces', { opacity: op });
              }
            }).catch(() => {});
          }
        }
        this._cadToolsLoaded = true;
        return this._accuDrawSlice;
      }

  async _selectCadTool(toolId) {
      this._activeCadTool = toolId || 'orbit';

      if (this._activeCadTool !== 'manipulate' && this._manipulator) {
        try { this._manipulator.dispose?.(); } catch (e) {}
        this._manipulator = null;
      }

      if (this._activeCadTool === 'orbit') {
        if (this._accuDrawSlice && typeof this._accuDrawSlice.setTool === 'function') {
          try { await this._accuDrawSlice.setTool('orbit'); } catch (e) {}
        }
        if (this.app?.controls) this.app.controls.enabled = true;
        this._accuDrawPanel?.refresh();
        return;
      }

      if (this._activeCadTool === 'manipulate') {
        if (this._accuDrawSlice && typeof this._accuDrawSlice.setTool === 'function') {
          try { await this._accuDrawSlice.setTool('orbit'); } catch (e) {}
        }
        await this._ensureManipulatorLoaded();
        const target = this.intersected?.isMesh ? this.intersected : (this.rootGroup || this.meshes[0]);
        if (target && typeof globalThis.AccuDrawManipulator !== 'undefined') {
          const threeCtx = {
            THREE: this.app.THREE,
            scene: this.app.scene,
            camera: this.app.camera,
            renderer: this.app.renderer,
            controls: this.app.controls
          };
          this._manipulator = globalThis.AccuDrawManipulator.attach(threeCtx, target, {
            hudTitle: target.userData?.partName || target.name || 'Truck Part',
            discRadius: 0.045,
            dialRadius: 0.06,
            onDismiss: () => {
              this._manipulator = null;
              this._activeCadTool = 'orbit';
              this._accuDrawPanel?.refresh();
            }
          });
        }
        this._accuDrawPanel?.refresh();
        return;
      }

      await this._ensureAccuDrawLoaded();
      if (this._accuDrawSlice) {
        this._accuDrawSlice.setColor(this.layerState.sketchColor);
        this._accuDrawSlice.setLineWidth(this.layerState.sketchLineWidth);
        if (this._accuDrawSlice.adapter) {
          this._accuDrawSlice.adapter.commandControlValue = this.layerState.filletRadiusMM * 0.001;
        }
        if (typeof this._accuDrawSlice.loadTool === 'function') {
          await this._accuDrawSlice.loadTool(this._activeCadTool, true);
        }
        this._accuDrawPanel?.refresh();
        this._stage3dEl?.focus?.();
      }
    }
  async _ensureManipulatorLoaded() {
    if (typeof ThreeJSLoader !== 'undefined' && typeof ThreeJSLoader.loadScript === 'function') {
      const resolve = (p) => (typeof LunoLoader !== 'undefined' ? LunoLoader.resolveScriptUrl(p) : '/' + p);
      if (typeof globalThis.AccuDrawManipulator === 'undefined') {
        await ThreeJSLoader.loadScript(resolve('Library/AccuDrawManipulator.js'));
      }
    }
  }

  async _ensureAdvancedViewLoaded() {
      if (this._advancedViewLoaded || !this.app) return true;

      if (typeof LunoLoader !== 'undefined' && typeof LunoLoader.lazyLoad === 'function') {
        const toLoad = [];
        if (typeof globalThis.ViewDepth3D === 'undefined') toLoad.push('Library/ViewDepth3D.js');
        if (typeof globalThis.CameraViewTools === 'undefined') toLoad.push('Library/CameraViewTools.js');
        if (toLoad.length > 0) await LunoLoader.lazyLoad(toLoad);
      }

      const domEl = this.app.renderer?.domElement;
      if (domEl && typeof globalThis.ViewDepth3D !== 'undefined') {
        this._cursorZoomCleanup = globalThis.ViewDepth3D.attachCursorZoom(domEl, {
          THREE: this.app.THREE,
          camera: this.app.camera,
          controls: this.app.controls,
          minDepth: 0.03,
          canZoom: () => this.activeView === 'stage' && !this._accuDrawSlice?.isActive?.()
        });
        this._cleanupFns.push(() => {
          if (this._cursorZoomCleanup) {
            this._cursorZoomCleanup();
            this._cursorZoomCleanup = null;
          }
        });
      }

      if (typeof globalThis.CameraViewTools !== 'undefined') {
        this._wobbleCleanup = globalThis.CameraViewTools.installCameraWobble(
          this.app.THREE,
          this.app.camera,
          this.app.controls,
          {
            getActiveManipulator: () => this._manipulator,
            getSettings: () => this._viewSettings
          }
        );
        this._cleanupFns.push(() => {
          if (this._wobbleCleanup) {
            this._wobbleCleanup();
            this._wobbleCleanup = null;
          }
        });
      }

      this._advancedViewLoaded = true;
      return true;
    }
  setViewDepthAtCursor() {
    if (!this.app || typeof globalThis.ViewDepth3D === 'undefined') return null;
    let pt = null;
    if (this.app.raycaster && this.pointer) {
      this.app.raycaster.setFromCamera(this.pointer, this.app.camera);
      const hits = this.app.raycaster.intersectObjects(this.meshes.filter(o => o && o.visible), false);
      if (hits.length > 0) pt = hits[0].point;
    }
    if (!pt) {
      const lp = this._accuDrawSlice?.adapter?.getLastWorldPoint?.();
      if (lp) pt = lp;
    }
    if (!pt) {
      const cy = this.truckBuilder.params.flippedForPhoto ? 0.036 : 0.044;
      pt = [0, cy, 0.004];
    }
    const res = globalThis.ViewDepth3D.setViewDepth(pt, {
      camera: this.app.camera,
      controls: this.app.controls,
      minDepth: 0.03
    });
    this._setStatus('View depth plane anchored to point.');
    return res;
  }

  flyToTarget(targetObj) {
    if (!this.app || !targetObj || typeof globalThis.CameraViewTools === 'undefined') return null;
    const res = globalThis.CameraViewTools.flyToObject(
      this.app.THREE,
      this.app.camera,
      this.app.controls,
      targetObj,
      { durationMs: 600, circleAround: false }
    );
    if (res && res.flyState) {
      this._flyState = res.flyState;
    }
    return res;
  }

  // =========================================================================
  // SKETCH LAYER <-> MILLIMETER JSON EXPORT / IMPORT (HUMAN <-> LLM)
  // =========================================================================
  _worldToTruckMM(pt) {
    const p = this.truckBuilder.params;
    const x = pt[0] * 1000;
    const y = pt[1] * 1000;
    const z = (pt[2] || 0) * 1000;
    if (p.flippedForPhoto) {
      return [Number(x.toFixed(2)), Number(y.toFixed(2)), Number(z.toFixed(2))];
    }
    const totalH = p.axleHeight + p.wheelDiameter * 0.5;
    return [Number((-x).toFixed(2)), Number((totalH - y).toFixed(2)), Number(z.toFixed(2))];
  }

  _truckMMToWorld(mmPt) {
    const p = this.truckBuilder.params;
    const x = (mmPt[0] || 0) * 0.001;
    const y = (mmPt[1] || 0) * 0.001;
    const z = (mmPt[2] || 0) * 0.001;
    if (p.flippedForPhoto) {
      return [x, y, z];
    }
    const totalH = (p.axleHeight + p.wheelDiameter * 0.5) * 0.001;
    return [-x, totalH - y, z];
  }

  exportSketchPayload() {
      if (typeof globalThis.CadSketchBridge !== 'undefined') {
        return globalThis.CadSketchBridge.exportPayload(this._accuDrawSlice || { cadElements: [] }, {
          format: 'skateboard-sketch-v2',
          units: 'mm',
          coordinateFrame: 'TruckBlockout_Local_MM (X=axle, Y=height from deck baseplate, Z=+nose)',
          worldToLocal: (pt) => this._worldToTruckMM(pt),
          meta: { truckParams: this.truckBuilder.getGeometrySummary() }
        });
      }
      return {
        format: 'skateboard-sketch-v2',
        units: 'mm',
        truckParams: this.truckBuilder.getGeometrySummary(),
        elements: []
      };
    }

  async _loadSketchOrOverlayJson(rawText, asOverlayOnly = false) {
        let parsed;
        try {
          parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
        } catch (e) {
          this._setStatus('Invalid Sketch JSON: ' + e.message);
          return false;
        }

        if (parsed && !Array.isArray(parsed.elements) && (parsed.axleHeight !== undefined || parsed.kingpinAngleDeg !== undefined)) {
          this.truckBuilder.updateParams(parsed);
          Object.entries(parsed).forEach(([k, v]) => {
            if (this._sliderBindings[k] && typeof v === 'number') this._sliderBindings[k].setValue(v);
          });
          this._rebuildTruck();
          this._setStatus('Applied TruckBlockout JSON parameters!');
          return true;
        }

        await this._ensureAccuDrawLoaded();
        if (typeof globalThis.CadSketchBridge === 'undefined') {
          this._setStatus('CadSketchBridge unavailable.');
          return false;
        }

        const res = await globalThis.CadSketchBridge.importPayload(this._accuDrawSlice, parsed, {
          units: parsed?.units || 'mm',
          localToWorld: (pt) => this._truckMMToWorld(pt),
          asOverlay: Boolean(asOverlayOnly),
          overlayGroup: this.comparisonGroup,
          defaultColor: this.layerState.sketchColor,
          lineWidth: this.layerState.sketchLineWidth
        });

        if (res.count === 0) {
          this._setStatus('No sketch elements found in JSON.');
          return false;
        }

        if (asOverlayOnly) {
          this.layerManager?.setLayerState('overlay', { visible: true });
        }
        this._applyLayerAppearance();
        this._setStatus(asOverlayOnly
          ? `Loaded ${res.count} overlay element(s) for comparison.`
          : `Loaded ${res.count} editable sketch element(s).`);
        return true;
      }
  // =========================================================================
  // CONTROLS DIALOG (ACCUDRAW + LAYERS + PHOTO-BEHIND + TRUCK MM SLIDERS)
  // =========================================================================
  toggleControlsDialog() {
    if (this.activeView !== 'stage') {
      this.switchView('stage');
    }
    if (this.controlsDialog && this.controlsDialog.element && this.controlsDialog.element.isConnected) {
      const isHidden = this.controlsDialog.element.style.display === 'none';
      this.controlsDialog.element.style.display = isHidden ? 'flex' : 'none';
      if (isHidden) this.controlsDialog.bringToFront();
      return;
    }
    this._openControlsDialog();
  }

  _makeSlider(label, min, max, step, value, unit, onInput, key = null) {
      const safeVal = Number.isFinite(Number(value)) ? Number(value) : (Number(min) || 0);
      const fmt = (num) => {
        const v = Number.isFinite(Number(num)) ? Number(num) : 0;
        return `${Number.isInteger(step) ? Math.round(v) : v.toFixed(step < 0.1 ? 2 : 1)}${unit}`;
      };
      const valEl = makeElement('span', { className: 'sk-slider-val' }, fmt(safeVal));
      const input = makeElement('input', {
        type: 'range',
        className: 'sk-range',
        min,
        max,
        step,
        value: safeVal,
        oninput: (e) => {
          const num = parseFloat(e.target.value);
          valEl.textContent = fmt(num);
          onInput(num);
        }
      });
      const binding = {
        el: makeElement('div', { className: 'sk-slider-row' }, [
          makeElement('div', { className: 'sk-slider-hdr' }, [
            makeElement('span', {}, label),
            valEl
          ]),
          input
        ]),
        setValue: (num) => {
          const v = Number.isFinite(Number(num)) ? Number(num) : safeVal;
          input.value = String(v);
          valEl.textContent = fmt(v);
        }
      };
      if (key) this._sliderBindings[key] = binding;
      return binding;
    }
  _makeCheckbox(id, label, checked, onChange) {
    const chk = makeElement('input', {
      type: 'checkbox',
      id,
      checked,
      onchange: (e) => onChange(e.target.checked)
    });
    return makeElement('label', { className: 'sk-chk-row', htmlFor: id }, [chk, label]);
  }

  _applyParamsFromJsonPrompt() {
    const raw = window.prompt('Paste Truck Geometry JSON or Sketch JSON:');
    if (!raw) return;
    this._loadSketchOrOverlayJson(raw, false);
  }

  _openControlsDialog() {
          const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
          const p = this.truckBuilder.params;
          const st = this.photoState;
          this._sliderBindings = {};

          const feedback = makeElement('div', { className: 'sk-status' }, 'Ready — B = No-Index • LMB+RMB = Snap (2x cycles behind / shows all)');
          this._feedbackEl = feedback;

          // --- Section 1: Shared Lego AccuDrawPanel (Tools, Planes, Layers & Wireframe, Sketch JSON) ---
          const cadSlot = makeElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } });
          const renderCadControls = () => {
            cadSlot.innerHTML = '';
            if (!this._cadToolsLoaded || typeof globalThis.AccuDrawPanel === 'undefined') {
              cadSlot.appendChild(makeElement('button', {
                className: 'sk-btn-sm primary',
                onclick: async () => {
                  this._setStatus('Loading AccuDraw & CAD Layers...');
                  await this._ensureAccuDrawLoaded();
                  renderCadControls();
                  this._setStatus('AccuDraw & Layers ready!');
                }
              }, '🧭 Load AccuDraw & CAD Studio'));
              return;
            }

            this._syncLayerManager();
            if (this._accuDrawPanel) {
              try { this._accuDrawPanel.destroy(); } catch (e) {}
            }
            this._accuDrawPanel = new globalThis.AccuDrawPanel(this._accuDrawSlice, {
              embedded: true,
              layerManager: this.layerManager,
              onToolSelect: (toolId) => this._selectCadTool(toolId),
              onExportSketch: () => this._copySketchJsonForLlm(),
              onImportSketch: () => {
                const raw = window.prompt('Paste Sketch JSON (to overlay or reload):');
                if (raw) this._loadSketchOrOverlayJson(raw, true);
              },
              onFourView: () => this._openFourViewInspector(),
              onSnapshot: () => this.captureAlignmentPng()
            });
            cadSlot.appendChild(this._accuDrawPanel.buildContentElement());

            const crossRow = makeElement('div', { className: 'sk-row' }, [
              makeElement('button', {
                className: 'sk-btn-sm primary',
                title: 'Slice X=0 midline cross-section through truck surface and copy +6 inches along board centerline as snappable CAD paths',
                onclick: () => this.extractMidlineCrossSection(6)
              }, '✂ X-Section (+6")'),
              makeElement('button', {
                className: 'sk-btn-sm',
                title: 'Slice X=0 midline cross-section directly on truck (0 offset)',
                onclick: () => this.extractMidlineCrossSection(0)
              }, '✂ On Truck'),
              makeElement('button', {
                className: 'sk-btn-sm danger',
                onclick: () => {
                  this._accuDrawSlice?.clearElements?.();
                  while (this.comparisonGroup?.children.length) {
                    const ch = this.comparisonGroup.children.pop();
                    this.comparisonGroup.remove(ch);
                    this._disposeGroup(ch);
                  }
                  this._setStatus('Sketch & comparison overlay cleared.');
                }
              }, '🗑 Clear')
            ]);
            cadSlot.appendChild(crossRow);
          };
          this._renderCadControls = renderCadControls;
          renderCadControls();

          // --- Section 2: Truck Camera Views & Depth / Wobble ---
          const presetRow = makeElement('div', { className: 'sk-grid-tools' }, [
            { id: 'photo-angle', label: '📷 Photo' },
            { id: 'side', label: 'Side (X)' },
            { id: 'inner', label: 'Inner (Z)' },
            { id: 'top', label: 'Top (Y)' },
            { id: 'front', label: 'Front' },
            { id: 'iso', label: '3/4' }
          ].map(pr => makeElement('button', {
            className: 'sk-btn-sm',
            onclick: () => this.setCameraPreset(pr.id)
          }, pr.label)));

          const advViewSlot = makeElement('div', { className: 'sk-row' });
          const renderAdvViewControls = () => {
            advViewSlot.innerHTML = '';
            advViewSlot.append(
              makeElement('button', {
                className: 'sk-btn-sm',
                title: 'Set camera orbit depth plane to cursor/truck (Hotkey: V+D)',
                onclick: async () => {
                  await this._ensureAdvancedViewLoaded();
                  this.setViewDepthAtCursor();
                }
              }, '🎯 Depth (VD)'),
              makeElement('button', {
                className: 'sk-btn-sm' + (this._viewSettings.oscillationEnabled ? ' active' : ''),
                title: 'Toggle subtle 3D parallax camera wobble (Hotkey: V+O)',
                onclick: async () => {
                  await this._ensureAdvancedViewLoaded();
                  this._viewSettings.oscillationEnabled = !this._viewSettings.oscillationEnabled;
                  renderAdvViewControls();
                  this._setStatus(this._viewSettings.oscillationEnabled ? 'Camera wobble ON' : 'Camera wobble OFF');
                }
              }, this._viewSettings.oscillationEnabled ? '🌊 Wobble ON' : '🌊 Wobble'),
              makeElement('button', {
                className: 'sk-btn-sm',
                title: 'Smoothly frame the truck (Hotkey: V+C)',
                onclick: async () => {
                  await this._ensureAdvancedViewLoaded();
                  this.flyToTarget(this.rootGroup);
                }
              }, '✈️ Frame')
            );
          };
          this._renderAdvViewControls = renderAdvViewControls;
          renderAdvViewControls();

          const viewSection = makeElement('div', { className: 'sk-section' }, [
            makeElement('div', { className: 'sk-section-title' }, '📷 Camera Views & Orientation'),
            makeElement('div', { className: 'sk-row' }, [
              this._makeCheckbox('sk-flip-photo', 'Flipped', p.flippedForPhoto, (checked) => {
                this.truckBuilder.updateParams({ flippedForPhoto: checked });
                this._rebuildTruck();
                this.setCameraPreset('photo-angle');
              }),
              this._makeCheckbox('sk-deck-guide', 'Deck Guide', p.showDeckGuide, (checked) => {
                this.truckBuilder.updateParams({ showDeckGuide: checked });
                this._rebuildTruck();
              })
            ]),
            presetRow,
            advViewSlot,
            this._makeSlider('Camera FOV', 18, 70, 1, st.fov ?? 60, '°', (v) => {
              st.fov = v;
              if (this.app?.camera) {
                this.app.camera.fov = v;
                this.app.camera.updateProjectionMatrix();
              }
            }).el
          ]);

          // --- Section 3: Photo-Behind Alignment (Collapsible) ---
          const photoFileInput = makeElement('input', {
            type: 'file',
            accept: 'image/*',
            style: { display: 'none' },
            onchange: (e) => {
              const f = e.target.files?.[0];
              if (f) this._loadReferenceImageFile(f);
              e.target.value = '';
            }
          });

          const layerBtns = [];
          const setPhotoLayer = (layer) => {
            st.layer = layer;
            this._applyPhotoOverlayTransform();
            layerBtns.forEach(b => b.el.classList.toggle('active', b.layer === layer));
            this._setStatus(layer === 'behind' ? 'Photo BEHIND 3D' : 'Photo OVER 3D');
          };
          [
            { layer: 'behind', label: 'Behind 3D' },
            { layer: 'over', label: 'Over 3D' }
          ].forEach(it => {
            const el = makeElement('button', {
              className: 'sk-btn-sm' + (st.layer === it.layer ? ' active' : ''),
              onclick: () => setPhotoLayer(it.layer)
            }, it.label);
            layerBtns.push({ layer: it.layer, el });
          });

          const photoDetails = makeElement('details', { className: 'sk-details' }, [
            makeElement('summary', {}, '▸ 🖼 Reference Photo Alignment (Drop / Ctrl+V)'),
            makeElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '5px' } }, [
              photoFileInput,
              makeElement('div', { className: 'sk-row' }, [
                makeElement('button', { className: 'sk-btn-sm primary', onclick: () => photoFileInput.click() }, '📂 Load Photo'),
                ...layerBtns.map(b => b.el),
                makeElement('button', { className: 'sk-btn-sm danger', onclick: () => this._clearReferenceImage() }, 'Clear')
              ]),
              this._makeSlider('Photo Opacity', 0, 100, 1, Math.round((st.opacity ?? 1) * 100), '%', (v) => {
                st.opacity = v / 100; this._applyPhotoOverlayTransform();
              }).el,
              this._makeSlider('Photo Scale', 40, 220, 1, Math.round((st.scale ?? 1) * 100), '%', (v) => {
                st.scale = v / 100; this._applyPhotoOverlayTransform();
              }).el,
              this._makeSlider('Photo Rot', -45, 45, 0.5, st.rotation ?? 0, '°', (v) => {
                st.rotation = v; this._applyPhotoOverlayTransform();
              }).el,
              this._makeSlider('Photo X', -300, 300, 2, st.offsetX ?? 0, 'px', (v) => {
                st.offsetX = v; this._applyPhotoOverlayTransform();
              }).el,
              this._makeSlider('Photo Y', -300, 300, 2, st.offsetY ?? 0, 'px', (v) => {
                st.offsetY = v; this._applyPhotoOverlayTransform();
              }).el
            ])
          ]);
          const photoSection = makeElement('div', { className: 'sk-section' }, [photoDetails]);

          // --- Section 4: Ruckus Truck Parametric Tweaks (Collapsible) ---
          const bindParam = (key, label, min, max, step, unit) => {
            const s = this._makeSlider(label, min, max, step, p[key], unit, (v) => {
              this.truckBuilder.updateParams({ [key]: v });
              this._rebuildTruck();
            });
            this._sliderBindings[key] = s;
            return s.el;
          };

          const glbInput = makeElement('input', {
            type: 'file',
            accept: '.glb,.gltf',
            style: { display: 'none' },
            onchange: (e) => {
              const f = e.target.files?.[0];
              if (f) this._loadGLB(f, feedback);
              e.target.value = '';
            }
          });

          const paramDetails = makeElement('details', { className: 'sk-details' }, [
            makeElement('summary', {}, '▸ 🔧 Truck Millimeter Parameters & GLB'),
            makeElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '5px' } }, [
              bindParam('axleHeight', 'Axle Height', 36, 62, 0.5, 'mm'),
              bindParam('axleOffsetZ', 'Axle Offset Z', -5, 25, 0.5, 'mm'),
              bindParam('kingpinBaseZ', 'Kingpin Base Z', -32, 0, 0.5, 'mm'),
              bindParam('kingpinAngleDeg', 'Kingpin Angle', 0, 30, 0.5, '°'),
              bindParam('kingpinSeatH', 'Kingpin Seat H', 6, 22, 0.5, 'mm'),
              bindParam('pivotCupZ', 'Pivot Cup Z', 12, 34, 0.5, 'mm'),
              bindParam('pivotCupY', 'Pivot Cup Y', 10, 32, 0.5, 'mm'),
              bindParam('hangerWidth', 'Hanger Width', 105, 165, 1, 'mm'),
              bindParam('wheelDiameter', 'Wheel Dia', 48, 64, 1, 'mm'),
              glbInput,
              makeElement('div', { className: 'sk-row' }, [
                makeElement('button', {
                  className: 'sk-btn-sm',
                  onclick: () => {
                    const json = JSON.stringify(this.truckBuilder.getGeometrySummary(), null, 2);
                    navigator.clipboard?.writeText?.(json).then(
                      () => this._setStatus('Copied truck params JSON!'),
                      () => window.prompt('Truck params JSON:', json)
                    );
                  }
                }, '📋 Truck JSON'),
                makeElement('button', {
                  className: 'sk-btn-sm',
                  onclick: () => this._applyParamsFromJsonPrompt()
                }, '📥 Load JSON'),
                makeElement('button', {
                  className: 'sk-btn-sm',
                  onclick: () => glbInput.click()
                }, '📦 GLB')
              ])
            ])
          ]);
          const paramSection = makeElement('div', { className: 'sk-section' }, [paramDetails]);

          const content = makeElement('div', { className: 'sk-ctrl-group' }, [
            cadSlot,
            viewSection,
            photoSection,
            paramSection,
            feedback
          ]);

          const dlgW = isMobile ? Math.min(290, window.innerWidth - 16) : 306;
          const dlgH = Math.min(700, Math.max(380, window.innerHeight - 66));

          this.controlsDialog = UITools.makeDialog({
            env: this.env,
            title: '🛹 Ruckus CAD Studio',
            contentElement: content,
            size: [dlgW, dlgH],
            position: [isMobile ? 8 : 14, 56],
            onClose: () => {
              this.controlsDialog = null;
              if (this._controlsBtn) this._controlsBtn.classList.remove('active');
            }
          });

          if (this._accuDrawSlice?.addKeyboardContainer && this.controlsDialog?.element) {
            this._accuDrawSlice.addKeyboardContainer(this.controlsDialog.element);
          }

          if (this._controlsBtn) this._controlsBtn.classList.add('active');
        }
  // =========================================================================
  // VIEW SWITCHING & LIVING DOCS
  // =========================================================================
  async switchView(viewName) {
    this.activeView = viewName;
    const isDocs = viewName === 'docs';

    this._stageBtn.classList.toggle('active', !isDocs);
    this._docsBtn.classList.toggle('active', isDocs);

    this._stage3dEl.style.display = !isDocs ? 'block' : 'none';
    this._photoOverlayEl.style.display = !isDocs ? 'flex' : 'none';
    this._hudEl.style.display = (!isDocs && !this._uiHidden) ? 'block' : 'none';
    this._stageDocsEl.style.display = isDocs ? 'block' : 'none';

    if (this.controlsDialog?.element) {
      this.controlsDialog.element.style.display = (isDocs || this._uiHidden) ? 'none' : 'flex';
    }

    if (this._accuDrawSlice?.adapter?.keyScope) {
      this._accuDrawSlice.adapter.keyScope.setPaused(isDocs);
    }

    if (this.app) {
      this.app.isPaused = isDocs;
    }

    if (isDocs) {
      await this._ensureLivingDocsMounted();
    } else if (this.sidePanel?.isOpen) {
      this.sidePanel.close();
    }
  }

  async _ensureLivingDocsMounted() {
    if (this.reader) return;
    this._stageDocsEl.innerHTML = '<div style="padding:2rem;text-align:center;color:#00f2fe;font-family:monospace;">⚡ Loading Living Documentation Engine...</div>';

    if (typeof LunoLoader !== 'undefined') {
      if (typeof LunoLoader.ensureDocsLoaded === 'function') {
        await LunoLoader.ensureDocsLoaded();
      } else if (typeof LunoLoader.lazyLoad === 'function') {
        await LunoLoader.lazyLoad([
          'Library/SidePanel.js',
          'Library/CadPlanDataRegistry.js',
          'Library/SupabaseCommentsAdapter.js',
          'Library/CadPlanItemNotes.js',
          'Library/CadPlanDocumentEditor.js',
          'Library/CadPlanAardvark.js',
          'Library/DocumentReader.js'
        ]);
      }
    }

    this._stageDocsEl.innerHTML = '';
    if (typeof DocumentReader === 'undefined' || typeof SkateboardDocs === 'undefined') {
      this._stageDocsEl.innerHTML = '<div style="padding:1.5rem;color:#ff7b72;font-family:monospace;">DocumentReader unavailable.</div>';
      return;
    }

    const appName = this.meta?.name || 'Skateboard';
    this.reader = new DocumentReader({
      container: this._stageDocsEl,
      embedded: true,
      brandTitle: `${appName} Docs`,
      brandIcon: '🛹',
      dossierId: appName,
      pages: [{ id: 'overview', title: `📖 ${appName} Overview`, docClass: () => globalThis.SkateboardDocs }],
      itemNotes: globalThis.CadPlanItemNotes || null,
      itemNotesClass: globalThis.CadPlanItemNotes || null,
      editorClass: globalThis.CadPlanDocumentEditor || null
    });
    await this.reader.init();
  }

  // =========================================================================
  // DUAL-MODE LEGO 3D ASSET CONTRACT (Workshop / WorkshopAssets compatible)
  // =========================================================================
  buildInto(THREE, parentObj, opts = {}) {
    const builder = new TruckBlockout({
      flippedForPhoto: false,
      showDeckGuide: false,
      showAxes: false,
      renderMode: opts.renderMode || 'solid',
      wheelStyle: opts.wheelStyle || 'rim-circles'
    });
    const group = builder.build(THREE, { scale: opts.scale });
    if (parentObj) parentObj.add(group);
    if (typeof globalThis.ScenePropKit !== 'undefined') {
      globalThis.ScenePropKit.registerProp(group, {
        id: 'skateboard',
        label: 'Skateboard'
      });
    }
    return group;
  }

  static getAssetSpec() {
    return {
      id: 'skateboard',
      name: 'Skateboard',
      category: 'props',
      attachment: 'floor',
      seatable: true,
      supportSurfaces: [],
      defaultScale: 1.0,
      cameraHint: { dir: [0.65, 0.42, 0.62], orbitRad: 0 }
    };
  }

  static buildWirePreview(THREE, opts = {}) {
    const builder = new TruckBlockout({
      flippedForPhoto: false,
      showDeckGuide: false,
      showAxes: false,
      renderMode: 'lines',
      wheelStyle: 'two-circles'
    });
    return builder.build(THREE, { scale: opts.scale });
  }

  onResize(width, height) {
    if (this.app && typeof this.app.resize === 'function') {
      this.app.resize(width, height);
    }
  }

  destroy() {
      for (const fn of this._cleanupFns.splice(0)) {
        try { fn(); } catch (e) {}
      }
      this._cursorZoomCleanup = null;
      this._wobbleCleanup = null;
      this._flyState = null;

      if (this._accuDrawPanel) {
        try { this._accuDrawPanel.destroy(); } catch (e) {}
        this._accuDrawPanel = null;
      }
      if (this.layerManager) {
        try { this.layerManager.dispose(); } catch (e) {}
        this.layerManager = null;
      }
      if (this._manipulator) {
        try { this._manipulator.dispose?.(); } catch (e) {}
        this._manipulator = null;
      }
      if (this._accuDrawSlice) {
        try { this._accuDrawSlice.destroy?.(); } catch (e) {}
        this._accuDrawSlice = null;
      }
      if (this.controlsDialog?.close) {
        try { this.controlsDialog.close(); } catch (e) {}
        this.controlsDialog = null;
      }
      this.extraDialogs.forEach(d => { try { d.close(); } catch (e) {} });
      this.extraDialogs = [];
      if (this.reader?.destroy) {
        try { this.reader.destroy(); } catch (e) {}
        this.reader = null;
      }
      if (this.app?.destroy) {
        try { this.app.destroy(); } catch (e) {}
        this.app = null;
      }
      if (this.rootElement?.parentElement) {
        this.rootElement.parentElement.removeChild(this.rootElement);
      }
      this.rootElement = null;
      this.rootGroup = null;
      this.comparisonGroup = null;
      this.meshes = [];
      this.grid = null;
      this.intersected = null;
      this._cadToolsLoaded = false;
      this._advancedViewLoaded = false;
    }
  async _copySketchJsonForLlm() {
      if (typeof globalThis.CadSketchBridge !== 'undefined') {
        const res = await globalThis.CadSketchBridge.copyPayloadToClipboard(this._accuDrawSlice || { cadElements: [] }, {
          format: 'skateboard-sketch-v2',
          units: 'mm',
          coordinateFrame: 'TruckBlockout_Local_MM (X=axle, Y=height from deck baseplate, Z=+nose)',
          worldToLocal: (pt) => this._worldToTruckMM(pt),
          meta: { truckParams: this.truckBuilder.getGeometrySummary() },
          assetKey: 'skateboard:last_sketch_json',
          outboxTitle: 'Skateboard Truck Sketch (mm)'
        });
        if (res.copied) {
          this._setStatus(`Copied ${res.payload.elements.length} element(s) + ${res.payload.landmarks.length} landmarks (mm)!`);
        } else {
          window.prompt('Copy Sketch JSON:', res.json);
        }
        return res;
      }
      const payload = this.exportSketchPayload();
      const json = JSON.stringify(payload, null, 2);
      try { await navigator.clipboard.writeText(json); } catch (e) { window.prompt('Copy Sketch JSON:', json); }
      return { payload, json };
    }

  async _openFourViewInspector() {
      if (!this.app) return null;
      await this._ensureAccuDrawLoaded();
      if (typeof globalThis.CadSketchBridge !== 'undefined') {
        this._setStatus('Opening 4-View Orthographic & Wireframe Inspector...');
        return await globalThis.CadSketchBridge.openOrCaptureFourView(this.app, {
          target: this.app.controls?.target,
          targetRoot: this.app.scene
        });
      }
      return null;
    }

  async _openMidiPanel() {
      await this._ensureAccuDrawLoaded();
      if (!this._accuDrawSlice || typeof globalThis.CadModules === 'undefined') return null;
      const bridge = await globalThis.CadModules.attachMidiBridge(this._accuDrawSlice, {
        autoConnect: false,
        onColorChange: (hex) => {
          this.layerState.sketchColor = hex;
        },
        onLineWidthChange: (w) => {
          this.layerState.sketchLineWidth = w;
        },
        onRadiusChange: (mmVal) => {
          this.layerState.filletRadiusMM = mmVal;
        },
        onSetModelOpacity: (op) => {
          this.layerState.modelOpacity = op;
          this._applyLayerAppearance();
        }
      });
      if (bridge) {
        await bridge.openPanel();
        this._setStatus('MIDI Surface ready — click Learn & twist any knob/fader!');
      }
      return bridge;
    }

  _syncLayerManager() {
      if (!this.layerManager && typeof globalThis.CadLayerManager !== 'undefined' && this.app) {
        this.layerManager = new globalThis.CadLayerManager({
          THREE: this.app.THREE,
          scene: this.app.scene,
          accuDrawSlice: this._accuDrawSlice
        });
      }
      if (!this.layerManager) return;

      this.layerManager.setScene(this.app.scene, this.app.THREE);
      if (this._accuDrawSlice) this.layerManager.setAccuDrawSlice(this._accuDrawSlice);

      const specs = TruckBlockout.getLayerSpecs();
      specs.forEach((spec, idx) => {
        const existing = this.layerManager.getLayer(spec.id);
        this.layerManager.registerLayer(spec.id, {
          ...spec,
          order: idx * 10,
          ...(existing ? { visible: existing.visible, mode: existing.mode, opacity: existing.opacity } : {}),
          roots: this.rootGroup ? [this.rootGroup] : []
        });
      });

      const skExisting = this.layerManager.getLayer('sketch');
      this.layerManager.registerLayer('sketch', {
        label: 'My Sketch (AccuDraw)',
        order: 60,
        kind: 'sketch',
        allowMode: false,
        visible: skExisting ? skExisting.visible : true,
        opacity: skExisting ? skExisting.opacity : 1.0
      });

      if (this.comparisonGroup) {
        this.comparisonGroup.userData.cadLayer = 'overlay';
        const ovExisting = this.layerManager.getLayer('overlay');
        this.layerManager.registerLayer('overlay', {
          label: 'Comparison Overlay',
          order: 70,
          kind: 'scene',
          allowMode: false,
          wireColor: 0xff5e7e,
          visible: ovExisting ? ovExisting.visible : true,
          opacity: ovExisting ? ovExisting.opacity : 1.0,
          roots: [this.comparisonGroup]
        });
      }

      this.layerManager.applyAll();
      if (this._accuDrawPanel) {
        this._accuDrawPanel.setLayerManager(this.layerManager);
      }
    }

  async extractMidlineCrossSection(offsetInches = 6) {
      if (!this.rootGroup || !this.app?.THREE) return null;
      await this._ensureAccuDrawLoaded();
      if (typeof globalThis.MeshCrossSection === 'undefined') {
        this._setStatus('MeshCrossSection module unavailable.');
        return null;
      }
      const offsetMeters = offsetInches * 0.0254;
      const res = await globalThis.MeshCrossSection.spawnSliceIntoAccuDraw(this._accuDrawSlice, this.rootGroup, {
        planeNormal: [1, 0, 0],
        planePoint: [0, 0, 0],
        offset: [0, 0, offsetMeters],
        includeLayers: ['surfaces', 'hardware'],
        targetLayer: 'sketch',
        lineWidth: this.layerState.sketchLineWidth
      });
      this._applyLayerAppearance();
      const locTxt = offsetInches === 0 ? 'on truck X=0' : `${offsetInches > 0 ? '+' : ''}${offsetInches}" (${(offsetMeters * 1000).toFixed(1)}mm Z)`;
      this._setStatus(`Sliced ${res.count} X=0 cross-section path(s) ${locTxt} — every vertex is natively snappable!`);
      return res;
    }
}

globalThis.Skateboard = Skateboard;
if (typeof module !== 'undefined' && module.exports) module.exports = Skateboard;