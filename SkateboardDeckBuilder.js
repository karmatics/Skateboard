/**
 * SkateboardDeckBuilder — Parametric 3D Skateboard Deck, 4 Wheels & Dual-Truck Assembly
 * -------------------------------------------------------------------------------------
 * Real-world scale: 1 unit = 1 meter (MM = 0.001).
 * Canonical board-local frame (upright on wheels or flipped on bench):
 *   • X = Across deck width (Right = +X, Left = -X, X=0 = exact board & truck midline)
 *   • Y = Vertical from deck-underside / baseplate plane (+Y = toward wheels in TruckBlockout frame)
 *   • Z = Along board length (+Z = Nose, -Z = Tail)
 */
class SkateboardDeckBuilder {

  static get DEFAULT_BOARD_PARAMS() {
    return {
      deckWidth: 203.2,       // 8.0"
      deckLength: 806.0,      // ~31.75"
      deckThick: 10.5,        // 7-ply Canadian maple
      wheelbaseInner: 355.6,  // 14.0" inner-bolt-to-inner-bolt
      noseLength: 175.0,      // From outer front bolts to nose tip
      tailLength: 168.0,      // From outer rear bolts to tail tip
      noseKickDeg: 19.0,
      tailKickDeg: 17.5,
      concaveDepth: 8.5,      // Rail concave depth in center section
      wheelCornerR: 4.5       // Wheel shoulder fillet
    };
  }

  constructor(params = {}) {
    this.params = { ...SkateboardDeckBuilder.DEFAULT_BOARD_PARAMS, ...params };
  }

  updateParams(partial = {}) {
    Object.assign(this.params, partial);
  }

  static getLayerSpecs(assemblyMode = 'full') {
    if (assemblyMode === 'truck') {
      return TruckBlockout.getLayerSpecs();
    }
    return [
      { id: 'deck', label: 'Skateboard Deck (7-Ply)', mode: 'xray', opacity: 0.42, visible: true, wireColor: 0x38bdf8, allowMode: true },
      { id: 'surfaces', label: 'Front Truck (Ruckus)', mode: 'solid', opacity: 1.0, visible: true, wireColor: 0x00f2fe, allowMode: true },
      { id: 'rear_truck', label: 'Rear Truck', mode: 'solid', opacity: 1.0, visible: true, wireColor: 0xfacc15, allowMode: true },
      { id: 'hardware', label: 'Hardware & Bushings', mode: 'solid', opacity: 1.0, visible: true, wireColor: 0xff5e7e, allowMode: true },
      { id: 'wheels', label: 'Wheels & Bearings (4)', mode: 'solid', opacity: 1.0, visible: true, wireColor: 0x60a5fa, allowMode: true },
      { id: 'midline', label: 'X=0 Midline Profile', mode: 'solid', opacity: 0.95, visible: true, wireColor: 0x00ffaa, allowMode: false },
      { id: 'construction', label: 'Construction Axes', mode: 'solid', opacity: 0.90, visible: true, wireColor: 0xff9f43, allowMode: false }
    ];
  }

  _getTruckCenterZ(truckParams) {
    const bp = this.params;
    const boltZ = truckParams?.boltSpacingZ ?? 53.975;
    return (bp.wheelbaseInner + boltZ) * 0.5;
  }

  _halfWidthAtZ(zMM, truckCenterZ, boltSpanHalf) {
    const bp = this.params;
    const halfW = bp.deckWidth * 0.5;
    const noseTipZ = truckCenterZ + boltSpanHalf + bp.noseLength;
    const tailTipZ = -(truckCenterZ + boltSpanHalf + bp.tailLength);
    const noseStraightEnd = noseTipZ - halfW * 0.92;
    const tailStraightEnd = tailTipZ + halfW * 0.92;

    if (zMM >= noseStraightEnd) {
      const len = Math.max(1, noseTipZ - noseStraightEnd);
      const u = Math.max(0, Math.min(1, (zMM - noseStraightEnd) / len));
      return Math.max(4.0, halfW * Math.sqrt(Math.max(0, 1 - u * u)));
    }
    if (zMM <= tailStraightEnd) {
      const len = Math.max(1, tailStraightEnd - tailTipZ);
      const u = Math.max(0, Math.min(1, (tailStraightEnd - zMM) / len));
      return Math.max(4.0, halfW * Math.sqrt(Math.max(0, 1 - u * u)));
    }
    return halfW;
  }

