/**
 * ElementContextMenu — Right-Click CAD Element Inspector, Snap/Mesh Density & IndexedDB Notes
 * -------------------------------------------------------------------------------------------
 * • Trigger: Shift+RMB (or Alt+RMB) on any 3D mesh/part anytime, or plain RMB on a part in Orbit mode.
 *   (Never interferes with plain RMB MicroStation Nested Reset during active drawing!)
 * • Per-element Snap Keypoint Density: 'key' | 'med' | 'high' | 'wire' (all quad-wire intersections!)
 * • Per-part Mesh Subdivision Density (1..4) for parametric revolved armature parts.
 * • 3D Snap Dots overlay toggle per element + Zoom/Frame + Move Origin Here.
 * • Native IndexedDB persistence (custom name, comments, snap & mesh density) + JSON export for LLM.
 */
class ElementContextMenu {
  static DB_NAME = 'SkateboardCAD_v1';
  static STORE_NAME = 'elements';
  static DENSITY_LEVELS = [
    { id: 'key',  label: 'Key',      desc: 'Primary CAD landmarks only' },
    { id: 'med',  label: 'Med',      desc: 'Key + coarse edge/wire points' },
    { id: 'high', label: 'High',     desc: 'Fine edge/wire subdivisions' },
    { id: 'wire', label: 'Wire All', desc: 'All wireframe U/V intersections' }
  ];

  constructor(skateboardApp) {
    this.sk = skateboardApp;
    this._db = null;
    this._records = new Map(); // partKey -> { partKey, customName, comments, snapDensity, showSnapDots, meshDensity, updatedAt }
    this._menuEl = null;
    this._dotsGroup = null;
    this._activeTarget = null;
    this._cleanupFns = [];

    this._ensureStyles();
    this._bindStageListeners();
    this._openDb().then(() => this.loadAllFromDb()).catch(() => {});
  }

  _ensureStyles() {
    if (typeof applyCss !== 'function') return;
    applyCss(`
      .ecm-menu {
        position: fixed; z-index: 120000; width: 268px;
        background: rgba(13, 18, 28, 0.96); color: #e2e8f0;
        border: 1px solid rgba(0, 242, 254, 0.52); border-radius: 10px;
        box-shadow: 0 14px 36px rgba(0,0,0,0.68), 0 0 18px rgba(0,242,254,0.16);
        backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
        padding: 9px 10px; font-family: system-ui, -apple-system, sans-serif;
        font-size: 11.5px; display: none; flex-direction: column; gap: 7px;
      }
      .ecm-hdr { display: flex; align-items: center; justify-content: space-between; gap: 6px; border-bottom: 1px solid rgba(255,255,255,0.09); padding-bottom: 5px; }
      .ecm-part-id { font-family: ui-monospace, monospace; font-size: 10px; color: #00f2fe; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ecm-close { background: none; border: none; color: #94a3b8; cursor: pointer; font-size: 13px; padding: 0 4px; }
      .ecm-close:hover { color: #fff; }
      .ecm-field { display: flex; flex-direction: column; gap: 3px; }
      .ecm-lbl { font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; display: flex; justify-content: space-between; }
      .ecm-input, .ecm-textarea {
        width: 100%; background: #090d16; color: #f8fafc;
        border: 1px solid #30363d; border-radius: 6px; padding: 4px 7px;
        font-family: inherit; font-size: 11px; outline: none; box-sizing: border-box;
      }
      .ecm-input:focus, .ecm-textarea:focus { border-color: #00f2fe; }
      .ecm-textarea { min-height: 54px; resize: vertical; font-family: ui-monospace, monospace; font-size: 10.5px; line-height: 1.35; }
      .ecm-seg-row { display: flex; gap: 3px; align-items: center; }
      .ecm-btn {
        flex: 1; padding: 4px 5px; border-radius: 5px; border: 1px solid #30363d;
        background: #161b22; color: #cbd5e1; font-size: 10px; font-weight: 700;
        cursor: pointer; text-align: center; white-space: nowrap;
      }
      .ecm-btn:hover { border-color: #00f2fe; color: #fff; }
      .ecm-btn.active { background: #0c2238; border-color: #00f2fe; color: #00f2fe; }
      .ecm-btn.step { flex: 0 0 24px; font-size: 12px; padding: 2px 0; }
      .ecm-meta { font-family: ui-monospace, monospace; font-size: 9.5px; color: #94a3b8; }
    `, 'element-context-menu-styles');
  }

