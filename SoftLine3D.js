/**
 * SoftLine3DCommand — Mouse-Native + MIDI Z-Pull Polyline & Capsule-Pipe CAD Tool
 * --------------------------------------------------------------------------------
 * Revolutionary "Hover Base Plane -> Press & Drag to Pull Perpendicular Box Face -> Release to Drop":
 *   • Hovering moves a crisp tiny 3D Jack Crosshair on AccuDraw's active base plane
 *     (with translucent 2D/3D Offset Box + clean ruler ticks & outward X/Y/Z dims).
 *   • Click (<5px drag) places the point right on the plane.
 *   • Press & Hold LMB + Drag (>=5px): instantly switches projection (zero jump!) onto
 *     the best camera-facing PERPENDICULAR BOX FACE passing through your press point,
 *     glowing in Red (X-normal), Green (Y-normal), or Blue (Z-normal) as you resize the
 *     3D box in those two dimensions. Releasing LMB drops the 3D point!
 *   • Right-Click + Drag orbits view (Right-Click tap finishes polyline); Middle-Drag pans.
 *   • Shift + Hover highlights Vertex / Midpoint (◆ splits segment) / Endpoint (◎ extends);
 *     Shift + Drag on empty space orbits/pans view!
 *   • Jog Shuttle also moves the elevated Z-plane smoothly while keeping AccuDraw's Origin fixed.
 */
class SoftLine3DCommand {
  constructor(baseController) {
    this.base = baseController;
    this.tempElement = null;
    this.previewShape = null;
    this.allowSelfSnap = true;
    this.suppressLegacyTentative = true;

    // Soft-3D & MIDI-controllable parameters
    this.zOffsetMM = 0;
    this.zStepMM = 0.75;
    this.capsuleEnabled = false;
    this.capsuleRadiusMM = 1.6;
    this.boxOpacity = 0.22;         // 0 = hidden, >0 = translucent 3D offset box
    this.dimOpacity = 0.78;         // 0 = hidden, >0 = clean ruler ticks + X/Y/Z dims
    this.keepOriginFixed = false;   // true = AccuDraw origin stays anchored across clicks
    this.zPullDragEnabled = true;   // Press & Drag LMB pulls perpendicular box face!
    this.mirrorX = false;

    // Visual groups
    this._boxGroup = null;
    this._editGroup = null;
    this._jackGroup = null;
    this._lastHoverWorld = null;
    this._lastMouseScreen = null;

    // Active drag / Z-pull / view-drag / Shift-edit states
    this._lmbDrag = null;          // { startX, startY, pressPoint, faceNormal, faceAxisHex, faceColorHex, isZPulling, currPoint }
    this._viewDrag = null;         // { button, startX, startY, lastX, lastY, isDragging, mode: 'orbit'|'pan' }
    this._hoveredTarget = null;    // { kind: 'vertex'|'midpoint'|'endpoint', element, index, segIndex, point }
    this._activeEdit = null;       // { kind, element, index }
    this._domListenersBound = false;
    this._boundHandlers = null;
    this._onUiSync = null;
  }

  isMidAction() {
    return Boolean(this._activeEdit || this._lmbDrag?.isZPulling || this._viewDrag?.isDragging);
  }

