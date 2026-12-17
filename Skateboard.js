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

              // 3D state — Class-A Analytical Quad-Loft Baseplate + Steerable Hanger Skin!
              this.app = null;
              this.assemblyMode = 'truck'; // 'truck' | 'full'
              this.truckBuilder = new TruckBlockout({
                flippedForPhoto: true,
                baseplateStyle: 'parametric',
                hangerStyle: 'parametric',
                showHanger: true
              });
              this.deckBuilder = new SkateboardDeckBuilder();
              this._fullBoardBundle = null;
              this.meshes = [];
              this.grid = null;
              this.loadedModel = null;
              this.envEnabled = true;
              this.raycastingEnabled = true;
              this.intersected = null;

              // 4-View Orthographic Blueprint + Camera Projection state (Expanded with Top View ABOVE!)
              this.blueprintGroup = null;
              this._blueprintParsed = null;
              this._blueprintCalibration = null;
              this.blueprintEnabled = true;
              this.blueprintMode = 'cage';
              this.blueprintSpreadMM = 85;
              this.isOrthoCamera = false;
              this._perspCamera = null;
              this._orthoCamera = null;

              // Shared Lego Layer Manager & Sketch Appearance
              this.layerManager = null;
              this._accuDrawPanel = null;
              this.layerState = {
                sketchColor: '#00ff88',
                sketchLineWidth: 3,
                filletRadiusMM: 0
              };
              this.comparisonGroup = null;

              // Lazy AccuDraw / Manipulator / View / MIDI Sculpt / Live Rack state
              this._accuDrawSlice = null;
              this._cadToolsLoaded = false;
              this._activeCadTool = 'orbit';
              this._manipulator = null;
              this._advancedViewLoaded = false;
              this._flyState = null;
              this._viewSettings = {
                oscillationEnabled: false,
                oscillationRadius: 0.085,
                oscillationSpeed: 0.42
              };
              this._wobbleCleanup = null;
              this._cursorZoomCleanup = null;
              this.midiSculpt = null;
              this.paramRack = null;
              this._renderMidiSculptControls = null;

              // Reference Photo state
              this.photoState = {
                dataUrl: null,
                fileName: '',
                visible: true,
                layer: 'behind',
                fit: 'contain',
                opacity: 1.0,
                scale: 1.0,
                offsetX: 0,
                offsetY: 0,
                rotation: 0,
                fov: 48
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
            .sk-select {
              flex: 1; padding: 4px 6px; border-radius: 6px; border: 1px solid #30363d;
              background: #161b22; color: #f0f6fc; font-size: 10.5px; font-weight: 600; cursor: pointer;
            }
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

          this._brandBadge = makeElement('span', { className: 'st-brand-badge' }, 'Ruckus Baseplate CAD');

          this._stageBtn = makeElement('button', {
            className: 'st-btn active',
            onclick: () => this.switchView('stage')
          }, '🛹 Stage');

          this._djBtn = makeElement('button', {
            className: 'st-btn',
            title: 'Open DJ-Tech MIX-101 2D SVG MIDI overlay (with Pop-Up 3D toggle)',
            onclick: async () => {
              if (this.activeView !== 'stage') await this.switchView('stage');
              await this._ensureMidiSculptReady();
              await this.midiSculpt.toggleDjSurface();
              this._djBtn.classList.toggle('active', Boolean(this.midiSculpt?.djActive));
            }
          }, '🎛️ DJ MIDI');

          this._rackBtn = makeElement('button', {
            className: 'st-btn',
            title: 'Open 10-Slider Color-Coded SVG Parameter Rack + MIDI Sync',
            onclick: async () => {
              if (this.activeView !== 'stage') await this.switchView('stage');
              if (this.paramRack?.dialog?.element?.isConnected) {
                const hidden = this.paramRack.dialog.element.style.display === 'none';
                this.paramRack.dialog.element.style.display = hidden ? 'flex' : 'none';
                if (hidden) this.paramRack.dialog.bringToFront?.();
                this._rackBtn.classList.toggle('active', hidden);
              } else {
                await this.openParamRack({ openDj: '2d' });
                this._rackBtn.classList.add('active');
              }
            }
          }, '🎚️ Rack');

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
              this._djBtn,
              this._rackBtn,
              this._captureBtn,
              this._controlsBtn,
              this._docsBtn
            ])
          ]);

          this._stage3dEl = makeElement('div', { className: 'st-stage-3d', tabIndex: 0 });
          this._photoImgEl = makeElement('img', { alt: 'Reference truck photo', style: { display: 'none' } });
          this._photoOverlayEl = makeElement('div', { className: 'sk-photo-overlay' }, [this._photoImgEl]);
          this._dropBannerEl = makeElement('div', { className: 'sk-stage-drop-banner' }, '📷 Drop truck photo here');
          this._hudEl = makeElement('div', { className: 'sk-hud' }, 'Loading 3D + Baseplate CAD...');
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

          // Lazy-boot AccuDraw + Advanced View + Expanded 4-View Blueprint + MidiSculpt3D right after first frame
          Promise.all([
            this._ensureAccuDrawLoaded(),
            this._ensureAdvancedViewLoaded()
          ]).then(async () => {
            if (this.blueprintEnabled && !this._blueprintParsed && typeof this._loadBlueprintIfNeeded === 'function') {
              await this._loadBlueprintIfNeeded();
            }
            await this._ensureMidiSculptReady();
            if (this._renderCadControls) this._renderCadControls();
            if (this._renderAdvViewControls) this._renderAdvViewControls();
            if (this._renderMidiSculptControls) this._renderMidiSculptControls();
            this._setStatus('Baseplate & Hanger CAD + 4-View SVG + 🎚️ SVG Rack & DJ MIDI ready!');
          }).catch((err) => {
            console.warn('[Skateboard] Background lazy tools warning:', err);
          });

          globalThis._activeStarterTemplate = this;
          globalThis._activeSkateboard = this;
          return this;
        }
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
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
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

      const isSpaceKey = (e) => e.code === 'Space' || e.key === ' ';
      const isTypingTarget = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

      const onKeyDown = (e) => {
        if (isTypingTarget(e.target)) return;

        if (isSpaceKey(e) && this.activeView === 'stage') {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!e.repeat && !this._spaceWobbleHeld) {
            this._spaceWobbleHeld = true;
            this._ensureAdvancedViewLoaded?.().then(() => {
              this._syncEffectiveWobble();
            });
          }
          return;
        }

        if (e.key === 'h' || e.key === 'H') {
          if (!this._accuDrawSlice?.isActive?.()) {
            this._toggleCleanScreenshotMode();
          }
        }
      };

      const onKeyUp = (e) => {
        if (isSpaceKey(e) && this._spaceWobbleHeld) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this._spaceWobbleHeld = false;
          this._syncEffectiveWobble();
        }
      };

      const onBlur = () => {
        if (this._spaceWobbleHeld) {
          this._spaceWobbleHeld = false;
          this._syncEffectiveWobble();
        }
      };

      wrap.addEventListener('dragenter', onDragEnter);
      wrap.addEventListener('dragover', onDragOver);
      wrap.addEventListener('dragleave', onDragLeave);
      wrap.addEventListener('drop', onDrop);
      window.addEventListener('paste', onPaste);
      window.addEventListener('keydown', onKeyDown, { capture: true });
      window.addEventListener('keyup', onKeyUp, { capture: true });
      window.addEventListener('blur', onBlur);

      this._cleanupFns.push(() => {
        wrap.removeEventListener('dragenter', onDragEnter);
        wrap.removeEventListener('dragover', onDragOver);
        wrap.removeEventListener('dragleave', onDragLeave);
        wrap.removeEventListener('drop', onDrop);
        window.removeEventListener('paste', onPaste);
        window.removeEventListener('keydown', onKeyDown, { capture: true });
        window.removeEventListener('keyup', onKeyUp, { capture: true });
        window.removeEventListener('blur', onBlur);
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
          cameraPos: { x: 0.42, y: 0.28, z: 0.52 },
          enableControls: true,
          useThickLines: true,
          useRaycaster: true,
          commonLoaders: true,
          lighting: true,
          alpha: true,
          preserveDrawingBuffer: true,
          environment: this.envEnabled
        });

        await this.app.init(this._stage3dEl);

        const THREE = this.app.THREE;
        this.app.scene.background = null;
        this.app.renderer.setClearColor(0x000000, 0);

        if (this.app.camera) {
          this.app.camera.near = 0.002;
          this.app.camera.far = 25;
          this.app.camera.fov = this.photoState.fov;
          this.app.camera.updateProjectionMatrix();
          this._perspCamera = this.app.camera;
        }
        if (this.app.controls) {
          this.app.controls.target.set(0, 0.06, 0);
          this.app.controls.minDistance = 0.04;
          this.app.controls.maxDistance = 3.0;
          this.app.controls.enableDamping = true;
          this.app.controls.update();
        }

        this.grid = new THREE.GridHelper(1.2, 48, 0x00f2fe, 0x21262d);
        this.grid.position.y = -0.001;
        this.grid.userData.isPickable = false;
        this.grid.visible = true;
        this.app.scene.add(this.grid);

        this.comparisonGroup = new THREE.Group();
        this.comparisonGroup.name = 'SkateboardComparisonOverlay';
        this.app.scene.add(this.comparisonGroup);

        this._rebuildTruck();
        this.setCameraPreset(this.assemblyMode === 'full' ? 'iso' : 'front-truck');
        this._setupRaycasting();

        // Clean live-control API + RUN: CLIENT DSL for instant 10-slider MIDI racks & 3D control
        this.api = {
          getSummary: () => ({
            assemblyMode: this.assemblyMode,
            isOrthoCamera: this.isOrthoCamera,
            steerAngleDeg: this.truckBuilder.steerAngleDeg || 0,
            blueprint: { enabled: this.blueprintEnabled, mode: this.blueprintMode, spreadMM: this.blueprintSpreadMM },
            truckParams: this.truckBuilder.getGeometrySummary(),
            deckParams: { ...this.deckBuilder.params },
            midiSculpt: this.midiSculpt ? {
              djActive: this.midiSculpt.djActive,
              djViewMode: this.midiSculpt.djViewMode,
              depthMode: this.midiSculpt.depthMode,
              feedbackMode: this.midiSculpt.feedbackMode,
              depthOffsetMM: this.midiSculpt.depthOffsetMM,
              mirrorX: this.midiSculpt.mirrorX,
              wobbleEnabled: this.midiSculpt.isWobbleEnabled(),
              wobbleAmp: this.midiSculpt.wobbleAmp
            } : null,
            rackSliders: this.paramRack ? this.paramRack.sliders.map(s => ({ id: s.id, label: s.label, value: s.value, midi: s.midiControl, color: s.color })) : [],
            layers: this.layerManager ? this.layerManager.getLayers().map(l => ({ id: l.id, visible: l.visible, mode: l.mode, opacity: l.opacity })) : [],
            partsCount: this.layerManager ? this.layerManager.getParts().length : 0,
            sketchCount: (this._accuDrawSlice?.adapter?.cadElements || []).filter(e => !e.isTemporary).length
          }),
          setSteerAngle: (deg) => this.truckBuilder.setSteerAngle(deg),
          setAssemblyMode: (mode) => {
            this.assemblyMode = mode === 'truck' ? 'truck' : 'full';
            this._rebuildTruck();
            this.setCameraPreset(this.assemblyMode === 'full' ? 'iso' : 'front-truck');
            return this.api.getSummary();
          },
          setCamera: (preset) => {
            this.setCameraPreset(preset);
            return { preset, isOrthoCamera: this.isOrthoCamera };
          },
          setLayer: (layerId, state) => {
            this._syncLayerManager();
            return this.layerManager?.setLayerState(layerId, state) || null;
          },
          applyPreset: (presetId) => {
            this._syncLayerManager();
            return this.layerManager?.applyPreset(presetId) || null;
          },
          updateTruckParams: (patch) => {
            this.truckBuilder.updateParams(patch);
            this._rebuildTruck();
            return this.truckBuilder.getGeometrySummary();
          },
          updateDeckParams: (patch) => {
            this.deckBuilder.updateParams(patch);
            this._rebuildTruck();
            return { ...this.deckBuilder.params };
          },
          openDj: async (mode = '2d') => {
            await this._ensureMidiSculptReady();
            return await this.midiSculpt?.openDjSurface(mode);
          },
          showRack: async (spec = {}) => await this.openParamRack(spec),
          closeRack: () => this.paramRack?.destroy(),
          setWobble: async (on, amp, spd) => {
            await this._ensureMidiSculptReady();
            return await this.midiSculpt?.setWobble(on, amp, spd);
          },
          setFeedbackMode: (m) => this.midiSculpt?.setFeedbackMode(m),
          setDepthMode: (m) => this.midiSculpt?.setDepthMode(m),
          saveOfficialCurves: () => this.midiSculpt?.saveOfficialCurves(),
          exportSketch: () => this.exportSketchPayload(),
          importSketch: (json, asOverlay = false) => this._loadSketchOrOverlayJson(json, asOverlay),
          extractCrossSection: (offsetInches = 6) => this.extractMidlineCrossSection(offsetInches)
        };

        globalThis.LunoLiveRack = {
          show: (spec = {}) => this.openParamRack(spec),
          close: () => this.paramRack?.destroy(),
          openDj: (mode = '2d') => this.api.openDj(mode)
        };
      }
  _rebuildTruck() {
        if (!this.app?.THREE || !this.app?.scene) return;
        if (this.rootGroup) {
          this.app.scene.remove(this.rootGroup);
          this._disposeGroup(this.rootGroup);
          this.rootGroup = null;
          this._fullBoardBundle = null;
        }
        this.intersected = null;
        if (this.assemblyMode === 'full' && typeof SkateboardDeckBuilder !== 'undefined') {
          this._fullBoardBundle = this.deckBuilder.buildFullBoard(this.app.THREE, this.truckBuilder);
          this.rootGroup = this._fullBoardBundle.root;
          this.meshes = this._fullBoardBundle.meshes;
        } else {
          this.rootGroup = this.truckBuilder.build(this.app.THREE);
          this.meshes = this.truckBuilder.meshes;
        }
        this.app.scene.add(this.rootGroup);
        if (this.blueprintEnabled && this._blueprintParsed) {
          this._rebuildBlueprintGroup();
        }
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
          const p = this.truckBuilder.params;
          const isFlipped = p.flippedForPhoto;
          const isFull = this.assemblyMode === 'full';
          const totalH = (p.axleHeight + p.wheelDiameter * 0.5) * 0.001;
          const cy = isFlipped ? 0.038 : (isFull ? totalH * 0.55 : 0.044);
          const frontZ = isFull ? (this._fullBoardBundle?.truckCenterZ || 204.79) * 0.001 : 0.002;
          const spreadM = this.blueprintEnabled ? (this.blueprintSpreadMM || 0) * 0.001 : 0;
          const t = this.app.controls.target;
          const c = this.app.camera.position;

          if (preset === 'front-truck') {
            t.set(0, cy, frontZ);
            const d = 0.22 + spreadM * 0.8;
            c.set(d, cy + d * 0.5, frontZ + d * 0.85);
          } else if (preset === 'photo-angle') {
            t.set(0, cy, frontZ);
            c.set(0.18, cy + 0.085, frontZ - 0.17);
          } else if (preset === 'top') {
            t.set(0, cy, isFull && !this.blueprintEnabled ? 0 : frontZ);
            c.set(0, cy + (isFull && !this.blueprintEnabled ? 0.88 : (0.36 + spreadM)), t.z + 0.0005);
          } else if (preset === 'side') {
            t.set(0, cy, isFull && !this.blueprintEnabled ? 0 : frontZ);
            const sideDist = (isFull && !this.blueprintEnabled) ? 0.82 : (0.38 + spreadM * 1.15);
            c.set(sideDist, cy, t.z);
          } else if (preset === 'back') {
            t.set(0, cy, frontZ);
            c.set(0, cy, frontZ - (0.38 + spreadM * 1.15));
          } else if (preset === 'front') {
            t.set(0, cy, frontZ);
            c.set(0, cy, frontZ + (0.38 + spreadM * 1.15));
          } else {
            t.set(0, cy, isFull ? 0 : 0.002);
            const span = (isFull ? 0.48 : 0.24) + spreadM * 0.7;
            c.set(span, cy + span * 0.62, span * 1.15);
          }
          this.app.controls.update();

          if (this.isOrthoCamera && this._orthoCamera && this._stage3dEl) {
            const halfH = isFull && !this.blueprintEnabled && (preset === 'iso' || preset === 'top' || preset === 'side')
              ? 0.46
              : Math.max(0.085, 0.12 + spreadM * 0.25);
            const aspect = (this._stage3dEl.clientWidth || 800) / Math.max(1, this._stage3dEl.clientHeight || 600);
            this._orthoCamera.left = -halfH * aspect;
            this._orthoCamera.right = halfH * aspect;
            this._orthoCamera.top = halfH;
            this._orthoCamera.bottom = -halfH;
            this._orthoCamera.zoom = 1;
            this._orthoCamera.updateProjectionMatrix();
          }

          this._accuDrawSlice?.adapter?.refreshMousePosition?.();
          this._setStatus(`Camera preset: ${preset}${this.isOrthoCamera ? ' [ORTHO]' : ''}`);
        }

  _setupRaycasting() {
        if (!this.app || !this.app.raycaster) return;
        const THREE = this.app.THREE;
        this.pointer = new THREE.Vector2(-9, -9);

        const onPointerMove = (event) => {
          if (this._accuDrawSlice?.adapter) {
            this._accuDrawSlice.adapter._lastMousePosition = { clientX: event.clientX, clientY: event.clientY };
          }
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

          if (this._plasmaShowreel?.active) {
            this._plasmaShowreel.step(dtMs / 1000);
          }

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

          const wobbleSpinning = Boolean(this._viewSettings?.oscillationEnabled || this.app.controls?._isWobbleActive?.());
          if (this.app.controls?._accuCadPaused && wobbleSpinning) {
            this.app.controls.update();
          }

          if (this._manipulator && typeof this._manipulator.update === 'function') {
            this._manipulator.update(dtMs / 1000);
          }

          if (!this._plasmaShowreel?.active) {
            this._updateRaycasting();
          }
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

      // Cursor-centered View Wobble: when hovering a 3D point on the truck while wobble is active,
      // keep that exact 3D point as the wobble pivot so it never drifts under your cursor!
      if (hits.length > 0 && this._viewSettings?.oscillationEnabled && this.app?.controls) {
        if (!this.app.controls._stickyWobblePivot) {
          this.app.controls._stickyWobblePivot = hits[0].point.clone();
        } else {
          this.app.controls._stickyWobblePivot.copy(hits[0].point);
        }
      }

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
              adapter.onViewModeEscape = () => this._selectCadTool('orbit');
            }

            if (typeof globalThis.SoftLine3DCommand !== 'undefined') {
              this._accuDrawSlice.registerCustomCommand('softline', globalThis.SoftLine3DCommand, {
                hotkey: '&create',
                subkey: '&3',
                desc: 'C+3: SoftLine 3D (Z-Pull Box Face + Tentative Snap + Reset)',
                activate: false
              });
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
            await this._ensureMidiSculptReady();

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
  async _selectCadTool(toolId, targetOverride = null) {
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
            const overrideObj = targetOverride?.part?.object
              || targetOverride?.element?.threejsObject
              || (targetOverride?.isObject3D ? targetOverride : null);
            const target = overrideObj
              || (this.intersected?.isMesh ? this.intersected : null)
              || this.rootGroup
              || this.meshes[0];
            if (target && typeof globalThis.AccuDrawManipulator !== 'undefined') {
              const threeCtx = {
                THREE: this.app.THREE,
                scene: this.app.scene,
                camera: this.app.camera,
                renderer: this.app.renderer,
                controls: this.app.controls
              };
              const hudTitle = targetOverride?.part?.label
                || targetOverride?.element?.name
                || targetOverride?.element?.label
                || target.userData?.partName
                || target.name
                || 'Truck Part';
              this._manipulator = globalThis.AccuDrawManipulator.attach(threeCtx, target, {
                hudTitle,
                discRadius: 0.045,
                dialRadius: 0.06,
                autoFlipAfterDrag: true,
                onDragEnd: () => {
                  this._accuDrawPanel?.refreshPartsAndMarkup?.();
                },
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
            if (this._activeCadTool === 'softline') {
              if (typeof globalThis.PathElement === 'undefined' && typeof this._accuDrawSlice.loadTool === 'function') {
                await this._accuDrawSlice.loadTool('path', false);
              }
              if (!this._accuDrawSlice.adapter.commands.softline && typeof globalThis.SoftLine3DCommand !== 'undefined') {
                this._accuDrawSlice.registerCustomCommand('softline', globalThis.SoftLine3DCommand, { activate: false });
              }
              this._accuDrawSlice.setColor(this.layerState.sketchColor);
              this._accuDrawSlice.setLineWidth(this.layerState.sketchLineWidth);
              this._accuDrawSlice.adapter.setCommandByName('softline');
              this._accuDrawPanel?.refresh();
              this._stage3dEl?.focus?.();
              return;
            }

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

  _worldToTruckMM(pt) {
      const p = this.truckBuilder.params;
      const x = pt[0] * 1000;
      const y = pt[1] * 1000;
      const zOffset = this.assemblyMode === 'full' ? (this._fullBoardBundle?.truckCenterZ || 0) : 0;
      const z = (pt[2] || 0) * 1000 - zOffset;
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
      const zOffset = this.assemblyMode === 'full' ? (this._fullBoardBundle?.truckCenterZ || 0) * 0.001 : 0;
      const z = (mmPt[2] || 0) * 0.001 + zOffset;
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

                const feedback = makeElement('div', { className: 'sk-status' }, 'Class-A Baseplate + Quad-Loft Hanger + 〰 SoftLine 3D + 🎚️ SVG Rack!');
                this._feedbackEl = feedback;

                const toggleOrthoCamera = (forceOrtho = null) => {
                  if (!this.app?.THREE || !this.app?.controls || !this._perspCamera) return;
                  const THREE = this.app.THREE;
                  const nextOrtho = forceOrtho !== null ? Boolean(forceOrtho) : !this.isOrthoCamera;
                  if (nextOrtho === this.isOrthoCamera) return;

                  const curCam = this.app.camera;
                  const target = this.app.controls.target.clone();
                  const pos = curCam.position.clone();
                  const w = Math.max(1, this._stage3dEl?.clientWidth || 800);
                  const h = Math.max(1, this._stage3dEl?.clientHeight || 600);
                  const aspect = w / h;

                  if (nextOrtho) {
                    const dist = Math.max(0.05, pos.distanceTo(target));
                    const halfH = dist * Math.tan(THREE.MathUtils.degToRad((this._perspCamera.fov || 50) * 0.5));
                    if (!this._orthoCamera) {
                      this._orthoCamera = new THREE.OrthographicCamera(-halfH * aspect, halfH * aspect, halfH, -halfH, 0.001, 25);
                    } else {
                      this._orthoCamera.left = -halfH * aspect;
                      this._orthoCamera.right = halfH * aspect;
                      this._orthoCamera.top = halfH;
                      this._orthoCamera.bottom = -halfH;
                      this._orthoCamera.zoom = 1;
                    }
                    this._orthoCamera.position.copy(pos);
                    this._orthoCamera.up.copy(curCam.up);
                    this._orthoCamera.lookAt(target);
                    this._orthoCamera.updateProjectionMatrix();
                    this.app.camera = this._orthoCamera;
                  } else {
                    this._perspCamera.position.copy(pos);
                    this._perspCamera.up.copy(curCam.up);
                    this._perspCamera.aspect = aspect;
                    this._perspCamera.lookAt(target);
                    this._perspCamera.updateProjectionMatrix();
                    this.app.camera = this._perspCamera;
                  }

                  this.isOrthoCamera = nextOrtho;
                  this.app.controls.object = this.app.camera;
                  this.app.controls.target.copy(target);
                  this.app.controls.update();
                  if (this._accuDrawSlice?.threeDView) {
                    this._accuDrawSlice.threeDView.camera = this.app.camera;
                    this._accuDrawSlice.accuDraw?.syncScaleToView?.(this.app.camera, true);
                  }
                  if (orthoBtn) {
                    orthoBtn.classList.toggle('active', this.isOrthoCamera);
                    orthoBtn.textContent = this.isOrthoCamera ? '📐 Ortho: ON' : '📐 Ortho Cam';
                  }
                  this._setStatus(this.isOrthoCamera ? 'Orthographic Camera ON (zero parallax!)' : 'Perspective Camera ON');
                };

                const snapCompassToBoardPlane = async (planePreset) => {
                  await this._ensureAccuDrawLoaded();
                  if (!this._accuDrawSlice) return;
                  const tp = this.truckBuilder.params;
                  const bParams = this.deckBuilder.params;
                  const MM = 0.001;
                  const totalH = (tp.axleHeight + tp.wheelDiameter * 0.5) * MM;
                  const isFlipped = tp.flippedForPhoto;
                  const frontZ = this.assemblyMode === 'full' ? (this._fullBoardBundle?.truckCenterZ || 204.79) * MM : 0;

                  let origin = [0, 0, 0];
                  let plane = 'top';
                  if (planePreset === 'deck-top') {
                    const y = isFlipped ? -bParams.deckThick * MM : totalH + bParams.deckThick * MM;
                    origin = [0, y, 0];
                    plane = 'top';
                  } else if (planePreset === 'deck-bot') {
                    const y = isFlipped ? 0 : totalH;
                    origin = [0, y, frontZ];
                    plane = 'top';
                  } else if (planePreset === 'midline') {
                    const y = isFlipped ? tp.baseThick * MM : (totalH - tp.baseThick * MM);
                    origin = [0, y, frontZ];
                    plane = 'side';
                  } else if (planePreset === 'front-axle') {
                    const y = isFlipped ? tp.axleHeight * MM : (totalH - tp.axleHeight * MM);
                    origin = [0, y, frontZ + tp.axleOffsetZ * MM];
                    plane = 'front';
                  }

                  if (this._activeCadTool === 'orbit' || this._activeCadTool === 'manipulate') {
                    await this._selectCadTool('softline');
                  }
                  this._accuDrawSlice.setPlane(plane);
                  this._accuDrawSlice.setOrigin(origin);
                  this._setStatus(`Compass anchored to ${planePreset} (${plane.toUpperCase()} plane) — ready to draw!`);
                };

                const rebuildBlueprint = () => {
                  if (!this.app?.THREE || !this.app?.scene || !this._blueprintParsed) return;
                  if (this.blueprintGroup) {
                    this.app.scene.remove(this.blueprintGroup);
                    this._disposeGroup(this.blueprintGroup);
                    this.blueprintGroup = null;
                  }
                  const tp = this.truckBuilder.params;
                  const totalH = tp.axleHeight + tp.wheelDiameter * 0.5;
                  const truckOffsetZ = this.assemblyMode === 'full' ? (this._fullBoardBundle?.truckCenterZ || 204.79) : 0;
                  const built = globalThis.OrthographicBlueprint3D.build3DGroup(this.app.THREE, this._blueprintParsed, {
                    projectionMode: this.blueprintMode,
                    spreadMM: this.blueprintMode === 'slice' ? 0 : this.blueprintSpreadMM,
                    flippedForPhoto: tp.flippedForPhoto,
                    totalHeightMM: totalH,
                    truckOffsetZ_MM: truckOffsetZ,
                    normalizeBackHeight: true
                  });
                  if (built?.group) {
                    this.blueprintGroup = built.group;
                    this.blueprintGroup.visible = this.blueprintEnabled;
                    this.blueprintGroup.userData.getSnapPoints = () => this._getBlueprintSnapPoints();
                    this.app.scene.add(this.blueprintGroup);
                  }
                };
                this._rebuildBlueprintGroup = rebuildBlueprint;

                const loadBlueprintIfNeeded = async () => {
                  if (typeof globalThis.OrthographicBlueprint3D === 'undefined') {
                    if (typeof LunoLoader !== 'undefined' && typeof LunoLoader.lazyLoad === 'function') {
                      await LunoLoader.lazyLoad(['Library/cad/OrthographicBlueprint3D.js']);
                    }
                  }
                  if (typeof globalThis.OrthographicBlueprint3D === 'undefined') return false;
                  if (!this._blueprintParsed) {
                    const url = (typeof ThreeJSLoader !== 'undefined' && ThreeJSLoader.resolveAppUrl)
                      ? ThreeJSLoader.resolveAppUrl('Skateboard/orthographic_clean.svg')
                      : '/Skateboard/orthographic_clean.svg';
                    const loaded = await globalThis.OrthographicBlueprint3D.loadFromUrl(this.app.THREE, url, {
                      projectionMode: this.blueprintMode,
                      spreadMM: this.blueprintSpreadMM,
                      flippedForPhoto: this.truckBuilder.params.flippedForPhoto
                    });
                    this._blueprintParsed = loaded.parsed;
                    this._blueprintCalibration = loaded.calibration;
                  }
                  rebuildBlueprint();
                  this._syncLayerManager();
                  return true;
                };
                this._loadBlueprintIfNeeded = loadBlueprintIfNeeded;

                const toggleBlueprint4View = async () => {
                  try {
                    const ok = await loadBlueprintIfNeeded();
                    if (!ok) {
                      this._setStatus('OrthographicBlueprint3D unavailable.');
                      return;
                    }
                  } catch (err) {
                    this._setStatus('Blueprint SVG load error: ' + err.message);
                    return;
                  }
                  this.blueprintEnabled = !this.blueprintEnabled;
                  rebuildBlueprint();
                  if (this.layerManager?.getLayer('blueprint_4view')) {
                    this.layerManager.setLayerState('blueprint_4view', { visible: this.blueprintEnabled }, false);
                  }
                  this._syncLayerManager();
                  bpToggleBtn.classList.toggle('active', this.blueprintEnabled);
                  bpToggleBtn.textContent = this.blueprintEnabled ? '📐 4-View SVG: ON' : '📐 Load 4-View SVG';
                  this._setStatus(this.blueprintEnabled
                    ? `4-View Blueprint ON (Top View above, spread ${this.blueprintSpreadMM}mm)`
                    : '4-View Blueprint hidden.');
                };

                // --- Section 0: Truck Surface Mode (Baseplate + Hanger), Steering Carve & 4-View Blueprint ---
                const surfBtns = [];
                const setSurfaceDisplayMode = (mode) => {
                  this._syncLayerManager();
                  if (!this.layerManager) return;
                  const op = mode === 'xray' ? 0.34 : (mode === 'wireframe' ? 0.94 : 1.0);
                  this.layerManager.setLayerState('surfaces', { visible: true, mode, opacity: op }, false);
                  if (this.layerManager.getLayer('hanger_surface')) {
                    this.layerManager.setLayerState('hanger_surface', { visible: true, mode, opacity: op }, false);
                  }
                  this.layerManager.applyAll();
                  surfBtns.forEach(b => b.el.classList.toggle('active', b.mode === mode));
                  const lbl = mode === 'solid' ? 'Polished Cast Aluminum' : (mode === 'wireframe' ? 'Class-A Quad Wireframe' : (mode === 'xray' ? 'Ghost X-Ray' : 'Crisp Edges'));
                  this._setStatus(`Truck Surfaces (Baseplate + Hanger) → ${lbl}`);
                };
                [
                  { mode: 'wireframe', label: '🕸 Quad Wire' },
                  { mode: 'solid',     label: '✨ Aluminum' },
                  { mode: 'xray',      label: '👻 Ghost' },
                  { mode: 'edges',     label: 'Edges' }
                ].forEach(it => {
                  const curMode = this.layerManager?.getLayer('surfaces')?.mode || 'wireframe';
                  const el = makeElement('button', {
                    className: 'sk-btn-sm' + (curMode === it.mode ? ' active' : ''),
                    onclick: () => setSurfaceDisplayMode(it.mode)
                  }, it.label);
                  surfBtns.push({ mode: it.mode, el });
                });

                const steerSlider = this._makeSlider('Steer / Carve (Pivot Axis)', -20, 20, 0.5, this.truckBuilder.steerAngleDeg || 0, '°', (v) => {
                  this.truckBuilder.setSteerAngle(v);
                });

                const toggleLinesRow = makeElement('div', { className: 'sk-row' }, [
                  this._makeCheckbox('sk-show-hanger-skin', 'Hanger Skin', true, (checked) => {
                    this._syncLayerManager();
                    if (this.layerManager?.getLayer('hanger_surface')) {
                      this.layerManager.setLayerState('hanger_surface', { visible: checked });
                    }
                  }),
                  this._makeCheckbox('sk-show-hanger-curves', 'Hanger Curves', true, (checked) => {
                    this._syncLayerManager();
                    this.layerManager?.setLayerState('hanger_construction', { visible: checked });
                  })
                ]);

                const bpToggleBtn = makeElement('button', {
                  className: 'sk-btn-sm primary' + (this.blueprintEnabled ? ' active' : ''),
                  title: 'Toggle 4-View Orthographic SVG Blueprint (Top View sits above truck!)',
                  onclick: () => toggleBlueprint4View()
                }, this.blueprintEnabled ? '📐 4-View SVG: ON' : '📐 Load 4-View SVG');

                const bpModeBtn = makeElement('button', {
                  className: 'sk-btn-sm',
                  title: 'Switch between Expanded Projection Box and Centerline Slice',
                  onclick: () => {
                    this.blueprintMode = this.blueprintMode === 'cage' ? 'slice' : 'cage';
                    bpModeBtn.textContent = this.blueprintMode === 'cage' ? 'Expanded' : 'Slice';
                    if (this._blueprintParsed) {
                      rebuildBlueprint();
                      this._syncLayerManager();
                    }
                    this._setStatus(`Blueprint projection: ${this.blueprintMode.toUpperCase()}`);
                  }
                }, this.blueprintMode === 'cage' ? 'Expanded' : 'Slice');

                const spreadSlider = this._makeSlider('Blueprint Spread', 0, 180, 5, this.blueprintSpreadMM, 'mm', (v) => {
                  this.blueprintSpreadMM = v;
                  this.blueprintMode = v < 1 ? 'slice' : 'cage';
                  bpModeBtn.textContent = this.blueprintMode === 'cage' ? 'Expanded' : 'Slice';
                  if (this._blueprintParsed && this.blueprintEnabled) {
                    rebuildBlueprint();
                    this._syncLayerManager();
                  }
                });

                const drawPlanesRow = makeElement('div', { className: 'sk-row' }, [
                  { id: 'midline', label: '✏️ X=0 Mid' },
                  { id: 'deck-bot', label: 'Base Y=0' },
                  { id: 'front-axle', label: 'Axle' },
                  { id: 'deck-top', label: 'Deck Top' }
                ].map(dp => makeElement('button', {
                  className: 'sk-btn-sm',
                  title: `Anchor AccuDraw compass directly on ${dp.label} plane and start SoftLine 3D`,
                  onclick: () => snapCompassToBoardPlane(dp.id)
                }, dp.label)));

                const assemblySection = makeElement('div', { className: 'sk-section' }, [
                  makeElement('div', { className: 'sk-section-title' }, '🔧 Class-A Truck Surfaces, Steering & 4-View SVG'),
                  makeElement('div', { className: 'sk-row' }, surfBtns.map(b => b.el)),
                  steerSlider.el,
                  toggleLinesRow,
                  makeElement('div', { className: 'sk-row' }, [bpToggleBtn, bpModeBtn]),
                  spreadSlider.el,
                  makeElement('div', { className: 'sk-hint' }, 'Quick Draw Planes:'),
                  drawPlanesRow
                ]);

                // --- Section 0.5: SoftLine 3D + DJ-Tech MIX-101 + SVG Param Rack + Wobble ---
                const midiSculptSlot = makeElement('div', { className: 'sk-section' });
                const renderMidiSculptControls = () => {
                  midiSculptSlot.innerHTML = '';
                  const ms = this.midiSculpt;
                  const isSoft = this._activeCadTool === 'softline';
                  const isDj2D = Boolean(ms?.djActive && ms.djViewMode === '2d');
                  const isDj3D = Boolean(ms?.djActive && ms.djViewMode === '3d');
                  const wobOn = Boolean(ms?.isWobbleEnabled());

                  const hdr = makeElement('div', { className: 'sk-section-title' }, [
                    makeElement('span', {}, '〰 SoftLine 3D, DJ MIDI & SVG Rack'),
                    makeElement('span', { style: { color: '#a3e635', fontSize: '9.5px' } }, ms ? `${ms.depthOffsetMM >= 0 ? '+' : ''}${ms.depthOffsetMM.toFixed(1)}mm` : '0.0mm')
                  ]);

                  const primaryRow = makeElement('div', { className: 'sk-row' }, [
                    makeElement('button', {
                      className: 'sk-btn-sm ' + (isSoft ? 'active' : 'primary'),
                      title: 'Click=place • LMB-Drag=Pull Z-Face • LMB+RMB=Tentative • RMB=Reset (C+3)',
                      onclick: async () => {
                        await this._selectCadTool(isSoft ? 'orbit' : 'softline');
                        renderMidiSculptControls();
                      }
                    }, isSoft ? '〰 SoftLine: ON' : '〰 SoftLine 3D'),
                    makeElement('button', {
                      className: 'sk-btn-sm',
                      title: 'Open 10-slider Color-Coded SoftLine + Wobble SVG Rack',
                      onclick: async () => {
                        await this.openParamRack({ preset: 'softline', openDj: '2d' });
                        renderMidiSculptControls();
                      }
                    }, '🎚️ SoftLine Rack'),
                    makeElement('button', {
                      className: 'sk-btn-sm',
                      title: 'Open 10-slider Truck & Sculpt SVG Rack',
                      onclick: async () => {
                        await this.openParamRack({ openDj: '2d' });
                        renderMidiSculptControls();
                      }
                    }, '🎚️ Truck Rack')
                  ]);

                  const djRow = makeElement('div', { className: 'sk-row' }, [
                    makeElement('button', {
                      className: 'sk-btn-sm' + (isDj2D ? ' active' : ''),
                      title: 'Toggle floating translucent 2D SVG MIX-101 overlay',
                      onclick: async () => {
                        const ready = await this._ensureMidiSculptReady();
                        if (!ready) return;
                        if (ready.djActive && ready.djViewMode === '2d') ready.closeDjSurface();
                        else await ready.openDjSurface('2d');
                        renderMidiSculptControls();
                      }
                    }, isDj2D ? '2D DJ ON' : '🎛️ 2D DJ'),
                    makeElement('button', {
                      className: 'sk-btn-sm' + (isDj3D ? ' active' : ''),
                      title: 'Pop up interactive 3D DJ-Tech MIX-101 hardware dialog',
                      onclick: async () => {
                        const ready = await this._ensureMidiSculptReady();
                        if (!ready) return;
                        if (ready.djActive && ready.djViewMode === '3d') ready.openDjSurface('2d');
                        else await ready.openDjSurface('3d');
                        renderMidiSculptControls();
                      }
                    }, isDj3D ? '3D DJ ON' : '🧊 3D DJ'),
                    makeElement('button', {
                      className: 'sk-btn-sm' + (wobOn ? ' active' : ''),
                      title: 'Toggle cursor-centered View Wobble (Hotkey: M+W)',
                      onclick: async () => {
                        const ready = await this._ensureMidiSculptReady();
                        await ready?.toggleWobble();
                        renderMidiSculptControls();
                      }
                    }, wobOn ? '🌊 Wobble ON' : '🌊 Wobble')
                  ]);

                  const actionRow = makeElement('div', { className: 'sk-row' }, [
                    makeElement('button', {
                      className: 'sk-btn-sm',
                      title: 'Save drawn curves/paths as Official Buttress Curves',
                      onclick: async () => { (await this._ensureMidiSculptReady())?.saveOfficialCurves(); }
                    }, '💾 Official'),
                    makeElement('button', {
                      className: 'sk-btn-sm',
                      title: 'Load saved Official Buttress Curves',
                      onclick: async () => { (await this._ensureMidiSculptReady())?.loadOfficialCurves(false); }
                    }, '📥 Load'),
                    makeElement('button', {
                      className: 'sk-btn-sm',
                      title: 'Activate 3D Bezier Curve tool',
                      onclick: async () => { await this._selectCadTool('curve'); renderMidiSculptControls(); }
                    }, '〰 Curve')
                  ]);

                  const hint = makeElement('div', { className: 'sk-hint' }, 'Click=Pt • LMB-Drag=Z-Face • LMB+RMB=Tentative • G=Origin • RMB=Reset (2x Exit)');
                  midiSculptSlot.append(hdr, primaryRow, djRow, actionRow, hint);
                };
                this._renderMidiSculptControls = renderMidiSculptControls;
                renderMidiSculptControls();

                // --- Section 1: Shared Lego AccuDrawPanel ---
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
                    onManipulate: () => this._selectCadTool('manipulate'),
                    onManipulateItem: (item) => this._selectCadTool('manipulate', item),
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
                      title: 'Slice X=0 midline cross-section through active meshes and copy +6 inches along centerline',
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
                        this._accuDrawPanel?.refreshPartsAndMarkup?.();
                        this._setStatus('Sketch & comparison overlay cleared.');
                      }
                    }, '🗑 Clear')
                  ]);
                  cadSlot.appendChild(crossRow);
                };
                this._renderCadControls = renderCadControls;
                renderCadControls();

                // --- Section 2: Camera Views + Ortho Toggle + Depth / Wobble ---
                const orthoBtn = makeElement('button', {
                  className: 'sk-btn-sm' + (this.isOrthoCamera ? ' active' : ''),
                  title: 'Toggle true Orthographic Camera (zero perspective distortion for 4-view blueprint matching!)',
                  onclick: () => toggleOrthoCamera()
                }, this.isOrthoCamera ? '📐 Ortho: ON' : '📐 Ortho Cam');

                const presetRow = makeElement('div', { className: 'sk-grid-tools' }, [
                  { id: 'front', label: 'Front (+Z)' },
                  { id: 'top', label: 'Top (Y)' },
                  { id: 'back', label: 'Back (-Z)' },
                  { id: 'side', label: 'Side (X=0)' },
                  { id: 'front-truck', label: '🔧 3/4 View' },
                  { id: 'iso', label: '🛹 Full 3/4' }
                ].map(pr => makeElement('button', {
                  className: 'sk-btn-sm',
                  onclick: () => this.setCameraPreset(pr.id)
                }, pr.label)));

                const advViewSlot = makeElement('div', { className: 'sk-row' });
                const renderAdvViewControls = () => {
                  advViewSlot.innerHTML = '';
                  advViewSlot.append(
                    orthoBtn,
                    makeElement('button', {
                      className: 'sk-btn-sm',
                      title: 'Set camera orbit depth plane to cursor/truck (Hotkey: V+D)',
                      onclick: async () => {
                        await this._ensureAdvancedViewLoaded();
                        this.setViewDepthAtCursor();
                      }
                    }, '🎯 Depth'),
                    makeElement('button', {
                      className: 'sk-btn-sm' + (this._viewSettings.oscillationEnabled ? ' active' : ''),
                      title: 'Toggle subtle 3D parallax camera wobble (Hotkey: V+O)',
                      onclick: async () => {
                        await this._ensureAdvancedViewLoaded();
                        this._viewSettings.oscillationEnabled = !this._viewSettings.oscillationEnabled;
                        renderAdvViewControls();
                        renderMidiSculptControls();
                        this._setStatus(this._viewSettings.oscillationEnabled ? 'Camera wobble ON' : 'Camera wobble OFF');
                      }
                    }, this._viewSettings.oscillationEnabled ? '🌊 Wobble ON' : '🌊 Wobble')
                  );
                };
                this._renderAdvViewControls = renderAdvViewControls;
                renderAdvViewControls();

                const viewSection = makeElement('div', { className: 'sk-section' }, [
                  makeElement('div', { className: 'sk-section-title' }, '📷 Camera Views & Ortho Projection'),
                  makeElement('div', { className: 'sk-row' }, [
                    this._makeCheckbox('sk-flip-photo', 'Flipped (Upside-Down)', p.flippedForPhoto, (checked) => {
                      this.truckBuilder.updateParams({ flippedForPhoto: checked });
                      this._rebuildTruck();
                      this.setCameraPreset(this.assemblyMode === 'full' ? 'iso' : 'front-truck');
                    }),
                    this._makeCheckbox('sk-show-grid', 'Floor Grid', this.grid ? this.grid.visible : true, (checked) => {
                      if (this.grid) this.grid.visible = checked;
                    })
                  ]),
                  presetRow,
                  advViewSlot,
                  this._makeSlider('Camera FOV', 18, 70, 1, st.fov ?? 48, '°', (v) => {
                    st.fov = v;
                    if (this._perspCamera) {
                      this._perspCamera.fov = v;
                      this._perspCamera.updateProjectionMatrix();
                    }
                  }).el
                ]);

                // --- Section 3: Truck Millimeter Tweaks ---
                const bindParam = (key, label, min, max, step, unit) => {
                  const s = this._makeSlider(label, min, max, step, p[key], unit, (v) => {
                    this.truckBuilder.updateParams({ [key]: v });
                    this._rebuildTruck();
                  });
                  this._sliderBindings[key] = s;
                  return s.el;
                };

                const paramDetails = makeElement('details', { className: 'sk-details' }, [
                  makeElement('summary', {}, '▸ 🔧 Baseplate & Hanger Dimensions (mm)'),
                  makeElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '5px' } }, [
                    bindParam('baseWidth', 'Baseplate Width', 48, 64, 0.2, 'mm'),
                    bindParam('baseLength', 'Baseplate Length', 66, 82, 0.2, 'mm'),
                    bindParam('baseThick', 'Flange Thickness', 4.0, 9.0, 0.1, 'mm'),
                    bindParam('baseCornerR', 'Plan Corner R', 1.0, 8.0, 0.2, 'mm'),
                    bindParam('baseTopFilletR', 'Top Edge Radius', 0.4, 3.5, 0.1, 'mm'),
                    bindParam('baseBottomFilletR', 'Bottom Edge Radius', 0.0, 1.5, 0.1, 'mm'),
                    bindParam('towerBaseWidth', 'Spine Base Width', 18, 32, 0.5, 'mm'),
                    bindParam('towerTopWidth', 'Spine Top Width', 14, 24, 0.5, 'mm'),
                    bindParam('kingpinAngleDeg', 'Kingpin Angle', 10, 26, 0.2, '°'),
                    bindParam('kingpinBaseZ', 'Kingpin Base Z', -28, -12, 0.2, 'mm'),
                    bindParam('kingpinSeatH', 'Kingpin Seat H', 10, 24, 0.2, 'mm'),
                    bindParam('axleHeight', 'Axle Height', 40, 56, 0.2, 'mm'),
                    bindParam('axleOffsetZ', 'Axle Offset Z', 4, 20, 0.2, 'mm'),
                    bindParam('hangerWidth', 'Hanger Width', 125, 160, 0.5, 'mm')
                  ])
                ]);
                const paramSection = makeElement('div', { className: 'sk-section' }, [paramDetails]);

                // --- Grand Finale Button at Bottom of Controls Dialog! ---
                const plasmaBtn = makeElement('button', {
                  style: {
                    width: '100%',
                    padding: '10px 10px',
                    borderRadius: '10px',
                    border: '1.5px solid #00f2fe',
                    background: 'linear-gradient(135deg, #0ea5e9 0%, #9333ea 52%, #ec4899 100%)',
                    color: '#ffffff',
                    fontWeight: '800',
                    fontSize: '11.5px',
                    letterSpacing: '0.02em',
                    cursor: 'pointer',
                    textShadow: '0 1px 6px rgba(0,0,0,0.65)',
                    boxShadow: '0 0 18px rgba(0,242,254,0.35), 0 0 28px rgba(236,72,153,0.28)',
                    lineHeight: '1.3'
                  },
                  onclick: async () => {
                    if (!this._plasmaShowreel && typeof globalThis.PlasmaShowreel !== 'undefined') {
                      this._plasmaShowreel = new globalThis.PlasmaShowreel(this);
                    }
                    if (!this._plasmaShowreel) return;
                    if (this._plasmaShowreel.active) {
                      this._plasmaShowreel.stop();
                    } else {
                      await this._ensureAccuDrawLoaded();
                      if (!this._blueprintParsed) {
                        try { await loadBlueprintIfNeeded(); } catch (e) {}
                      }
                      this._syncLayerManager();
                      plasmaBtn.textContent = '⏹ Stop Plasma Animation & Bass';
                      this._plasmaShowreel.start(() => {
                        plasmaBtn.textContent = '🔊✨ Cool Freaking Animation So Rob Can Sleep Tonight';
                      });
                    }
                  }
                }, '🔊✨ Cool Freaking Animation So Rob Can Sleep Tonight');

                const content = makeElement('div', { className: 'sk-ctrl-group' }, [
                  assemblySection,
                  midiSculptSlot,
                  cadSlot,
                  viewSection,
                  paramSection,
                  feedback,
                  plasmaBtn
                ]);

                const dlgW = isMobile ? Math.min(290, window.innerWidth - 16) : 306;
                const dlgH = Math.min(720, Math.max(380, window.innerHeight - 66));

                this.controlsDialog = UITools.makeDialog({
                  env: this.env,
                  title: '🛹 Ruckus Truck CAD',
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

  buildInto(THREE, parentObj, opts = {}) {
      const truckBuilder = new TruckBlockout({
        flippedForPhoto: false,
        showDeckGuide: false,
        showAxes: false,
        renderMode: opts.renderMode || 'solid'
      });
      let group;
      if (typeof SkateboardDeckBuilder !== 'undefined' && opts.truckOnly !== true) {
        const deckBuilder = new SkateboardDeckBuilder();
        group = deckBuilder.buildFullBoard(THREE, truckBuilder, { scale: opts.scale }).root;
      } else {
        group = truckBuilder.build(THREE, { scale: opts.scale });
      }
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
          if (this.paramRack) {
            try { this.paramRack.destroy(); } catch (e) {}
            this.paramRack = null;
          }
          if (this.midiSculpt) {
            try { this.midiSculpt.destroy(); } catch (e) {}
            this.midiSculpt = null;
          }
          if (this._plasmaShowreel) {
            try { this._plasmaShowreel.stop(); } catch (e) {}
            this._plasmaShowreel = null;
          }
          for (const fn of this._cleanupFns.splice(0)) {
            try { fn(); } catch (e) {}
          }
          this._cursorZoomCleanup = null;
          this._wobbleCleanup = null;
          this._flyState = null;

          if (this.blueprintGroup) {
            if (this.app?.scene) this.app.scene.remove(this.blueprintGroup);
            this._disposeGroup(this.blueprintGroup);
            this.blueprintGroup = null;
          }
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
          this.api = null;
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

        const specs = this.assemblyMode === 'full' && typeof SkateboardDeckBuilder !== 'undefined'
          ? SkateboardDeckBuilder.getLayerSpecs('full')
          : TruckBlockout.getLayerSpecs();

        const specIds = new Set(specs.map(s => s.id));
        specIds.add('sketch');
        specIds.add('overlay');
        if (this.blueprintGroup) specIds.add('blueprint_4view');
        for (const existingLayer of this.layerManager.getLayers()) {
          if (!specIds.has(existingLayer.id)) {
            this.layerManager.layers.delete(existingLayer.id);
          }
        }

        specs.forEach((spec, idx) => {
          const existing = this.layerManager.getLayer(spec.id);
          this.layerManager.registerLayer(spec.id, {
            ...spec,
            order: idx * 10,
            ...(existing ? { visible: existing.visible, mode: existing.mode, opacity: existing.opacity } : {}),
            roots: this.rootGroup ? [this.rootGroup] : []
          });
        });

        if (this.blueprintGroup) {
          const bpExisting = this.layerManager.getLayer('blueprint_4view');
          this.layerManager.registerLayer('blueprint_4view', {
            label: '4-View SVG Blueprint',
            order: 75,
            kind: 'scene',
            allowMode: false,
            wireColor: 0x00f2fe,
            visible: bpExisting ? bpExisting.visible : this.blueprintEnabled,
            opacity: bpExisting ? bpExisting.opacity : 0.90,
            roots: [this.blueprintGroup]
          });
        }

        const skExisting = this.layerManager.getLayer('sketch');
        this.layerManager.registerLayer('sketch', {
          label: 'My Sketch (AccuDraw)',
          order: 80,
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
            order: 90,
            kind: 'scene',
            allowMode: false,
            wireColor: 0xff5e7e,
            visible: ovExisting ? ovExisting.visible : true,
            opacity: ovExisting ? ovExisting.opacity : 1.0,
            roots: [this.comparisonGroup]
          });
        }

        const partRoots = [];
        if (this.rootGroup) partRoots.push(this.rootGroup);
        if (this.blueprintGroup) partRoots.push(this.blueprintGroup);
        if (partRoots.length > 0) {
          this.layerManager.discoverParts(partRoots);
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

  async _ensureMidiSculptReady() {
        if (!this.midiSculpt && typeof globalThis.MidiSculpt3D !== 'undefined') {
          this.midiSculpt = new globalThis.MidiSculpt3D(this, {
            onUiSync: () => {
              if (this._djBtn) this._djBtn.classList.toggle('active', Boolean(this.midiSculpt?.djActive));
              if (this._renderMidiSculptControls) this._renderMidiSculptControls();
            }
          });
        }
        if (this.midiSculpt && this._accuDrawSlice) {
          await this.midiSculpt.attachToAccuDraw(this._accuDrawSlice);
        }
        return this.midiSculpt;
      }

  async openParamRack(spec = {}) {
        await this._ensureMidiSculptReady();
        if (typeof globalThis.SceneControlRouter === 'undefined') {
          try {
            if (typeof globalThis.CadModules !== 'undefined') {
              await globalThis.CadModules._loadScriptOnce({
                path: 'WorkshopAssets/SceneControlRouter.js',
                cls: 'SceneControlRouter'
              });
            } else if (typeof ThreeJSLoader !== 'undefined') {
              await ThreeJSLoader.loadScript(ThreeJSLoader.resolveAppUrl('WorkshopAssets/SceneControlRouter.js'));
            }
          } catch (e) {}
        }
        if (typeof globalThis.LiveParamRack === 'undefined') {
          this._setStatus('LiveParamRack unavailable.');
          return null;
        }
        if (!this.paramRack) {
          this.paramRack = new globalThis.LiveParamRack(this);
        }
        await this.paramRack.open(spec);
        if (this._rackBtn) this._rackBtn.classList.add('active');
        if (this._djBtn) this._djBtn.classList.toggle('active', Boolean(this.midiSculpt?.djActive));
        return this.paramRack;
      }
  _syncEffectiveWobble() {
      const effective = Boolean(this._baseWobbleEnabled) !== Boolean(this._spaceWobbleHeld);
      if (this._viewSettings) {
        this._viewSettings.oscillationEnabled = effective;
      }
      if (this.midiSculpt) {
        this.midiSculpt._syncUi?.();
      }
      if (this._renderAdvViewControls) this._renderAdvViewControls();
      if (this._renderMidiSculptControls) this._renderMidiSculptControls();
      return effective;
    }

  _goOriginAndStartTool() {
      const slice = this._accuDrawSlice;
      const adapter = slice?.adapter;
      if (!adapter || !this.app?.THREE) return 'AccuDraw not ready';
      const THREE = this.app.THREE;
      const cam = this.app.camera;

      let pt = adapter._tentativeOriginalPoint ? [...adapter._tentativeOriginalPoint] : null;
      if (!pt && adapter.accuDrawActive && adapter._lastWorldPoint) {
        pt = [...adapter._lastWorldPoint];
      }
      if (!pt && this.app.raycaster && this.pointer) {
        cam.updateMatrixWorld(true);
        this.app.raycaster.setFromCamera(this.pointer, cam);
        const hits = this.app.raycaster.intersectObjects(this.meshes.filter(o => o && o.visible), false);
        if (hits.length > 0) {
          pt = [hits[0].point.x, hits[0].point.y, hits[0].point.z];
        }
      }
      if (!pt && adapter._lastMousePosition && typeof globalThis.GeneratePoint !== 'undefined') {
        const gen = globalThis.GeneratePoint.generate({
          clientPoint: [adapter._lastMousePosition.clientX, adapter._lastMousePosition.clientY],
          domElement: this.app.renderer.domElement,
          size: [this.app.renderer.domElement.clientWidth, this.app.renderer.domElement.clientHeight],
          camera: cam,
          origin: adapter.origin || [0, 0.036, 0],
          planeNormal: adapter.rotationMatrix?.[2] || [0, 1, 0],
          indexEnabled: false,
          rotationMatrix: adapter.rotationMatrix || [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
        });
        if (gen?.originProjectedPoint) pt = gen.originProjectedPoint;
      }

      if (pt) {
        adapter.setOrigin(pt);
        if (typeof globalThis.ViewDepth3D !== 'undefined') {
          globalThis.ViewDepth3D.setViewDepth(pt, { camera: cam, controls: this.app.controls, minDepth: 0.02 });
        }
        if (this.app.controls) {
          this.app.controls._stickyWobblePivot = new THREE.Vector3(pt[0], pt[1], pt[2]);
          this.app.controls._stickyWobbleInstant = true;
        }
      }

      if (adapter._tentativeOriginalPoint && typeof globalThis.TentativePointHandler !== 'undefined') {
        globalThis.TentativePointHandler._clearTentativePoint(adapter, true);
      }

      const wasInactive = !adapter.activeCommand || this._activeCadTool === 'orbit' || adapter.accuDrawActive === false;
      if (wasInactive) {
        this._selectCadTool('softline');
        return 'SoftLine 3D started at Origin [G]';
      }

      if (adapter.activeCommand.constructor?.name === 'SoftLine3DCommand') {
        adapter.activeCommand.zOffsetMM = 0;
      }
      adapter.refreshMousePosition?.();
      return 'AccuDraw Origin Moved [G]';
    }
  _autoSaveSketch() {
      try {
        const payload = this.exportSketchPayload();
        if (payload && Array.isArray(payload.elements)) {
          localStorage.setItem('skateboard:autosave_sketch_v1', JSON.stringify(payload));
        }
      } catch (e) {}
    }

  async _restoreAutoSavedSketch() {
      try {
        const raw = localStorage.getItem('skateboard:autosave_sketch_v1');
        if (!raw) return 0;
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.elements) || parsed.elements.length === 0) return 0;
        const curCount = (this._accuDrawSlice?.adapter?.cadElements || []).filter(e => !e.isTemporary).length;
        if (curCount > 0) return 0;
        await this._loadSketchOrOverlayJson(parsed, false);
        return parsed.elements.length;
      } catch (e) {
        return 0;
      }
    }

  _getBlueprintSnapPoints() {
        if (!this.blueprintGroup || !this.blueprintEnabled || !this.app?.THREE) return [];
        const THREE = this.app.THREE;
        const MM = 0.001;
        const p = this.truckBuilder.params;
        const totalH = p.axleHeight + p.wheelDiameter * 0.5;
        const sign = p.flippedForPhoto ? 1 : -1;
        const yBase = p.flippedForPhoto ? 0 : totalH;
        const spread = this.blueprintMode === 'slice' ? 0 : (this.blueprintSpreadMM || 0);
        const halfL = p.baseLength * 0.5;
        const halfW = p.baseWidth * 0.5;
        const axY = p.flippedForPhoto ? p.axleHeight : (totalH - p.axleHeight);
        const kpRad = (p.kingpinAngleDeg * Math.PI) / 180;
        const kpTopY = p.baseThick + p.kingpinLength * Math.cos(kpRad);
        const kpTopZ = p.kingpinBaseZ + p.kingpinLength * Math.sin(kpRad);
        const yKpTop = p.flippedForPhoto ? kpTopY : (totalH - kpTopY);
        const yKpBase = p.flippedForPhoto ? p.baseThick : (totalH - p.baseThick);

        const toW = (xMM, yMM, zMM) => [xMM * MM, yMM * MM, zMM * MM];
        const pts = [];

        if (spread > 0.5) {
          const zFrontPlane = halfL + spread;
          const zBackPlane  = -(halfL + spread);
          const yTopPlane   = p.flippedForPhoto ? (totalH + spread * 0.85) : -(spread * 0.85);
          const xSidePlane  = (p.wheelCenterOffsetX + p.wheelWidth * 0.5) + spread * 0.85;

          // Top Blueprint Registration Points (above truck)
          pts.push(
            { label: 'SVG Top: Base Center', kind: 'blueprint', onMidline: true, point: toW(0, yTopPlane, 0) },
            { label: 'SVG Top: Axle Center', kind: 'blueprint', onMidline: true, point: toW(0, yTopPlane, p.axleOffsetZ) },
            { label: 'SVG Top: Wheel Center L', kind: 'blueprint', point: toW(-p.wheelCenterOffsetX, yTopPlane, p.axleOffsetZ) },
            { label: 'SVG Top: Wheel Center R', kind: 'blueprint', point: toW(p.wheelCenterOffsetX, yTopPlane, p.axleOffsetZ) },
            { label: 'SVG Top: Bearing Shoulder L', kind: 'blueprint', point: toW(-p.hangerWidth * 0.5, yTopPlane, p.axleOffsetZ) },
            { label: 'SVG Top: Bearing Shoulder R', kind: 'blueprint', point: toW(p.hangerWidth * 0.5, yTopPlane, p.axleOffsetZ) },
            { label: 'SVG Top: Pivot Cup', kind: 'blueprint', onMidline: true, point: toW(0, yTopPlane, p.pivotCupZ) },
            { label: 'SVG Top: Kingpin Base', kind: 'blueprint', onMidline: true, point: toW(0, yTopPlane, p.kingpinBaseZ) }
          );

          // Side Blueprint Registration Points (X = +xSidePlane)
          pts.push(
            { label: 'SVG Side: Base Origin', kind: 'blueprint', point: toW(xSidePlane, yBase, 0) },
            { label: 'SVG Side: Axle Center', kind: 'blueprint', point: toW(xSidePlane, axY, p.axleOffsetZ) },
            { label: 'SVG Side: Kingpin Base', kind: 'blueprint', point: toW(xSidePlane, yKpBase, p.kingpinBaseZ) },
            { label: 'SVG Side: Kingpin Tip', kind: 'blueprint', point: toW(xSidePlane, yKpTop, kpTopZ) },
            { label: 'SVG Side: Pivot Cup', kind: 'blueprint', point: toW(xSidePlane, p.flippedForPhoto ? p.pivotCupY : (totalH - p.pivotCupY), p.pivotCupZ) }
          );

          // Front & Back Blueprint Registration Points
          pts.push(
            { label: 'SVG Front: Base Center', kind: 'blueprint', onMidline: true, point: toW(0, yBase, zFrontPlane) },
            { label: 'SVG Front: Axle Center', kind: 'blueprint', onMidline: true, point: toW(0, axY, zFrontPlane) },
            { label: 'SVG Front: Bearing L', kind: 'blueprint', point: toW(-p.hangerWidth * 0.5, axY, zFrontPlane) },
            { label: 'SVG Front: Bearing R', kind: 'blueprint', point: toW(p.hangerWidth * 0.5, axY, zFrontPlane) },
            { label: 'SVG Back: Base Center', kind: 'blueprint', onMidline: true, point: toW(0, yBase, zBackPlane) },
            { label: 'SVG Back: Axle Center', kind: 'blueprint', onMidline: true, point: toW(0, axY, zBackPlane) }
          );
        }

        // Also expose TruckBlockout snap points directly if blueprintGroup is visible
        void THREE;
        void sign;
        return pts;
      }
}

globalThis.Skateboard = Skateboard;
if (typeof module !== 'undefined' && module.exports) module.exports = Skateboard;