  /**
   * Computes deck underside Y (in board-local mm where flat mounting pad = 0,
   * +Y goes toward wheels/ground, -Y goes toward top of deck / grip tape).
   */
  _deckProfileAt(xMM, zMM, truckCenterZ, boltSpanHalf) {
    const bp = this.params;
    const halfW = bp.deckWidth * 0.5;
    const padHalfL = (truckCenterZ - boltSpanHalf) * 0.0 + 44.0;
    const noseKickStart = truckCenterZ + 42.0;
    const tailKickStart = -(truckCenterZ + 42.0);
    const noseTrans = 34.0;
    const tailTrans = 34.0;

    // Concave fade: full in wheelbase middle, flat (0) on truck mounting pads
    const distFromFrontPad = Math.abs(zMM - truckCenterZ);
    const distFromRearPad = Math.abs(zMM + truckCenterZ);
    const minPadDist = Math.min(distFromFrontPad, distFromRearPad);
    let concaveWeight = 0;
    if (zMM > tailKickStart && zMM < noseKickStart) {
      concaveWeight = Math.min(1, Math.max(0, (minPadDist - 36.0) / 48.0));
      concaveWeight = concaveWeight * concaveWeight * (3 - 2 * concaveWeight);
    }

    const nx = Math.min(1, Math.abs(xMM) / Math.max(1, halfW));
    // Concave curves UPWARD (into -Y in TruckBlockout frame) near the rails
    const concaveOffset = -bp.concaveDepth * Math.pow(nx, 2.1) * concaveWeight;

    // Kick curves UPWARD (into -Y in TruckBlockout frame) on nose & tail
    let kickOffset = 0;
    if (zMM > noseKickStart) {
      const dz = zMM - noseKickStart;
      const rad = (bp.noseKickDeg * Math.PI) / 180;
      if (dz < noseTrans) {
        const u = dz / noseTrans;
        kickOffset = -0.5 * Math.tan(rad) * (dz * u);
      } else {
        const yAtTrans = -0.5 * Math.tan(rad) * noseTrans;
        kickOffset = yAtTrans - (dz - noseTrans) * Math.tan(rad);
      }
      // Subtle spoon concave in nose pocket
      kickOffset -= 2.2 * Math.pow(nx, 2.0) * Math.min(1, dz / 55.0);
    } else if (zMM < tailKickStart) {
      const dz = tailKickStart - zMM;
      const rad = (bp.tailKickDeg * Math.PI) / 180;
      if (dz < tailTrans) {
        const u = dz / tailTrans;
        kickOffset = -0.5 * Math.tan(rad) * (dz * u);
      } else {
        const yAtTrans = -0.5 * Math.tan(rad) * tailTrans;
        kickOffset = yAtTrans - (dz - tailTrans) * Math.tan(rad);
      }
      kickOffset -= 2.0 * Math.pow(nx, 2.0) * Math.min(1, dz / 55.0);
    }

    const bottomY = concaveOffset + kickOffset;
    const topY = bottomY - bp.deckThick;
    return { bottomY, topY, padHalfL };
  }

