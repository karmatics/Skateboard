/**
 * SoftLine3DCommand — Mouse-Native + MIDI Z-Pull Polyline & Capsule-Pipe CAD Tool
 * --------------------------------------------------------------------------------
 * Clean, non-captive MicroStation/AccuDraw workflow:
 *   • Hover: Moves crisp tiny 3D Jack Crosshair on AccuDraw's active base plane
 *     (showing translucent 2D/3D Offset Box + clean ruler ticks & outward X/Y/Z dims).
 *   • LMB Click (<5px): Places point cleanly on plane.
 *   • LMB Press & Drag (>=5px, without Shift/RMB): Pulls perpendicular box face
 *     (Red = X-normal, Green = Y-normal, Blue = Z-normal) starting smoothly at cursor
 *     with zero jump! Releasing LMB places the 3D point.
 *   • LMB + RMB Chord (or Middle-Click): Native Tentative Snap (TentativePointHandler)
 *     to ANY Truck, 4-View SVG Blueprint, or CAD point/midpoint/vertex — hit G to
 *     move AccuDraw origin there anytime!
 *   • RMB Tap (<5px): MicroStation Reset! (1st tap clears tentative / finishes active
 *     polyline; 2nd tap when idle exits cleanly back to Orbit — never holds you captive!)
 *   • RMB Drag (>=5px): Orbits 3D view smoothly.
 *   • Shift + Click: Inverts floatingOrigin preference for that point (e.g. keeps
 *     origin anchored so you stay drawing on the 3D box! Toggle default via M+O).
 *   • Shift + Drag: Edits highlighted Vertex / splits Midpoint (◆) / continues Endpoint (◎),
 *     or orbits/pans view when over empty space!
 */
class SoftLine3DCommand {

  constructor(baseController) {
      this.base = baseController;
      this.tempElement = null;
      this.previewShape = null;
      this.allowSelfSnap = true;
      // Keep native LMB+RMB & Middle-Click TentativePointHandler enabled,
      // while explicitly owning LMB/RMB drags so smart-background never hijacks Z-Pull!
      this.suppressLegacyTentative = false;
      this.ownsLeftDrag = true;
      this.ownsRightDrag = true;

      // LMB-Drag mode toggle (Shift ALWAYS inverts):
      //   'zpull' -> LMB Drag pulls 3D box face; Shift+LMB Drag orbits view
      //   'orbit' -> LMB Drag orbits view;       Shift+LMB Drag pulls 3D box face
      this.lmbDragMode = 'zpull';

      this.zOffsetMM = 0;
      this.zStepMM = 0.75;
      this.capsuleEnabled = false;
      this.capsuleRadiusMM = 1.6;
      this.boxOpacity = 0.22;
      this.dimOpacity = 0.78;
      this.zPullDragEnabled = true;
      this.mirrorX = false;

      this._boxGroup = null;
      this._editGroup = null;
      this._cheatBarEl = null;
      this._lastHoverWorld = null;
      this._lastMouseScreen = null;

      this._lmbDrag = null;
      this._viewDrag = null;
      this._hoveredTarget = null;
      this._activeEdit = null;
      this._domListenersBound = false;
      this._boundHandlers = null;
      this._onUiSync = null;
    }
  isMidAction() {
    return Boolean(this._activeEdit || this._lmbDrag?.isZPulling || this._viewDrag?.isDragging);
  }

  hasPickableUnderPointer(controller, event) {
    return Boolean(event?.shiftKey && this._hoveredTarget);
  }

  _getTHREE() {
    return globalThis.THREE;
  }

  _getUnitScale() {
    return this.base?.accuDrawLogic?.unitScale || 0.001;
  }

  _getColorHexInt() {
    const c = this.base?.currentColor || '#00ff88';
    if (typeof c === 'number') return c;
    return parseInt(String(c).replace('#', ''), 16) || 0x00ff88;
  }

  _classifyAxisColor(vec3) {
    const ax = Math.abs(vec3.x), ay = Math.abs(vec3.y), az = Math.abs(vec3.z);
    if (ax >= ay && ax >= az) return { axis: 'X', hex: 0xff4d4f, css: '#ff4d4f', name: 'Red' };
    if (ay >= ax && ay >= az) return { axis: 'Y', hex: 0x3fb950, css: '#3fb950', name: 'Green' };
    return { axis: 'Z', hex: 0x38bdf8, css: '#38bdf8', name: 'Blue' };
  }

  _pickPerpendicularBoxFace(pressPt) {
    const THREE = this._getTHREE();
    const cam = this.base?.view?.camera;
    const rot = this.base?.rotationMatrix || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const X = new THREE.Vector3(...rot[0]).normalize();
    const Y = new THREE.Vector3(...rot[1]).normalize();
    const Z = new THREE.Vector3(...rot[2]).normalize();
    const P = new THREE.Vector3(...pressPt);

    let viewDir = new THREE.Vector3(0, 0, -1);
    if (cam) viewDir = P.clone().sub(cam.position).normalize();

    const dotX = Math.abs(viewDir.dot(X));
    const dotY = Math.abs(viewDir.dot(Y));
    const faceNormal = dotX >= dotY ? X : Y;
    const cls = this._classifyAxisColor(faceNormal);

    return {
      faceNormal,
      axisLabel: cls.axis,
      colorHex: cls.hex,
      colorCss: cls.css,
      colorName: cls.name
    };
  }

  _intersectScreenWithPlane(clientX, clientY, planePoint, planeNormal) {
      const THREE = this._getTHREE();
      const dom = this.base?.domElement;
      const cam = this.base?.view?.camera;
      if (!THREE || !dom || !cam) return null;

      const run = () => {
        const rect = dom.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;

        const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

        const rc = new THREE.Raycaster();
        rc.setFromCamera(new THREE.Vector2(ndcX, ndcY), cam);
        const rayOrigin = rc.ray.origin;
        const rayDir = rc.ray.direction;

        const denom = rayDir.dot(planeNormal);
        if (Math.abs(denom) > 0.04) {
          const t = planePoint.clone().sub(rayOrigin).dot(planeNormal) / denom;
          if (t > 0.002 && t < 50) {
            const hit = rayOrigin.clone().addScaledVector(rayDir, t);
            return [hit.x, hit.y, hit.z];
          }
        }

        const camFwd = new THREE.Vector3();
        cam.getWorldDirection(camFwd);
        const fbDenom = rayDir.dot(camFwd);
        if (Math.abs(fbDenom) > 1e-4) {
          const tFb = planePoint.clone().sub(rayOrigin).dot(camFwd) / fbDenom;
          if (tFb > 0.002) {
            const fbHit = rayOrigin.clone().addScaledVector(rayDir, tFb);
            const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(planeNormal, planePoint);
            const proj = pl.projectPoint(fbHit, new THREE.Vector3());
            return [proj.x, proj.y, proj.z];
          }
        }
        return null;
      };

      const controls = globalThis._activeSkateboard?.app?.controls;
      return typeof controls?._withSteadyCamera === 'function' ? controls._withSteadyCamera(run) : run();
    }

