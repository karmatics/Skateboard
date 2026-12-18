/**
 * BallSculptCommand — AccuDraw CAD Command Wrapper for BallSculpt3D
 * -----------------------------------------------------------------
 * Combines AccuDraw 3D plane projection, Tentative Snaps (LMB+RMB), G Origin,
 * T/F/S Plane Flips, Rigid Wobble, Shift+Wheel Z-Plane depth, and live LMB Fire
 * (Draw Spine at Reach=0, Coral Tendrils at Mid-Reach, Magnetic Spray/Sandblast at High-Reach).
 */
class BallSculptCommand {
  constructor(baseController) {
    this.base = baseController;
    this.suppressLegacyTentative = false;
    this.ownsLeftDrag = true;
    this.ownsRightDrag = true;

    this.zOffsetMM = 0;
    this.zStepMM = 0.75;
    this._viewDrag = null;
    this._lastMouseScreen = null;
    this._domBound = false;
    this._handlers = null;
    this._cheatBarEl = null;
    this._lastCheatSyncMs = 0;
  }

  _getSculpt() {
    return globalThis._activeSkateboard?.ballSculpt || null;
  }

  isMidAction() {
    const bs = this._getSculpt();
    return Boolean(bs?.firing || this._viewDrag?.isDragging);
  }

  _getElevatedPlaneOrigin() {
    const org = this.base?.origin || [0, 0.036, 0];
    const rot = this.base?.rotationMatrix || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const Z = rot[2] || [0, 1, 0];
    const zM = this.zOffsetMM * 0.001;
    return [org[0] + Z[0] * zM, org[1] + Z[1] * zM, org[2] + Z[2] * zM];
  }

  _projectCursor(clientX, clientY) {
      const base = this.base;
      const sk = globalThis._activeSkateboard;
      const bs = this._getSculpt();
      const THREE = sk?.app?.THREE;
      if (!base?.domElement || !base?.view?.camera || !THREE) return null;

      const run = () => {
        if (base._tentativeOriginalPoint) {
          return [...base._tentativeOriginalPoint];
        }

        const rect = base.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

        // Surface-Sticky Hover when Reach > 4% (Coral / Magnetic Spray / Sandblast):
        // Hugs existing clay spheres OR visible Truck Armature meshes automatically!
        if (bs && (bs.params.reach > 0.04 || bs.params.bipolar < -0.08)) {
          const rc = new THREE.Raycaster();
          rc.setFromCamera(new THREE.Vector2(ndcX, ndcY), base.view.camera);
          const o = rc.ray.origin;
          const d = rc.ray.direction;

          let bestT = 1e9;
          // 1. Check existing clay spheres
          for (let i = 0; i < bs.N; i++) {
            const r = bs.PR[i];
            if (r <= 0) continue;
            const ox = o.x - bs.PX[3 * i];
            const oy = o.y - bs.PX[3 * i + 1];
            const oz = o.z - bs.PX[3 * i + 2];
            const b = ox * d.x + oy * d.y + oz * d.z;
            const c = ox * ox + oy * oy + oz * oz - r * r;
            const disc = b * b - c;
            if (disc >= 0) {
              const t = -b - Math.sqrt(disc);
              if (t > 0.005 && t < bestT) bestT = t;
            }
          }

          // 2. Check visible Truck Armature meshes
          if (bs.params.collideTruck && sk.meshes?.length) {
            const hits = rc.intersectObjects(sk.meshes.filter(m => m && m.visible), false);
            if (hits.length > 0 && hits[0].distance < bestT) {
              bestT = hits[0].distance;
            }
          }

          if (bestT < 1e8) {
            const hitPt = o.clone().addScaledVector(d, bestT);
            return [hitPt.x, hitPt.y, hitPt.z];
          }
        }

        // Fallback / Draw Mode (Reach = 0%): Project onto AccuDraw's active plane + zOffsetMM!
        if (typeof globalThis.GeneratePoint !== 'undefined') {
          const screenSize = [base.domElement.clientWidth || rect.width, base.domElement.clientHeight || rect.height];
          const elevOrigin = this._getElevatedPlaneOrigin();
          const rot = base.rotationMatrix || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
          const gen = globalThis.GeneratePoint.generate({
            clientPoint: [clientX, clientY],
            domElement: base.domElement,
            size: screenSize,
            camera: base.view.camera,
            origin: elevOrigin,
            planeNormal: rot[2],
            indexEnabled: base.indexEnabled,
            indexTolerance: base.indexTolerance,
            rotationMatrix: rot,
            markerSize: base.accuDraw?.options?.size || 0.04
          });
          return (gen.indexedToAxis && gen.indexedPoint) ? gen.indexedPoint : gen.originProjectedPoint;
        }
        return null;
      };

      const controls = sk?.app?.controls;
      return typeof controls?._withSteadyCamera === 'function' ? controls._withSteadyCamera(run) : run();
    }
  _syncWobblePivot(pt) {
    const sk = globalThis._activeSkateboard;
    const controls = sk?.app?.controls;
    const THREE = sk?.app?.THREE;
    if (!controls || !THREE || !pt || !sk?._viewSettings?.oscillationEnabled) return;
    controls._stickyWobbleInstant = true;
    if (!controls._stickyWobblePivot) {
      controls._stickyWobblePivot = new THREE.Vector3(pt[0], pt[1], pt[2]);
    } else {
      controls._stickyWobblePivot.set(pt[0], pt[1], pt[2]);
    }
  }