  hasPickableUnderPointer(controller, event) {
    return Boolean((event?.shiftKey && this._hoveredTarget) || this.zPullDragEnabled);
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

  // Classify a normal vector into Red (X), Green (Y), or Blue (Z)
  _classifyAxisColor(vec3) {
    const ax = Math.abs(vec3.x), ay = Math.abs(vec3.y), az = Math.abs(vec3.z);
    if (ax >= ay && ax >= az) return { axis: 'X', hex: 0xff4d4f, css: '#ff4d4f' };
    if (ay >= ax && ay >= az) return { axis: 'Y', hex: 0x3fb950, css: '#3fb950' };
    return { axis: 'Z', hex: 0x38bdf8, css: '#38bdf8' };
  }

  // Pick the perpendicular face of AccuDraw's oriented box most facing the camera!
  _pickPerpendicularBoxFace(pressPt) {
    const THREE = this._getTHREE();
    const cam = this.base?.view?.camera;
    const rot = this.base?.rotationMatrix || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const X = new THREE.Vector3(...rot[0]).normalize();
    const Y = new THREE.Vector3(...rot[1]).normalize();
    const Z = new THREE.Vector3(...rot[2]).normalize();
    const P = new THREE.Vector3(...pressPt);

    let viewDir = new THREE.Vector3(0, 0, -1);
    if (cam) {
      viewDir = P.clone().sub(cam.position).normalize();
    }

    const dotX = Math.abs(viewDir.dot(X));
    const dotY = Math.abs(viewDir.dot(Y));
    const faceNormal = dotX >= dotY ? X : Y;
    const faceU = dotX >= dotY ? Y : X;
    const faceV = Z;
    const cls = this._classifyAxisColor(faceNormal);

    return {
      faceNormal,
      faceU,
      faceV,
      axisLabel: cls.axis,
      colorHex: cls.hex,
      colorCss: cls.css
    };
  }

  _intersectScreenWithPlane(clientX, clientY, planePoint, planeNormal) {
    const THREE = this._getTHREE();
    const dom = this.base?.domElement;
    const cam = this.base?.view?.camera;
    if (!THREE || !dom || !cam) return null;

    const rect = dom.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

    const rayPt = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(cam);
    const rayDir = rayPt.sub(cam.position).normalize();
    const rayOrigin = cam.position;

    const denom = rayDir.dot(planeNormal);
    if (Math.abs(denom) > 0.04) {
      const t = planePoint.clone().sub(rayOrigin).dot(planeNormal) / denom;
      if (t > 0.002 && t < 50) {
        const hit = rayOrigin.clone().addScaledVector(rayDir, t);
        return [hit.x, hit.y, hit.z];
      }
    }

    // Grazing-angle fallback: intersect camera-facing plane through planePoint, then project onto face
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
  }

  _ensureDomListeners() {
    const dom = this.base?.domElement;
    if (!dom || this._domListenersBound) return;
    this._domListenersBound = true;

    const swallow = (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      e._accuCadHandled = true;
    };

    const onPointerDown = (e) => {
      if (this.base?.activeCommand !== this || this.base?.accuDrawActive === false) return;
      if (this.base?.isExternalGizmoBusy?.(e)) return;
      this._lastMouseScreen = { clientX: e.clientX, clientY: e.clientY };

      // 1. Right-Click or Middle-Click -> Orbit/Pan View on drag (or finish polyline on quick RMB tap!)
      if (e.button === 2 || e.button === 1) {
        swallow(e);
        this._viewDrag = {
          button: e.button,
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          isDragging: false,
          mode: (e.button === 1 || e.shiftKey) ? 'pan' : 'orbit'
        };
        if (this.base) {
          this.base._lastControlMousePos = { clientX: e.clientX, clientY: e.clientY };
        }
        return;
      }

      if (e.button !== 0) return;

      // 2. Shift + Left Click -> Edit Vertex / Midpoint-Split / Endpoint-Continue, OR Orbit View if empty space!
      if (e.shiftKey) {
        this._updateShiftHoverTarget(e.clientX, e.clientY);
        swallow(e);
        if (this._hoveredTarget) {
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
            this._toast(`Split segment -> dragging new vertex #${insertIdx + 1}`);
            return;
          }
          if (tgt.kind === 'vertex') {
            this._activeEdit = { kind: 'vertex', element: tgt.element, index: tgt.index };
            this._toast(`Dragging vertex #${tgt.index + 1}`);
            return;
          }
        }
        // Shift + Drag on empty space -> smooth Orbit/Pan View!
        this._viewDrag = {
          button: 0,
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          isDragging: false,
          mode: e.altKey ? 'pan' : 'orbit'
        };
        if (this.base) {
          this.base._lastControlMousePos = { clientX: e.clientX, clientY: e.clientY };
        }
        return;
      }

      // 3. Alt + Drag -> Pan View
      if (e.altKey || e.metaKey) {
        swallow(e);
        this._viewDrag = {
          button: 0,
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          isDragging: false,
          mode: 'pan'
        };
        if (this.base) {
          this.base._lastControlMousePos = { clientX: e.clientX, clientY: e.clientY };
        }
        return;
      }

      // 4. LMB Press in Z-Pull Mode: Ready to drop at pressPoint OR drag off-plane on perpendicular colored box face!
      if (this.zPullDragEnabled) {
        swallow(e);
        const pressPt = this._projectScreenToElevatedPlane(e.clientX, e.clientY) || this._lastHoverWorld;
        if (!pressPt) return;
        const faceInfo = this._pickPerpendicularBoxFace(pressPt);
        this._lmbDrag = {
          startX: e.clientX,
          startY: e.clientY,
          pressPoint: [...pressPt],
          currPoint: [...pressPt],
          isZPulling: false,
          ...faceInfo
        };
        this._lastHoverWorld = [...pressPt];
        this._syncCursorWobblePivot(pressPt);
      }
    };

    const onPointerMove = (e) => {
      if (this.base?.activeCommand !== this || this.base?.accuDrawActive === false) return;
      this._lastMouseScreen = { clientX: e.clientX, clientY: e.clientY };

      // A. View Orbit / Pan Drag (RMB / MMB / Shift+LMB on empty space)
      if (this._viewDrag) {
        swallow(e);
        const dist = Math.hypot(e.clientX - this._viewDrag.startX, e.clientY - this._viewDrag.startY);
        if (this._viewDrag.isDragging || dist >= 4) {
          this._viewDrag.isDragging = true;
          this._viewDrag.lastX = e.clientX;
          this._viewDrag.lastY = e.clientY;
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

      // C. Active LMB Z-Pull Drag on Perpendicular Colored Box Face!
      if (this._lmbDrag) {
        swallow(e);
        const dist = Math.hypot(e.clientX - this._lmbDrag.startX, e.clientY - this._lmbDrag.startY);
        if (!this._lmbDrag.isZPulling && dist >= 4) {
          this._lmbDrag.isZPulling = true;
          this._toast(`Pulling ${this._lmbDrag.axisLabel}-Face (${this._lmbDrag.colorCss === '#ff4d4f' ? 'Red' : (this._lmbDrag.colorCss === '#3fb950' ? 'Green' : 'Blue')}) — release to place!`);
        }
        if (this._lmbDrag.isZPulling) {
          const THREE = this._getTHREE();
          const pressVec = new THREE.Vector3(...this._lmbDrag.pressPoint);
          const nextPt = this._intersectScreenWithPlane(e.clientX, e.clientY, pressVec, this._lmbDrag.faceNormal);
          if (nextPt) {
            this._lmbDrag.currPoint = nextPt;
            this._lastHoverWorld = nextPt;
            this.base._lastWorldPoint = nextPt;

            // Update zOffsetMM relative to base.origin along AccuDraw Z-normal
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
          }
        }
        return;
      }

      // D. Shift Hover Inspection (Highlight Vertex / Midpoint / Endpoint)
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
        this._viewDrag = null;
        if (this.base) this.base._lastControlMousePos = null;
        swallow(e);
        if (!wasDragging && btn === 2) {
          this.onRightClick();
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
        swallow(e);
        const dropPt = this._lmbDrag.isZPulling ? this._lmbDrag.currPoint : this._lmbDrag.pressPoint;
        this._lmbDrag = null;
        if (dropPt) {
          this._placeVertex(dropPt);
        }
      }
    };

    const onKeyDown = (e) => {
      if (this.base?.activeCommand !== this || this.base?.accuDrawActive === false) return;
      if (e.key === 'Escape' && (this._lmbDrag || this._activeEdit)) {
        e.preventDefault();
        e.stopPropagation();
        this._lmbDrag = null;
        this._activeEdit = null;
        this._renderEditOverlay();
        this.base.refreshMousePosition?.();
        this._toast('Cancelled drag');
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
  }

  _syncCursorWobblePivot(pt) {
    const sk = globalThis._activeSkateboard;
    const controls = sk?.app?.controls;
    const THREE = this._getTHREE();
    if (!controls || !THREE || !pt || !sk?._viewSettings?.oscillationEnabled) return;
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
    if (!data) return;
    if (data.mode === 'click') this.onMouseDown(data);
    else if (data.mode === 'hover') this.onMouseMove(data);
  }

  _placeVertex(pt) {
    if (!pt) return;

    if (!this.keepOriginFixed && this.base.floatingOrigin) {
      this.base.setOrigin(pt);
      this.zOffsetMM = 0;
      this._syncUi();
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

    this._renderOffsetBoxAndProtractor(pt, null);
    this._syncCursorWobblePivot(pt);
  }

  onMouseDown(data) {
    if (this.zPullDragEnabled) return; // Handled via capture LMB press/drag/release
    const { event } = data;
    if (event && event.button !== 0) return;
    if (this._activeEdit) return;
    const pt = data?.point || this._lastHoverWorld;
    if (pt) this._placeVertex(pt);
  }

  onMouseMove(data) {
    if (this._lmbDrag?.isZPulling || this._viewDrag?.isDragging || this._activeEdit) return;

    if (data?.event && Number.isFinite(data.event.clientX)) {
      this._lastMouseScreen = { clientX: data.event.clientX, clientY: data.event.clientY };
    }

    let pt = null;
    if (this.base?._tentativeOriginalPoint) {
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

    this._syncCursorWobblePivot(pt);
    this._updateAccuDrawFeedback(pt, data?.indexedToAxis || null);

    if (this.tempElement?.vertices.length) {
      this.updatePreviewShape(pt);
    }

    this._renderOffsetBoxAndProtractor(pt, null);
    if (data?.event?.shiftKey) {
      this._updateShiftHoverTarget(data.event.clientX, data.event.clientY);
    }
  }

  onRightClick() {
    this.reset();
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
    if (!this.keepOriginFixed) {
      this.base.setOrigin([...tip]);
      this.zOffsetMM = 0;
    }
    this._hoveredTarget = null;
    this._renderEditOverlay();
    this._rebuildElementVisual(el);
    this._toast('Continuing polyline from endpoint (click/drag to add, right-click to finish)');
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
    const r = Math.max(0.0014, Math.min(0.006, camDist * 0.011));

    let mesh;
    if (tgt.kind === 'midpoint') {
      mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(r * 1.15, 0),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, depthTest: false, transparent: true, opacity: 0.95 })
      );
    } else if (tgt.kind === 'endpoint') {
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r * 1.35, r * 0.22, 10, 24),
        new THREE.MeshBasicMaterial({ color: 0x34d399, depthTest: false })
      );
      if (cam) ring.lookAt(cam.position);
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.65, 14, 14),
        new THREE.MeshBasicMaterial({ color: 0x34d399, depthTest: false })
      );
      grp.add(ring, core);
      mesh = grp;
    } else {
      mesh = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.85, 14, 14),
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
    c.width = 220;
    c.height = 46;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);

    ctx.font = '700 20px ui-monospace, Menlo, monospace';
    const textW = Math.ceil(ctx.measureText(text).width);
    const pillW = Math.min(212, textW + 20);
    const pillH = 30;
    const px = (c.width - pillW) * 0.5;
    const py = (c.height - pillH) * 0.5;

    ctx.fillStyle = 'rgba(9, 14, 23, 0.76)';
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 8);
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
    const s = Math.max(0.0018, Math.min(0.0065, camDist * 0.011));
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

    // 0. Always draw the crisp tiny 3D Jack Crosshair at P (colored during Z-Pull!)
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

    // Determine active face color (Red=X, Green=Y, Blue=Z)
    const baseCls = this._classifyAxisColor(Z);
    const activeFaceHex = dragInfo?.isZPulling ? dragInfo.colorHex : baseCls.hex;
    const activeFaceCss = dragInfo?.isZPulling ? dragInfo.colorCss : baseCls.css;

    // 1. Translucent Box / 2D Rect + Colored Active Projection Face!
    if (this.boxOpacity > 0.01 || dragInfo?.isZPulling) {
      const boxAlpha = Math.max(dragInfo?.isZPulling ? 0.16 : 0, this.boxOpacity);
      const faceMat = new THREE.MeshBasicMaterial({
        color: baseCls.hex,
        transparent: true,
        opacity: boxAlpha * 0.25,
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

      // Highlight the exact Perpendicular Box Face when pulling in Z!
      if (dragInfo?.isZPulling && is3DBox) {
        const fNormal = dragInfo.faceNormal;
        const isXFace = Math.abs(fNormal.dot(X)) >= Math.abs(fNormal.dot(Y));
        const qPts = isXFace
          ? [c100, c110, c111, c101]
          : [c010, c110, c111, c011];

        const activeFaceGeo = new THREE.BufferGeometry().setFromPoints([
          qPts[0], qPts[1], qPts[2],
          qPts[0], qPts[2], qPts[3]
        ]);
        const activeFaceMat = new THREE.MeshBasicMaterial({
          color: activeFaceHex,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false
        });
        const activeMesh = new THREE.Mesh(activeFaceGeo, activeFaceMat);
        activeMesh.raycast = () => {};
        this._boxGroup.add(activeMesh);

        const borderGeo = new THREE.BufferGeometry().setFromPoints([...qPts, qPts[0]]);
        const borderLine = new THREE.Line(
          borderGeo,
          new THREE.LineBasicMaterial({ color: activeFaceHex, transparent: true, opacity: 0.95, depthTest: false })
        );
        borderLine.raycast = () => {};
        this._boxGroup.add(borderLine);
      }

      // Dashed Crisp Edges of the Box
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
        opacity: Math.min(0.92, Math.max(0.45, boxAlpha * 2.2)),
        depthTest: false
      });
      const edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
      edgeLines.computeLineDistances();
      edgeLines.raycast = () => {};
      this._boxGroup.add(edgeLines);
    }

    // 2. Clean Protractor Ticks (lightweight 5mm/10mm ticks) + Outward Non-Occluding X/Y/Z Labels
    if (this.dimOpacity > 0.01) {
      const tickPts = [];
      const addSimpleRuler = (startPt, dirVec, lengthM, tickNormal) => {
        const absL = Math.abs(lengthM);
        if (absL < 0.002) return;
        const sign = lengthM >= 0 ? 1 : -1;
        const stepM = 0.005; // clean 5mm ticks (less clutter!)
        const nTicks = Math.min(28, Math.floor(absL / stepM));
        for (let i = 1; i <= nTicks; i++) {
          const isTen = (i % 2 === 0);
          const tLen = isTen ? 0.0022 : 0.0012;
          const base = startPt.clone().addScaledVector(dirVec, sign * i * stepM);
          tickPts.push(base, base.clone().addScaledVector(tickNormal, tLen));
        }
      };

      const sx = lx >= 0 ? 1 : -1;
      const sy = ly >= 0 ? 1 : -1;
      addSimpleRuler(c011, X, lx, Y.clone().multiplyScalar(sy));
      addSimpleRuler(c101, Y, ly, X.clone().multiplyScalar(sx));
      if (is3DBox) addSimpleRuler(c110, Z, lz, X.clone().multiplyScalar(sx));

      if (tickPts.length >= 2) {
        const ticks = new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(tickPts),
          new THREE.LineBasicMaterial({ color: activeFaceHex, transparent: true, opacity: this.dimOpacity * 0.65, depthTest: false })
        );
        ticks.raycast = () => {};
        this._boxGroup.add(ticks);
      }

      // Subtle Protractor Degree Arc at Origin
      const planarR = Math.hypot(lx, ly);
      if (planarR > 0.003) {
        const arcR = Math.min(0.015, planarR * 0.4);
        const endAng = Math.atan2(ly, lx);
        const arcPts = [];
        for (let i = 0; i <= 18; i++) {
          const a = (endAng * i) / 18;
          arcPts.push(ptLocal(Math.cos(a) * arcR, Math.sin(a) * arcR, 0));
        }
        const arcLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(arcPts),
          new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: this.dimOpacity * 0.72, depthTest: false })
        );
        arcLine.raycast = () => {};
        this._boxGroup.add(arcLine);
      }

      // Compact Outward-Offset Dimension Badges
      const spScaleW = Math.max(0.014, camDist * 0.075);
      const spScaleH = spScaleW * (46 / 220);
      const outPad = Math.max(0.005, camDist * 0.024);
      const uScale = this._getUnitScale();
      const fmtMM = (m) => `${(m / uScale).toFixed(1)}`;

      if (Math.abs(lx) > 0.001) {
        const spX = this._makeTextSprite(`X ${fmtMM(lx)}mm`, '#ff4d4f', this.dimOpacity);
        spX.position.copy(ptLocal(lx * 0.5, ly + sy * outPad, lz));
        spX.scale.set(spScaleW, spScaleH, 1);
        this._boxGroup.add(spX);
      }
      if (Math.abs(ly) > 0.001) {
        const spY = this._makeTextSprite(`Y ${fmtMM(ly)}mm`, '#3fb950', this.dimOpacity);
        spY.position.copy(ptLocal(lx + sx * outPad, ly * 0.5, lz));
        spY.scale.set(spScaleW, spScaleH, 1);
        this._boxGroup.add(spY);
      }
      if (is3DBox) {
        const spZ = this._makeTextSprite(`Z ${fmtMM(lz)}mm`, activeFaceCss, this.dimOpacity);
        spZ.position.copy(ptLocal(lx + sx * outPad * 1.25, ly + sy * outPad * 0.55, lz * 0.5));
        spZ.scale.set(spScaleW, spScaleH, 1);
        this._boxGroup.add(spZ);
      }
    }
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
        id: 'keepOriginFixed',
        label: 'Keep Origin Fixed (Datum)',
        type: 'checkbox',
        value: this.keepOriginFixed,
        callback: (checked) => { this.keepOriginFixed = checked; }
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