  _ensureDomListeners() {
      const dom = this.base?.domElement;
      if (!dom || this._domListenersBound) return;
      this._domListenersBound = true;
      this._ensureCheatBar();

      const swallow = (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        e._accuCadHandled = true;
      };

      const armZPull = (e, now, shiftHeld) => {
        const pressPt = this._projectScreenToElevatedPlane(e.clientX, e.clientY) || this._lastHoverWorld;
        if (!pressPt) return false;
        const faceInfo = this._pickPerpendicularBoxFace(pressPt);
        this._lmbDrag = {
          startX: e.clientX,
          startY: e.clientY,
          downAt: now,
          shiftAtDown: Boolean(shiftHeld),
          pressPoint: [...pressPt],
          currPoint: [...pressPt],
          isZPulling: false,
          ...faceInfo
        };
        this._lastHoverWorld = [...pressPt];
        this._syncCursorWobblePivot(pressPt);
        return true;
      };

      const armViewDrag = (e, now, button, mode, shiftClickPoint = null) => {
        this._viewDrag = {
          button,
          downAt: now,
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          isDragging: false,
          mode,
          shiftClickPoint
        };
        if (this.base) {
          this.base._lastControlMousePos = { clientX: e.clientX, clientY: e.clientY };
          this.base._lastMetaWorldPoint = null;
        }
      };

      const onPointerDown = (e) => {
        if (this.base?.activeCommand !== this || this.base?.accuDrawActive === false) return;
        if (this.base?.isExternalGizmoBusy?.(e)) return;
        this._lastMouseScreen = { clientX: e.clientX, clientY: e.clientY };

        const now = performance.now();
        const isChord = (e.buttons & 3) === 3 ||
          e.button === 1 ||
          (e.button === 2 && this._lmbDrag && (now - this._lmbDrag.downAt) < 250) ||
          (e.button === 2 && this._viewDrag && this._viewDrag.button === 0 && (now - (this._viewDrag.downAt || 0)) < 250) ||
          (e.button === 0 && this._viewDrag && this._viewDrag.button === 2 && (now - (this._viewDrag.downAt || 0)) < 250);

        // Native LMB+RMB chord or Middle-Click -> clear local drags & let EventHandlers run TentativePointHandler!
        if (isChord) {
          this._lmbDrag = null;
          this._viewDrag = null;
          return;
        }

        // RMB: tap (<5px) = MicroStation Nested Reset (via EventHandlers); drag (>=5px) = Pan (Shift+RMB = Orbit)
        if (e.button === 2) {
          armViewDrag(e, now, 2, e.shiftKey ? 'orbit' : 'pan', null);
          return;
        }

        if (e.button !== 0) return;

        // MicroStation Rule: If a Tentative Point is active, regular LMB Click ALWAYS accepts it anywhere on view!
        if (this.base?._tentativeOriginalPoint && !e.shiftKey && !e.altKey && !e.metaKey) {
          this._lmbDrag = null;
          this._viewDrag = null;
          return;
        }

        // Alt/Ctrl/Meta + LMB Drag always pans
        if (e.altKey || e.metaKey || e.ctrlKey) {
          swallow(e);
          armViewDrag(e, now, 0, 'pan', null);
          return;
        }

        // Shift + LMB over highlighted existing vertex/midpoint/endpoint -> Edit/Split/Continue!
        if (e.shiftKey) {
          this._updateShiftHoverTarget(e.clientX, e.clientY);
          if (this._hoveredTarget) {
            swallow(e);
            const tgt = this._hoveredTarget;
            if (tgt.kind === 'endpoint') {
              this._resumeFromEndpoint(tgt.element, tgt.index);
              return;
            }
            if (tgt.kind === 'midpoint') {
              const el = tgt.element;
              const insertIdx = tgt.segIndex + 1;
              const newPt = [...tgt.point];
              el.vertices.splice(insertIdx, 0, { point: newPt, radius: 0, bulge: 0 });
              el.points.splice(insertIdx, 0, [...newPt]);
              el.updateDimensions?.();
              this._rebuildElementVisual(el);
              this._activeEdit = { kind: 'vertex', element: el, index: insertIdx };
              this._toast(`Split segment -> dragging vertex #${insertIdx + 1}`);
              return;
            }
            if (tgt.kind === 'vertex') {
              this._activeEdit = { kind: 'vertex', element: tgt.element, index: tgt.index };
              this._toast(`Dragging vertex #${tgt.index + 1}`);
              return;
            }
          }
        }

        // Effective LMB-Drag action: Shift ALWAYS inverts lmbDragMode ('zpull' <-> 'orbit')!
        const defaultMode = this.zPullDragEnabled ? this.lmbDragMode : 'orbit';
        const effectiveDrag = e.shiftKey
          ? (defaultMode === 'zpull' ? 'orbit' : 'zpull')
          : defaultMode;

        if (effectiveDrag === 'zpull') {
          if (e.shiftKey) swallow(e); // Shift+Click without drag will place vertex via pointerup
          armZPull(e, now, e.shiftKey);
        } else {
          const shiftPt = e.shiftKey
            ? (this.base?._tentativeOriginalPoint
                ? [...this.base._tentativeOriginalPoint]
                : (this._projectScreenToElevatedPlane(e.clientX, e.clientY) || this._lastHoverWorld))
            : null;
          if (e.shiftKey) swallow(e);
          armViewDrag(e, now, 0, 'orbit', shiftPt);
        }
      };

      const onPointerMove = (e) => {
        if (this.base?.activeCommand !== this || this.base?.accuDrawActive === false) return;
        this._lastMouseScreen = { clientX: e.clientX, clientY: e.clientY };

        if ((e.buttons & 3) === 3 || this.base?._chordActiveButtons) {
          this._lmbDrag = null;
          this._viewDrag = null;
          return;
        }

        // A. View Orbit / Pan Drag (LMB in Orbit mode, Shift+LMB in Z-Pull mode, or RMB Drag)
        if (this._viewDrag && (e.buttons & (1 | 2)) !== 0) {
          const dist = Math.hypot(e.clientX - this._viewDrag.startX, e.clientY - this._viewDrag.startY);
          if (this._viewDrag.isDragging || dist >= 5) {
            swallow(e);
            this._viewDrag.isDragging = true;
            this._viewDrag.lastX = e.clientX;
            this._viewDrag.lastY = e.clientY;
            if (this.base) {
              clearTimeout(this.base.pendingClickTimer);
              this.base.pendingClickTimer = null;
              this.base.leftDownTime = null;
              this.base.rightDownTime = null;
            }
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

        // B. Active Shift-Edit Vertex Drag
        if (this._activeEdit) {
          swallow(e);
          const pt = this._projectScreenToElevatedPlane(e.clientX, e.clientY);
          if (pt) this._applyEditDrag(pt);
          return;
        }

        // C. Active LMB Z-Pull Drag (zero interference from View Orbit!)
        if (this._lmbDrag && !this.base?._tentativeOriginalPoint && (e.buttons & 1) === 1 && (e.buttons & 2) === 0) {
          const dist = Math.hypot(e.clientX - this._lmbDrag.startX, e.clientY - this._lmbDrag.startY);
          if (!this._lmbDrag.isZPulling && dist >= 5 && (performance.now() - this._lmbDrag.downAt) > 40) {
            this._lmbDrag.isZPulling = true;
            if (this.base) {
              clearTimeout(this.base.pendingClickTimer);
              this.base.pendingClickTimer = null;
              this.base.leftDownTime = null;
            }
            if (this.base?.domElement) this.base.domElement._lunoSuppressMouseUntil = performance.now() + 80;
            this._toast(`Pulling ${this._lmbDrag.axisLabel}-Face (${this._lmbDrag.colorName}) — release LMB to drop!`);
          }
          if (this._lmbDrag.isZPulling) {
            swallow(e);
            const THREE = this._getTHREE();
            const pressVec = new THREE.Vector3(...this._lmbDrag.pressPoint);
            const nextPt = this._intersectScreenWithPlane(e.clientX, e.clientY, pressVec, this._lmbDrag.faceNormal);
            if (nextPt) {
              this._lmbDrag.currPoint = nextPt;
              this._lastHoverWorld = nextPt;
              this.base._lastWorldPoint = nextPt;

              const org = this.base.origin || [0, 0, 0];
              const Z = this.base.rotationMatrix?.[2] || [0, 1, 0];
              const lz = (nextPt[0] - org[0]) * Z[0] + (nextPt[1] - org[1]) * Z[1] + (nextPt[2] - org[2]) * Z[2];
              this.zOffsetMM = Number((lz * 1000).toFixed(2));

              this._syncCursorWobblePivot(nextPt);
              this._updateAccuDrawFeedback(nextPt);
              if (this.tempElement?.vertices.length) {
                this.updatePreviewShape(nextPt);
              }
              this._renderOffsetBoxAndProtractor(nextPt, this._lmbDrag);
              this._updateCheatBar();
            }
            return;
          }
        }

        if (e.shiftKey) {
          this._updateShiftHoverTarget(e.clientX, e.clientY);
        } else if (this._hoveredTarget) {
          this._hoveredTarget = null;
          this._renderEditOverlay();
        }
      };

      const onPointerUp = (e) => {
        if (this._viewDrag) {
          const wasDragging = this._viewDrag.isDragging;
          const btn = this._viewDrag.button;
          const shiftPt = this._viewDrag.shiftClickPoint;
          this._viewDrag = null;
          if (this.base) {
            this.base._lastControlMousePos = null;
            this.base._lastMetaWorldPoint = null;
          }

          if (wasDragging) {
            swallow(e);
            if (this.base?.domElement) this.base.domElement._lunoSuppressMouseUntil = performance.now() + 80;
            return;
          }
          if (btn === 0 && shiftPt) {
            swallow(e);
            this._placeVertex(shiftPt, true);
            return;
          }
          return;
        }

        if (this._activeEdit) {
          swallow(e);
          this._activeEdit = null;
          this._renderEditOverlay();
          globalThis._activeSkateboard?._accuDrawPanel?.refreshPartsAndMarkup?.();
          return;
        }

        if (this._lmbDrag) {
          const wasZPull = this._lmbDrag.isZPulling;
          const shiftAtDown = this._lmbDrag.shiftAtDown;
          const dropPt = this._lmbDrag.currPoint;
          this._lmbDrag = null;
          if (wasZPull && dropPt) {
            swallow(e);
            if (this.base?.domElement) this.base.domElement._lunoSuppressMouseUntil = performance.now() + 80;
            this._placeVertex(dropPt, Boolean(e.shiftKey));
          } else if (shiftAtDown && dropPt) {
            swallow(e);
            this._placeVertex(dropPt, true);
          }
        }
      };

      const onKeyDown = (e) => {
        if (this.base?.activeCommand !== this || this.base?.accuDrawActive === false) return;
        if (e.key === 'Escape') {
          if (this._lmbDrag || this._activeEdit || this._viewDrag) {
            e.preventDefault();
            e.stopPropagation();
            this._lmbDrag = null;
            this._activeEdit = null;
            this._viewDrag = null;
            this._renderEditOverlay();
            this.base.refreshMousePosition?.();
            this._toast('Cancelled drag');
            return;
          }
          if (this.base?._tentativeOriginalPoint) {
            e.preventDefault();
            e.stopPropagation();
            globalThis.TentativePointHandler?._clearTentativePoint(this.base);
            return;
          }
          if (!this.tempElement) {
            const l = this.base.accuDrawLogic;
            const hasLock = l && (l.isLocked.x || l.isLocked.y || l.isLocked.z || l.isLocked.dist || l.isLocked.angle || l.inputActive);
            if (!hasLock) {
              e.preventDefault();
              e.stopPropagation();
              globalThis._activeSkateboard?._selectCadTool?.('orbit');
            }
          }
        }
      };

      const onKeyUp = (e) => {
        if (e.key === 'Shift' && !this._activeEdit && this._hoveredTarget) {
          this._hoveredTarget = null;
          this._renderEditOverlay();
        }
      };

      dom.addEventListener('pointerdown', onPointerDown, { capture: true });
      dom.addEventListener('pointermove', onPointerMove, { capture: true });
      window.addEventListener('pointerup', onPointerUp, { capture: true });
      window.addEventListener('keydown', onKeyDown, { capture: true });
      window.addEventListener('keyup', onKeyUp);

      this._boundHandlers = { onPointerDown, onPointerMove, onPointerUp, onKeyDown, onKeyUp };
    }
  _removeDomListeners() {
    const dom = this.base?.domElement;
    if (!this._domListenersBound || !this._boundHandlers) return;
    const h = this._boundHandlers;
    if (dom) {
      dom.removeEventListener('pointerdown', h.onPointerDown, { capture: true });
      dom.removeEventListener('pointermove', h.onPointerMove, { capture: true });
    }
    window.removeEventListener('pointerup', h.onPointerUp, { capture: true });
    window.removeEventListener('keydown', h.onKeyDown, { capture: true });
    window.removeEventListener('keyup', h.onKeyUp);
    this._domListenersBound = false;
    this._boundHandlers = null;
    if (this._cheatBarEl) {
      this._cheatBarEl.style.display = 'none';
    }
  }

  // =========================================================================
  // ELEVATED Z-PLANE RAYCASTING & WOBBLE CURSOR PIVOT
  // =========================================================================
  _getElevatedPlaneOrigin() {
    const org = this.base?.origin || [0, 0, 0];
    const rot = this.base?.rotationMatrix || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const Z = rot[2] || [0, 1, 0];
    const zM = this.zOffsetMM * 0.001;
    return [
      org[0] + Z[0] * zM,
      org[1] + Z[1] * zM,
      org[2] + Z[2] * zM
    ];
  }

  _projectScreenToElevatedPlane(clientX, clientY) {
      const base = this.base;
      if (!base || !base.domElement || !base.view?.camera || typeof globalThis.GeneratePoint === 'undefined') {
        return null;
      }

      const run = () => {
        const rect = base.domElement.getBoundingClientRect();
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

        let pt = base._tentativeOriginalPoint
          ? [...base._tentativeOriginalPoint]
          : (gen.indexedToAxis && gen.indexedPoint ? gen.indexedPoint : gen.originProjectedPoint);

        if (!pt) return null;

        if (base.accuDrawLogic && !base._tentativeOriginalPoint) {
          const X = rot[0], Y = rot[1], Z = rot[2];
          const org = base.origin || [0, 0, 0];
          const d = [pt[0] - org[0], pt[1] - org[1], pt[2] - org[2]];
          let lx = d[0] * X[0] + d[1] * X[1] + d[2] * X[2];
          let ly = d[0] * Y[0] + d[1] * Y[1] + d[2] * Y[2];
          const lz = this.zOffsetMM * 0.001;
          const logic = base.accuDrawLogic;
          if (logic.mode === 'rectangular' || logic.mode === 'mixed') {
            if (logic.isLocked.x) lx = logic.lockedValues.x;
            if (logic.isLocked.y) ly = logic.lockedValues.y;
          } else if (logic.mode === 'polar') {
            let dist = Math.hypot(lx, ly);
            let ang = Math.atan2(ly, lx);
            if (logic.isLocked.dist) dist = logic.lockedValues.dist;
            if (logic.isLocked.angle) ang = (logic.lockedValues.angle * Math.PI) / 180;
            lx = dist * Math.cos(ang);
            ly = dist * Math.sin(ang);
          }
          pt = [
            org[0] + lx * X[0] + ly * Y[0] + lz * Z[0],
            org[1] + lx * X[1] + ly * Y[1] + lz * Z[1],
            org[2] + lx * X[2] + ly * Y[2] + lz * Z[2]
          ];
        }

        return pt;
      };

      const controls = globalThis._activeSkateboard?.app?.controls;
      return typeof controls?._withSteadyCamera === 'function' ? controls._withSteadyCamera(run) : run();
    }
  _syncCursorWobblePivot(pt) {
    const sk = globalThis._activeSkateboard;
    const controls = sk?.app?.controls;
    const THREE = this._getTHREE();
    if (!controls || !THREE || !pt || !sk?._viewSettings?.oscillationEnabled) return;
    controls._stickyWobbleInstant = true;
    if (!controls._stickyWobblePivot) {
      controls._stickyWobblePivot = new THREE.Vector3(pt[0], pt[1], pt[2]);
    } else {
      controls._stickyWobblePivot.set(pt[0], pt[1], pt[2]);
    }
  }

  _updateAccuDrawFeedback(pt, indexedToAxis = null) {
    if (this.base.accuDrawLogic) {
      this.base.accuDrawLogic.onMotion(pt, null, indexedToAxis);
    }
    if (this.base.accuDraw) {
      this.base.accuDraw.updateIndexIndicator(
        this.base.origin,
        pt,
        pt,
        indexedToAxis,
        Math.abs(this.zOffsetMM) > 0.02,
        false
      );
    }
  }

  // =========================================================================
  // POINT PLACEMENT & HOVER
  // =========================================================================
  onPoint(data) {
    this._ensureDomListeners();
    this._updateCheatBar();
    if (!data) return;
    if (data.mode === 'click') this.onMouseDown(data);
    else if (data.mode === 'hover') this.onMouseMove(data);
  }

  _placeVertex(pt, shiftHeld = false) {
    if (!pt) return;

    // Shift inverts floatingOrigin preference!
    // (floatingOrigin=true -> Shift keeps origin fixed; floatingOrigin=false -> Shift moves origin!)
    const shouldMoveOrigin = shiftHeld ? !this.base.floatingOrigin : Boolean(this.base.floatingOrigin);

    if (shouldMoveOrigin) {
      this.base.setOrigin(pt);
      this.zOffsetMM = 0;
      this._syncUi();
    } else {
      // Keep origin fixed; preserve Z offset relative to fixed origin!
      const org = this.base.origin || [0, 0, 0];
      const Z = this.base.rotationMatrix?.[2] || [0, 1, 0];
      const lz = (pt[0] - org[0]) * Z[0] + (pt[1] - org[1]) * Z[1] + (pt[2] - org[2]) * Z[2];
      this.zOffsetMM = Number((lz * 1000).toFixed(2));
    }

    if (!this.tempElement) {
      this.tempElement = new globalThis.PathElement();
      this.tempElement.isTemporary = true;
      this.tempElement.color = this._getColorHexInt();
      this.tempElement.lineWidth = this.base.lineWidth || 3;
      this.tempElement.softLine3D = true;
      this.tempElement.capsuleEnabled = this.capsuleEnabled;
      this.tempElement.capsuleRadius = this.capsuleRadiusMM * 0.001;
      this.base.cadElements.push(this.tempElement);
    }

    this.tempElement.vertices.push({ point: [...pt], radius: 0, bulge: 0 });
    this.tempElement.points.push([...pt]);
    this.tempElement.color = this._getColorHexInt();
    this.tempElement.lineWidth = this.base.lineWidth || 3;
    this.tempElement.capsuleEnabled = this.capsuleEnabled;
    this.tempElement.capsuleRadius = this.capsuleRadiusMM * 0.001;

    this._rebuildElementVisual(this.tempElement);

    if (this.previewShape) {
      this.base.view.scene.remove(this.previewShape);
      this.disposeObject(this.previewShape);
      this.previewShape = null;
    }

    if (this.base._tentativeOriginalPoint && typeof globalThis.TentativePointHandler !== 'undefined') {
      globalThis.TentativePointHandler._clearTentativePoint(this.base, true);
    }

    this._renderOffsetBoxAndProtractor(pt, null);
    this._syncCursorWobblePivot(pt);
    this._updateCheatBar();
  }

  onMouseDown(data) {
    if (this._activeEdit || this._lmbDrag?.isZPulling) return;
    const { event } = data;
    if (event && event.button !== 0) return;
    const pt = this.base?._tentativeOriginalPoint
      ? [...this.base._tentativeOriginalPoint]
      : (data?.point || this._lastHoverWorld);
    if (pt) {
      this._placeVertex(pt, Boolean(event?.shiftKey));
    }
  }

  onMouseMove(data) {
    if (this._lmbDrag?.isZPulling || this._viewDrag?.isDragging || this._activeEdit) return;

    if (data?.event && Number.isFinite(data.event.clientX)) {
      this._lastMouseScreen = { clientX: data.event.clientX, clientY: data.event.clientY };
    }

    let pt = null;
    const hasTentative = Boolean(this.base?._tentativeOriginalPoint);
    if (hasTentative) {
      pt = [...this.base._tentativeOriginalPoint];
    } else if (data?.event && Number.isFinite(data.event.clientX)) {
      pt = this._projectScreenToElevatedPlane(data.event.clientX, data.event.clientY);
    } else if (this._lastMouseScreen) {
      pt = this._projectScreenToElevatedPlane(this._lastMouseScreen.clientX, this._lastMouseScreen.clientY);
    }
    if (!pt) pt = data?.point ? [...data.point] : null;
    if (!pt) return;

    this._lastHoverWorld = pt;
    this.base._lastWorldPoint = pt;

    // Only update wobble pivot when triggered by actual pointer motion (prevents wobble feedback loop!)
    if (data?.event && !data.fromWobbleRefresh) {
      this._syncCursorWobblePivot(pt);
    }
    this._updateAccuDrawFeedback(pt, data?.indexedToAxis || null);

    if (this.tempElement?.vertices.length) {
      this.updatePreviewShape(pt);
    }

    this._renderOffsetBoxAndProtractor(pt, null);
    if (data?.event?.shiftKey) {
      this._updateShiftHoverTarget(data.event.clientX, data.event.clientY);
    }
  }

  // MicroStation-style RESET (Right-click):
  // 1st Reset: finishes active polyline (if drawing)
  // 2nd Reset (when already idle): exits SoftLine3D cleanly back to Orbit — NEVER captive!
  onRightClick() {
    const hadActiveLine = Boolean(this.tempElement);
    this.reset();
    if (!hadActiveLine) {
      globalThis._activeSkateboard?._selectCadTool?.('orbit');
    } else {
      this._toast('Polyline committed (Right-click again or Esc to return to Orbit)');
    }
  }

  // =========================================================================
  // SHIFT-HOVER EDITING (VERTEX MOVE, MIDPOINT SPLIT, ENDPOINT CONTINUE)
  // =========================================================================
  _findNearestTarget(clientX, clientY) {
    const base = this.base;
    const THREE = this._getTHREE();
    if (!base?.domElement || !base?.view?.camera || !THREE) return null;

    const rect = base.domElement.getBoundingClientRect();
    const cam = base.view.camera;
    const toScreen = (pt) => {
      const v = new THREE.Vector3(pt[0], pt[1], pt[2]).project(cam);
      if (v.z > 1) return null;
      return {
        x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-v.y * 0.5 + 0.5) * rect.height
      };
    };

    let best = null;
    let bestDist = 18;

    const els = (base.cadElements || []).filter(el => el && el.type === 'path' && el.visible !== false && Array.isArray(el.vertices) && el.vertices.length >= 2);
    for (const el of els) {
      const n = el.vertices.length;
      for (let i = 0; i < n; i++) {
        const p = el.vertices[i].point;
        const sc = toScreen(p);
        if (!sc) continue;
        const d = Math.hypot(sc.x - clientX, sc.y - clientY);
        if (d < bestDist) {
          bestDist = d;
          const isEnd = !el.closed && (i === 0 || i === n - 1);
          best = {
            kind: isEnd ? 'endpoint' : 'vertex',
            element: el,
            index: i,
            point: [...p]
          };
        }
      }

      const segCount = el.closed ? n : n - 1;
      for (let i = 0; i < segCount; i++) {
        const a = el.vertices[i].point;
        const b = el.vertices[(i + 1) % n].point;
        const mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
        const sc = toScreen(mid);
        if (!sc) continue;
        const d = Math.hypot(sc.x - clientX, sc.y - clientY);
        if (d < bestDist - 2) {
          bestDist = d;
          best = { kind: 'midpoint', element: el, segIndex: i, point: mid };
        }
      }
    }

    return best;
  }

  _updateShiftHoverTarget(clientX, clientY) {
    this._hoveredTarget = this._findNearestTarget(clientX, clientY);
    this._renderEditOverlay();
  }

  _applyEditDrag(newPt) {
    if (!this._activeEdit) return;
    const { element, index } = this._activeEdit;
    if (!element?.vertices?.[index]) return;
    element.vertices[index].point = [...newPt];
    element.points[index] = [...newPt];
    element.updateDimensions?.();
    this._rebuildElementVisual(element);
    this._lastHoverWorld = newPt;
    this._renderOffsetBoxAndProtractor(newPt, null);
    this._renderEditOverlay(newPt);
  }

  _resumeFromEndpoint(el, endIndex) {
    if (!el || !Array.isArray(el.vertices) || el.vertices.length < 2) return;
    if (endIndex === 0) {
      el.vertices.reverse();
      el.points.reverse();
    }
    el.isTemporary = true;
    this.tempElement = el;
    const tip = el.vertices[el.vertices.length - 1].point;
    if (this.base.floatingOrigin) {
      this.base.setOrigin([...tip]);
      this.zOffsetMM = 0;
    }
    this._hoveredTarget = null;
    this._renderEditOverlay();
    this._rebuildElementVisual(el);
    this._toast('Continuing polyline from endpoint (click/drag to add, RMB to Reset)');
  }

  _renderEditOverlay(overridePt = null) {
    const THREE = this._getTHREE();
    const scene = this.base?.view?.scene;
    if (!THREE || !scene) return;

    if (!this._editGroup) {
      this._editGroup = new THREE.Group();
      this._editGroup.name = 'SoftLine3DEditOverlay';
      this._editGroup.userData.isPickable = false;
      this._editGroup.userData.isCompassPart = true;
      this._editGroup.renderOrder = 980;
      scene.add(this._editGroup);
    }

    while (this._editGroup.children.length > 0) {
      const ch = this._editGroup.children.pop();
      this._editGroup.remove(ch);
      this.disposeObject(ch);
    }

    const tgt = this._activeEdit
      ? { kind: 'vertex', point: overridePt || this._activeEdit.element.vertices[this._activeEdit.index]?.point }
      : this._hoveredTarget;

    if (!tgt || !tgt.point) return;

    const p = tgt.point;
    const cam = this.base?.view?.camera;
    const camDist = cam ? cam.position.distanceTo(new THREE.Vector3(p[0], p[1], p[2])) : 0.25;
    const r = Math.max(0.0012, Math.min(0.005, camDist * 0.009));

    let mesh;
    if (tgt.kind === 'midpoint') {
      mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(r * 1.15, 0),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, depthTest: false, transparent: true, opacity: 0.95 })
      );
    } else if (tgt.kind === 'endpoint') {
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r * 1.35, r * 0.2, 10, 24),
        new THREE.MeshBasicMaterial({ color: 0x34d399, depthTest: false })
      );
      if (cam) ring.lookAt(cam.position);
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.55, 14, 14),
        new THREE.MeshBasicMaterial({ color: 0x34d399, depthTest: false })
      );
      grp.add(ring, core);
      mesh = grp;
    } else {
      mesh = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.75, 14, 14),
        new THREE.MeshBasicMaterial({ color: 0x00f2fe, depthTest: false })
      );
    }
    mesh.position.set(p[0], p[1], p[2]);
    mesh.raycast = () => {};
    this._editGroup.add(mesh);
  }

  // =========================================================================
  // ZERO-Z-FIGHTING 3D CAPSULE PIPE + LINEAR PATH RENDERING
  // =========================================================================
  _buildPolylineVisual(pointsList, colorHex, lineWidth, isPreview = false) {
    const THREE = this._getTHREE();
    if (!THREE || !Array.isArray(pointsList) || pointsList.length < 2) return null;

    if (!this.capsuleEnabled || this.capsuleRadiusMM <= 0.05) {
      const Line2Cls = globalThis.Line2;
      const LineGeoCls = globalThis.LineGeometry;
      const LineMatCls = globalThis.LineMaterial;
      if (Line2Cls && LineGeoCls && LineMatCls) {
        const geo = new LineGeoCls();
        geo.setPositions(pointsList.flat());
        const mat = new LineMatCls({
          color: colorHex,
          linewidth: lineWidth || 3,
          transparent: isPreview,
          opacity: isPreview ? 0.80 : 1.0,
          resolution: new THREE.Vector2(window.innerWidth || 1280, window.innerHeight || 720)
        });
        const ln = new Line2Cls(geo, mat);
        ln.userData.isPickable = !isPreview;
        return ln;
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pointsList.map(p => new THREE.Vector3(...p)));
      return new THREE.Line(geo, new THREE.LineBasicMaterial({ color: colorHex, transparent: isPreview, opacity: isPreview ? 0.78 : 1 }));
    }

    const grp = new THREE.Group();
    const rad = Math.max(0.0002, this.capsuleRadiusMM * 0.001);
    const mat = new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness: 0.28,
      metalness: 0.35,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
      emissive: colorHex,
      emissiveIntensity: isPreview ? 0.25 : 0.12,
      transparent: isPreview,
      opacity: isPreview ? 0.62 : 1.0
    });

    const sphereGeo = new THREE.SphereGeometry(rad, 16, 12);
    const cylBaseGeo = new THREE.CylinderGeometry(rad, rad, 1.0, 16, 1, true);
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < pointsList.length; i++) {
      const p = pointsList[i];
      const joint = new THREE.Mesh(sphereGeo, mat);
      joint.position.set(p[0], p[1], p[2]);
      joint.userData.isPickable = !isPreview;
      if (isPreview) joint.raycast = () => {};
      grp.add(joint);

      if (i < pointsList.length - 1) {
        const pNext = pointsList[i + 1];
        const a = new THREE.Vector3(p[0], p[1], p[2]);
        const b = new THREE.Vector3(pNext[0], pNext[1], pNext[2]);
        const delta = b.clone().sub(a);
        const len = delta.length();
        if (len > 1e-6) {
          const seg = new THREE.Mesh(cylBaseGeo, mat);
          seg.position.copy(a).add(b).multiplyScalar(0.5);
          seg.scale.set(1, len, 1);
          seg.quaternion.setFromUnitVectors(up, delta.divideScalar(len));
          seg.userData.isPickable = !isPreview;
          if (isPreview) seg.raycast = () => {};
          grp.add(seg);
        }
      }
    }

    return grp;
  }

  _rebuildElementVisual(el) {
    if (!el || !this.base?.view?.scene) return;
    if (el.threejsObject) {
      this.base.view.scene.remove(el.threejsObject);
      this.disposeObject(el.threejsObject);
      el.threejsObject = null;
    }
    const pts = (el.vertices || []).map(v => v.point);
    if (el.closed && pts.length > 2) pts.push(pts[0]);
    if (pts.length < 2) return;

    const vis = this._buildPolylineVisual(pts, el.color, el.lineWidth || this.base.lineWidth || 3, false);
    if (vis) {
      el.threejsObject = vis;
      this.base.view.scene.add(vis);
    }
  }

  refreshAllSoftLines() {
    const els = (this.base?.cadElements || []).filter(el => el && el.type === 'path');
    for (const el of els) {
      el.capsuleEnabled = this.capsuleEnabled;
      el.capsuleRadius = this.capsuleRadiusMM * 0.001;
      el.color = this._getColorHexInt();
      el.lineWidth = this.base.lineWidth || 3;
      if (el.vertices?.length >= 2) {
        this._rebuildElementVisual(el);
      }
    }
    if (this._lastHoverWorld && this.tempElement?.vertices?.length) {
      this.updatePreviewShape(this._lastHoverWorld);
    }
  }

  updatePreviewShape(previewPoint) {
    if (!this.tempElement?.vertices?.length || !this.base?.view?.scene) return;
    if (this.previewShape) {
      this.base.view.scene.remove(this.previewShape);
      this.disposeObject(this.previewShape);
      this.previewShape = null;
    }

    const lastVert = this.tempElement.vertices[this.tempElement.vertices.length - 1];
    const pts = [lastVert.point, previewPoint];
    const vis = this._buildPolylineVisual(pts, this._getColorHexInt(), this.base.lineWidth || 3, true);
    if (vis) {
      this.previewShape = vis;
      this.base.view.scene.add(vis);
    }
  }

  // =========================================================================
  // TINY 3D JACK CROSSHAIR + CLEAR-PROTRACTOR BOX + COLORED Z-PULL FACE
  // =========================================================================
  _makeTextSprite(text, colorHex = '#00f2fe', opacity = 0.78) {
    const THREE = this._getTHREE();
    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 42;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);

    ctx.font = '700 18px ui-monospace, Menlo, monospace';
    const textW = Math.ceil(ctx.measureText(text).width);
    const pillW = Math.min(192, textW + 18);
    const pillH = 26;
    const px = (c.width - pillW) * 0.5;
    const py = (c.height - pillH) * 0.5;

    ctx.fillStyle = 'rgba(9, 14, 23, 0.72)';
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, c.width * 0.5, c.height * 0.5 + 1);

    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthTest: false,
      depthWrite: false
    });
    const sp = new THREE.Sprite(mat);
    sp.raycast = () => {};
    sp.userData.isPickable = false;
    return sp;
  }

  _buildJackCrosshair(THREE, posVec, camDist, activeColorHex = null) {
    const grp = new THREE.Group();
    const s = Math.max(0.0016, Math.min(0.0055, camDist * 0.0095));
    const axes = [
      [[-s, 0, 0], [s, 0, 0], 0xff4d4f],
      [[0, -s, 0], [0, s, 0], 0x3fb950],
      [[0, 0, -s], [0, 0, s], 0x38bdf8]
    ];
    axes.forEach(([a, b, col]) => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]);
      const mat = new THREE.LineBasicMaterial({ color: activeColorHex || col, depthTest: false, transparent: true, opacity: 0.96 });
      const ln = new THREE.Line(geo, mat);
      ln.raycast = () => {};
      grp.add(ln);
    });
    grp.position.copy(posVec);
    grp.raycast = () => {};
    return grp;
  }

  _renderOffsetBoxAndProtractor(cursorPt, dragInfo = null) {
    const THREE = this._getTHREE();
    const scene = this.base?.view?.scene;
    const cam = this.base?.view?.camera;
    if (!THREE || !scene || !cam || !cursorPt) return;

    if (!this._boxGroup) {
      this._boxGroup = new THREE.Group();
      this._boxGroup.name = 'AccuDrawClearProtractorBox';
      this._boxGroup.userData.isPickable = false;
      this._boxGroup.userData.isCompassPart = true;
      this._boxGroup.renderOrder = 940;
      scene.add(this._boxGroup);
    }

    while (this._boxGroup.children.length > 0) {
      const ch = this._boxGroup.children.pop();
      this._boxGroup.remove(ch);
      this.disposeObject(ch);
    }

    const org = this.base?.origin || [0, 0, 0];
    const rot = this.base?.rotationMatrix || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const X = new THREE.Vector3(...rot[0]).normalize();
    const Y = new THREE.Vector3(...rot[1]).normalize();
    const Z = new THREE.Vector3(...rot[2]).normalize();
    const O = new THREE.Vector3(...org);
    const P = new THREE.Vector3(...cursorPt);
    const D = P.clone().sub(O);
    const camDist = cam.position.distanceTo(P);

    this._boxGroup.visible = true;
    this._boxGroup.add(this._buildJackCrosshair(THREE, P, camDist, dragInfo?.isZPulling ? dragInfo.colorHex : null));

    if (this.boxOpacity <= 0.01 && this.dimOpacity <= 0.01 && !dragInfo?.isZPulling) {
      return;
    }

    const lx = D.dot(X);
    const ly = D.dot(Y);
    const lz = D.dot(Z);
    if (D.length() < 0.0002 && Math.abs(this.zOffsetMM) < 0.05 && !dragInfo?.isZPulling) {
      return;
    }

    const ptLocal = (x, y, z) => O.clone().addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(Z, z);
    const is3DBox = Math.abs(lz) > 0.00025;

    const c000 = O.clone();
    const c100 = ptLocal(lx, 0, 0);
    const c110 = ptLocal(lx, ly, 0);
    const c010 = ptLocal(0, ly, 0);

    const c001 = ptLocal(0, 0, lz);
    const c101 = ptLocal(lx, 0, lz);
    const c111 = ptLocal(lx, ly, lz);
    const c011 = ptLocal(0, ly, lz);

    const baseCls = this._classifyAxisColor(Z);
    const activeFaceHex = dragInfo?.isZPulling ? dragInfo.colorHex : baseCls.hex;
    const activeFaceCss = dragInfo?.isZPulling ? dragInfo.colorCss : baseCls.css;

    if (this.boxOpacity > 0.01 || dragInfo?.isZPulling) {
      const boxAlpha = Math.max(dragInfo?.isZPulling ? 0.16 : 0, this.boxOpacity);
      const faceMat = new THREE.MeshBasicMaterial({
        color: baseCls.hex,
        transparent: true,
        opacity: boxAlpha * 0.22,
        side: THREE.DoubleSide,
        depthWrite: false
      });

      if (!is3DBox) {
        if (Math.abs(lx) > 1e-4 && Math.abs(ly) > 1e-4) {
          const rectGeo = new THREE.BufferGeometry().setFromPoints([
            c000, c100, c110,
            c000, c110, c010
          ]);
          const rectMesh = new THREE.Mesh(rectGeo, faceMat);
          rectMesh.raycast = () => {};
          this._boxGroup.add(rectMesh);
        }
      } else {
        const boxCenter = ptLocal(lx * 0.5, ly * 0.5, lz * 0.5);
        const boxGeo = new THREE.BoxGeometry(
          Math.max(0.0004, Math.abs(lx)),
          Math.max(0.0004, Math.abs(ly)),
          Math.max(0.0004, Math.abs(lz))
        );
        const basis = new THREE.Matrix4().makeBasis(X, Y, Z);
        const boxMesh = new THREE.Mesh(boxGeo, faceMat);
        boxMesh.position.copy(boxCenter);
        boxMesh.quaternion.setFromRotationMatrix(basis);
        boxMesh.raycast = () => {};
        this._boxGroup.add(boxMesh);
      }

      if (dragInfo?.isZPulling) {
        const fNormal = dragInfo.faceNormal;
        const isXFace = Math.abs(fNormal.dot(X)) >= Math.abs(fNormal.dot(Y));
        const qPts = is3DBox
          ? (isXFace ? [c100, c110, c111, c101] : [c010, c110, c111, c011])
          : (isXFace ? [c100, c110] : [c010, c110]);

        if (is3DBox) {
          const activeFaceGeo = new THREE.BufferGeometry().setFromPoints([
            qPts[0], qPts[1], qPts[2],
            qPts[0], qPts[2], qPts[3]
          ]);
          const activeMesh = new THREE.Mesh(activeFaceGeo, new THREE.MeshBasicMaterial({
            color: activeFaceHex,
            transparent: true,
            opacity: 0.25,
            side: THREE.DoubleSide,
            depthWrite: false
          }));
          activeMesh.raycast = () => {};
          this._boxGroup.add(activeMesh);
        }

        const borderPts = is3DBox ? [...qPts, qPts[0]] : qPts;
        const borderLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(borderPts),
          new THREE.LineBasicMaterial({ color: activeFaceHex, transparent: true, opacity: 0.95, depthTest: false })
        );
        borderLine.raycast = () => {};
        this._boxGroup.add(borderLine);
      }

      const edgePts = is3DBox
        ? [
            c000, c100, c100, c110, c110, c010, c010, c000,
            c001, c101, c101, c111, c111, c011, c011, c001,
            c000, c001, c100, c101, c110, c111, c010, c011
          ]
        : [c000, c100, c100, c110, c110, c010, c010, c000];

      const edgeGeo = new THREE.BufferGeometry().setFromPoints(edgePts);
      const edgeMat = new THREE.LineDashedMaterial({
        color: activeFaceHex,
        dashSize: 0.0028,
        gapSize: 0.0018,
        transparent: true,
        opacity: Math.min(0.90, Math.max(0.45, boxAlpha * 2.2)),
        depthTest: false
      });
      const edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
      edgeLines.computeLineDistances();
      edgeLines.raycast = () => {};
      this._boxGroup.add(edgeLines);
    }

    // Light, uncluttered Clear-Protractor ticks (10mm ticks) & compact X/Y/Z labels
    if (this.dimOpacity > 0.01) {
      const tickPts = [];
      const addLightRuler = (startPt, dirVec, lengthM, tickNormal) => {
        const absL = Math.abs(lengthM);
        if (absL < 0.004) return;
        const sign = lengthM >= 0 ? 1 : -1;
        const stepM = 0.010; // clean 10mm ticks
        const nTicks = Math.min(16, Math.floor(absL / stepM));
        for (let i = 1; i <= nTicks; i++) {
          const base = startPt.clone().addScaledVector(dirVec, sign * i * stepM);
          tickPts.push(base, base.clone().addScaledVector(tickNormal, 0.0016));
        }
      };

      const sx = lx >= 0 ? 1 : -1;
      const sy = ly >= 0 ? 1 : -1;
      addLightRuler(c011, X, lx, Y.clone().multiplyScalar(sy));
      addLightRuler(c101, Y, ly, X.clone().multiplyScalar(sx));
      if (is3DBox) addLightRuler(c110, Z, lz, X.clone().multiplyScalar(sx));

      if (tickPts.length >= 2) {
        const ticks = new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(tickPts),
          new THREE.LineBasicMaterial({ color: activeFaceHex, transparent: true, opacity: this.dimOpacity * 0.5, depthTest: false })
        );
        ticks.raycast = () => {};
        this._boxGroup.add(ticks);
      }

      const spScaleW = Math.max(0.012, camDist * 0.062);
      const spScaleH = spScaleW * (42 / 200);
      const outPad = Math.max(0.005, camDist * 0.022);
      const uScale = this._getUnitScale();
      const fmtMM = (m) => `${(m / uScale).toFixed(1)}`;

      if (Math.abs(lx) > 0.0015) {
        const spX = this._makeTextSprite(`X ${fmtMM(lx)}`, '#ff4d4f', this.dimOpacity);
        spX.position.copy(ptLocal(lx * 0.5, ly + sy * outPad, lz));
        spX.scale.set(spScaleW, spScaleH, 1);
        this._boxGroup.add(spX);
      }
      if (Math.abs(ly) > 0.0015) {
        const spY = this._makeTextSprite(`Y ${fmtMM(ly)}`, '#3fb950', this.dimOpacity);
        spY.position.copy(ptLocal(lx + sx * outPad, ly * 0.5, lz));
        spY.scale.set(spScaleW, spScaleH, 1);
        this._boxGroup.add(spY);
      }
      if (is3DBox) {
        const spZ = this._makeTextSprite(`Z ${fmtMM(lz)}`, activeFaceCss, this.dimOpacity);
        spZ.position.copy(ptLocal(lx + sx * outPad * 1.25, ly + sy * outPad * 0.55, lz * 0.5));
        spZ.scale.set(spScaleW, spScaleH, 1);
        this._boxGroup.add(spZ);
      }
    }
  }

  // =========================================================================
  // ON-SCREEN MODIFIER CHEAT BAR
  // =========================================================================
  _ensureCheatBar() {
    const sk = globalThis._activeSkateboard;
    if (!sk?._stageWrap) return;
    if (!this._cheatBarEl) {
      const el = document.createElement('div');
      el.style.cssText = [
        'position:absolute', 'left:50%', 'bottom:42px', 'transform:translateX(-50%)',
        'z-index:15', 'padding:5px 11px', 'border-radius:999px',
        'background:rgba(13, 17, 23, 0.86)', 'border:1px solid rgba(56, 189, 248, 0.42)',
        'color:#cbd5e1', 'font-family:ui-monospace,monospace', 'font-size:10px',
        'white-space:nowrap', 'display:none', 'pointer-events:auto', 'gap:8px', 'align-items:center'
      ].join(';');
      sk._stageWrap.appendChild(el);
      this._cheatBarEl = el;
    }
    this._updateCheatBar();
  }

  _updateCheatBar() {
      if (!this._cheatBarEl) return;
      const isActive = Boolean(this.base?.activeCommand === this && this.base?.accuDrawActive !== false);
      this._cheatBarEl.style.display = isActive ? 'flex' : 'none';
      if (!isActive) return;

      const sk = globalThis._activeSkateboard;
      const isZPull = this.lmbDragMode === 'zpull';
      const floatOn = Boolean(this.base?.floatingOrigin);
      const wobOn = Boolean(sk?._viewSettings?.oscillationEnabled);
      const zStr = `${this.zOffsetMM >= 0 ? '+' : ''}${this.zOffsetMM.toFixed(1)}mm`;
      const dragChip = isZPull ? 'Drag: Z-PULL [M+Z]' : 'Drag: ORBIT [M+Z]';
      const originChip = floatOn ? 'Origin: FLOAT [M+O]' : 'Origin: FIXED [M+O]';
      const pipeChip = this.capsuleEnabled ? `Pipe ${this.capsuleRadiusMM.toFixed(1)}mm` : 'Line';
      const wobChip = wobOn ? 'Wobble ON [M+W]' : 'Wobble OFF [M+W]';

      const pillStyle = (on, col = '#38bdf8') =>
        `padding:2px 6px;border-radius:999px;border:1px solid ${on ? col : '#334155'};` +
        `background:${on ? 'rgba(12,34,56,0.92)' : 'rgba(15,23,42,0.85)'};` +
        `color:${on ? col : '#94a3b8'};font-family:inherit;font-size:9.5px;font-weight:700;cursor:pointer`;

      const keyStyle =
        'padding:2px 5px;border-radius:5px;border:1px solid #30363d;background:rgba(15,23,42,0.88);' +
        'color:#e2e8f0;font-family:inherit;font-size:9px;font-weight:700;cursor:pointer';

      this._cheatBarEl.style.flexWrap = 'wrap';
      this._cheatBarEl.style.justifyContent = 'center';
      this._cheatBarEl.style.maxWidth = 'calc(100% - 24px)';
      this._cheatBarEl.innerHTML =
        `<span style="color:#00f2fe;font-weight:800">〰 SOFTLINE 3D</span>` +
        `<button type="button" data-sl-act="drag" style="${pillStyle(isZPull, '#00f2fe')}" title="Toggle LMB-Drag mode (Hotkey: M+Z, MIDI: Play; Shift always inverts)">${dragChip}</button>` +
        `<button type="button" data-sl-act="origin" style="${pillStyle(floatOn, '#facc15')}" title="Toggle Floating vs Fixed Origin (Hotkey: M+O, MIDI: A/B)">${originChip}</button>` +
        `<button type="button" data-sl-act="zreset" style="${pillStyle(Math.abs(this.zOffsetMM) > 0.05, '#38bdf8')}" title="Click to reset Z-Plane to 0mm (MIDI: Fader A / PFL A)">Z ${zStr}</button>` +
        `<button type="button" data-sl-act="pipe" style="${pillStyle(this.capsuleEnabled, '#a3e635')}" title="Toggle 3D Capsule Pipe (MIDI: Hi A / PFL B)">${pipeChip}</button>` +
        `<button type="button" data-sl-act="wobble" style="${pillStyle(wobOn, '#c084fc')}" title="Toggle Rigid Wobble (Hotkey: M+W / Space, MIDI: Fader B / FX1)">${wobChip}</button>` +
        `<span style="color:#64748b">|</span>` +
        `<button type="button" data-sl-act="kp-base" style="${keyStyle}" title="Anchor compass to Base Origin (0,0,0)">Base 0</button>` +
        `<button type="button" data-sl-act="kp-tip" style="${keyStyle}" title="Anchor compass to Kingpin Top Tip">KP Tip</button>` +
        `<button type="button" data-sl-act="kp-axle" style="${keyStyle}" title="Anchor compass to Axle Center">Axle</button>` +
        `<button type="button" data-sl-act="kp-piv" style="${keyStyle}" title="Anchor compass to Pivot Cup Center">Pivot</button>` +
        `<span style="color:#94a3b8">LMB+RMB:Snap • RMB:Reset • Shift+RMB:Part Menu</span>`;

      const bind = (act, fn) => {
        const b = this._cheatBarEl.querySelector(`[data-sl-act="${act}"]`);
        if (b) b.onclick = (e) => { e.stopPropagation(); fn(); };
      };
      const jumpToLandmark = (matchSubstr, planeId = null) => {
        const THREE = this._getTHREE();
        const pts = sk?.truckBuilder?.getSnapPoints?.(THREE) || [];
        const found = pts.find(p => String(p.label || '').toLowerCase().includes(matchSubstr));
        if (!found) return;
        if (planeId) sk._accuDrawSlice?.setPlane?.(planeId);
        this.base.setOrigin(found.point);
        this.zOffsetMM = 0;
        this.base.refreshMousePosition?.();
        this._updateCheatBar();
        this._toast(`Origin → ${found.label}`);
      };

      bind('drag', () => {
        this.lmbDragMode = this.lmbDragMode === 'zpull' ? 'orbit' : 'zpull';
        this._updateCheatBar();
        this._toast(this.lmbDragMode === 'zpull'
          ? 'LMB-Drag = 3D Z-Pull (Shift+Drag = Orbit)'
          : 'LMB-Drag = Orbit View (Shift+Drag = 3D Z-Pull)');
      });
      bind('origin', () => {
        this.base.floatingOrigin = !this.base.floatingOrigin;
        this._updateCheatBar();
        this._toast(this.base.floatingOrigin ? 'Origin: FLOAT (Shift+Click keeps)' : 'Origin: FIXED (Shift+Click moves)');
      });
      bind('zreset', () => {
        this.zOffsetMM = 0;
        this.base.refreshMousePosition?.();
        this._updateCheatBar();
        this._toast('Z-Plane reset to 0.0mm');
      });
      bind('pipe', () => {
        this.capsuleEnabled = !this.capsuleEnabled;
        this.refreshAllSoftLines();
        this._updateCheatBar();
      });
      bind('wobble', () => {
        sk?.midiSculpt?.toggleWobble?.().then(() => this._updateCheatBar());
      });
      bind('kp-base', () => jumpToLandmark('midline base origin', 'top'));
      bind('kp-tip',  () => jumpToLandmark('midline kingpin top tip', 'top'));
      bind('kp-axle', () => jumpToLandmark('midline axle center', 'front'));
      bind('kp-piv',  () => jumpToLandmark('midline pivot cup center', 'top'));
    }
  // =========================================================================
  // COMMAND SETTINGS & LIFECYCLE
  // =========================================================================
  getCommandSettings() {
    return [
      {
        id: 'zPullDragEnabled',
        label: 'LMB Drag = Pull Z Face',
        type: 'checkbox',
        value: this.zPullDragEnabled,
        callback: (checked) => { this.zPullDragEnabled = checked; }
      },
      {
        id: 'floatingOrigin',
        label: 'Float Origin (Shift Inverts)',
        type: 'checkbox',
        value: Boolean(this.base?.floatingOrigin),
        callback: (checked) => {
          if (this.base) this.base.floatingOrigin = checked;
          this._updateCheatBar();
        }
      },
      {
        id: 'capsuleEnabled',
        label: '3D Capsule Pipe Mode',
        type: 'checkbox',
        value: this.capsuleEnabled,
        callback: (checked) => {
          this.capsuleEnabled = checked;
          this.refreshAllSoftLines();
        }
      },
      {
        id: 'capsuleRadiusMM',
        label: 'Capsule Pipe Radius',
        type: 'slider',
        min: 0.4,
        max: 6.0,
        step: 0.1,
        value: this.capsuleRadiusMM,
        callback: (val) => {
          this.capsuleRadiusMM = val;
          if (val > 0.1 && !this.capsuleEnabled) this.capsuleEnabled = true;
          this.refreshAllSoftLines();
        }
      },
      {
        id: 'boxOpacity',
        label: '3D Offset Box Opacity',
        type: 'slider',
        min: 0,
        max: 0.6,
        step: 0.02,
        value: this.boxOpacity,
        callback: (val) => {
          this.boxOpacity = val;
          if (this._lastHoverWorld) this._renderOffsetBoxAndProtractor(this._lastHoverWorld, this._lmbDrag);
        }
      },
      {
        id: 'dimOpacity',
        label: 'Protractor & Dims',
        type: 'slider',
        min: 0,
        max: 1.0,
        step: 0.05,
        value: this.dimOpacity,
        callback: (val) => {
          this.dimOpacity = val;
          if (this._lastHoverWorld) this._renderOffsetBoxAndProtractor(this._lastHoverWorld, this._lmbDrag);
        }
      }
    ];
  }

  reset() {
    if (this.previewShape && this.base?.view?.scene) {
      this.base.view.scene.remove(this.previewShape);
      this.disposeObject(this.previewShape);
      this.previewShape = null;
    }

    if (this.tempElement) {
      if (this.tempElement.vertices.length >= 2) {
        this.tempElement.isTemporary = false;
        this._rebuildElementVisual(this.tempElement);
        if (this.tempElement.threejsObject) {
          this.tempElement.threejsObject.visible = true;
        }
      } else {
        if (this.tempElement.threejsObject && this.base?.view?.scene) {
          this.base.view.scene.remove(this.tempElement.threejsObject);
        }
        const idx = this.base.cadElements.indexOf(this.tempElement);
        if (idx !== -1) this.base.cadElements.splice(idx, 1);
      }
    }

    this.tempElement = null;
    this._lmbDrag = null;
    this._viewDrag = null;
    this._activeEdit = null;
    this._hoveredTarget = null;
    if (this._editGroup && this.base?.view?.scene) {
      while (this._editGroup.children.length > 0) {
        const ch = this._editGroup.children.pop();
        this._editGroup.remove(ch);
        this.disposeObject(ch);
      }
    }
    if (this._boxGroup) this._boxGroup.visible = false;
    this._updateCheatBar();
    globalThis._activeSkateboard?._accuDrawPanel?.refreshPartsAndMarkup?.();
  }

  dispose() {
    this.reset();
    this._removeDomListeners();
    const scene = this.base?.view?.scene;
    if (this._boxGroup && scene) {
      scene.remove(this._boxGroup);
      this.disposeObject(this._boxGroup);
      this._boxGroup = null;
    }
    if (this._editGroup && scene) {
      scene.remove(this._editGroup);
      this.disposeObject(this._editGroup);
      this._editGroup = null;
    }
    if (this._cheatBarEl && this._cheatBarEl.parentElement) {
      this._cheatBarEl.remove();
      this._cheatBarEl = null;
    }
  }

  disposeObject(object) {
    if (!object) return;
    object.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach(m => {
          m?.map?.dispose?.();
          m?.dispose?.();
        });
      }
    });
  }

  _toast(msg) {
    globalThis._activeSkateboard?._setStatus?.(msg);
    if (typeof globalThis.TentativePointHandler !== 'undefined' && typeof globalThis.TentativePointHandler._showSnapBadge === 'function' && this.base) {
      globalThis.TentativePointHandler._showSnapBadge(this.base, msg);
    }
  }

  _syncUi() {
    if (typeof this._onUiSync === 'function') {
      try { this._onUiSync(this); } catch (e) {}
    }
  }
}

globalThis.SoftLine3DCommand = SoftLine3DCommand;
if (typeof window !== 'undefined') window.SoftLine3DCommand = SoftLine3DCommand;
if (typeof module !== 'undefined' && module.exports) module.exports = SoftLine3DCommand;