  // =========================================================================
  // INDEXEDDB PERSISTENCE
  // =========================================================================
  _openDb() {
    if (this._db) return Promise.resolve(this._db);
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(ElementContextMenu.DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(ElementContextMenu.STORE_NAME)) {
          db.createObjectStore(ElementContextMenu.STORE_NAME, { keyPath: 'partKey' });
        }
      };
      req.onsuccess = () => {
        this._db = req.result;
        resolve(this._db);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async loadAllFromDb() {
    const db = await this._openDb();
    if (!db) return;
    return new Promise((resolve) => {
      const tx = db.transaction(ElementContextMenu.STORE_NAME, 'readonly');
      const store = tx.objectStore(ElementContextMenu.STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        rows.forEach((r) => {
          if (r?.partKey) this._records.set(r.partKey, r);
        });
        this.applyAllToScene();
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    });
  }

  async saveRecord(rec) {
    if (!rec?.partKey) return;
    rec.updatedAt = new Date().toISOString();
    this._records.set(rec.partKey, rec);
    try {
      const db = await this._openDb();
      if (!db) return;
      const tx = db.transaction(ElementContextMenu.STORE_NAME, 'readwrite');
      tx.objectStore(ElementContextMenu.STORE_NAME).put(rec);
    } catch (e) {}
  }

  getRecord(partKey) {
    return this._records.get(partKey) || {
      partKey,
      customName: '',
      comments: '',
      snapDensity: 'key',
      showSnapDots: false,
      meshDensity: 2
    };
  }

  // =========================================================================
  // PER-ELEMENT WIREFRAME / KEYPOINT EXTRACTION & 3D SNAP DOTS OVERLAY
  // =========================================================================
  _extractElementKeypoints(mesh, density = 'key') {
    const THREE = this.sk.app?.THREE;
    if (!mesh || !THREE || density === 'key') return [];
    mesh.updateMatrixWorld(true);
    const mat = mesh.matrixWorld;
    const partLbl = this.getRecord(this._getPartKey(mesh)).customName || mesh.userData?.partName || mesh.name || 'Part';

    const wireGeo = mesh.userData?.cadQuadWireGeometry;
    const pos = wireGeo?.attributes?.position || mesh.geometry?.attributes?.position;
    if (!pos || pos.count === 0) return [];

    // Deduplicate world vertices cleanly so intersections aren't duplicated across adjacent quads
    const seen = new Set();
    const rawPts = [];
    const v = new THREE.Vector3();
    const maxScan = pos.count;
    const preStride = maxScan > 6000 ? Math.ceil(maxScan / 6000) : 1;

    for (let i = 0; i < maxScan; i += preStride) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat);
      const k = `${(v.x * 1000).toFixed(1)},${(v.y * 1000).toFixed(1)},${(v.z * 1000).toFixed(1)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      rawPts.push([v.x, v.y, v.z]);
    }

    let stride = 1;
    if (density === 'med')  stride = Math.max(1, Math.ceil(rawPts.length / 48));
    if (density === 'high') stride = Math.max(1, Math.ceil(rawPts.length / 180));
    if (density === 'wire') stride = Math.max(1, Math.ceil(rawPts.length / 650));

    const out = [];
    const tag = density === 'wire' ? 'Wire X' : (density === 'high' ? 'Edge Pt' : 'Key Pt');
    for (let i = 0; i < rawPts.length; i += stride) {
      out.push({
        label: `${partLbl} ${tag}`,
        kind: 'wire-keypoint',
        point: rawPts[i]
      });
    }
    return out;
  }

  _getPartKey(obj) {
    return obj?.userData?.partName || obj?.name || 'UnnamedPart';
  }

  applyAllToScene() {
    const sk = this.sk;
    const THREE = sk.app?.THREE;
    const scene = sk.app?.scene;
    if (!THREE || !scene) return;

    // Sync mesh densities from saved DB records onto TruckBlockout params (without recursive loop)
    let densityChanged = false;
    const mapParam = {
      Hanger_AxleTube: 'axleMeshDensity',
      Hanger_KingpinRing120: 'ringMeshDensity',
      Hanger_PivotPin: 'pinMeshDensity'
    };
    for (const [pKey, paramName] of Object.entries(mapParam)) {
      const rec = this._records.get(pKey);
      if (rec && Number.isFinite(rec.meshDensity) && sk.truckBuilder?.params?.[paramName] !== rec.meshDensity) {
        sk.truckBuilder.params[paramName] = rec.meshDensity;
        densityChanged = true;
      }
    }
    if (densityChanged && !this._rebuildingDensity) {
      this._rebuildingDensity = true;
      try { sk._rebuildTruck?.(); } finally { this._rebuildingDensity = false; }
      return;
    }

    // Attach dynamic getSnapPoints to every mesh that has elevated snapDensity & rebuild 3D snap dots!
    if (this._dotsGroup) {
      scene.remove(this._dotsGroup);
      sk._disposeGroup?.(this._dotsGroup);
      this._dotsGroup = null;
    }

    const dotPositions = [];
    for (const mesh of (sk.meshes || [])) {
      if (!mesh || !mesh.isMesh) continue;
      const key = this._getPartKey(mesh);
      const rec = this._records.get(key);
      if (rec && rec.snapDensity && rec.snapDensity !== 'key') {
        mesh.userData.getSnapPoints = () => this._extractElementKeypoints(mesh, rec.snapDensity);
        if (rec.showSnapDots && mesh.visible) {
          const pts = this._extractElementKeypoints(mesh, rec.snapDensity);
          for (const it of pts) dotPositions.push(it.point[0], it.point[1], it.point[2]);
        }
      } else {
        delete mesh.userData.getSnapPoints;
      }
    }

    if (dotPositions.length > 0) {
      const grp = new THREE.Group();
      grp.name = 'ElementKeypointDotsOverlay';
      grp.userData.isPickable = false;
      grp.userData.isCompassPart = true;
      grp.renderOrder = 950;

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(dotPositions, 3));
      const mat = new THREE.PointsMaterial({
        color: 0x00f2fe,
        size: 5.5,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0.92,
        depthTest: false
      });
      const ptsObj = new THREE.Points(geo, mat);
      ptsObj.raycast = () => {};
      grp.add(ptsObj);
      scene.add(grp);
      this._dotsGroup = grp;
    }
  }

  // =========================================================================
  // STAGE LISTENERS (Shift+RMB / Alt+RMB anytime, or plain RMB in Orbit mode)
  // =========================================================================
  _bindStageListeners() {
    const dom = this.sk.app?.renderer?.domElement;
    if (!dom) return;

    const onContextMenu = (e) => {
      if (this.sk.activeView !== 'stage') return;
      const adapter = this.sk._accuDrawSlice?.adapter;
      const hasTentative = Boolean(adapter?._tentativeOriginalPoint);
      const isDrawing = Boolean(adapter?.accuDrawActive && !adapter?.viewModeActive);
      const explicitMod = Boolean(e.shiftKey || e.altKey);

      // In active drawing mode, ONLY open context menu on Shift+RMB or Alt+RMB
      // (so plain RMB stays 100% pure MicroStation Nested Reset!)
      if (isDrawing && !explicitMod) return;
      if (hasTentative && !explicitMod) return;

      const hit = this._pickMeshAt(e.clientX, e.clientY);
      if (!hit) {
        this.hide();
        return;
      }

      e.preventDefault();
      e.stopImmediatePropagation();
      if (dom) dom._lunoSuppressMouseUntil = performance.now() + 120;
      this.openForHit(hit, e.clientX, e.clientY);
    };

    const onDocDown = (e) => {
      if (this._menuEl && this._menuEl.style.display === 'flex' && !this._menuEl.contains(e.target)) {
        this.hide();
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && this._menuEl && this._menuEl.style.display === 'flex') {
        e.preventDefault();
        e.stopPropagation();
        this.hide();
      }
    };

    dom.addEventListener('contextmenu', onContextMenu, { capture: true });
    window.addEventListener('pointerdown', onDocDown);
    window.addEventListener('keydown', onKeyDown, { capture: true });

    this._cleanupFns.push(() => {
      dom.removeEventListener('contextmenu', onContextMenu, { capture: true });
      window.removeEventListener('pointerdown', onDocDown);
      window.removeEventListener('keydown', onKeyDown, { capture: true });
    });
  }

  _pickMeshAt(clientX, clientY) {
    const sk = this.sk;
    const dom = sk.app?.renderer?.domElement;
    const cam = sk.app?.camera;
    const THREE = sk.app?.THREE;
    if (!dom || !cam || !THREE) return null;

    const rect = dom.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, cam);
    const hits = rc.intersectObjects((sk.meshes || []).filter(m => m && m.visible), false);
    return hits.length > 0 ? hits[0] : null;
  }

  // =========================================================================
  // FLOATING CONTEXT MENU UI
  // =========================================================================
  openForHit(hit, clientX, clientY) {
    if (!hit?.object) return;
    const mesh = hit.object;
    const partKey = this._getPartKey(mesh);
    const rec = { ...this.getRecord(partKey) };
    this._activeTarget = { mesh, hitPoint: [hit.point.x, hit.point.y, hit.point.z], partKey };

    if (!this._menuEl) {
      this._menuEl = document.createElement('div');
      this._menuEl.className = 'ecm-menu';
      document.body.appendChild(this._menuEl);
    }

    const wireGeo = mesh.userData?.cadQuadWireGeometry;
    const vCount = mesh.geometry?.attributes?.position?.count || 0;
    const wSegs = wireGeo?.attributes?.position ? Math.round(wireGeo.attributes.position.count / 2) : 0;
    const isDensityPart = ['Hanger_AxleTube', 'Hanger_KingpinRing120', 'Hanger_PivotPin'].includes(partKey);

    this._menuEl.innerHTML = '';

    // Header
    const hdr = document.createElement('div');
    hdr.className = 'ecm-hdr';
    const idEl = document.createElement('span');
    idEl.className = 'ecm-part-id';
    idEl.textContent = `🧩 ${partKey}`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ecm-close';
    closeBtn.textContent = '✕';
    closeBtn.onclick = () => this.hide();
    hdr.append(idEl, closeBtn);

    // Custom Name input
    const nameField = document.createElement('div');
    nameField.className = 'ecm-field';
    const nameLbl = document.createElement('div');
    nameLbl.className = 'ecm-lbl';
    nameLbl.innerHTML = `<span>Name (IndexedDB)</span><span>${vCount} verts${wSegs ? ` · ${wSegs} wire` : ''}</span>`;
    const nameInp = document.createElement('input');
    nameInp.type = 'text';
    nameInp.className = 'ecm-input';
    nameInp.placeholder = partKey;
    nameInp.value = rec.customName || '';
    nameInp.oninput = () => {
      rec.customName = nameInp.value;
      this.saveRecord(rec);
    };
    nameField.append(nameLbl, nameInp);

    // Snap Keypoint Density selector (+ / - buttons + 4 presets)
    const snapField = document.createElement('div');
    snapField.className = 'ecm-field';
    const snapCountEl = document.createElement('span');
    const updateSnapCount = () => {
      const n = rec.snapDensity === 'key' ? 0 : this._extractElementKeypoints(mesh, rec.snapDensity).length;
      snapCountEl.textContent = rec.snapDensity === 'key' ? 'Primary only' : `${n} extra pts`;
    };
    updateSnapCount();
    const snapLbl = document.createElement('div');
    snapLbl.className = 'ecm-lbl';
    snapLbl.append(Object.assign(document.createElement('span'), { textContent: 'Snap Keypoint Density' }), snapCountEl);

    const snapRow = document.createElement('div');
    snapRow.className = 'ecm-seg-row';
    const levelIds = ElementContextMenu.DENSITY_LEVELS.map(d => d.id);
    const snapBtns = [];

    const setSnapLevel = (lvlId) => {
      rec.snapDensity = lvlId;
      if (lvlId !== 'key') rec.showSnapDots = true;
      this.saveRecord(rec);
      this.applyAllToScene();
      updateSnapCount();
      snapBtns.forEach(b => b.el.classList.toggle('active', b.id === rec.snapDensity));
      dotsBtn.classList.toggle('active', Boolean(rec.showSnapDots));
      this.sk._setStatus?.(`${partKey} snap density → ${lvlId.toUpperCase()}`);
    };

    const minusBtn = document.createElement('button');
    minusBtn.type = 'button';
    minusBtn.className = 'ecm-btn step';
    minusBtn.textContent = '−';
    minusBtn.onclick = () => {
      const idx = Math.max(0, levelIds.indexOf(rec.snapDensity) - 1);
      setSnapLevel(levelIds[idx]);
    };
    snapRow.appendChild(minusBtn);

    ElementContextMenu.DENSITY_LEVELS.forEach((d) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ecm-btn' + (rec.snapDensity === d.id ? ' active' : '');
      b.textContent = d.label;
      b.title = d.desc;
      b.onclick = () => setSnapLevel(d.id);
      snapRow.appendChild(b);
      snapBtns.push({ id: d.id, el: b });
    });

    const plusBtn = document.createElement('button');
    plusBtn.type = 'button';
    plusBtn.className = 'ecm-btn step';
    plusBtn.textContent = '+';
    plusBtn.onclick = () => {
      const idx = Math.min(levelIds.length - 1, levelIds.indexOf(rec.snapDensity) + 1);
      setSnapLevel(levelIds[idx]);
    };
    snapRow.appendChild(plusBtn);
    snapField.append(snapLbl, snapRow);

    // Optional Mesh Subdivision Density (for revolved armature parts)
    let meshField = null;
    if (isDensityPart) {
      meshField = document.createElement('div');
      meshField.className = 'ecm-field';
      const mLbl = document.createElement('div');
      mLbl.className = 'ecm-lbl';
      mLbl.innerHTML = '<span>Mesh / Wireframe Density</span><span>Live Rebuild</span>';
      const mRow = document.createElement('div');
      mRow.className = 'ecm-seg-row';
      const mBtns = [];
      [
        [1, 'Coarse'], [2, 'Normal'], [3, 'Fine'], [4, 'Ultra']
      ].forEach(([val, lbl]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ecm-btn' + ((rec.meshDensity || 2) === val ? ' active' : '');
        b.textContent = lbl;
        b.onclick = () => {
          rec.meshDensity = val;
          this.saveRecord(rec);
          mBtns.forEach(x => x.el.classList.toggle('active', x.val === val));
          this.applyAllToScene();
          this.sk._setStatus?.(`${partKey} mesh density → ${lbl}`);
        };
        mRow.appendChild(b);
        mBtns.push({ val, el: b });
      });
      meshField.append(mLbl, mRow);
    }

    // Quick Action Row (Show Snap Dots, Zoom/Frame, Origin Here, Wire/Solid)
    const dotsBtn = document.createElement('button');
    dotsBtn.type = 'button';
    dotsBtn.className = 'ecm-btn' + (rec.showSnapDots ? ' active' : '');
    dotsBtn.textContent = '👁 Dots';
    dotsBtn.onclick = () => {
      rec.showSnapDots = !rec.showSnapDots;
      if (rec.showSnapDots && rec.snapDensity === 'key') {
        rec.snapDensity = 'med';
        snapBtns.forEach(b => b.el.classList.toggle('active', b.id === 'med'));
      }
      this.saveRecord(rec);
      dotsBtn.classList.toggle('active', rec.showSnapDots);
      this.applyAllToScene();
      updateSnapCount();
    };

    const zoomBtn = document.createElement('button');
    zoomBtn.type = 'button';
    zoomBtn.className = 'ecm-btn';
    zoomBtn.textContent = '🎯 Frame';
    zoomBtn.onclick = () => {
      this.sk.flyToTarget?.(mesh);
      this.hide();
    };

    const orgBtn = document.createElement('button');
    orgBtn.type = 'button';
    orgBtn.className = 'ecm-btn';
    orgBtn.textContent = '🧭 Origin';
    orgBtn.onclick = () => {
      this.sk._accuDrawSlice?.setOrigin?.(this._activeTarget.hitPoint);
      this.sk._setStatus?.(`AccuDraw Origin moved onto ${partKey}`);
      this.hide();
    };

    const wireBtn = document.createElement('button');
    wireBtn.type = 'button';
    wireBtn.className = 'ecm-btn';
    wireBtn.textContent = '🕸 Wire';
    wireBtn.onclick = () => {
      const lyrId = mesh.userData?.cadLayer;
      const cur = lyrId ? this.sk.layerManager?.getLayer(lyrId) : null;
      if (cur && cur.allowMode !== false) {
        const nextMode = cur.mode === 'wireframe' ? 'solid' : 'wireframe';
        this.sk.layerManager.setLayerState(lyrId, { mode: nextMode, opacity: nextMode === 'wireframe' ? 0.94 : 1.0 });
      }
    };

    const actRow = document.createElement('div');
    actRow.className = 'ecm-seg-row';
    actRow.append(dotsBtn, zoomBtn, orgBtn, wireBtn);

    // Comments / Notes (stored in IndexedDB)
    const noteField = document.createElement('div');
    noteField.className = 'ecm-field';
    const noteLbl = document.createElement('div');
    noteLbl.className = 'ecm-lbl';
    noteLbl.innerHTML = '<span>Comments / Notes (IndexedDB)</span><span>Auto-saved</span>';
    const noteArea = document.createElement('textarea');
    noteArea.className = 'ecm-textarea';
    noteArea.placeholder = 'Add sculpting notes, constraints, or instructions for the LLM...';
    noteArea.value = rec.comments || '';
    noteArea.oninput = () => {
      rec.comments = noteArea.value;
      this.saveRecord(rec);
    };
    noteField.append(noteLbl, noteArea);

    // Export Notes JSON Row
    const expRow = document.createElement('div');
    expRow.className = 'ecm-seg-row';
    const expBtn = document.createElement('button');
    expBtn.type = 'button';
    expBtn.className = 'ecm-btn active';
    expBtn.textContent = '📋 Export All Element Notes JSON';
    expBtn.onclick = () => this.exportNotesJson();
    expRow.appendChild(expBtn);

    this._menuEl.append(hdr, nameField, snapField);
    if (meshField) this._menuEl.appendChild(meshField);
    this._menuEl.append(actRow, noteField, expRow);

    this._menuEl.style.display = 'flex';
    const mw = 268;
    const mh = this._menuEl.offsetHeight || 310;
    const left = Math.max(8, Math.min((window.innerWidth || 1200) - mw - 8, clientX + 8));
    const top = Math.max(48, Math.min((window.innerHeight || 800) - mh - 8, clientY - 12));
    this._menuEl.style.left = `${left}px`;
    this._menuEl.style.top = `${top}px`;
  }

  async exportNotesJson() {
    const payload = {
      format: 'skateboard-element-notes-v1',
      exportedAt: new Date().toISOString(),
      elements: Array.from(this._records.values())
    };
    const json = JSON.stringify(payload, null, 2);
    try { await navigator.clipboard?.writeText?.(json); } catch (e) {}
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'luno:stage-outbox',
          title: `Element Notes & Snap Density (${payload.elements.length})`,
          data: payload
        }, '*');
      }
    } catch (e) {}
    this.sk._setStatus?.(`Exported ${payload.elements.length} IndexedDB element note(s) to clipboard & Outbox!`);
    return payload;
  }

  hide() {
    if (this._menuEl) this._menuEl.style.display = 'none';
    this._activeTarget = null;
  }

  destroy() {
    this.hide();
    for (const fn of this._cleanupFns.splice(0)) {
      try { fn(); } catch (e) {}
    }
    if (this._dotsGroup && this.sk?.app?.scene) {
      this.sk.app.scene.remove(this._dotsGroup);
      this.sk._disposeGroup?.(this._dotsGroup);
      this._dotsGroup = null;
    }
    if (this._menuEl) {
      this._menuEl.remove();
      this._menuEl = null;
    }
  }
}

globalThis.ElementContextMenu = ElementContextMenu;
if (typeof window !== 'undefined') window.ElementContextMenu = ElementContextMenu;
if (typeof module !== 'undefined' && module.exports) module.exports = ElementContextMenu;