  _ensureDomListeners() {
    const dom = this.base?.domElement;
    if (!dom || this._domBound) return;
    this._domBound = true;

    const bs = this._getSculpt();
    if (bs) {
      bs.active = true;
      bs.markArmatureDirty();
      bs._onUiSync = () => this._updateCheatBar(true);
    }
    this._ensureCheatBar();

    const swallow = (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      e._accuCadHandled = true;
    };

    const onPointerDown = (e) => {
      if (this.base?.activeCommand !== this || this.base?.accuDrawActive === false) return;
      if (this.base?.isExternalGizmoBusy?.(e)) return;
      this._lastMouseScreen = { clientX: e.clientX, clientY: e.clientY };

      const bsNow = this._getSculpt();
      if (!bsNow) return;

      const isChord = (e.buttons & 3) === 3 || e.button === 1;
      if (isChord) {
        bsNow.firing = false;
        this._viewDrag = null;
        return; // Let EventHandlers run TentativePointHandler!
      }

      // RMB drag = Orbit (Shift+RMB drag = Pan); quick RMB tap = Nested Reset
      if (e.button === 2) {
        bsNow.firing = false;
        this._viewDrag = {
          button: 2,
          startX: e.clientX,
          startY: e.clientY,
          isDragging: false,
          mode: e.shiftKey ? 'pan' : 'orbit'
        };
        if (this.base) {
          this.base._lastControlMousePos = { clientX: e.clientX, clientY: e.clientY };
          this.base._lastMetaWorldPoint = null;
        }
        return;
      }

      if (e.button !== 0) return;

      // Shift/Alt + LMB drag = Orbit/Pan without firing
      if (e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) {
        swallow(e);
        bsNow.firing = false;
        this._viewDrag = {
          button: 0,
          startX: e.clientX,
          startY: e.clientY,
          isDragging: false,
          mode: e.altKey ? 'pan' : 'orbit'
        };
        if (this.base) {
          this.base._lastControlMousePos = { clientX: e.clientX, clientY: e.clientY };
          this.base._lastMetaWorldPoint = null;
        }
        return;
      }

      // If Tentative Point is active, accept it & move AccuDraw origin there cleanly!
      if (this.base?._tentativeOriginalPoint) {
        swallow(e);
        const tp = [...this.base._tentativeOriginalPoint];
        this.base.setOrigin(tp);
        this.zOffsetMM = 0;
        bsNow.targetWorld = tp;
        globalThis.TentativePointHandler?._clearTentativePoint(this.base, true);
        this._syncWobblePivot(tp);
        this._updateCheatBar(true);
        return;
      }

      // Normal LMB Hold = Fire Ball Sculpt!
      swallow(e);
      const pt = this._projectCursor(e.clientX, e.clientY);
      if (pt) {
        bsNow.targetWorld = pt;
        this.base._lastWorldPoint = pt;
        this._syncWobblePivot(pt);
      }
      bsNow.firing = true;
      this._updateCheatBar(true);
    };

    const onPointerMove = (e) => {
      if (this.base?.activeCommand !== this || this.base?.accuDrawActive === false) return;
      this._lastMouseScreen = { clientX: e.clientX, clientY: e.clientY };
      const bsNow = this._getSculpt();

      if ((e.buttons & 3) === 3 || this.base?._chordActiveButtons) {
        if (bsNow) bsNow.firing = false;
        this._viewDrag = null;
        return;
      }

      if (this._viewDrag && (e.buttons & (1 | 2)) !== 0) {
        const dist = Math.hypot(e.clientX - this._viewDrag.startX, e.clientY - this._viewDrag.startY);
        if (this._viewDrag.isDragging || dist >= 5) {
          swallow(e);
          this._viewDrag.isDragging = true;
          if (typeof globalThis.ViewManipulator !== 'undefined') {
            globalThis.ViewManipulator.handleControlMouseMove(this.base, e, {
              keys: {
                ctrl: this._viewDrag.mode === 'orbit',
                shift: this._viewDrag.mode === 'pan'
              }
            });
            this.base.accuDraw?.syncScaleToView?.(this.base.view?.camera, false);
          }
        }
        return;
      }

      const pt = this._projectCursor(e.clientX, e.clientY);
      if (pt && bsNow) {
        bsNow.targetWorld = pt;
        this.base._lastWorldPoint = pt;
        this._syncWobblePivot(pt);
        this.base.accuDrawLogic?.onMotion?.(pt, null, null);
        this.base.accuDraw?.updateIndexIndicator?.(this.base.origin, pt, pt, null, Math.abs(this.zOffsetMM) > 0.05, false);
      }
      this._updateCheatBar(false);
    };

    const onPointerUp = (e) => {
      const bsNow = this._getSculpt();
      if (bsNow && bsNow.firing && e.button === 0) {
        bsNow.firing = false;
        this._updateCheatBar(true);
      }
      if (this._viewDrag) {
        const wasDrag = this._viewDrag.isDragging;
        this._viewDrag = null;
        if (this.base) {
          this.base._lastControlMousePos = null;
          this.base._lastMetaWorldPoint = null;
        }
        if (wasDrag) {
          swallow(e);
          if (this.base?.domElement) this.base.domElement._lunoSuppressMouseUntil = performance.now() + 80;
        }
      }
    };

    const onWheel = (e) => {
      if (this.base?.activeCommand !== this || this.base?.accuDrawActive === false) return;
      if (!e.shiftKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const dir = e.deltaY < 0 ? 1 : -1;
      this.zOffsetMM = Math.max(-80, Math.min(80, Number((this.zOffsetMM + dir * this.zStepMM * 2.0).toFixed(2))));
      if (this._lastMouseScreen) {
        const pt = this._projectCursor(this._lastMouseScreen.clientX, this._lastMouseScreen.clientY);
        const bsNow = this._getSculpt();
        if (pt && bsNow) {
          bsNow.targetWorld = pt;
          this.base._lastWorldPoint = pt;
        }
      }
      this._updateCheatBar(true);
    };

    const onKeyDown = (e) => {
      if (this.base?.activeCommand !== this || this.base?.accuDrawActive === false) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
      const bsNow = this._getSculpt();
      if (!bsNow) return;

      const k = e.key.toLowerCase();
      if (k === 'r') {
        e.preventDefault();
        e.stopPropagation();
        bsNow.rescueOrphans();
        this._updateCheatBar(true);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        bsNow.commitAllToRoots();
        this._updateCheatBar(true);
      } else if (e.key === '1') {
        bsNow.params.reach = 0.0;
        bsNow.params.bipolar = 0.80;
        this._syncExternalUi('Preset: Draw Armature Spine (Reach 0%)');
      } else if (e.key === '2') {
        bsNow.params.reach = 0.48;
        bsNow.params.bipolar = 0.72;
        this._syncExternalUi('Preset: Coral Tendrils (Reach 48%)');
      } else if (e.key === '3') {
        bsNow.params.reach = 0.92;
        bsNow.params.bipolar = 0.78;
        this._syncExternalUi('Preset: Magnetic Spray (Reach 92%)');
      } else if (e.key === '4') {
        bsNow.params.reach = 0.85;
        bsNow.params.bipolar = -0.78;
        this._syncExternalUi('Preset: Sandblast −');
      } else if (e.key === '[') {
        bsNow.params.ballRadiusMM = Math.max(0.6, Number((bsNow.params.ballRadiusMM - 0.3).toFixed(2)));
        this._syncExternalUi(`Ball Radius → ${bsNow.params.ballRadiusMM.toFixed(1)}mm`);
      } else if (e.key === ']') {
        bsNow.params.ballRadiusMM = Math.min(9.0, Number((bsNow.params.ballRadiusMM + 0.3).toFixed(2)));
        this._syncExternalUi(`Ball Radius → ${bsNow.params.ballRadiusMM.toFixed(1)}mm`);
      } else if (e.key === 'Escape') {
        if (this.base?._tentativeOriginalPoint) {
          e.preventDefault();
          e.stopPropagation();
          globalThis.TentativePointHandler?._clearTentativePoint(this.base);
        } else {
          e.preventDefault();
          e.stopPropagation();
          globalThis._activeSkateboard?._selectCadTool?.('orbit');
        }
      }
    };

    dom.addEventListener('pointerdown', onPointerDown, { capture: true });
    dom.addEventListener('pointermove', onPointerMove, { capture: true });
    dom.addEventListener('wheel', onWheel, { capture: true, passive: false });
    window.addEventListener('pointerup', onPointerUp, { capture: true });
    window.addEventListener('keydown', onKeyDown, { capture: true });

    this._handlers = { onPointerDown, onPointerMove, onPointerUp, onWheel, onKeyDown };
  }

  _removeDomListeners() {
    const dom = this.base?.domElement;
    if (!this._domBound || !this._handlers) return;
    const h = this._handlers;
    if (dom) {
      dom.removeEventListener('pointerdown', h.onPointerDown, { capture: true });
      dom.removeEventListener('pointermove', h.onPointerMove, { capture: true });
      dom.removeEventListener('wheel', h.onWheel, { capture: true });
    }
    window.removeEventListener('pointerup', h.onPointerUp, { capture: true });
    window.removeEventListener('keydown', h.onKeyDown, { capture: true });
    this._domBound = false;
    this._handlers = null;
  }

  _syncExternalUi(toastMsg = null) {
    const sk = globalThis._activeSkateboard;
    if (toastMsg) sk?._setStatus?.(toastMsg);
    this._updateCheatBar(true);
    sk?.midiSculpt?.bezierHalo?.refreshValues?.();
    sk?.midiSculpt?._syncControllerVisualState?.(sk.midiSculpt.djCtrl2D);
    sk?.midiSculpt?._syncControllerVisualState?.(sk.midiSculpt.djCtrl3D);
  }

  onPoint(data) {
    this._ensureDomListeners();
    const bs = this._getSculpt();
    if (!bs) return;
    bs.active = true;

    if (data?.mode === 'hover' && data.point) {
      const pt = (data.event && Number.isFinite(data.event.clientX))
        ? (this._projectCursor(data.event.clientX, data.event.clientY) || data.point)
        : data.point;
      bs.targetWorld = [...pt];
      this.base._lastWorldPoint = [...pt];
      this._updateCheatBar(false);
    }
  }

  onRightClick() {
    if (this.base?._tentativeOriginalPoint) {
      globalThis.TentativePointHandler?._clearTentativePoint(this.base);
      return;
    }
    globalThis._activeSkateboard?._selectCadTool?.('orbit');
  }

  _ensureCheatBar() {
    const sk = globalThis._activeSkateboard;
    if (!sk?._stageWrap) return;
    if (!this._cheatBarEl) {
      const el = document.createElement('div');
      el.style.cssText = [
        'position:absolute', 'left:50%', 'bottom:42px', 'transform:translateX(-50%)',
        'z-index:15', 'padding:5px 11px', 'border-radius:999px',
        'background:rgba(13, 17, 23, 0.90)', 'border:1px solid rgba(251, 146, 60, 0.55)',
        'color:#cbd5e1', 'font-family:ui-monospace,monospace', 'font-size:10px',
        'white-space:nowrap', 'display:none', 'pointer-events:auto', 'gap:6px',
        'align-items:center', 'flex-wrap:wrap', 'justify-content:center',
        'max-width:calc(100% - 24px)', 'box-shadow:0 4px 18px rgba(0,0,0,0.5)'
      ].join(';');
      sk._stageWrap.appendChild(el);
      this._cheatBarEl = el;
    }
    this._updateCheatBar(true);
  }

  _updateCheatBar(force = false) {
      if (!this._cheatBarEl) return;
      const isActive = Boolean(this.base?.activeCommand === this && this.base?.accuDrawActive !== false);
      this._cheatBarEl.style.display = isActive ? 'flex' : 'none';
      if (!isActive) return;

      const now = performance.now();
      if (!force && (now - this._lastCheatSyncMs) < 120) return;
      this._lastCheatSyncMs = now;

      const sk = globalThis._activeSkateboard;
      const bs = this._getSculpt();
      if (!bs) return;
      const st = bs.getStats();
      const p = bs.params;
      const reachPct = Math.round(p.reach * 100);
      const reachTag = p.reach <= 0.04 ? 'DRAW' : (p.reach < 0.78 ? 'CORAL' : 'MAG SPRAY');
      const isBlast = p.bipolar < -0.08;

      const pill = (on, col = '#fb923c') =>
        `padding:2px 6px;border-radius:999px;border:1px solid ${on ? col : '#334155'};` +
        `background:${on ? 'rgba(15,28,44,0.92)' : 'rgba(15,23,42,0.85)'};` +
        `color:${on ? col : '#94a3b8'};font-family:inherit;font-size:9.5px;font-weight:700;cursor:pointer`;

      this._cheatBarEl.innerHTML =
        `<span style="color:#fb923c;font-weight:800">🫧 BALL SCULPT</span>` +
        `<span style="color:#94a3b8">${st.total} (<span style="color:#38bdf8">${st.roots}R</span>·${st.dependents}C)</span>` +
        `<button type="button" data-bs-act="reach" style="${pill(true, p.reach <= 0.04 ? '#34d399' : '#fb923c')}" title="Cycle Reach: Draw (0%) / Coral (48%) / Mag Spray (92%) [Keys 1/2/3]">Reach ${reachPct}% ${reachTag}</button>` +
        `<button type="button" data-bs-act="bipolar" style="${pill(true, isBlast ? '#38bdf8' : '#fb923c')}" title="Toggle Spray (+) vs Sandblast (−) [Key 4 / Crossfader]">${isBlast ? '💨 BLAST −' : '🎨 SPRAY +'}</button>` +
        `<button type="button" data-bs-act="mirror" style="${pill(p.mirrorX, '#facc15')}" title="Toggle X=0 Symmetry Mirror">±X ${p.mirrorX ? 'ON' : 'OFF'}</button>` +
        `<button type="button" data-bs-act="seed" style="${pill(false, '#34d399')}" title="Seed symmetric buttress starter spines onto the truck">🌱 Seed</button>` +
        `<button type="button" data-bs-act="commit" style="${pill(false, '#00f2fe')}" title="Promote all spheres to Roots & Save [Enter / FX2]">🔒 Commit</button>` +
        `<button type="button" data-bs-act="rescue" style="${pill(st.orphans > 0, '#ef4444')}" title="Rescue fading orphans into Roots [Key R / Cue]">🛟 Rescue${st.orphans > 0 ? ' (' + st.orphans + ')' : ''}</button>` +
        `<button type="button" data-bs-act="slice" style="${pill(false, '#c084fc')}" title="Slice spheres along X-axis into closed snappable AccuDraw loft curves!">🔪 Slice</button>` +
        `<button type="button" data-bs-act="export" style="${pill(false, '#a3e635')}" title="Export Spines + Roots + Clay JSON (mm) to clipboard & Outbox">📋 JSON</button>` +
        `<button type="button" data-bs-act="dj" style="${pill(Boolean(sk?.midiSculpt?.djActive), '#00f2fe')}" title="Open 22-Control 2D DJ MIX-101 + Bezier Halo">🎛️ 2D DJ</button>` +
        `<button type="button" data-bs-act="clear" style="${pill(false, '#ff7b72')}" title="Clear all sculpted spheres">🧹</button>` +
        `<span style="color:#64748b">Hold LMB:Spray • RMB-Drag:Orbit • Space:Wobble</span>`;

      const bind = (act, fn) => {
        const el = this._cheatBarEl.querySelector(`[data-bs-act="${act}"]`);
        if (el) el.onclick = (e) => { e.stopPropagation(); fn(); };
      };
      bind('reach', () => {
        p.reach = p.reach <= 0.04 ? 0.48 : (p.reach < 0.78 ? 0.92 : 0.0);
        this._syncExternalUi(`Reach → ${Math.round(p.reach * 100)}%`);
      });
      bind('bipolar', () => {
        p.bipolar = p.bipolar < 0 ? 0.75 : -0.75;
        this._syncExternalUi(p.bipolar < 0 ? 'Mode → Sandblast (−)' : 'Mode → Spray (+)');
      });
      bind('mirror', () => {
        p.mirrorX = !p.mirrorX;
        this._syncExternalUi(p.mirrorX ? 'X=0 Symmetry ON' : 'X=0 Symmetry OFF');
      });
      bind('seed', () => { bs.seedOnArmature(); this._updateCheatBar(true); });
      bind('commit', () => { bs.commitAllToRoots(); this._updateCheatBar(true); });
      bind('rescue', () => { bs.rescueOrphans(); this._updateCheatBar(true); });
      bind('slice', () => { bs.sliceCrossSections({ axis: 'x', stepMM: 8.0 }); });
      bind('export', () => { bs.copyExportToClipboard(); });
      bind('dj', () => {
        sk?._ensureMidiSculptReady?.().then(() => sk.midiSculpt?.toggleDjSurface?.()).then(() => this._updateCheatBar(true));
      });
      bind('clear', () => { bs.clearAll(); this._updateCheatBar(true); });
    }
  reset() {
    const bs = this._getSculpt();
    if (bs) {
      bs.active = false;
      bs.firing = false;
      bs._onUiSync = null;
    }
    this._viewDrag = null;
    this._removeDomListeners();
    if (this._cheatBarEl) this._cheatBarEl.style.display = 'none';
  }

  dispose() {
    this.reset();
    if (this._cheatBarEl && this._cheatBarEl.parentElement) {
      this._cheatBarEl.remove();
      this._cheatBarEl = null;
    }
  }

  _initSceneObjects() {
      const THREE = this.sk?.app?.THREE;
      const scene = this.sk?.app?.scene;
      if (!THREE || !scene) return;

      const grp = new THREE.Group();
      grp.name = 'BallSculpt3DGroup';
      grp.userData.cadLayer = 'ball_sculpt';
      grp.userData.isPickable = false;

      const MAX = BallSculpt3D.MAX_BALLS;
      const sphereGeo = new THREE.SphereGeometry(1, 12, 9);
      const sphereMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.48,
        metalness: 0.08
      });
      const inst = new THREE.InstancedMesh(sphereGeo, sphereMat, MAX);
      inst.name = 'BallSculptSpheres';
      inst.frustumCulled = false;
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.count = 0;
      inst.setColorAt(0, new THREE.Color(1, 1, 1));
      const mArr = inst.instanceMatrix.array;
      for (let i = 0; i < MAX; i++) mArr[16 * i + 15] = 1;
      inst.userData.isPickable = false;
      inst.raycast = () => {};
      grp.add(inst);
      this.instMesh = inst;