  _buildDeckMesh(THREE, truckParams) {
    const MM = 0.001;
    const bp = this.params;
    const truckCenterZ = this._getTruckCenterZ(truckParams);
    const boltSpanHalf = (truckParams?.boltSpacingZ ?? 53.975) * 0.5;
    const noseTipZ = truckCenterZ + boltSpanHalf + bp.noseLength;
    const tailTipZ = -(truckCenterZ + boltSpanHalf + bp.tailLength);

    // Sample Z stations densely around kicks & rounded tips
    const zStations = [];
    const nLen = 84;
    for (let i = 0; i <= nLen; i++) {
      const u = i / nLen;
      zStations.push(tailTipZ + (noseTipZ - tailTipZ) * u);
    }
    const nAcross = 18;

    const positions = [];
    const indices = [];
    const topRingCount = nAcross + 1;

    // Emit bottom surface vertices, then top surface vertices per Z station
    for (let iz = 0; iz <= nLen; iz++) {
      const zMM = zStations[iz];
      const hw = this._halfWidthAtZ(zMM, truckCenterZ, boltSpanHalf);
      for (let ix = 0; ix <= nAcross; ix++) {
        const frac = (ix / nAcross) * 2 - 1;
        const xMM = frac * hw;
        const { bottomY } = this._deckProfileAt(xMM, zMM, truckCenterZ, boltSpanHalf);
        positions.push(xMM * MM, bottomY * MM, zMM * MM);
      }
      for (let ix = 0; ix <= nAcross; ix++) {
        const frac = (ix / nAcross) * 2 - 1;
        const xMM = frac * hw;
        const { topY } = this._deckProfileAt(xMM, zMM, truckCenterZ, boltSpanHalf);
        positions.push(xMM * MM, topY * MM, zMM * MM);
      }
    }

    const rowStride = topRingCount * 2;
    for (let iz = 0; iz < nLen; iz++) {
      const r0 = iz * rowStride;
      const r1 = (iz + 1) * rowStride;
      // Bottom surface (+Y outward normal in TruckBlockout frame)
      for (let ix = 0; ix < nAcross; ix++) {
        const a = r0 + ix;
        const b = r0 + ix + 1;
        const c = r1 + ix + 1;
        const d = r1 + ix;
        indices.push(a, c, b, a, d, c);
      }
      // Top grip surface (-Y outward normal in TruckBlockout frame)
      const t0 = r0 + topRingCount;
      const t1 = r1 + topRingCount;
      for (let ix = 0; ix < nAcross; ix++) {
        const a = t0 + ix;
        const b = t0 + ix + 1;
        const c = t1 + ix + 1;
        const d = t1 + ix;
        indices.push(a, b, c, a, c, d);
      }
      // Left rail side wall (ix = 0)
      const bl0 = r0, bl1 = r1, tl0 = t0, tl1 = t1;
      indices.push(bl0, tl0, tl1, bl0, tl1, bl1);
      // Right rail side wall (ix = nAcross)
      const br0 = r0 + nAcross, br1 = r1 + nAcross, tr0 = t0 + nAcross, tr1 = t1 + nAcross;
      indices.push(br0, tr1, tr0, br0, br1, tr1);
    }

    // Tail cap (iz = 0) & Nose cap (iz = nLen)
    for (let ix = 0; ix < nAcross; ix++) {
      const b0 = ix, b1 = ix + 1, t0 = topRingCount + ix, t1 = topRingCount + ix + 1;
      indices.push(b0, b1, t1, b0, t1, t0);
    }
    const lastBase = nLen * rowStride;
    for (let ix = 0; ix < nAcross; ix++) {
      const b0 = lastBase + ix, b1 = lastBase + ix + 1;
      const t0 = lastBase + topRingCount + ix, t1 = lastBase + topRingCount + ix + 1;
      indices.push(b0, t1, b1, b0, t0, t1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  _buildSingleWheel(THREE, truckParams, namePrefix, parent) {
    const MM = 0.001;
    const r = (truckParams.wheelDiameter * 0.5) * MM;
    const w = truckParams.wheelWidth * MM;
    const hw = w * 0.5;
    const cr = Math.min(hw * 0.36, this.params.wheelCornerR * MM);
    const hubR = 11.0 * MM; // 608 bearing outer race = 22mm OD
    const boreR = (truckParams.axleRadius + 0.2) * MM;

    // Classic street wheel lathe profile rotated around Y, then rotated onto X-axis
    const pts = [
      [boreR, -hw + 1.5 * MM],
      [hubR, -hw + 1.5 * MM],
      [hubR, -hw + 0.4 * MM],
      [r - cr, -hw],
      [r - cr * 0.25, -hw + cr * 0.25],
      [r, -hw + cr],
      [r, hw - cr],
      [r - cr * 0.25, hw - cr * 0.25],
      [r - cr, hw],
      [hubR, hw - 0.4 * MM],
      [hubR, hw - 1.5 * MM],
      [boreR, hw - 1.5 * MM]
    ].map(([rad, y]) => new THREE.Vector2(rad, y));

    const wheelGeo = new THREE.LatheGeometry(pts, 36);
    wheelGeo.rotateZ(Math.PI * 0.5);
    wheelGeo.computeVertexNormals();

    const wheelMat = new THREE.MeshPhysicalMaterial({
      color: 0xf1f5f9,
      roughness: 0.36,
      metalness: 0.04,
      clearcoat: 0.25,
      clearcoatRoughness: 0.3
    });
    const wheelMesh = new THREE.Mesh(wheelGeo, wheelMat);
    wheelMesh.name = namePrefix;
    wheelMesh.userData.partName = namePrefix;
    wheelMesh.userData.cadLayer = 'wheels';
    wheelMesh.userData.cadWireColor = 0x60a5fa;
    wheelMesh.castShadow = true;
    wheelMesh.receiveShadow = true;
    parent.add(wheelMesh);

    // Subtle colored 608 bearing shield ring on outer face
    const shieldGeo = new THREE.CylinderGeometry(hubR * 0.96, hubR * 0.96, w - 2.6 * MM, 24);
    shieldGeo.rotateZ(Math.PI * 0.5);
    const shieldMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.32,
      metalness: 0.45
    });
    const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    shieldMesh.name = `${namePrefix}_Bearing`;
    shieldMesh.userData.partName = `${namePrefix}_Bearing`;
    shieldMesh.userData.cadLayer = 'wheels';
    shieldMesh.userData.cadWireColor = 0xff5e7e;
    parent.add(shieldMesh);

    return [wheelMesh, shieldMesh];
  }

  buildFullBoard(THREE, truckBuilder, opts = {}) {
    const MM = 0.001;
    const tp = truckBuilder.params;
    const bp = this.params;
    const truckCenterZ = this._getTruckCenterZ(tp);
    const boltSpanHalf = (tp.boltSpacingZ || 53.975) * 0.5;
    const meshes = [];

    const root = new THREE.Group();
    root.name = 'SkateboardFullRoot';
    root.userData.isRoomPropRoot = true;
    root.userData.roomPropId = 'skateboard_full';
    root.userData.roomPropLabel = 'Skateboard';

    const asm = new THREE.Group();
    asm.name = 'SkateboardAssembly';
    root.add(asm);

    // -----------------------------------------------------------------
    // 1. 7-PLY MAPLE DECK (cadLayer: 'deck')
    // -----------------------------------------------------------------
    const deckGroup = new THREE.Group();
    deckGroup.name = 'DeckGroup';
    deckGroup.userData.cadLayer = 'deck';
    asm.add(deckGroup);

    const deckGeo = this._buildDeckMesh(THREE, tp);
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0xd6a468,
      roughness: 0.55,
      metalness: 0.04
    });
    const deckMesh = new THREE.Mesh(deckGeo, deckMat);
    deckMesh.name = 'SkateboardDeck';
    deckMesh.userData.partName = 'SkateboardDeck';
    deckMesh.userData.cadLayer = 'deck';
    deckMesh.userData.cadWireColor = 0x38bdf8;
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    deckGroup.add(deckMesh);
    meshes.push(deckMesh);