      // Ordered Medial-Axis Spine Centerline Overlay
      const spGrp = new THREE.Group();
      spGrp.name = 'BallSculptSpineLines';
      spGrp.userData.isPickable = false;
      spGrp.renderOrder = 955;
      grp.add(spGrp);
      this.spineGroup = spGrp;

      // Particle flight streaks
      const MAXP = BallSculpt3D.MAX_PARTICLES;
      const sPos = new Float32Array(MAXP * 6);
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
      const sMat = new THREE.LineBasicMaterial({
        color: 0xff9a3c,
        transparent: true,
        opacity: 0.88,
        depthTest: true
      });
      const streaks = new THREE.LineSegments(sGeo, sMat);
      streaks.name = 'BallSculptStreaks';
      streaks.frustumCulled = false;
      streaks.raycast = () => {};
      grp.add(streaks);
      this.streakLines = streaks;
      this._streakPos = sPos;

      // Tool visuals (nozzle, spray cone, target ghost sphere + mirror ghost + magnetic reach ring)
      const tGrp = new THREE.Group();
      tGrp.name = 'BallSculptToolVisuals';
      tGrp.visible = false;
      tGrp.userData.isPickable = false;
      tGrp.userData.isCompassPart = true;

      const noPick = (obj) => {
        obj.raycast = () => {};
        obj.userData.isPickable = false;
        return obj;
      };

      this.ghostSphere = noPick(new THREE.Mesh(
        new THREE.SphereGeometry(1, 14, 10),
        new THREE.MeshBasicMaterial({ color: 0xff9a3c, wireframe: true, transparent: true, opacity: 0.72, depthTest: false })
      ));
      this.mirrorGhostSphere = noPick(new THREE.Mesh(
        new THREE.SphereGeometry(1, 12, 8),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, wireframe: true, transparent: true, opacity: 0.42, depthTest: false })
      ));

      const ringGeo = new THREE.RingGeometry(0.92, 1.0, 32);
      this.reachRing = noPick(new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: 0x00f2fe, side: THREE.DoubleSide, transparent: true, opacity: 0.34, depthTest: false })
      ));

      const coneGeo = new THREE.ConeGeometry(1, 1, 20, 1, true);
      coneGeo.translate(0, -0.5, 0);
      this.sprayCone = noPick(new THREE.Mesh(
        coneGeo,
        new THREE.MeshBasicMaterial({ color: 0xff9a3c, wireframe: true, transparent: true, opacity: 0.25 })
      ));

      const canGeo = new THREE.CylinderGeometry(0.0018, 0.0022, 0.011, 14);
      canGeo.translate(0, -0.0055, 0);
      this.sprayCan = noPick(new THREE.Mesh(
        canGeo,
        new THREE.MeshStandardMaterial({ color: 0xff9a3c, roughness: 0.35, metalness: 0.45 })
      ));

      tGrp.add(this.ghostSphere, this.mirrorGhostSphere, this.reachRing, this.sprayCone, this.sprayCan);
      grp.add(tGrp);
      this.toolGroup = tGrp;

      scene.add(grp);
      this.group = grp;
    }

  _beginOrContinueDrawStroke(T) {
      const rM = Math.max(0.0006, (this.params.ballRadiusMM || 2.6) * 0.001);
      if (!this._activeStroke) {
        const id = this.strokes.length;
        this._activeStroke = {
          id,
          createdAt: new Date().toISOString(),
          mirrorX: Boolean(this.params.mirrorX),
          points: []
        };
        this.strokes.push(this._activeStroke);
      }
      const minDist = rM * 0.62;
      if (!this._lastDrawPos || Math.hypot(T.x - this._lastDrawPos[0], T.y - this._lastDrawPos[1], T.z - this._lastDrawPos[2]) >= minDist) {
        const idx = this.addBallSymmetric(T.x, T.y, T.z, rM, {
          strokeId: this._activeStroke.id,
          forceRoot: true
        });
        if (idx >= 0) {
          this._activeStroke.points.push({ x: T.x, y: T.y, z: T.z, r: rM, idx });
          this._rebuildSpineLines();
        }
        this._lastDrawPos = [T.x, T.y, T.z];
      }
    }

  _rebuildSpineLines() {
      const THREE = this.sk?.app?.THREE;
      if (!THREE || !this.spineGroup) return;
      while (this.spineGroup.children.length > 0) {
        const ch = this.spineGroup.children.pop();
        this.spineGroup.remove(ch);
        ch.geometry?.dispose?.();
        ch.material?.dispose?.();
      }
      const matMain = new THREE.LineBasicMaterial({ color: 0x00ffaa, transparent: true, opacity: 0.92, depthTest: false });
      const matMir = new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.55, depthTest: false });

      for (const s of this.strokes) {
        if (!s?.points || s.points.length < 2) continue;
        const pts = s.points.map(p => new THREE.Vector3(p.x, p.y, p.z));
        const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), matMain);
        ln.raycast = () => {};
        this.spineGroup.add(ln);
        if (s.mirrorX) {
          const mPts = s.points.map(p => new THREE.Vector3(-p.x, p.y, p.z));
          const mln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(mPts), matMir);
          mln.raycast = () => {};
          this.spineGroup.add(mln);
        }
      }
    }

  seedOnArmature() {
      const sk = this.sk;
      if (!sk?.truckBuilder) return 0;
      const tp = sk.truckBuilder.params;
      const MM = 0.001;
      const axY = tp.axleHeight * MM;
      const axZ = tp.axleOffsetZ * MM;
      const kpRad = (tp.kingpinAngleDeg * Math.PI) / 180;
      const ringT = sk.truckBuilder.getComputedRingCenterT();
      const rY = (tp.baseThick + ringT * Math.cos(kpRad)) * MM;
      const rZ = (tp.kingpinBaseZ + ringT * Math.sin(kpRad)) * MM;
      const pivY = tp.pivotCupY * MM;
      const pivZ = tp.pivotCupZ * MM;

      // Seed two clean symmetric medial-axis buttress starter spines (Kingpin Ring -> Axle & Pivot Pin -> Axle)
      const prevMirror = this.params.mirrorX;
      this.params.mirrorX = true;

      const addSpine = (ctrlPts) => {
        const id = this.strokes.length;
        const st = { id, createdAt: new Date().toISOString(), mirrorX: true, points: [] };
        const steps = 14;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const p0 = ctrlPts[0], p1 = ctrlPts[1], p2 = ctrlPts[2];
          const mt = 1 - u;
          const x = mt * mt * p0[0] + 2 * mt * u * p1[0] + u * u * p2[0];
          const y = mt * mt * p0[1] + 2 * mt * u * p1[1] + u * u * p2[1];
          const z = mt * mt * p0[2] + 2 * mt * u * p1[2] + u * u * p2[2];
          const r = (p0[3] * (1 - u) + p2[3] * u);
          const idx = this.addBallSymmetric(x, y, z, r, { strokeId: id, forceRoot: true });
          if (idx >= 0) st.points.push({ x, y, z, r, idx });
        }
        this.strokes.push(st);
      };

      // Kingpin flying buttress starter spine (Right side, mirrored automatically to Left!)
      addSpine([
        [14.5 * MM, rY, rZ - 4 * MM, 3.2 * MM],
        [29.0 * MM, (rY + axY) * 0.48, (rZ + axZ) * 0.35, 3.6 * MM],
        [48.0 * MM, axY - 2.5 * MM, axZ - 3.5 * MM, 2.8 * MM]
      ]);

      // Pivot throat starter spine
      addSpine([
        [3.5 * MM, pivY + 4.0 * MM, pivZ + 1.0 * MM, 3.0 * MM],
        [20.0 * MM, (pivY + axY) * 0.52, (pivZ + axZ) * 0.56, 3.2 * MM],
        [42.0 * MM, axY - 2.0 * MM, axZ + 2.5 * MM, 2.6 * MM]
      ]);

      this.params.mirrorX = prevMirror;
      this._rebuildSpineLines();
      this._syncInstancedMesh();
      this.saveToStorage();
      sk._setStatus?.(`🌱 Seeded symmetric buttress starter spines (${this.N} roots) — now spray clay or sandblast!`);
      this._syncUi();
      return this.N;
    }

  clearAll() {
      this.N = 0;
      this.PN = 0;
      this._deadCount = 0;
      this._orphanCount = 0;
      this._rootCount = 0;
      this._grid.clear();
      this.strokes = [];
      this._activeStroke = null;
      this._lastDrawPos = null;
      this._dirtyMesh = true;
      this._dirtyGrid = false;
      this._dirtyConnectivity = false;
      this._rebuildSpineLines();
      this._syncInstancedMesh();
      this.saveToStorage();
      this._syncUi();
    }

  commitAllToRoots() {
      let promoted = 0;
      for (let i = 0; i < this.N; i++) {
        if (this.PR[i] <= 0) continue;
        if ((this.PFLAGS[i] & BallSculpt3D.FLAG_ROOT) === 0 || this.PORPHAN[i] > 0) {
          this.PFLAGS[i] |= BallSculpt3D.FLAG_ROOT;
          this.PORPHAN[i] = 0;
          promoted++;
        }
      }
      this._orphanCount = 0;
      this._commitFlashUntil = performance.now() + 450;
      this._dirtyMesh = true;
      this.saveToStorage();
      this.sk?._setStatus?.(`🔒 Committed & saved ${this.N} spheres to Roots (${promoted} newly anchored)`);
      this._syncUi();
      return promoted;
    }

  saveToStorage() {
      try {
        const payload = this.exportJsonPayload();
        localStorage.setItem('skateboard:ballsculpt_autosave_v1', JSON.stringify(payload));
      } catch (e) {}
    }

  loadFromStorage() {
      try {
        const raw = localStorage.getItem('skateboard:ballsculpt_autosave_v1');
        if (!raw) return 0;
        const data = JSON.parse(raw);
        return this.importJsonPayload(data);
      } catch (e) {
        return 0;
      }
    }

  importJsonPayload(data) {
      if (!data || typeof data !== 'object') return 0;
      const toWorld = (mm) => this.sk?._truckMMToWorld
        ? this.sk._truckMMToWorld(mm)
        : [mm[0] * 0.001, mm[1] * 0.001, mm[2] * 0.001];

      this.clearAll();
      const prevMirror = this.params.mirrorX;
      this.params.mirrorX = false;

      const addArr = (arr, isRoot) => {
        if (!Array.isArray(arr)) return;
        for (const item of arr) {
          if (!Array.isArray(item) || item.length < 4) continue;
          const w = toWorld([item[0], item[1], item[2]]);
          this.addBall(w[0], w[1], w[2], Math.max(0.0005, item[3] * 0.0005), { forceRoot: isRoot });
        }
      };
      addArr(data.roots, true);
      addArr(data.cloud, false);
      if (Array.isArray(data.balls)) addArr(data.balls, true);

      if (Array.isArray(data.spines)) {
        this.strokes = data.spines.map((sp, idx) => ({
          id: sp.id ?? idx,
          mirrorX: Boolean(sp.mirrorX),
          points: (sp.stations || []).map(st => {
            const w = toWorld([st[0], st[1], st[2]]);
            return { x: w[0], y: w[1], z: w[2], r: Math.max(0.0005, (st[3] || 4) * 0.0005), idx: -1 };
          })
        }));
      }

      this.params.mirrorX = prevMirror;
      this._rebuildSpineLines();
      this._syncInstancedMesh();
      this._syncUi();
      return this.N;
    }

  async copyExportToClipboard() {
      const payload = this.exportJsonPayload();
      const json = JSON.stringify(payload, null, 2);
      let copied = false;
      try {
        await navigator.clipboard?.writeText?.(json);
        copied = true;
      } catch (e) {}
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({
            type: 'luno:stage-outbox',
            title: `Ball Sculpt (${payload.count} spheres · ${payload.spines.length} spines, mm)`,
            data: payload
          }, '*');
        }
      } catch (e) {}
      this.sk?._setStatus?.(copied
        ? `📋 Exported ${payload.count} spheres + ${payload.spines.length} spine(s) (mm) to clipboard & Outbox!`
        : `Exported ${payload.count} spheres to Outbox.`);
      return payload;
    }

  slicePlaneContours(planeOriginW, planeNormalW, opts = {}) {
      const THREE = this.sk?.app?.THREE;
      if (!THREE || this.N === 0) return [];

      const N = new THREE.Vector3(...planeNormalW).normalize();
      const ref = Math.abs(N.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      const U = new THREE.Vector3().crossVectors(ref, N).normalize();
      const V = new THREE.Vector3().crossVectors(N, U).normalize();
      const O = new THREE.Vector3(...planeOriginW);

      // 1. Project every sphere intersected by the plane into 2D circles (u, v, rc)
      const circles = [];
      let minU = 1e9, maxU = -1e9, minV = 1e9, maxV = -1e9;
      for (let i = 0; i < this.N; i++) {
        const r = this.PR[i];
        if (r <= 0) continue;
        const dx = this.PX[3 * i] - O.x;
        const dy = this.PX[3 * i + 1] - O.y;
        const dz = this.PX[3 * i + 2] - O.z;
        const distN = dx * N.x + dy * N.y + dz * N.z;
        if (Math.abs(distN) >= r) continue;

        const rc = Math.sqrt(Math.max(0, r * r - distN * distN));
        if (rc < 0.00025) continue;
        const cu = dx * U.x + dy * U.y + dz * U.z;
        const cv = dx * V.x + dy * V.y + dz * V.z;
        circles.push([cu, cv, rc]);
        if (cu - rc < minU) minU = cu - rc;
        if (cu + rc > maxU) maxU = cu + rc;
        if (cv - rc < minV) minV = cv - rc;
        if (cv + rc > maxV) maxV = cv + rc;
      }
      if (circles.length === 0) return [];

      // 2. Evaluate 2D smooth-union SDF on a crisp ~0.65mm grid
      const cellM = Math.max(0.00045, (opts.gridStepMM || 0.65) * 0.001);
      const smoothK = Math.max(0, (opts.smoothMM !== undefined ? opts.smoothMM : 0.75) * 0.001);
      const pad = cellM * 2.5 + smoothK;
      minU -= pad; maxU += pad; minV -= pad; maxV += pad;

      const nu = Math.min(180, Math.max(12, Math.ceil((maxU - minU) / cellM) + 1));
      const nv = Math.min(180, Math.max(12, Math.ceil((maxV - minV) / cellM) + 1));
      const du = (maxU - minU) / (nu - 1);
      const dv = (maxV - minV) / (nv - 1);

      const field = new Float32Array(nu * nv);
      const smin = (a, b, k) => {
        if (k <= 1e-7) return a < b ? a : b;
        const h = Math.max(k - Math.abs(a - b), 0) / k;
        return Math.min(a, b) - h * h * k * 0.25;
      };

      for (let iv = 0; iv < nv; iv++) {
        const v = minV + iv * dv;
        const rowOff = iv * nu;
        for (let iu = 0; iu < nu; iu++) {
          const u = minU + iu * du;
          let d = 1e9;
          for (let c = 0; c < circles.length; c++) {
            const ci = circles[c];
            const dc = Math.hypot(u - ci[0], v - ci[1]) - ci[2];
            d = c === 0 ? dc : smin(d, dc, smoothK);
          }
          field[rowOff + iu] = d;
        }
      }

      // 3. 2D Marching Squares segment extraction
      const segs = [];
      const interp = (a, b, va, vb) => {
        const denom = va - vb;
        const t = Math.abs(denom) > 1e-9 ? Math.max(0, Math.min(1, va / denom)) : 0.5;
        return a + (b - a) * t;
      };

      const edgePt = (eId, iu, iv, f00, f10, f11, f01) => {
        const u0 = minU + iu * du, u1 = u0 + du;
        const v0 = minV + iv * dv, v1 = v0 + dv;
        if (eId === 0) return [interp(u0, u1, f00, f10), v0]; // bottom
        if (eId === 1) return [u1, interp(v0, v1, f10, f11)]; // right
        if (eId === 2) return [interp(u0, u1, f01, f11), v1]; // top
        return [u0, interp(v0, v1, f00, f01)];                 // left
      };

      // Standard lookup table (bit0=00, bit1=10, bit2=11, bit3=01; inside = < 0)
      const MS_TABLE = [
        [], [[3, 0]], [[0, 1]], [[3, 1]],
        [[1, 2]], [[3, 2], [0, 1]], [[0, 2]], [[3, 2]],
        [[2, 3]], [[2, 0]], [[0, 3], [1, 2]], [[2, 1]],
        [[1, 3]], [[1, 0]], [[0, 3]], []
      ];

      for (let iv = 0; iv < nv - 1; iv++) {
        const r0 = iv * nu;
        const r1 = (iv + 1) * nu;
        for (let iu = 0; iu < nu - 1; iu++) {
          const f00 = field[r0 + iu];
          const f10 = field[r0 + iu + 1];
          const f11 = field[r1 + iu + 1];
          const f01 = field[r1 + iu];
          let code = 0;
          if (f00 < 0) code |= 1;
          if (f10 < 0) code |= 2;
          if (f11 < 0) code |= 4;
          if (f01 < 0) code |= 8;
          const pairs = MS_TABLE[code];
          for (let k = 0; k < pairs.length; k++) {
            const [eA, eB] = pairs[k];
            segs.push([
              edgePt(eA, iu, iv, f00, f10, f11, f01),
              edgePt(eB, iu, iv, f00, f10, f11, f01)
            ]);
          }
        }
      }
      if (segs.length < 3) return [];

      // 4. Stitch segments into closed loops
      const pKey = (pt) => `${Math.round(pt[0] * 1e5)},${Math.round(pt[1] * 1e5)}`;
      const adj = new Map();
      segs.forEach(([a, b], sIdx) => {
        const ka = pKey(a), kb = pKey(b);
        if (!adj.has(ka)) adj.set(ka, []);
        if (!adj.has(kb)) adj.set(kb, []);
        adj.get(ka).push({ sIdx, next: b, nextKey: kb });
        adj.get(kb).push({ sIdx, next: a, nextKey: ka });
      });

      const used = new Uint8Array(segs.length);
      const loops2D = [];

      for (let i = 0; i < segs.length; i++) {
        if (used[i]) continue;
        used[i] = 1;
        const [startPt, secondPt] = segs[i];
        const startKey = pKey(startPt);
        const loop = [startPt, secondPt];
        let curKey = pKey(secondPt);

        let guard = segs.length + 2;
        while (curKey !== startKey && guard-- > 0) {
          const list = adj.get(curKey);
          if (!list) break;
          let stepped = false;
          for (const cand of list) {
            if (used[cand.sIdx]) continue;
            used[cand.sIdx] = 1;
            loop.push(cand.next);
            curKey = cand.nextKey;
            stepped = true;
            break;
          }
          if (!stepped) break;
        }
        if (loop.length >= 6) loops2D.push(loop);
      }

      // 5. Light Laplacian smooth + Ramer-Douglas-Peucker simplification -> 3D world coords
      const simplifyTol = Math.max(0.00012, (opts.simplifyMM || 0.22) * 0.001);
      const rdp = (pts, eps) => {
        if (pts.length <= 3) return pts;
        let maxD = 0, maxIdx = 0;
        const a = pts[0], b = pts[pts.length - 1];
        const abx = b[0] - a[0], aby = b[1] - a[1];
        const abLen = Math.hypot(abx, aby) || 1;
        for (let i = 1; i < pts.length - 1; i++) {
          const d = Math.abs(aby * pts[i][0] - abx * pts[i][1] + b[0] * a[1] - b[1] * a[0]) / abLen;
          if (d > maxD) { maxD = d; maxIdx = i; }
        }
        if (maxD > eps) {
          const left = rdp(pts.slice(0, maxIdx + 1), eps);
          const right = rdp(pts.slice(maxIdx), eps);
          return [...left.slice(0, -1), ...right];
        }
        return [a, b];
      };

      const loops3D = [];
      for (const rawLoop of loops2D) {
        // Remove duplicate closing point before smoothing
        const pts = rawLoop.slice(0, rawLoop.length - 1);
        if (pts.length < 5) continue;
        // 1-pass circular smooth
        const smoothed = pts.map((pt, idx) => {
          const prev = pts[(idx - 1 + pts.length) % pts.length];
          const next = pts[(idx + 1) % pts.length];
          return [
            pt[0] * 0.5 + (prev[0] + next[0]) * 0.25,
            pt[1] * 0.5 + (prev[1] + next[1]) * 0.25
          ];
        });
        // Split into two halves for closed RDP so loop stays balanced
        const half = Math.floor(smoothed.length * 0.5);
        const partA = rdp(smoothed.slice(0, half + 1), simplifyTol);
        const partB = rdp([...smoothed.slice(half), smoothed[0]], simplifyTol);
        const clean2D = [...partA.slice(0, -1), ...partB.slice(0, -1)];
        if (clean2D.length < 4) continue;

        const pts3D = clean2D.map(([u, v]) => [
          O.x + U.x * u + V.x * v,
          O.y + U.y * u + V.y * v,
          O.z + U.z * u + V.z * v
        ]);
        loops3D.push(pts3D);
      }
      return loops3D;
    }

  async sliceCrossSections(opts = {}) {
      const sk = this.sk;
      if (!sk || this.N === 0) {
        sk?._setStatus?.('No clay spheres to slice yet — spray or click 🌱 Seed first!');
        return { count: 0, slices: [] };
      }

      await sk._ensureAccuDrawLoaded?.();
      const slice = sk._accuDrawSlice;
      const adapter = slice?.adapter;
      if (!adapter) return { count: 0, slices: [] };
      if (typeof globalThis.PathElement === 'undefined' && typeof slice.loadTool === 'function') {
        await slice.loadTool('path', false);
      }

      const axis = String(opts.axis || 'x').toLowerCase();
      const axisIdx = axis === 'y' ? 1 : (axis === 'z' ? 2 : 0);
      const normal = axis === 'y' ? [0, 1, 0] : (axis === 'z' ? [0, 0, 1] : [1, 0, 0]);
      const stepM = Math.max(0.002, (opts.stepMM || 8.0) * 0.001);

      // Find bounding span along chosen axis
      let minA = 1e9, maxA = -1e9;
      for (let i = 0; i < this.N; i++) {
        const r = this.PR[i];
        if (r <= 0) continue;
        const val = this.PX[3 * i + axisIdx];
        if (val - r < minA) minA = val - r;
        if (val + r > maxA) maxA = val + r;
      }
      if (minA >= maxA) return { count: 0, slices: [] };

      // Remove previous auto-generated ball-sculpt slices if replace !== false
      if (opts.replace !== false && Array.isArray(adapter.cadElements)) {
        for (let i = adapter.cadElements.length - 1; i >= 0; i--) {
          const el = adapter.cadElements[i];
          if (el?.userData?.fromBallSculptSlice) {
            if (el.threejsObject && adapter.view?.scene) {
              adapter.view.scene.remove(el.threejsObject);
              el.threejsObject.traverse?.(c => { c.geometry?.dispose?.(); c.material?.dispose?.(); });
            }
            adapter.cadElements.splice(i, 1);
          }
        }
      }

      // Build symmetric stations around 0 for X-axis, or evenly spaced for Y/Z
      const stations = [];
      if (axis === 'x') {
        const maxAbs = Math.max(Math.abs(minA), Math.abs(maxA));
        const nHalf = Math.floor(maxAbs / stepM);
        for (let k = -nHalf; k <= nHalf; k++) stations.push(k * stepM);
      } else {
        for (let v = minA + stepM * 0.5; v <= maxA - stepM * 0.25; v += stepM) stations.push(v);
      }

      const palette = [0x00f2fe, 0x38bdf8, 0x34d399, 0xa3e635, 0xfacc15, 0xfb923c];
      const created = [];

      for (let sIdx = 0; sIdx < stations.length; sIdx++) {
        const stVal = stations[sIdx];
        const org = [0, 0, 0];
        org[axisIdx] = stVal;
        const loops = this.slicePlaneContours(org, normal, opts);
        const colHex = palette[sIdx % palette.length];

        loops.forEach((pts3D, lIdx) => {
          const pathEl = new globalThis.PathElement();
          pathEl.closed = true;
          pathEl.color = colHex;
          pathEl.lineWidth = sk.layerState?.sketchLineWidth || 3;
          pathEl.author = 'ball-sculpt-slicer';
          pathEl.name = `Slice_${axis.toUpperCase()}_${(stVal * 1000).toFixed(1)}mm${loops.length > 1 ? '_' + (lIdx + 1) : ''}`;
          pathEl.userData = { fromBallSculptSlice: true, axis, stationMM: Number((stVal * 1000).toFixed(2)) };
          pathEl.vertices = pts3D.map(pt => ({ point: [...pt], radius: 0, bulge: 0 }));
          pathEl.points = pts3D.map(pt => [...pt]);
          pathEl.updateDimensions?.();

          adapter.cadElements.push(pathEl);
          if (typeof globalThis.ElementOperations !== 'undefined') {
            globalThis.ElementOperations.rebuildPermanentVisual(adapter, pathEl);
          }
          created.push(pathEl);
        });
      }

      sk._accuDrawPanel?.refreshPartsAndMarkup?.();
      sk._applyLayerAppearance?.();
      sk._setStatus?.(`🔪 Generated ${created.length} closed loft slice curve(s) along ${axis.toUpperCase()} (${(stepM * 1000).toFixed(0)}mm spacing)!`);
      return { count: created.length, slices: created };
    }
}

globalThis.BallSculptCommand = BallSculptCommand;
if (typeof window !== 'undefined') window.BallSculptCommand = BallSculptCommand;