    // -----------------------------------------------------------------
    // 2. FRONT & REAR TRUCKS (Ruckus SDF/Lathe TruckBlockout Lego!)
    // -----------------------------------------------------------------
    const frontBuilder = new TruckBlockout({ ...tp, flippedForPhoto: true, showDeckGuide: false });
    const frontRoot = frontBuilder.build(THREE, {
      skipWheels: true,
      skipDeckGuide: true,
      prefix: 'Front_',
      surfaceLayer: 'surfaces',
      hardwareLayer: 'hardware'
    });
    frontRoot.name = 'FrontTruckRoot';
    frontRoot.position.set(0, 0, truckCenterZ * MM);
    asm.add(frontRoot);
    meshes.push(...frontBuilder.meshes);

    const rearBuilder = new TruckBlockout({ ...tp, flippedForPhoto: true, showDeckGuide: false });
    const rearRoot = rearBuilder.build(THREE, {
      skipWheels: true,
      skipDeckGuide: true,
      prefix: 'Rear_',
      surfaceLayer: 'rear_truck',
      hardwareLayer: 'hardware'
    });
    rearRoot.name = 'RearTruckRoot';
    rearRoot.rotation.y = Math.PI;
    rearRoot.position.set(0, 0, -truckCenterZ * MM);
    asm.add(rearRoot);
    meshes.push(...rearBuilder.meshes);

    // Bolt heads flush on top grip tape (8 mounting bolts)
    const bx = (tp.boltSpacingX * 0.5) * MM;
    const bz = boltSpanHalf * MM;
    const headGeo = new THREE.CylinderGeometry(4.2 * MM, 2.5 * MM, 1.8 * MM, 12);
    const headMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 });
    [
      ['Front', truckCenterZ * MM],
      ['Rear', -truckCenterZ * MM]
    ].forEach(([tag, tz]) => {
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
        const hm = new THREE.Mesh(headGeo, headMat);
        hm.position.set(sx * bx, -(bp.deckThick - 0.6) * MM, tz + sz * bz);
        hm.name = `${tag}_BoltHead_${i + 1}`;
        hm.userData.partName = `${tag}_BoltHead_${i + 1}`;
        hm.userData.cadLayer = 'hardware';
        hm.userData.cadWireColor = 0xe6edf3;
        asm.add(hm);
        meshes.push(hm);
      });
    });

    // -----------------------------------------------------------------
    // 3. FOUR LATHE-TURNED WHEELS & BEARINGS (cadLayer: 'wheels')
    // -----------------------------------------------------------------
    const wheelsGroup = new THREE.Group();
    wheelsGroup.name = 'FullWheelsGroup';
    wheelsGroup.userData.cadLayer = 'wheels';
    asm.add(wheelsGroup);

    const axleY = tp.axleHeight * MM;
    const axleOffZ = tp.axleOffsetZ * MM;
    const wOffX = tp.wheelCenterOffsetX * MM;

    const wheelCoords = [
      ['Wheel_FL', -wOffX, axleY, truckCenterZ * MM + axleOffZ],
      ['Wheel_FR', wOffX, axleY, truckCenterZ * MM + axleOffZ],
      ['Wheel_RL', -wOffX, axleY, -truckCenterZ * MM - axleOffZ],
      ['Wheel_RR', wOffX, axleY, -truckCenterZ * MM - axleOffZ]
    ];
    wheelCoords.forEach(([wName, wx, wy, wz]) => {
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      wg.userData.cadLayer = 'wheels';
      const wMeshes = this._buildSingleWheel(THREE, tp, wName, wg);
      meshes.push(...wMeshes);
      wheelsGroup.add(wg);
    });

    // -----------------------------------------------------------------
    // 4. FULL-BOARD X=0 MIDLINE & CONSTRUCTION AXES
    // -----------------------------------------------------------------
    const noseTipZ = truckCenterZ + boltSpanHalf + bp.noseLength;
    const tailTipZ = -(truckCenterZ + boltSpanHalf + bp.tailLength);
    const midPtsBot = [];
    const midPtsTop = [];
    for (let i = 0; i <= 72; i++) {
      const zMM = tailTipZ + ((noseTipZ - tailTipZ) * i) / 72;
      const { bottomY, topY } = this._deckProfileAt(0, zMM, truckCenterZ, boltSpanHalf);
      midPtsBot.push(new THREE.Vector3(0, bottomY * MM, zMM * MM));
      midPtsTop.push(new THREE.Vector3(0, topY * MM, zMM * MM));
    }
    const deckMidPts = [...midPtsBot, ...midPtsTop.reverse(), midPtsBot[0]];
    const deckMidLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(deckMidPts),
      new THREE.LineBasicMaterial({ color: 0x00ffaa, transparent: true, opacity: 0.96 })
    );
    deckMidLine.name = 'MidlineDeckProfile';
    deckMidLine.userData.partName = 'MidlineDeckProfile';
    deckMidLine.userData.cadLayer = 'midline';
    asm.add(deckMidLine);

    const railHalfW = (bp.deckWidth * 0.5 + 12) * MM;
    const cPts = [
      new THREE.Vector3(0, 0, tailTipZ * MM),
      new THREE.Vector3(0, 0, noseTipZ * MM),
      new THREE.Vector3(-railHalfW, 0, 0),
      new THREE.Vector3(railHalfW, 0, 0),
      new THREE.Vector3(-railHalfW, 0, truckCenterZ * MM),
      new THREE.Vector3(railHalfW, 0, truckCenterZ * MM),
      new THREE.Vector3(-railHalfW, 0, -truckCenterZ * MM),
      new THREE.Vector3(railHalfW, 0, -truckCenterZ * MM)
    ];
    const constLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(cPts),
      new THREE.LineBasicMaterial({ color: 0xff9f43, transparent: true, opacity: 0.85 })
    );
    constLines.name = 'BoardConstructionCenterlines';
    constLines.userData.partName = 'BoardConstructionCenterlines';
    constLines.userData.cadLayer = 'construction';
    asm.add(constLines);

    // -----------------------------------------------------------------
    // 5. ORIENTATION: Upright floor-seated (y=0) vs Workbench Flipped
    // -----------------------------------------------------------------
    if (!tp.flippedForPhoto) {
      const totalH = (tp.axleHeight + tp.wheelDiameter * 0.5) * MM;
      asm.rotation.z = Math.PI;
      asm.position.y = totalH;
    }

    if (opts.scale !== undefined) {
      root.scale.setScalar(opts.scale);
    }

    root.userData.getSnapPoints = () => this.getSnapPoints(THREE, asm, frontBuilder, rearBuilder, tp);
    root.userData.getLayerSpecs = () => SkateboardDeckBuilder.getLayerSpecs('full');
    root.userData.truckCenterZ_MM = truckCenterZ;

    return { root, assembly: asm, meshes, frontBuilder, rearBuilder, truckCenterZ };
  }

  getSnapPoints(THREE, asm, frontBuilder, rearBuilder, tp) {
    if (!asm || !THREE) return [];
    asm.updateMatrixWorld(true);
    const MM = 0.001;
    const bp = this.params;
    const truckCenterZ = this._getTruckCenterZ(tp);
    const boltSpanHalf = (tp.boltSpacingZ || 53.975) * 0.5;
    const noseTipZ = truckCenterZ + boltSpanHalf + bp.noseLength;
    const tailTipZ = -(truckCenterZ + boltSpanHalf + bp.tailLength);
    const halfW = bp.deckWidth * 0.5;

    const toWmm = (xmm, ymm, zmm) => {
      const v = new THREE.Vector3(xmm * MM, ymm * MM, zmm * MM).applyMatrix4(asm.matrixWorld);
      return [v.x, v.y, v.z];
    };

    const noseProf = this._deckProfileAt(0, noseTipZ, truckCenterZ, boltSpanHalf);
    const tailProf = this._deckProfileAt(0, tailTipZ, truckCenterZ, boltSpanHalf);
    const ctrProf = this._deckProfileAt(0, 0, truckCenterZ, boltSpanHalf);

    const pts = [
      { label: 'Midline Deck Center Bottom', kind: 'deck', onMidline: true, point: toWmm(0, ctrProf.bottomY, 0) },
      { label: 'Midline Deck Center Top', kind: 'deck', onMidline: true, point: toWmm(0, ctrProf.topY, 0) },
      { label: 'Midline Nose Tip Top', kind: 'deck', onMidline: true, point: toWmm(0, noseProf.topY, noseTipZ) },
      { label: 'Midline Nose Tip Bottom', kind: 'deck', onMidline: true, point: toWmm(0, noseProf.bottomY, noseTipZ) },
      { label: 'Midline Tail Tip Top', kind: 'deck', onMidline: true, point: toWmm(0, tailProf.topY, tailTipZ) },
      { label: 'Midline Tail Tip Bottom', kind: 'deck', onMidline: true, point: toWmm(0, tailProf.bottomY, tailTipZ) },
      { label: 'Deck Left Rail Center', kind: 'deck', point: toWmm(-halfW, this._deckProfileAt(-halfW, 0, truckCenterZ, boltSpanHalf).topY, 0) },
      { label: 'Deck Right Rail Center', kind: 'deck', point: toWmm(halfW, this._deckProfileAt(halfW, 0, truckCenterZ, boltSpanHalf).topY, 0) },
      { label: 'Front Truck Base Center', kind: 'truck', onMidline: true, point: toWmm(0, 0, truckCenterZ) },
      { label: 'Rear Truck Base Center', kind: 'truck', onMidline: true, point: toWmm(0, 0, -truckCenterZ) }
    ];

    if (frontBuilder) {
      pts.push(...frontBuilder.getSnapPoints(THREE, 'Front '));
    }
    if (rearBuilder) {
      pts.push(...rearBuilder.getSnapPoints(THREE, 'Rear '));
    }
    return pts;
  }
}

globalThis.SkateboardDeckBuilder = SkateboardDeckBuilder;
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SkateboardDeckBuilder;
}