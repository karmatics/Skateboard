/**
 * TruckBlockout — Smooth Single-Piece Cast-Aluminum Ruckus Truck (Analytical SDF + Tangential Surface Nets)
 * ---------------------------------------------------------------------------
 * Real-world scale: 1 unit = 1 meter (MM = 0.001).
 *
 * Step 3d: Lump-free continuous analytical SDF surfaces for both the Hanger and Baseplate,
 * uniform ~3/4" (19 mm) wide baseplate central spine, fully enclosed Pivot Cup pocket,
 * and 1.15 mm X-symmetric Surface Nets with 3-pass tangential relaxation + exact Newton projection.
 */
class TruckBlockout {

  static get DEFAULT_PARAMS() {
      return {
        // Baseplate (mm) — Exact scraped dimensions from 4-view Ruckus SVG (New School 41.275 x 53.975)
        baseWidth: 54.8,
        baseLength: 74.0,
        baseThick: 6.1,
        baseCornerR: 4.2,        // Plan X-Z rounded corner radius
        baseBottomFilletR: 0.4,  // Sharp edge against skateboard deck (Y = 0)
        baseTopFilletR: 1.8,     // Larger rounded top edge (Y = 6.1 when upside-down)
        boltSpacingX: 41.275,
        boltSpacingZ: 53.975,

        // Raised Baseplate Spine & Two Angled Surfaces (exact Side-View scraped profile)
        pivotCupZ: 23.0,
        pivotCupY: 18.8,
        pivotCupRadius: 6.0,
        towerBaseWidth: 25.6,    // Width at flange top (Y = 6.1)
        towerTopWidth: 18.4,     // Width at top of kingpin/pivot spine
        kingpinSeatH: 17.2,      // Distance along kingpin from flange top (Y=6.1) to bottom bushing seat

        // Kingpin & Bushings (mm / deg) — Exact 18.9 deg angle verified across seat & both bushing faces!
        kingpinBaseZ: -20.95,
        kingpinAngleDeg: 18.9,
        kingpinLength: 50.5,
        kingpinRadius: 4.7625,   // 3/8"
        bottomBushingH: 10.5,
        bottomBushingR: 12.7,    // 1.0" OD
        topBushingH: 8.0,
        topBushingRBottom: 12.4,
        topBushingRTop: 9.4,

        // Hanger Bushing Collar Ring (mm / deg)
        ringOuterR: 16.5,
        ringInnerR: 10.5,
        ringThick: 6.6,
        ringOffsetT: 0.0,
        kingpinRingArcDeg: 120,  // Front/outer ~120° non-sculptural surface of revolution

        // Axle & Wheels (mm)
        axleHeight: 46.1,
        axleOffsetZ: 12.2,
        hangerWidth: 140.0,
        axleLength: 203.2,       // 8.0"
        hangerCenterR: 9.1,
        hangerEndR: 7.8,
        wingSpanX: 55.0,
        axleRadius: 3.96875,     // 5/16"

        // Wheels (mm)
        wheelDiameter: 59.5,
        wheelWidth: 34.6,
        wheelCenterOffsetX: 87.2,

        // Deliberate CAD Construction Controls
        baseplateStyle: 'parametric', // 'parametric' (Class-A quad loft — intact) | 'construction'
        hangerStyle: 'armature',      // 'armature' (clean revolved parts) | 'obsolete-parametric' | 'obsolete-sdf'
        showHanger: true,
        renderMode: 'solid',
        showFeatureLines: false,
        wheelStyle: 'rim-circles',
        flippedForPhoto: true,
        showDeckGuide: false,
        showAxes: false,
        ghostOpacity: 0.28,
        voxelPitchMM: 1.05
      };
    }
  constructor(params = {}) {
      this.params = { ...TruckBlockout.DEFAULT_PARAMS, ...params };
      this.rootGroup = null;
      this.assemblyGroup = null;
      this.steeringRigGroup = null;
      this.steeringAxisDir = null;
      this.steerAngleDeg = 0;
      this.meshes = [];
    }
  updateParams(partial = {}) {
    Object.assign(this.params, partial);
  }

  getComputedRingCenterT() {
    const p = this.params;
    const washerT = 1.6;
    const seatTop = p.kingpinSeatH + washerT + p.bottomBushingH;
    return seatTop + p.ringThick * 0.5 - 1.0 + (p.ringOffsetT || 0);
  }

  getGeometrySummary() {
    const p = this.params;
    return {
      baseWidth: p.baseWidth,
      baseLength: p.baseLength,
      baseThick: p.baseThick,
      towerBaseWidth: p.towerBaseWidth,
      towerTopWidth: p.towerTopWidth,
      pivotCupZ: p.pivotCupZ,
      pivotCupY: p.pivotCupY,
      kingpinSeatH: p.kingpinSeatH,
      kingpinBaseZ: p.kingpinBaseZ,
      kingpinAngleDeg: p.kingpinAngleDeg,
      kingpinLength: p.kingpinLength,
      bottomBushingH: p.bottomBushingH,
      topBushingH: p.topBushingH,
      ringOffsetT: p.ringOffsetT,
      ringCenterT_computed: Number(this.getComputedRingCenterT().toFixed(2)),
      ringOuterR: p.ringOuterR,
      axleHeight: p.axleHeight,
      axleOffsetZ: p.axleOffsetZ,
      hangerWidth: p.hangerWidth,
      axleLength: p.axleLength,
      wingSpanX: p.wingSpanX,
      wheelDiameter: p.wheelDiameter,
      wheelWidth: p.wheelWidth,
      wheelCenterOffsetX: p.wheelCenterOffsetX
    };
  }

  // =========================================================================
  // CACHED PROCEDURAL TEXTURES (Fine Satin Cast-Aluminum Grain + RUCKUS Stamp)
  // =========================================================================
  static _getCastAluminumMaps(THREE) {
    if (TruckBlockout._cachedMaps) return TruckBlockout._cachedMaps;
    if (typeof document === 'undefined') return { bump: null, ruckus: null };

    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < img.data.length; i += 4) {
      const n = 120 + Math.floor((rand() * 0.6 + rand() * 0.4) * 26);
      img.data[i] = n;
      img.data[i + 1] = n;
      img.data[i + 2] = n;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);

    const bump = new THREE.CanvasTexture(c);
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(6, 6);
    bump.userData = { sharedCache: true };

    const rc = document.createElement('canvas');
    rc.width = 256;
    rc.height = 64;
    const rctx = rc.getContext('2d');
    rctx.clearRect(0, 0, 256, 64);
    rctx.font = '900 34px "Arial Black", Impact, sans-serif';
    rctx.textAlign = 'center';
    rctx.textBaseline = 'middle';
    rctx.fillStyle = 'rgba(38, 42, 50, 0.58)';
    rctx.fillText('RUCKUS', 129, 34);
    rctx.fillStyle = 'rgba(222, 228, 236, 0.72)';
    rctx.fillText('RUCKUS', 127, 31);

    const ruckus = new THREE.CanvasTexture(rc);
    ruckus.userData = { sharedCache: true };

    TruckBlockout._cachedMaps = { bump, ruckus };
    return TruckBlockout._cachedMaps;
  }

  _makeMaterials(THREE) {
      const p = this.params;
      const isLines = p.renderMode === 'lines';
      const isGhost = p.renderMode === 'ghost';
      const showLines = isLines || Boolean(p.showFeatureLines);
      const shadeOp = isGhost ? Math.max(0.08, Math.min(0.78, p.ghostOpacity)) : 1.0;
      const maps = TruckBlockout._getCastAluminumMaps(THREE);

      const makeCastAluminum = (hex, roughness = 0.27, metalness = 0.89) => new THREE.MeshPhysicalMaterial({
        color: hex,
        metalness,
        roughness,
        clearcoat: 0.16,
        clearcoatRoughness: 0.22,
        bumpMap: maps.bump,
        bumpScale: 0.00007,
        transparent: isGhost,
        opacity: shadeOp,
        depthWrite: !isGhost
      });

      const makeSteel = (hex, roughness = 0.22, metalness = 0.92) => new THREE.MeshStandardMaterial({
        color: hex,
        metalness,
        roughness,
        transparent: isGhost,
        opacity: shadeOp,
        depthWrite: !isGhost
      });

      const lineAlpha = isLines ? 0.96 : (isGhost ? 0.84 : 0.38);
      const makeEdge = (hex, opacity = lineAlpha) => new THREE.LineBasicMaterial({
        color: hex,
        transparent: opacity < 1,
        opacity
      });

      return {
        isLines,
        isGhost,
        showLines,
        shade: {
          baseplate: makeCastAluminum(0xd5dbe3, 0.26, 0.88),
          hanger: makeCastAluminum(0xdbe1e8, 0.24, 0.90),
          steel: makeSteel(0x8a93a0, 0.22, 0.92),
          chromeWasher: makeSteel(0xdce4ee, 0.14, 0.96),
          hardware: makeSteel(0x636c78, 0.28, 0.88),
          pivotCup: new THREE.MeshStandardMaterial({
            color: 0x161a20,
            metalness: 0.05,
            roughness: 0.72,
            transparent: isGhost,
            opacity: shadeOp,
            depthWrite: !isGhost
          }),
          bushing: new THREE.MeshPhysicalMaterial({
            color: 0xcc2c20,
            metalness: 0.02,
            roughness: 0.30,
            clearcoat: 0.38,
            clearcoatRoughness: 0.26,
            transparent: isGhost,
            opacity: shadeOp,
            depthWrite: !isGhost
          }),
          ruckusDecal: new THREE.MeshBasicMaterial({
            map: maps.ruckus,
            transparent: true,
            opacity: isGhost ? 0.35 : 0.78,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2
          }),
          wheelGhost: new THREE.MeshStandardMaterial({
            color: 0x1e232a,
            metalness: 0.05,
            roughness: 0.8,
            transparent: true,
            opacity: 0.26,
            depthWrite: false
          })
        },
        edge: {
          baseplate: makeEdge(0x00f2fe),
          hanger: makeEdge(0xfacc15),
          bushing: makeEdge(0xff5e7e),
          hardware: makeEdge(0xe6edf3),
          pivotCup: makeEdge(0x3fb950),
          wheel: makeEdge(0x00f2fe, 0.98),
          wheelMinor: makeEdge(0x58a6ff, 0.42),
          axis: makeEdge(0xff9f43, 0.88),
          deck: makeEdge(0xff4d4f, 0.80)
        },
        deckFill: new THREE.MeshBasicMaterial({
          color: 0xd92626,
          transparent: true,
          opacity: 0.07,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      };
    }
  // =========================================================================
  // PURE SCALAR ANALYTICAL SDF KERNELS (Zero Allocations!)
  // =========================================================================
  _smin(a, b, k) {
    if (k <= 1e-6) return a < b ? a : b;
    const h = Math.max(k - Math.abs(a - b), 0.0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  }

  _smax(a, b, k) {
    return -this._smin(-a, -b, k);
  }

  _sdTaperedCapsule(px, py, pz, ax, ay, az, bx, by, bz, rA, rB) {
    const bax = bx - ax, bay = by - ay, baz = bz - az;
    const pax = px - ax, pay = py - ay, paz = pz - az;
    const baLenSq = bax * bax + bay * bay + baz * baz;
    const t = baLenSq > 1e-8 ? Math.max(0, Math.min(1, (pax * bax + pay * bay + paz * baz) / baLenSq)) : 0;
    const dx = pax - bax * t, dy = pay - bay * t, dz = paz - baz * t;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - (rA + (rB - rA) * t);
  }

  _sdRoundedBox(px, py, pz, bx, by, bz, r) {
    const qx = Math.abs(px) - (bx - r);
    const qy = Math.abs(py) - (by - r);
    const qz = Math.abs(pz) - (bz - r);
    const ox = qx > 0 ? qx : 0;
    const oy = qy > 0 ? qy : 0;
    const oz = qz > 0 ? qz : 0;
    const m = Math.max(qx, Math.max(qy, qz));
    return Math.sqrt(ox * ox + oy * oy + oz * oz) + (m < 0 ? m : 0) - r;
  }

  _sdRoundedCylinder(radialDist, axialDist, radius, halfHeight, bevel) {
    const dx = radialDist - (radius - bevel);
    const dy = Math.abs(axialDist) - (halfHeight - bevel);
    const ox = dx > 0 ? dx : 0;
    const oy = dy > 0 ? dy : 0;
    const m = dx > dy ? dx : dy;
    return Math.sqrt(ox * ox + oy * oy) + (m < 0 ? m : 0) - bevel;
  }

  _meshSDFSurfaceNets(THREE, sdfFn, boundsMM, stepMM, emitContours = false, contourStride = 5) {
      const MM = 0.001;
      const pad = stepMM * 2.5;
      const maxAbsX = Math.max(Math.abs(boundsMM.minX), Math.abs(boundsMM.maxX)) + pad;
      const halfNx = Math.ceil(maxAbsX / stepMM);
      const nx = halfNx * 2 + 1;
      const x0 = -halfNx * stepMM;

      const y0 = boundsMM.minY - pad;
      const ny = Math.ceil((boundsMM.maxY + pad - y0) / stepMM) + 1;
      const z0 = boundsMM.minZ - pad;
      const nz = Math.ceil((boundsMM.maxZ + pad - z0) / stepMM) + 1;

      const yStride = nx;
      const zStride = nx * ny;
      const field = new Float32Array(nx * ny * nz);

      // 1. Evaluate SDF for x >= 0 and mirror cleanly across X = 0
      for (let iz = 0; iz < nz; iz++) {
        const z = z0 + iz * stepMM;
        const zOff = iz * zStride;
        for (let iy = 0; iy < ny; iy++) {
          const y = y0 + iy * stepMM;
          const yzOff = zOff + iy * yStride;
          for (let ix = halfNx; ix < nx; ix++) {
            const x = x0 + ix * stepMM;
            const v = sdfFn(x, y, z);
            field[yzOff + ix] = v;
            const mir = nx - 1 - ix;
            if (mir !== ix) field[yzOff + mir] = v;
          }
        }
      }

      // 2. Place dual vertices at zero-crossing averages
      const cxN = nx - 1;
      const cyN = ny - 1;
      const czN = nz - 1;
      const cellVert = new Int32Array(cxN * cyN * czN);
      cellVert.fill(-1);

      const vxArr = [];
      const vyArr = [];
      const vzArr = [];

      const edgeA = [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3];
      const edgeB = [1, 3, 3, 2, 5, 7, 7, 6, 4, 5, 6, 7];
      const cDx = [0, 1, 0, 1, 0, 1, 0, 1];
      const cDy = [0, 0, 1, 1, 0, 0, 1, 1];
      const cDz = [0, 0, 0, 0, 1, 1, 1, 1];
      const cv = new Float32Array(8);

      let vCount = 0;
      for (let iz = 0; iz < czN; iz++) {
        const z = z0 + iz * stepMM;
        for (let iy = 0; iy < cyN; iy++) {
          const y = y0 + iy * stepMM;
          const row0 = iz * zStride + iy * yStride;
          const row1 = row0 + yStride;
          const row2 = row0 + zStride;
          const row3 = row2 + yStride;

          for (let ix = 0; ix < cxN; ix++) {
            const c0 = field[row0 + ix];
            const c1 = field[row0 + ix + 1];
            const c2 = field[row1 + ix];
            const c3 = field[row1 + ix + 1];
            const c4 = field[row2 + ix];
            const c5 = field[row2 + ix + 1];
            const c6 = field[row3 + ix];
            const c7 = field[row3 + ix + 1];

            let mask = 0;
            if (c0 < 0) mask |= 1;
            if (c1 < 0) mask |= 2;
            if (c2 < 0) mask |= 4;
            if (c3 < 0) mask |= 8;
            if (c4 < 0) mask |= 16;
            if (c5 < 0) mask |= 32;
            if (c6 < 0) mask |= 64;
            if (c7 < 0) mask |= 128;
            if (mask === 0 || mask === 255) continue;

            cv[0] = c0; cv[1] = c1; cv[2] = c2; cv[3] = c3;
            cv[4] = c4; cv[5] = c5; cv[6] = c6; cv[7] = c7;

            let sx = 0, sy = 0, sz = 0, cnt = 0;
            const x = x0 + ix * stepMM;
            for (let e = 0; e < 12; e++) {
              const ia = edgeA[e], ib = edgeB[e];
              const va = cv[ia], vb = cv[ib];
              if ((va < 0) !== (vb < 0)) {
                const denom = va - vb;
                const t = Math.abs(denom) > 1e-8 ? va / denom : 0.5;
                sx += x + (cDx[ia] + (cDx[ib] - cDx[ia]) * t) * stepMM;
                sy += y + (cDy[ia] + (cDy[ib] - cDy[ia]) * t) * stepMM;
                sz += z + (cDz[ia] + (cDz[ib] - cDz[ia]) * t) * stepMM;
                cnt++;
              }
            }
            cellVert[iz * cxN * cyN + iy * cxN + ix] = vCount;
            vxArr.push(sx / cnt);
            vyArr.push(sy / cnt);
            vzArr.push(sz / cnt);
            vCount++;
          }
        }
      }

      // 3. Emit outward-wound quads + record quad edges for tangential relaxation
      const idxArr = [];
      const quadEdgesA = [];
      const quadEdgesB = [];
      const contourPairs = emitContours ? [] : null;
      const cStrideZ = cxN * cyN;

      const emitQuad = (vA, vB, vC, vD, flip, cFlag1, cFlag2) => {
        if (vA < 0 || vB < 0 || vC < 0 || vD < 0) return;
        if (!flip) {
          idxArr.push(vA, vB, vC, vA, vC, vD);
        } else {
          idxArr.push(vA, vC, vB, vA, vD, vC);
        }
        quadEdgesA.push(vA, vB, vC, vD);
        quadEdgesB.push(vB, vC, vD, vA);
        if (contourPairs) {
          if (cFlag1) { contourPairs.push(vA, vB, vC, vD); }
          if (cFlag2) { contourPairs.push(vB, vC, vD, vA); }
        }
      };

      for (let iz = 1; iz < czN; iz++) {
        for (let iy = 1; iy < cyN; iy++) {
          const zSlice = emitContours && (iz % contourStride === 0);
          const ySlice = emitContours && (iy % contourStride === 0);
          for (let ix = 0; ix < cxN; ix++) {
            const a = field[iz * zStride + iy * yStride + ix];
            const b = field[iz * zStride + iy * yStride + ix + 1];
            if ((a < 0) === (b < 0)) continue;
            const vA = cellVert[(iz - 1) * cStrideZ + (iy - 1) * cxN + ix];
            const vB = cellVert[(iz - 1) * cStrideZ + iy * cxN + ix];
            const vC = cellVert[iz * cStrideZ + iy * cxN + ix];
            const vD = cellVert[iz * cStrideZ + (iy - 1) * cxN + ix];
            emitQuad(vA, vB, vC, vD, a >= 0, zSlice, ySlice);
          }
        }
      }

      for (let iz = 1; iz < czN; iz++) {
        const zSlice = emitContours && (iz % contourStride === 0);
        for (let iy = 0; iy < cyN; iy++) {
          for (let ix = 1; ix < cxN; ix++) {
            const xSlice = emitContours && (Math.abs(ix - halfNx) % contourStride === 0);
            const a = field[iz * zStride + iy * yStride + ix];
            const b = field[iz * zStride + (iy + 1) * yStride + ix];
            if ((a < 0) === (b < 0)) continue;
            const vA = cellVert[(iz - 1) * cStrideZ + iy * cxN + (ix - 1)];
            const vB = cellVert[iz * cStrideZ + iy * cxN + (ix - 1)];
            const vC = cellVert[iz * cStrideZ + iy * cxN + ix];
            const vD = cellVert[(iz - 1) * cStrideZ + iy * cxN + ix];
            emitQuad(vA, vB, vC, vD, a >= 0, xSlice, zSlice);
          }
        }
      }

      for (let iz = 0; iz < czN; iz++) {
        for (let iy = 1; iy < cyN; iy++) {
          const ySlice = emitContours && (iy % contourStride === 0);
          for (let ix = 1; ix < cxN; ix++) {
            const xSlice = emitContours && (Math.abs(ix - halfNx) % contourStride === 0);
            const a = field[iz * zStride + iy * yStride + ix];
            const b = field[(iz + 1) * zStride + iy * yStride + ix];
            if ((a < 0) === (b < 0)) continue;
            const vA = cellVert[iz * cStrideZ + (iy - 1) * cxN + (ix - 1)];
            const vB = cellVert[iz * cStrideZ + (iy - 1) * cxN + ix];
            const vC = cellVert[iz * cStrideZ + iy * cxN + ix];
            const vD = cellVert[iz * cStrideZ + iy * cxN + (ix - 1)];
            emitQuad(vA, vB, vC, vD, a >= 0, ySlice, xSlice);
          }
        }
      }

      // 4. 4-pass Tangential Quad Relaxation + Exact Newton Projection onto sdf = 0
      const vx = Float32Array.from(vxArr);
      const vy = Float32Array.from(vyArr);
      const vz = Float32Array.from(vzArr);
      const accX = new Float32Array(vCount);
      const accY = new Float32Array(vCount);
      const accZ = new Float32Array(vCount);
      const deg = new Uint16Array(vCount);
      const eps = Math.max(0.12, stepMM * 0.16);
      const edgeCount = quadEdgesA.length;
      const lambdas = [0.48, 0.40, 0.30, 0.20];

      for (let pass = 0; pass < lambdas.length; pass++) {
        accX.fill(0); accY.fill(0); accZ.fill(0); deg.fill(0);
        for (let e = 0; e < edgeCount; e++) {
          const a = quadEdgesA[e], b = quadEdgesB[e];
          accX[a] += vx[b]; accY[a] += vy[b]; accZ[a] += vz[b]; deg[a]++;
          accX[b] += vx[a]; accY[b] += vy[a]; accZ[b] += vz[a]; deg[b]++;
        }
        const lambda = lambdas[pass];
        for (let i = 0; i < vCount; i++) {
          let px = vx[i], py = vy[i], pz = vz[i];
          const d = deg[i];
          if (d > 0) {
            px += lambda * (accX[i] / d - px);
            py += lambda * (accY[i] / d - py);
            pz += lambda * (accZ[i] / d - pz);
          }
          const f = sdfFn(px, py, pz);
          const gx = sdfFn(px + eps, py, pz) - sdfFn(px - eps, py, pz);
          const gy = sdfFn(px, py + eps, pz) - sdfFn(px, py - eps, pz);
          const gz = sdfFn(px, py, pz + eps) - sdfFn(px, py, pz - eps);
          const gLen = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
          const corr = Math.max(-stepMM * 0.65, Math.min(stepMM * 0.65, f)) / gLen;
          vx[i] = px - corr * gx;
          vy[i] = py - corr * gy;
          vz[i] = pz - corr * gz;
        }
      }

      // 5. Final crisp analytical normals & BufferGeometry assembly
      const posArr = new Float32Array(vCount * 3);
      const normArr = new Float32Array(vCount * 3);
      const uvArr = new Float32Array(vCount * 2);

      for (let i = 0; i < vCount; i++) {
        const px = vx[i], py = vy[i], pz = vz[i];
        const gx = sdfFn(px + eps, py, pz) - sdfFn(px - eps, py, pz);
        const gy = sdfFn(px, py + eps, pz) - sdfFn(px, py - eps, pz);
        const gz = sdfFn(px, py, pz + eps) - sdfFn(px, py, pz - eps);
        const gLen = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;

        const i3 = i * 3;
        posArr[i3] = px * MM;
        posArr[i3 + 1] = py * MM;
        posArr[i3 + 2] = pz * MM;

        normArr[i3] = gx / gLen;
        normArr[i3 + 1] = gy / gLen;
        normArr[i3 + 2] = gz / gLen;

        const i2 = i * 2;
        uvArr[i2] = (px + pz * 0.5) * 0.025;
        uvArr[i2 + 1] = (py + pz * 0.5) * 0.025;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      geo.setIndex(idxArr);

      let contourGeo = null;
      if (contourPairs && contourPairs.length > 0) {
        const cPos = new Float32Array(contourPairs.length * 3);
        for (let i = 0; i < contourPairs.length; i++) {
          const vi = contourPairs[i] * 3;
          const ci = i * 3;
          cPos[ci] = posArr[vi];
          cPos[ci + 1] = posArr[vi + 1];
          cPos[ci + 2] = posArr[vi + 2];
        }
        contourGeo = new THREE.BufferGeometry();
        contourGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
      }

      return { geo, contourGeo };
    }

  _buildUnifiedBaseplateSDF(THREE, baseGroup, ctx, mats) {
        // Pure Analytical Class-A Quad-Flow Lofted Baseplate (Zero voxel stair-stepping / zero pixel jitter!)
        const { p, kpCos, kpSin } = ctx;
        const MM = 0.001;
        const bHalfW = p.baseWidth * 0.5;
        const bHalfL = p.baseLength * 0.5;
        const bT = p.baseThick;
        const rPlan = Math.max(0.5, Math.min(10, p.baseCornerR || 4.2));
        const rBot = Math.max(0.05, Math.min(1.5, p.baseBottomFilletR ?? 0.4));
        const rTop = Math.max(0.25, Math.min(bT * 0.65, p.baseTopFilletR ?? 1.8));
        const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

        // Helper: build indexed BufferGeometry + pure Quad-Only Wireframe BufferGeometry from a [rows][cols] grid
        const buildQuadLoft = (grid, closedCols = false, uWireStride = 1, vWireStride = 1) => {
          const nR = grid.length;
          const nC = grid[0].length;
          const pos = new Float32Array(nR * nC * 3);
          const uv = new Float32Array(nR * nC * 2);

          for (let r = 0; r < nR; r++) {
            for (let c = 0; c < nC; c++) {
              const pt = grid[r][c];
              const idx = r * nC + c;
              pos[idx * 3]     = pt[0] * MM;
              pos[idx * 3 + 1] = pt[1] * MM;
              pos[idx * 3 + 2] = pt[2] * MM;
              uv[idx * 2]      = (pt[0] + pt[2] * 0.5) * 0.025;
              uv[idx * 2 + 1]  = (pt[1] + pt[2] * 0.5) * 0.025;
            }
          }

          const triIndices = [];
          const quadSegs = [];
          const cLimit = closedCols ? nC : (nC - 1);

          for (let r = 0; r < nR - 1; r++) {
            for (let c = 0; c < cLimit; c++) {
              const cNext = (c + 1) % nC;
              const a0 = r * nC + c;
              const b0 = (r + 1) * nC + c;
              const b1 = (r + 1) * nC + cNext;
              const a1 = r * nC + cNext;
              triIndices.push(a0, b0, b1, a0, b1, a1);
            }
          }

          // Pure quad U/V flow lines (NO triangle diagonals!)
          const pushSeg = (iA, iB) => {
            quadSegs.push(
              pos[iA * 3], pos[iA * 3 + 1], pos[iA * 3 + 2],
              pos[iB * 3], pos[iB * 3 + 1], pos[iB * 3 + 2]
            );
          };
          for (let r = 0; r < nR; r++) {
            if (r === 0 || r === nR - 1 || r % uWireStride === 0) {
              for (let c = 0; c < cLimit; c++) {
                pushSeg(r * nC + c, r * nC + ((c + 1) % nC));
              }
            }
          }
          for (let c = 0; c < nC; c++) {
            if (c === 0 || c === nC - 1 || c % vWireStride === 0) {
              for (let r = 0; r < nR - 1; r++) {
                pushSeg(r * nC + c, (r + 1) * nC + c);
              }
            }
          }

          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
          geo.setIndex(triIndices);
          geo.computeVertexNormals();

          const wireGeo = new THREE.BufferGeometry();
          wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(quadSegs, 3));

          return { geo, wireGeo };
        };

        // =====================================================================
        // 1. BASEPLATE FLANGE (Clean Rounded-Rectangle Loft: sharp bottom rBot, smooth top rTop!)
        // =====================================================================
        const sampleRoundedRectPerimeter = (inset) => {
          const hw = Math.max(0.5, bHalfW - inset);
          const hl = Math.max(0.5, bHalfL - inset);
          const cr = Math.max(0.25, rPlan - inset * 0.65);
          const pts = [];
          const addEdge = (x0, z0, x1, z1, segs) => {
            for (let i = 0; i < segs; i++) {
              const t = i / segs;
              pts.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
            }
          };
          const addArc = (cx, cz, a0, a1, segs) => {
            for (let i = 0; i < segs; i++) {
              const a = a0 + ((a1 - a0) * i) / segs;
              pts.push([cx + Math.cos(a) * cr, cz + Math.sin(a) * cr]);
            }
          };
          // Counter-clockwise in XZ (+X -> +Z -> -X -> -Z) so outward normals face out/up/down cleanly!
          addArc( hw - cr,  hl - cr, 0,             Math.PI * 0.5, 6);
          addEdge(hw - cr,  hl,     -hw + cr,       hl,            4);
          addArc(-hw + cr,  hl - cr, Math.PI * 0.5, Math.PI,       6);
          addEdge(-hw,      hl - cr,-hw,           -hl + cr,       6);
          addArc(-hw + cr, -hl + cr, Math.PI,       Math.PI * 1.5, 6);
          addEdge(-hw + cr,-hl,      hw - cr,      -hl,            4);
          addArc( hw - cr, -hl + cr, Math.PI * 1.5, Math.PI * 2.0, 6);
          addEdge(hw,      -hl + cr, hw,            hl - cr,       6);
          return pts;
        };

        // Profile stations: bottom cap -> sharp rBot bevel -> outer wall -> smooth 5-step rTop round -> flat top cap
        const flangeProfile = [
          { inset: bHalfW - 0.8, y: 0.0 },
          { inset: rBot + 6.0,   y: 0.0 },
          { inset: rBot,         y: 0.0 },
          { inset: rBot * 0.29,  y: rBot * 0.29 },
          { inset: 0.0,          y: rBot },
          { inset: 0.0,          y: bT - rTop }
        ];
        const topArcSteps = 6;
        for (let k = 1; k <= topArcSteps; k++) {
          const a = (k / topArcSteps) * Math.PI * 0.5;
          flangeProfile.push({
            inset: rTop * (1 - Math.cos(a)),
            y: (bT - rTop) + rTop * Math.sin(a)
          });
        }
        flangeProfile.push({ inset: rTop + 6.5, y: bT });
        flangeProfile.push({ inset: bHalfW - 0.8, y: bT });

        const flangeGrid = flangeProfile.map((st) =>
          sampleRoundedRectPerimeter(st.inset).map(([x, z]) => [x, st.y, z])
        );
        const flangeLoft = buildQuadLoft(flangeGrid, true, 1, 2);

        const flangeMesh = new THREE.Mesh(flangeLoft.geo, mats.shade.baseplate);
        flangeMesh.name = 'Baseplate_Flange';
        flangeMesh.userData.partName = 'Baseplate_Flange';
        flangeMesh.userData.cadLayer = 'surfaces';
        flangeMesh.userData.cadWireColor = 0x38bdf8;
        flangeMesh.userData.cadQuadWireGeometry = flangeLoft.wireGeo;
        flangeMesh.castShadow = !mats.isGhost;
        flangeMesh.receiveShadow = !mats.isGhost;
        baseGroup.add(flangeMesh);
        this.meshes.push(flangeMesh);

        // =====================================================================
        // 2. RAISED CENTRAL SPINE (Pure Analytical Loft Along Exact G1-Tangent Curve!)
        // =====================================================================
        const tangentToEdgeCircle = (py, pz, cy, cz, R, side) => {
          const dy = py - cy, dz = pz - cz, d = Math.hypot(dy, dz);
          const phi = Math.atan2(dy, dz);
          const beta = d > R + 1e-4 ? Math.acos(clamp(R / d, -1, 1)) : 0;
          const alpha = side > 0 ? (phi - beta) : (phi + beta);
          return { y: cy + R * Math.sin(alpha), z: cz + R * Math.cos(alpha), alpha };
        };

        const filletCornerYZ = (A, B, C, radius, segs = 6) => {
          const v1y = A[0] - B[0], v1z = A[1] - B[1];
          const v2y = C[0] - B[0], v2z = C[1] - B[1];
          const l1 = Math.hypot(v1y, v1z) || 1, l2 = Math.hypot(v2y, v2z) || 1;
          const u1y = v1y / l1, u1z = v1z / l1, u2y = v2y / l2, u2z = v2z / l2;
          const halfAng = Math.acos(clamp(u1y * u2y + u1z * u2z, -0.9999, 0.9999)) * 0.5;
          const tanH = Math.tan(halfAng);
          if (tanH < 1e-4 || radius < 1e-4) return { t1: B, t2: B, arc: [B] };
          const tDist = Math.min(radius / tanH, l1 * 0.42, l2 * 0.42);
          const rAct = tDist * tanH;
          const t1 = [B[0] + u1y * tDist, B[1] + u1z * tDist];
          const t2 = [B[0] + u2y * tDist, B[1] + u2z * tDist];
          const by = u1y + u2y, bz = u1z + u2z, bLen = Math.hypot(by, bz) || 1;
          const dc = rAct / Math.sin(halfAng);
          const oy = B[0] + (by / bLen) * dc, oz = B[1] + (bz / bLen) * dc;
          const a1 = Math.atan2(t1[0] - oy, t1[1] - oz);
          let a2 = Math.atan2(t2[0] - oy, t2[1] - oz);
          let diff = a2 - a1;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const arc = [];
          for (let i = 0; i <= segs; i++) {
            const a = a1 + (diff * i) / segs;
            arc.push([oy + rAct * Math.sin(a), oz + rAct * Math.cos(a)]);
          }
          return { t1, t2, arc };
        };

        const seatCenterY = bT + p.kingpinSeatH * kpCos;
        const seatCenterZ = p.kingpinBaseZ + p.kingpinSeatH * kpSin;
        const kpPeak = [seatCenterY + 12.8 * kpSin, seatCenterZ - 12.8 * kpCos];
        const valley = [seatCenterY - 22.3 * kpSin, seatCenterZ + 22.3 * kpCos];

        const pivSlope = 0.236;
        const frontWallSlopeZPerY = -0.325;
        const cFrontY = bT - rTop, cFrontZ = bHalfL - rTop;
        const cRearY  = bT - rTop, cRearZ  = -(bHalfL - rTop);
        const zFrontRef = bHalfL - 0.15;
        const pivPeakZ = (zFrontRef - frontWallSlopeZPerY * (bT - valley[0] + pivSlope * valley[1])) / (1 - frontWallSlopeZPerY * pivSlope);
        const pivPeakY = valley[0] + pivSlope * (pivPeakZ - valley[1]);
        const pivPeak = [pivPeakY, pivPeakZ];

        const rearTan  = tangentToEdgeCircle(kpPeak[0],  kpPeak[1],  cRearY,  cRearZ,  rTop, -1);
        const frontTan = tangentToEdgeCircle(pivPeak[0], pivPeak[1], cFrontY, cFrontZ, rTop, +1);

        const kpPeakFillet  = filletCornerYZ([rearTan.y, rearTan.z], kpPeak, valley, 2.4, 5);
        const valleyFillet  = filletCornerYZ(kpPeak, valley, pivPeak, 2.8, 5);
        const pivPeakFillet = filletCornerYZ(valley, pivPeak, [frontTan.y, frontTan.z], 2.1, 5);

        const subdivSeg = (a, b, n) => {
          const out = [];
          for (let i = 1; i < n; i++) {
            const t = i / n;
            out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
          }
          return out;
        };

        // Assemble ordered longitudinal spine stations from Rear tangent -> Kingpin Seat -> Valley -> Pivot Slope -> Front tangent
        const spineStationsYZ = [];
        const pushYZ = (pt) => {
          if (spineStationsYZ.length > 0) {
            const prev = spineStationsYZ[spineStationsYZ.length - 1];
            if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) < 0.15) return;
          }
          spineStationsYZ.push(pt);
        };

        const rearStart = [rearTan.y, rearTan.z];
        const frontEnd  = [frontTan.y, frontTan.z];
        pushYZ(rearStart);
        for (const pt of subdivSeg(rearStart, kpPeakFillet.t1, 4)) pushYZ(pt);
        for (const pt of kpPeakFillet.arc) pushYZ(pt);
        for (const pt of subdivSeg(kpPeakFillet.t2, valleyFillet.t1, 6)) pushYZ(pt);
        for (const pt of valleyFillet.arc) pushYZ(pt);
        for (const pt of subdivSeg(valleyFillet.t2, pivPeakFillet.t1, 5)) pushYZ(pt);
        for (const pt of pivPeakFillet.arc) pushYZ(pt);
        for (const pt of subdivSeg(pivPeakFillet.t2, frontEnd, 4)) pushYZ(pt);
        pushYZ(frontEnd);

        const peakMaxY = Math.max(kpPeak[0], pivPeak[0]);
        const hwFlange = p.towerBaseWidth * 0.5;
        const hwTopRef = p.towerTopWidth * 0.5;
        const spineShoulderR = 1.6;
        const baseFootFillet = 1.6;

        // Cross-section row across X for each longitudinal station (yTop, z):
        // Smooth symmetric 11-point U-section from Left Flange -> Left Drafted Wall -> Top Rounded Shoulder -> Crown -> Right Shoulder -> Right Drafted Wall -> Right Flange
        const spineGrid = spineStationsYZ.map(([yTop, z]) => {
          const yBase = Math.min(bT, yTop);
          const h = Math.max(0, yTop - yBase);
          const fracH = clamp(h / Math.max(1, peakMaxY - bT), 0, 1);
          const hwTop = hwFlange * (1 - fracH) + hwTopRef * fracH;
          const rSh = Math.min(spineShoulderR, h * 0.42);
          const rFt = Math.min(baseFootFillet, h * 0.45);
          const xFootOuter = hwFlange + rFt;
          const xFootMid   = hwFlange + rFt * 0.35;
          const yFootMid   = yBase + rFt * 0.35;
          const yWallBot   = yBase + rFt;
          const xWallMid   = (hwFlange + hwTop) * 0.5;
          const yWallMid   = (yWallBot + (yTop - rSh)) * 0.5;
          const yShBot     = yTop - rSh;
          const xShMid     = hwTop - rSh * 0.29;
          const yShMid     = yTop - rSh * 0.29;
          const xCrownEdge = Math.max(0.5, hwTop - rSh);

          return [
            [-xFootOuter, yBase,    z],
            [-xFootMid,   yFootMid, z],
            [-hwFlange,   yWallBot, z],
            [-xWallMid,   yWallMid, z],
            [-hwTop,      yShBot,   z],
            [-xShMid,     yShMid,   z],
            [-xCrownEdge, yTop,     z],
            [ 0,          yTop,     z],
            [ xCrownEdge, yTop,     z],
            [ xShMid,     yShMid,   z],
            [ hwTop,      yShBot,   z],
            [ xWallMid,   yWallMid, z],
            [ hwFlange,   yWallBot, z],
            [ xFootMid,   yFootMid, z],
            [ xFootOuter, yBase,    z]
          ];
        });

        const spineLoft = buildQuadLoft(spineGrid, false, 1, 1);

        const spineMesh = new THREE.Mesh(spineLoft.geo, mats.shade.baseplate);
        spineMesh.name = 'Baseplate_Spine';
        spineMesh.userData.partName = 'Baseplate_Spine';
        spineMesh.userData.cadLayer = 'surfaces';
        spineMesh.userData.cadWireColor = 0x00f2fe;
        spineMesh.userData.cadQuadWireGeometry = spineLoft.wireGeo;
        spineMesh.castShadow = !mats.isGhost;
        spineMesh.receiveShadow = !mats.isGhost;
        baseGroup.add(spineMesh);
        this.meshes.push(spineMesh);
      }
  _buildUnifiedHangerSDF(THREE, hangerGroup, ctx, mats) {
      const { p, kpCos, kpSin, ringY, ringZ, pivZ, pivY, pivotAxisDir } = ctx;
      const MM = 0.001;
      const axleY = p.axleHeight;
      const axleZ = p.axleOffsetZ;
      const halfHanger = p.hangerWidth * 0.5;
      const shoulderLen = 3.2;
      const bodyHalfX = halfHanger - shoulderLen;
      const centerR = p.hangerCenterR;
      const endR = p.hangerEndR;
      const wingSpan = Math.min(p.wingSpanX, bodyHalfX - 3.0);
      const pivWingSpan = Math.min(50.0, bodyHalfX - 4.0);

      const ringOuterR = p.ringOuterR;
      const ringInnerR = p.ringInnerR;
      const ringHalfT = p.ringThick * 0.5;
      const wingStartX = ringOuterR * 0.72;

      const pivTipY = pivY - 5.2 * pivotAxisDir.y;
      const pivTipZ = pivZ - 5.2 * pivotAxisDir.z;
      const pivNeckY = pivY + 3.2;
      const pivNeckZ = pivZ + 0.2;

      // Precompute the NEARLY FLAT triangular front plane on the Pivot Side (Image 3 green triangle!)
      // Plane connects top-front of hanger beam (axleY, axleZ + centerR * 0.90) straight down to
      // front of Pivot Pin neck (pivNeckY, pivNeckZ + 4.8)
      const pfTopY = axleY - 0.5;
      const pfTopZ = axleZ + centerR * 0.88;
      const pfBotY = pivNeckY;
      const pfBotZ = pivNeckZ + 4.8;
      const pfDy = pfTopY - pfBotY;
      const pfDz = pfTopZ - pfBotZ;
      const pfLen = Math.sqrt(pfDy * pfDy + pfDz * pfDz) || 1;
      // Outward normal pointing toward +Z and slightly -Y:
      const pfNz = pfDy / pfLen;
      const pfNy = -pfDz / pfLen;

      const hangerSDF = (x, y, z) => {
        const ax = Math.abs(x);

        // A) Silky-Smooth Cosine-Tapered Hanger Axle Beam (finite zero slope at both ends — ZERO blotches!)
        const tx = Math.min(1, ax / bodyHalfX);
        const rArm = endR + (centerR - endR) * 0.5 * (1.0 + Math.cos(tx * Math.PI));
        const rYZ = Math.sqrt((y - axleY) ** 2 + (z - axleZ) ** 2);
        // Clean cast end-fillet (1.4mm) at ±bodyHalfX (CNC bearing shoulders added cleanly via LatheGeometry!)
        const endBevel = 1.4;
        const dxEnd = ax - (bodyHalfX - endBevel);
        const drArm = rYZ - (rArm - endBevel);
        const dMainArm = Math.sqrt((dxEnd > 0 ? dxEnd : 0) ** 2 + (drArm > 0 ? drArm : 0) ** 2)
          + Math.min(Math.max(dxEnd, drArm), 0) - endBevel;

        // B) Bushing Collar Ring (aligned perpendicular to kingpin axis)
        const relY = y - ringY;
        const relZ = z - ringZ;
        const kpAxial = relY * kpCos + relZ * kpSin;
        const kpFwd = -relY * kpSin + relZ * kpCos;
        const kpRad = Math.sqrt(ax * ax + kpFwd * kpFwd);
        const dCollar = this._sdRoundedCylinder(kpRad, kpAxial, ringOuterR, ringHalfT, 2.4);

        // C) SMOOTH FLOWING KINGPIN FLYING BUTTRESSES (Image 2 Green & Purple lines!)
        // Radius fades smoothly deep inside the axle centerline before wingSpan so ZERO outer-arm blotches!
        const uW = ax <= wingStartX
          ? 0
          : Math.min(1, (ax - wingStartX) / Math.max(1, wingSpan - wingStartX));
        const sW = 1.0 - Math.pow(1.0 - uW, 1.85);
        const yEdge = ringY * (1 - sW) + (axleY - 0.5) * sW;
        const zEdge = (ringZ + 1.5) * (1 - sW) + axleZ * sW;

        const bay = (axleY - 0.5) - yEdge;
        const baz = axleZ - zEdge;
        const pay = y - yEdge;
        const paz = z - zEdge;
        const baSq = bay * bay + baz * baz;
        const tSeg = baSq > 1e-6 ? Math.max(0, Math.min(1, (pay * bay + paz * baz) / baSq)) : 0;
        const dySeg = pay - bay * tSeg;
        const dzSeg = paz - baz * tSeg;
        const segDistYZ = Math.sqrt(dySeg * dySeg + dzSeg * dzSeg);
        const dxW = ax > wingSpan ? (ax - wingSpan) : 0;
        // Match collar half-thickness (ringHalfT) smoothly at collar, fading cleanly deep inside arm near wingSpan
        const fadeOutW = Math.pow(1.0 - uW, 1.35);
        const rEdge = ringHalfT * 0.96 * fadeOutW + 1.4 * (1 - fadeOutW);
        const rTop = (rArm * 0.72) * fadeOutW + 1.4 * (1 - fadeOutW);
        const rWeb = rEdge * (1 - tSeg) + rTop * tSeg;
        const dWingSurface = Math.sqrt(dxW * dxW + segDistYZ * segDistYZ) - rWeb;

        // D) FLAT-FACED TRIANGULAR PIVOT THROAT (Image 3 Green Triangle!) + SEAMLESS PIVOT PIN
        // Nearly linear/gently curved triangular lower V-edge from Pivot Pin up to ±pivWingSpan!
        const uP = Math.min(1, ax / pivWingSpan);
        const sP = Math.pow(uP, 0.92); // Clean straight-ish triangular V silhouette (NOT deeply scooped!)
        const yPivBot = pivNeckY * (1 - sP) + (axleY - 0.5) * sP;
        const zPivBot = pivNeckZ * (1 - sP) + axleZ * sP;

        // Build a filled triangular wedge whose front face is clipped flat by the inclined front plane!
        const pby = (axleY - 0.5) - yPivBot;
        const pbz = (axleZ + 1.5) - zPivBot;
        const ppy = y - yPivBot;
        const ppz = z - zPivBot;
        const pbSq = pby * pby + pbz * pbz;
        const tP = pbSq > 1e-6 ? Math.max(0, Math.min(1, (ppy * pby + ppz * pbz) / pbSq)) : 0;
        const dpy = ppy - pby * tP;
        const dpz = ppz - pbz * tP;
        const pivSegYZ = Math.sqrt(dpy * dpy + dpz * dpz);
        const dxP = ax > pivWingSpan ? (ax - pivWingSpan) : 0;
        const fadeOutP = Math.pow(1.0 - uP, 1.25);
        // Generous thickness forward so the inclined front plane trims it into a clean FLAT triangular face!
        const rPivBot = 5.4 * fadeOutP + 1.2 * (1 - fadeOutP);
        const rPivTop = (rArm * 0.88) * fadeOutP + 1.2 * (1 - fadeOutP);
        const rPivWeb = rPivBot * (1 - tP) + rPivTop * tP;
        let dPivotWedge = Math.sqrt(dxP * dxP + pivSegYZ * pivSegYZ) - rPivWeb;

        // Flat inclined front face (with generous smooth 2.4mm cast bevel at top & sides!)
        const dFlatFrontPlane = (y - pfBotY) * pfNy + (z - pfBotZ) * pfNz;
        dPivotWedge = this._smax(dPivotWedge, dFlatFrontPlane, 2.4);

        // Tapered Pivot Pin entering Pivot Cup cleanly
        const dPivotPin = this._sdTaperedCapsule(
          ax, y, z,
          0, pivTipY, pivTipZ,
          0, pivNeckY + 2.5, pivNeckZ - 0.5,
          4.4, 5.2
        );
        const dPivotAll = this._smin(dPivotWedge, dPivotPin, 3.0);

        // E) GRACEFUL UNDERSIDE ARCH BRIDGE (Image 1 bottom-middle Blue curve: collar -> pivot pin!)
        const dArchVault = this._sdTaperedCapsule(
          ax, y, z,
          0, ringY + 1.0, ringZ + 13.5,
          0, pivNeckY + 5.5, pivNeckZ - 4.5,
          4.2, 4.8
        );

        // F) UNIFIED SMOOTH-MIN CAST UNION
        let dHanger = this._smin(dMainArm, dWingSurface, 4.4);
        dHanger = this._smin(dHanger, dCollar, 3.8);
        dHanger = this._smin(dHanger, dPivotAll, 4.2);
        dHanger = this._smin(dHanger, dArchVault, 4.2);

        // Subtle sleek flattened grind crown along the top of the hanger beam
        const dGrindPlane = y - (axleY + centerR - 0.45);
        dHanger = this._smax(dHanger, dGrindPlane, 2.8);

        // G) SUBTRACTIVE CAVITIES (Kingpin Bore + Bushing Seat Cups + Smooth RED Horseshoe Cove!)
        const dBore = kpRad - ringInnerR;
        dHanger = this._smax(dHanger, -dBore, 0.75);

        const dBotCup = Math.max(kpRad - 13.0, kpAxial + ringHalfT * 0.56);
        dHanger = this._smax(dHanger, -dBotCup, 0.65);

        const coveHeight = Math.max(0, kpAxial - ringHalfT * 0.44);
        const coveR = 13.2 + Math.min(2.9, coveHeight * 0.16);
        const dNutCove = Math.max(kpRad - coveR, -(kpAxial - ringHalfT * 0.54));
        dHanger = this._smax(dHanger, -dNutCove, 4.0);

        return dHanger;
      };

      const bounds = {
        minX: -bodyHalfX, maxX: bodyHalfX,
        minY: Math.min(pivTipY - 4.5, ringY - ringHalfT - 3.5),
        maxY: axleY + centerR + 2.0,
        minZ: ringZ - ringOuterR - 3.0,
        maxZ: Math.max(pivZ + 6.5, axleZ + centerR + 2.0)
      };

      const { geo, contourGeo } = this._meshSDFSurfaceNets(
        THREE, hangerSDF, bounds, p.voxelPitchMM, mats.showLines, 5
      );

      const holder = new THREE.Group();
      holder.name = 'HangerUnifiedCasting';
      if (!mats.isLines) {
        const mesh = new THREE.Mesh(geo, mats.shade.hanger);
        mesh.name = 'HangerUnifiedCasting';
        mesh.castShadow = !mats.isGhost;
        mesh.receiveShadow = !mats.isGhost;
        mesh.userData.partName = 'HangerUnifiedCasting';
        holder.add(mesh);
        this.meshes.push(mesh);
      }
      if (mats.showLines && contourGeo) {
        const lines = new THREE.LineSegments(contourGeo, mats.edge.hanger);
        lines.name = 'HangerContours';
        holder.add(lines);
      }
      hangerGroup.add(holder);

      // Crisp CNC-Turned Bearing Shoulder Bosses at ±halfHanger (replaces voxel-aliased end ring!)
      const shR1 = (endR * 0.84) * MM;
      const shR2 = (endR * 0.78) * MM;
      const axleR = p.axleRadius * MM;
      const shPts = [
        [axleR, -1.2 * MM],
        [shR1, -1.2 * MM],
        [shR1, 0.4 * MM],
        [shR2, 0.8 * MM],
        [shR2, shoulderLen * MM - 0.3 * MM],
        [shR2 - 0.3 * MM, shoulderLen * MM],
        [axleR, shoulderLen * MM]
      ];
      [-1, 1].forEach((side) => {
        this._addLathePart(
          THREE, shPts, 28, mats.shade.hanger, mats.edge.hanger,
          side < 0 ? 'BearingBossLeft' : 'BearingBossRight',
          hangerGroup, mats,
          (g) => {
            g.rotateZ(side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
            g.translate(side * bodyHalfX * MM, axleY * MM, axleZ * MM);
          }
        );
      });
    }
  // =========================================================================
  // LATHE & HARDWARE HELPERS
  // =========================================================================
  _addPart(THREE, geo, shadeMat, edgeMat, name, parent, mats, thresholdDeg = 22) {
    const holder = new THREE.Group();
    holder.name = name;

    if (!mats.isLines) {
      const mesh = new THREE.Mesh(geo, shadeMat);
      mesh.name = name;
      mesh.castShadow = !mats.isGhost;
      mesh.receiveShadow = !mats.isGhost;
      mesh.userData.partName = name;
      holder.add(mesh);
      this.meshes.push(mesh);
    }

    if (mats.showLines && edgeMat) {
      const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geo, thresholdDeg), edgeMat);
      lines.name = name + '_Edges';
      holder.add(lines);
    }

    parent.add(holder);
    return holder;
  }

  _addLathePart(THREE, profilePts, segs, shadeMat, edgeMat, name, parent, mats, transformFn = null) {
    const vec2s = profilePts.map(([r, y]) => new THREE.Vector2(Math.max(0.00001, r), y));
    const geo = new THREE.LatheGeometry(vec2s, segs);
    if (transformFn) transformFn(geo);
    geo.computeVertexNormals();
    return this._addPart(THREE, geo, shadeMat, edgeMat, name, parent, mats, 24);
  }

  _addNylocNut(THREE, acrossFlatsMM, heightMM, pos, axisDir, name, parent, mats) {
    const MM = 0.001;
    const circumR = (acrossFlatsMM / Math.sqrt(3)) * MM;
    const h = heightMM * MM;
    const hexH = h * 0.70;
    const collarH = h * 0.30;

    const grp = new THREE.Group();
    grp.name = name;
    grp.position.copy(pos);
    if (axisDir) {
      grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axisDir.clone().normalize());
    }

    const hexGeo = new THREE.CylinderGeometry(circumR, circumR, hexH, 6);
    hexGeo.translate(0, hexH * 0.5, 0);
    this._addPart(THREE, hexGeo, mats.shade.hardware, mats.edge.hardware, name + '_Hex', grp, mats, 20);

    const collarPts = [
      [circumR * 0.88, hexH],
      [circumR * 0.86, hexH + collarH * 0.55],
      [circumR * 0.72, hexH + collarH],
      [circumR * 0.48, hexH + collarH]
    ];
    this._addLathePart(THREE, collarPts, 18, mats.shade.hardware, mats.edge.hardware, name + '_Collar', grp, mats);

    parent.add(grp);
    return grp;
  }

  _makeCircleLine(THREE, radius, segs, mat) {
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(0, Math.sin(a) * radius, Math.cos(a) * radius));
    }
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
  }

  build(THREE, opts = {}) {
      const MM = 0.001;
      const p = this.params;
      const mats = this._makeMaterials(THREE);
      const prefix = opts.prefix || '';
      const surfaceLayer = opts.surfaceLayer || 'surfaces';
      const hangerLayer = opts.hangerLayer || (prefix ? surfaceLayer : 'hanger_surface');
      const hardwareLayer = opts.hardwareLayer || 'hardware';

      this.meshes = [];

      const root = new THREE.Group();
      root.name = prefix ? `${prefix}SkateboardTruckRoot` : 'SkateboardTruckRoot';
      root.userData.isRoomPropRoot = !opts.prefix;
      root.userData.roomPropId = 'skateboard_truck';
      root.userData.roomPropLabel = 'Skateboard Truck';

      const asm = new THREE.Group();
      asm.name = prefix ? `${prefix}TruckAssembly` : 'TruckAssembly';
      root.add(asm);
      this.assemblyGroup = asm;

      const bW = p.baseWidth * MM;
      const bT = p.baseThick * MM;
      const kpAngleRad = (p.kingpinAngleDeg * Math.PI) / 180;
      const kpCos = Math.cos(kpAngleRad);
      const kpSin = Math.sin(kpAngleRad);
      const kpBaseZ = p.kingpinBaseZ * MM;
      const kpSeatH = p.kingpinSeatH * MM;
      const pivZ = p.pivotCupZ * MM;
      const pivY = p.pivotCupY * MM;

      const axlePos = new THREE.Vector3(0, p.axleHeight * MM, p.axleOffsetZ * MM);
      const pivotCupPos = new THREE.Vector3(0, pivY, pivZ);
      const kpOriginAsm = new THREE.Vector3(0, bT, kpBaseZ);
      const kpAxisVec = new THREE.Vector3(0, kpCos, kpSin);
      const pivotStartUnderAxle = new THREE.Vector3(0, axlePos.y - 2.5 * MM, axlePos.z + 0.5 * MM);
      const pivotAxisDir = new THREE.Vector3().subVectors(pivotStartUnderAxle, pivotCupPos).normalize();

      const ringT_mm = this.getComputedRingCenterT();
      const ringT = ringT_mm * MM;
      const ringY_mm = p.baseThick + ringT_mm * kpCos;
      const ringZ_mm = p.kingpinBaseZ + ringT_mm * kpSin;
      const ringCenterPos = new THREE.Vector3(0, ringY_mm * MM, ringZ_mm * MM);

      // REAL MECHANICAL STEERING AXIS: Pivot Cup Center -> Bushing Collar Ring Center!
      const steeringAxisVec = new THREE.Vector3().subVectors(ringCenterPos, pivotCupPos).normalize();
      const steeringRig = new THREE.Group();
      steeringRig.name = prefix + 'TruckSteeringRig';
      steeringRig.position.copy(pivotCupPos);
      steeringRig.userData.pivotPoint = pivotCupPos.clone();
      steeringRig.userData.steeringAxis = steeringAxisVec.clone();
      asm.add(steeringRig);

      const steeringRigOffset = new THREE.Group();
      steeringRigOffset.name = prefix + 'TruckSteeringRigOffset';
      steeringRigOffset.position.copy(pivotCupPos).negate();
      steeringRig.add(steeringRigOffset);

      this.steeringRigGroup = steeringRig;
      this.steeringAxisDir = steeringAxisVec;

      const tagLayer = (obj, layerId, wireColor = null) => {
        if (!obj) return;
        obj.traverse((child) => {
          child.userData.cadLayer = layerId;
          if (wireColor !== null && child.userData.cadWireColor === undefined) {
            child.userData.cadWireColor = wireColor;
          }
          if (prefix && child.userData?.partName && !child.userData.partName.startsWith(prefix)) {
            child.userData.partName = prefix + child.userData.partName;
          }
        });
      };

      // 1. Stationary Baseplate Surface (INTACT — do not touch!)
      if (p.baseplateStyle !== 'construction') {
        const baseGroup = new THREE.Group();
        baseGroup.name = prefix + 'BaseplateGroup';
        asm.add(baseGroup);

        this._buildUnifiedBaseplateSDF(THREE, baseGroup, {
          p, kpAngleRad, kpCos, kpSin, pivotAxisDir
        }, mats);
        tagLayer(baseGroup, surfaceLayer, 0x38bdf8);

        if (!mats.isLines) {
          const decalGeo = new THREE.PlaneGeometry(34 * MM, 8.8 * MM);
          [-1, 1].forEach((side) => {
            const stamp = new THREE.Mesh(decalGeo, mats.shade.ruckusDecal);
            stamp.rotation.x = -Math.PI * 0.5;
            stamp.rotation.z = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
            stamp.position.set(side * (bW * 0.5 - 6.8 * MM), bT + 0.12 * MM, 1.5 * MM);
            stamp.name = prefix + (side > 0 ? 'RuckusStampRight' : 'RuckusStampLeft');
            stamp.userData.cadLayer = surfaceLayer;
            stamp.userData.isPickable = false;
            baseGroup.add(stamp);
          });
        }
      }

      // Stationary Mounting Screws, Nuts & Pivot Cup
      const mountHardwareGroup = new THREE.Group();
      mountHardwareGroup.name = prefix + 'MountHardwareGroup';
      asm.add(mountHardwareGroup);

      const bx = (p.boltSpacingX * 0.5) * MM;
      const bz = (p.boltSpacingZ * 0.5) * MM;
      const mountBoltR = (4.83 * 0.5) * MM;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], idx) => {
        const pos = new THREE.Vector3(sx * bx, bT, sz * bz);
        this._addNylocNut(THREE, 9.525, 4.8, pos, new THREE.Vector3(0, 1, 0), `${prefix}MountNut_${idx + 1}`, mountHardwareGroup, mats);

        const boltGeo = new THREE.CylinderGeometry(mountBoltR, mountBoltR, 12.5 * MM, 12);
        boltGeo.translate(sx * bx, bT + 0.4 * MM, sz * bz);
        this._addPart(THREE, boltGeo, mats.shade.steel, mats.edge.hardware, `${prefix}MountBolt_${idx + 1}`, mountHardwareGroup, mats, 28);
      });

      const cupR = (p.pivotCupRadius - 0.15) * MM;
      const cupPts = [
        [cupR * 0.50, -6.2 * MM],
        [cupR * 0.88, -5.8 * MM],
        [cupR * 0.96, 1.8 * MM],
        [cupR * 1.04, 2.5 * MM],
        [cupR * 0.78, 2.6 * MM],
        [cupR * 0.74, -4.8 * MM],
        [cupR * 0.44, -5.2 * MM]
      ];
      this._addLathePart(THREE, cupPts, 24, mats.shade.pivotCup, mats.edge.pivotCup, `${prefix}PivotCup`, mountHardwareGroup, mats, (geo) => {
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pivotAxisDir);
        geo.applyQuaternion(q);
        geo.translate(pivotCupPos.x, pivotCupPos.y, pivotCupPos.z);
      });
      tagLayer(mountHardwareGroup, hardwareLayer, 0x3fb950);

      // 2. Stationary Kingpin Bolt + Bushings + Cupped Washers + Locknut
      const kpGroup = new THREE.Group();
      kpGroup.name = prefix + 'KingpinGroup';
      kpGroup.position.copy(kpOriginAsm);
      kpGroup.rotation.x = kpAngleRad;
      asm.add(kpGroup);

      const kpLen = p.kingpinLength * MM;
      const kpR = p.kingpinRadius * MM;
      const washerT = 1.6 * MM;

      const kpPts = [
        [0.0001, -4.5 * MM],
        [kpR, -4.5 * MM],
        [kpR, kpLen - 9.0 * MM]
      ];
      for (let i = 0; i < 7; i++) {
        const ty = kpLen - 8.5 * MM + i * 1.05 * MM;
        if (ty > kpLen - 1.2 * MM) break;
        kpPts.push([kpR * 0.91, ty]);
        kpPts.push([kpR * 1.01, ty + 0.52 * MM]);
      }
      kpPts.push([kpR * 0.84, kpLen]);
      kpPts.push([0.0001, kpLen]);
      this._addLathePart(THREE, kpPts, 22, mats.shade.steel, mats.edge.hardware, `${prefix}KingpinBolt`, kpGroup, mats);

      const bwPts = [
        [kpR + 0.4 * MM, kpSeatH],
        [13.4 * MM, kpSeatH],
        [13.9 * MM, kpSeatH + 0.9 * MM],
        [13.6 * MM, kpSeatH + washerT + 0.9 * MM],
        [12.9 * MM, kpSeatH + washerT + 0.9 * MM],
        [12.8 * MM, kpSeatH + washerT],
        [kpR + 0.4 * MM, kpSeatH + washerT]
      ];
      this._addLathePart(THREE, bwPts, 28, mats.shade.chromeWasher, mats.edge.hardware, `${prefix}BottomWasher`, kpGroup, mats);

      const botStart = kpSeatH + washerT;
      const botH = p.bottomBushingH * MM;
      const botR = p.bottomBushingR * MM;
      const botPts = [
        [kpR + 0.3 * MM, botStart],
        [botR * 0.93, botStart],
        [botR * 1.01, botStart + botH * 0.16],
        [botR * 1.03, botStart + botH * 0.50],
        [botR * 1.01, botStart + botH * 0.84],
        [botR * 0.93, botStart + botH],
        [kpR + 0.3 * MM, botStart + botH]
      ];
      this._addLathePart(THREE, botPts, 32, mats.shade.bushing, mats.edge.bushing, `${prefix}BottomBushing`, kpGroup, mats);

      const halfRT = (p.ringThick * 0.5) * MM;
      const topStart = ringT + halfRT * 0.55;
      const topH = p.topBushingH * MM;
      const topRB = p.topBushingRBottom * MM;
      const topRT = p.topBushingRTop * MM;
      const topPts = [
        [kpR + 0.3 * MM, topStart],
        [topRB * 0.95, topStart],
        [topRB * 1.01, topStart + topH * 0.16],
        [(topRB * 0.52 + topRT * 0.48) * 1.02, topStart + topH * 0.52],
        [topRT * 1.01, topStart + topH * 0.86],
        [topRT * 0.92, topStart + topH],
        [kpR + 0.3 * MM, topStart + topH]
      ];
      this._addLathePart(THREE, topPts, 32, mats.shade.bushing, mats.edge.bushing, `${prefix}TopBushing`, kpGroup, mats);

      const twY = topStart + topH;
      const twPts = [
        [kpR + 0.3 * MM, twY - 0.1 * MM],
        [topRT * 0.96, twY - 0.1 * MM],
        [topRT * 1.06, twY - 1.4 * MM],
        [topRT * 1.14, twY - 1.1 * MM],
        [topRT * 1.04, twY + 1.1 * MM],
        [kpR + 0.3 * MM, twY + 1.8 * MM]
      ];
      this._addLathePart(THREE, twPts, 28, mats.shade.chromeWasher, mats.edge.hardware, `${prefix}TopCuppedWasher`, kpGroup, mats);

      this._addNylocNut(
        THREE, 14.29, 7.6,
        new THREE.Vector3(0, twY + 1.8 * MM, 0),
        new THREE.Vector3(0, 1, 0),
        `${prefix}KingpinLocknut`, kpGroup, mats
      );
      tagLayer(kpGroup, hardwareLayer, 0xff5e7e);

      // 3. STEERING UPPER MECHANISM (Clean non-sculptural revolved armature by default)
      if (p.showHanger !== false) {
        const hangerGroup = new THREE.Group();
        hangerGroup.name = prefix + 'HangerGroup';
        steeringRigOffset.add(hangerGroup);

        const hCtx = {
          p, kpCos, kpSin, ringY: ringY_mm, ringZ: ringZ_mm,
          pivZ: p.pivotCupZ, pivY: p.pivotCupY, pivotAxisDir
        };
        if (p.hangerStyle === 'obsolete-sdf') {
          // [OBSOLETE] Legacy SDF hanger casting
          this._buildUnifiedHangerSDF(THREE, hangerGroup, hCtx, mats);
        } else if (p.hangerStyle === 'obsolete-parametric') {
          // [OBSOLETE] Legacy sculptural quad-loft hanger
          this._buildParametricHanger(THREE, hangerGroup, hCtx, mats);
        } else {
          // Default: Clean non-sculptural revolved parts (120° Kingpin Ring + Axle Tube + Pivot Pin)
          this._buildCleanHangerArmature(THREE, hangerGroup, hCtx, mats);
        }
        tagLayer(hangerGroup, hangerLayer, 0xfacc15);
      }

      const axleHardwareGroup = new THREE.Group();
      axleHardwareGroup.name = prefix + 'AxleHardwareGroup';
      steeringRigOffset.add(axleHardwareGroup);

      const halfHanger = (p.hangerWidth * 0.5) * MM;
      const halfAxle = (p.axleLength * 0.5) * MM;
      const axleGeo = new THREE.CylinderGeometry(p.axleRadius * MM, p.axleRadius * MM, p.axleLength * MM, 20);
      axleGeo.rotateZ(Math.PI * 0.5);
      axleGeo.translate(axlePos.x, axlePos.y, axlePos.z);
      this._addPart(THREE, axleGeo, mats.shade.steel, mats.edge.hardware, `${prefix}AxleRod_5_16`, axleHardwareGroup, mats, 25);

      const nutX = Math.min((p.wheelCenterOffsetX + p.wheelWidth * 0.5 + 1.0) * MM, halfAxle - 3.2 * MM);
      [-1, 1].forEach((side) => {
        const srGeo = new THREE.CylinderGeometry(6.0 * MM, 6.0 * MM, 0.9 * MM, 18);
        srGeo.rotateZ(Math.PI * 0.5);
        srGeo.translate(side * (halfHanger + 0.5 * MM), axlePos.y, axlePos.z);
        this._addPart(THREE, srGeo, mats.shade.chromeWasher, mats.edge.hardware, `${prefix}${side < 0 ? 'SpeedRingLeft' : 'SpeedRingRight'}`, axleHardwareGroup, mats, 24);

        this._addNylocNut(
          THREE, 12.7, 6.4,
          new THREE.Vector3(side * (nutX - 3.0 * MM), axlePos.y, axlePos.z),
          new THREE.Vector3(side, 0, 0),
          `${prefix}${side < 0 ? 'AxleNutLeft' : 'AxleNutRight'}`,
          axleHardwareGroup, mats
        );
      });
      tagLayer(axleHardwareGroup, hardwareLayer, 0xe6edf3);

      // 4. Wheel Guides (mounted inside Steering Rig so wheels tilt & steer with the axle!)
      if (!opts.skipWheels) {
        const wheelsGroup = new THREE.Group();
        wheelsGroup.name = prefix + 'WheelsBlockoutGroup';
        steeringRigOffset.add(wheelsGroup);

        const wRadius = (p.wheelDiameter * 0.5) * MM;
        const wWidth = p.wheelWidth * MM;
        const wOffsetX = p.wheelCenterOffsetX * MM;

        [-1, 1].forEach((side) => {
          const cx = side * wOffsetX;
          const sideLabel = side < 0 ? 'Left' : 'Right';
          const innerX = cx - side * (wWidth * 0.5);
          const outerX = cx + side * (wWidth * 0.5);

          const outerCircle = this._makeCircleLine(THREE, wRadius, 72, mats.edge.wheel);
          outerCircle.position.set(outerX, axlePos.y, axlePos.z);
          outerCircle.name = `${prefix}WheelOuterCircle_${sideLabel}`;
          wheelsGroup.add(outerCircle);

          const innerCircle = this._makeCircleLine(THREE, wRadius, 72, mats.edge.wheel);
          innerCircle.position.set(innerX, axlePos.y, axlePos.z);
          innerCircle.name = `${prefix}WheelInnerCircle_${sideLabel}`;
          wheelsGroup.add(innerCircle);
        });
        tagLayer(wheelsGroup, 'guides', 0x58a6ff);
      }

      // 5. Construction Lines (Baseplate on asm, Hanger 3D Curves on steeringRigOffset!)
      this._buildMidlineAndConstruction(THREE, asm, {
        p, kpCos, kpSin, kpOriginAsm, kpAxisVec,
        pivotCupPos, pivotStartUnderAxle, pivotAxisDir,
        ringT_mm, ringY_mm, ringZ_mm,
        hangerParent: steeringRigOffset,
        steeringAxisVec
      });
      if (prefix) {
        asm.traverse((child) => {
          const l = child.userData?.cadLayer;
          if ((l === 'midline' || l === 'construction' || l === 'baseplate_construction' || l === 'hanger_construction') && child.userData.partName && !child.userData.partName.startsWith(prefix)) {
            child.userData.partName = prefix + child.userData.partName;
          }
        });
      }

      if (this.steerAngleDeg) {
        this.setSteerAngle(this.steerAngleDeg);
      }

      if (!p.flippedForPhoto) {
        const totalHeight = (p.axleHeight + p.wheelDiameter * 0.5) * MM;
        asm.rotation.z = Math.PI;
        asm.position.y = totalHeight;
      }

      if (opts.scale !== undefined) {
        root.scale.setScalar(opts.scale);
      }

      root.userData.getSnapPoints = () => this.getSnapPoints(THREE, prefix);
      root.userData.getLayerSpecs = () => TruckBlockout.getLayerSpecs();

      this.rootGroup = root;
      return root;
    }

  getSnapPoints(THREE, labelPrefix = '') {
      if (!this.assemblyGroup || !THREE) return [];
      this.assemblyGroup.updateMatrixWorld(true);

      const MM = 0.001;
      const p = this.params;
      const bHalfW = p.baseWidth * 0.5;
      const bHalfL = p.baseLength * 0.5;
      const bT = p.baseThick;
      const kpAngleRad = (p.kingpinAngleDeg * Math.PI) / 180;
      const kpCos = Math.cos(kpAngleRad);
      const kpSin = Math.sin(kpAngleRad);
      const kpBaseZ = p.kingpinBaseZ;
      const kpLen = p.kingpinLength;
      const kpSeatH = p.kingpinSeatH;
      const ringT_mm = this.getComputedRingCenterT();
      const ringY_mm = bT + ringT_mm * kpCos;
      const ringZ_mm = kpBaseZ + ringT_mm * kpSin;
      const axleY = p.axleHeight;
      const axleZ = p.axleOffsetZ;
      const halfHanger = p.hangerWidth * 0.5;
      const halfAxle = p.axleLength * 0.5;
      const bx = p.boltSpacingX * 0.5;
      const bz = p.boltSpacingZ * 0.5;

      const pivZ = p.pivotCupZ;
      const pivY = p.pivotCupY;
      const pivotCupPos = new THREE.Vector3(0, pivY * MM, pivZ * MM);
      const pivotStartUnderAxle = new THREE.Vector3(0, (axleY - 2.5) * MM, (axleZ + 0.5) * MM);
      const pivotAxisDir = new THREE.Vector3().subVectors(pivotStartUnderAxle, pivotCupPos).normalize();

      const kpTopZ = kpBaseZ + kpSeatH * kpSin;
      const zValley = Math.max(kpTopZ + 11.5, (kpTopZ + pivZ) * 0.52);
      const yValley = bT + (kpSeatH - (zValley - kpBaseZ) * kpSin) / kpCos;
      const pivPeakZ = pivZ + 4.5;
      const pivPeakY = pivY + 2.2;

      const washerT = 1.6;
      const botStartMM = kpSeatH + washerT;
      const topStartMM = ringT_mm + p.ringThick * 0.5 * 0.55;
      const topWasherMM = topStartMM + p.topBushingH;

      // Stationary transform (Baseplate, Kingpin, Bushings, Pivot Cup)
      const asmMat = this.assemblyGroup.matrixWorld;
      const toBase = (xmm, ymm, zmm) => {
        const v = new THREE.Vector3(xmm * MM, ymm * MM, zmm * MM).applyMatrix4(asmMat);
        return [v.x, v.y, v.z];
      };

      // Steered transform (120° Kingpin Ring, Axle Tube, Pivot Pin, Axle Rod, Wheels)
      const rigOffset = this.steeringRigGroup?.children?.find(c => String(c.name || '').endsWith('TruckSteeringRigOffset'))
        || this.steeringRigGroup?.children?.[0];
      const steerMat = rigOffset ? rigOffset.matrixWorld : asmMat;
      const toSteer = (xmm, ymm, zmm) => {
        const v = new THREE.Vector3(xmm * MM, ymm * MM, zmm * MM).applyMatrix4(steerMat);
        return [v.x, v.y, v.z];
      };

      const kpOffBase = (tMM, fwdMM, xMM = 0) => toBase(
        xMM,
        bT + tMM * kpCos - fwdMM * kpSin,
        kpBaseZ + tMM * kpSin + fwdMM * kpCos
      );

      const kpRingPtSteer = (tOffMM, rMM, deg) => {
        const a = (deg * Math.PI) / 180;
        const cy = ringY_mm + tOffMM * kpCos;
        const cz = ringZ_mm + tOffMM * kpSin;
        const lx = Math.cos(a) * rMM;
        const lf = Math.sin(a) * rMM;
        return toSteer(lx, cy - lf * kpSin, cz + lf * kpCos);
      };

      const rawPts = [
        // --- BASEPLATE & SPINE (X = 0 MIDLINE + CORNERS + MID-EDGES + BOLTS) ---
        { label: 'Midline Base Origin (Y=0)', kind: 'midline', onMidline: true, point: toBase(0, 0, 0) },
        { label: 'Midline Base Top Center', kind: 'midline', onMidline: true, point: toBase(0, bT, 0) },
        { label: 'Midline Base Rear Bottom', kind: 'midline', onMidline: true, point: toBase(0, 0, -bHalfL) },
        { label: 'Midline Base Rear Top', kind: 'midline', onMidline: true, point: toBase(0, bT, -bHalfL) },
        { label: 'Midline Base Front Bottom', kind: 'midline', onMidline: true, point: toBase(0, 0, bHalfL) },
        { label: 'Midline Base Front Top', kind: 'midline', onMidline: true, point: toBase(0, bT, bHalfL) },
        { label: 'Baseplate Left Mid-Edge', kind: 'baseplate', point: toBase(-bHalfW, bT, 0) },
        { label: 'Baseplate Right Mid-Edge', kind: 'baseplate', point: toBase(bHalfW, bT, 0) },
        { label: 'Midline Spine Valley', kind: 'midline', onMidline: true, point: toBase(0, yValley, zValley) },
        { label: 'Midline Pivot Tower Peak', kind: 'midline', onMidline: true, point: toBase(0, pivPeakY, pivPeakZ) },
        { label: 'Midline Pivot Cup Center', kind: 'midline', onMidline: true, point: toBase(0, pivY, pivZ) },
        { label: 'Midline Pivot Cup Bottom', kind: 'midline', onMidline: true, point: toBase(0, pivY - 6.0 * pivotAxisDir.y, pivZ - 6.0 * pivotAxisDir.z) },
        { label: 'Pivot Cup Rim Left', kind: 'pivot', point: toBase(-p.pivotCupRadius, pivY, pivZ) },
        { label: 'Pivot Cup Rim Right', kind: 'pivot', point: toBase(p.pivotCupRadius, pivY, pivZ) },

        // --- KINGPIN & BUSHINGS (STATIONARY) ---
        { label: 'Midline Kingpin Base', kind: 'midline', onMidline: true, point: kpOffBase(0, 0) },
        { label: 'Midline Kingpin Seat Center', kind: 'midline', onMidline: true, point: kpOffBase(kpSeatH, 0) },
        { label: 'Kingpin Seat Outer (-Z)', kind: 'kingpin', onMidline: true, point: kpOffBase(kpSeatH, -p.bottomBushingR) },
        { label: 'Kingpin Seat Inner (+Z)', kind: 'kingpin', onMidline: true, point: kpOffBase(kpSeatH, p.bottomBushingR) },
        { label: 'Kingpin Seat Left (-X)', kind: 'kingpin', point: kpOffBase(kpSeatH, 0, -p.bottomBushingR) },
        { label: 'Kingpin Seat Right (+X)', kind: 'kingpin', point: kpOffBase(kpSeatH, 0, p.bottomBushingR) },
        { label: 'Bottom Bushing Mid Center', kind: 'bushing', onMidline: true, point: kpOffBase(botStartMM + p.bottomBushingH * 0.5, 0) },
        { label: 'Top Bushing Mid Center', kind: 'bushing', onMidline: true, point: kpOffBase(topStartMM + p.topBushingH * 0.5, 0) },
        { label: 'Top Washer Center', kind: 'kingpin', onMidline: true, point: kpOffBase(topWasherMM, 0) },
        { label: 'Midline Kingpin Top Tip', kind: 'midline', onMidline: true, point: kpOffBase(kpLen, 0) },

        // --- 120° KINGPIN RING ARMATURE (STEERED — EXACT ARC ENDS & FRONT APEX!) ---
        { label: 'Midline Collar Ring Center', kind: 'ring', onMidline: true, point: toSteer(0, ringY_mm, ringZ_mm) }
      ];

      const arcDeg = Math.max(20, Math.min(360, Number(p.kingpinRingArcDeg) || 120));
      const halfArc = arcDeg * 0.5;
      const startDeg = -90 - halfArc; // Left arc end (-150° default)
      const endDeg   = -90 + halfArc; // Right arc end (-30° default)
      const rOut = p.ringOuterR || 16.5;
      const rIn  = p.ringInnerR || 10.5;
      const hT   = (p.ringThick || 6.6) * 0.5;

      [
        [startDeg, 'KingpinRing Left End'],
        [-90,      'KingpinRing Front Apex'],
        [endDeg,   'KingpinRing Right End']
      ].forEach(([deg, tag]) => {
        const mid = deg === -90;
        rawPts.push(
          { label: `${tag} Outer Mid`, kind: 'ring', onMidline: mid, point: kpRingPtSteer(0, rOut, deg) },
          { label: `${tag} Outer Top`, kind: 'ring', onMidline: mid, point: kpRingPtSteer(+hT, rOut - 1.45, deg) },
          { label: `${tag} Outer Bot`, kind: 'ring', onMidline: mid, point: kpRingPtSteer(-hT, rOut - 1.45, deg) },
          { label: `${tag} Inner Bore`, kind: 'ring', onMidline: mid, point: kpRingPtSteer(0, rIn, deg) }
        );
      });

      // --- CLEAN REVOLVED AXLE TUBE ARMATURE (STEERED — STATIONS + CARDINAL QUADRANTS) ---
      const beamR0 = p.hangerCenterR || 9.10;
      const beamREnd = 7.45;
      const getTubeR = (ax) => {
        if (ax <= 14.0) return beamR0;
        const u = Math.max(0, Math.min(1, (ax - 14.0) / Math.max(1, halfHanger - 14.0)));
        return beamR0 + (beamREnd - beamR0) * Math.pow(u, 0.92);
      };

      rawPts.push(
        { label: 'Midline Axle Center', kind: 'axle', onMidline: true, point: toSteer(0, axleY, axleZ) },
        { label: 'Axle Left Tip', kind: 'axle', point: toSteer(-halfAxle, axleY, axleZ) },
        { label: 'Axle Right Tip', kind: 'axle', point: toSteer(halfAxle, axleY, axleZ) },
        { label: 'Wheel Center Left', kind: 'wheel', point: toSteer(-p.wheelCenterOffsetX, axleY, axleZ) },
        { label: 'Wheel Center Right', kind: 'wheel', point: toSteer(p.wheelCenterOffsetX, axleY, axleZ) }
      );

      [0, -25, 25, -45, 45, -halfHanger, halfHanger].forEach((xMM) => {
        const r = getTubeR(Math.abs(xMM));
        const tag = xMM === 0 ? 'AxleTube Mid' : (Math.abs(xMM) === halfHanger ? (xMM < 0 ? 'Hanger Shoulder L' : 'Hanger Shoulder R') : `AxleTube X${xMM}`);
        const isMid = xMM === 0;
        rawPts.push(
          { label: `${tag} Center`, kind: 'hanger', onMidline: isMid, point: toSteer(xMM, axleY, axleZ) },
          { label: `${tag} Top`, kind: 'hanger', onMidline: isMid, point: toSteer(xMM, axleY + r, axleZ) },
          { label: `${tag} Bottom`, kind: 'hanger', onMidline: isMid, point: toSteer(xMM, axleY - r, axleZ) },
          { label: `${tag} Front (+Z)`, kind: 'hanger', onMidline: isMid, point: toSteer(xMM, axleY, axleZ + r) },
          { label: `${tag} Rear (-Z)`, kind: 'hanger', onMidline: isMid, point: toSteer(xMM, axleY, axleZ - r) }
        );
      });

      // --- CLEAN REVOLVED PIVOT PIN ARMATURE (STEERED) ---
      rawPts.push(
        { label: 'PivotPin Tip', kind: 'pivot', onMidline: true, point: toSteer(0, pivY - 5.4 * pivotAxisDir.y, pivZ - 5.4 * pivotAxisDir.z) },
        { label: 'PivotPin Top Center', kind: 'pivot', onMidline: true, point: toSteer(0, pivY + 6.8 * pivotAxisDir.y, pivZ + 6.8 * pivotAxisDir.z) },
        { label: 'PivotPin Neck Left', kind: 'pivot', point: toSteer(-5.2, pivY + 6.8 * pivotAxisDir.y, pivZ + 6.8 * pivotAxisDir.z) },
        { label: 'PivotPin Neck Right', kind: 'pivot', point: toSteer(+5.2, pivY + 6.8 * pivotAxisDir.y, pivZ + 6.8 * pivotAxisDir.z) }
      );

      // --- BASEPLATE MOUNTING BOLTS & CORNERS (TOP & BOTTOM FLANGE) ---
      [
        [-1,  1, 'FL'], [1,  1, 'FR'],
        [-1, -1, 'RL'], [1, -1, 'RR']
      ].forEach(([sx, sz, code]) => {
        rawPts.push(
          { label: `Mount Bolt ${code} Top`, kind: 'bolt', point: toBase(sx * bx, bT, sz * bz) },
          { label: `Mount Bolt ${code} Bot`, kind: 'bolt', point: toBase(sx * bx, 0, sz * bz) },
          { label: `Baseplate Corner ${code} Top`, kind: 'corner', point: toBase(sx * bHalfW, bT, sz * bHalfL) },
          { label: `Baseplate Corner ${code} Bot`, kind: 'corner', point: toBase(sx * bHalfW, 0, sz * bHalfL) }
        );
      });

      return labelPrefix
        ? rawPts.map((it) => ({ ...it, label: `${labelPrefix}${it.label}` }))
        : rawPts;
    }
  static getLayerSpecs() {
      return [
        { id: 'surfaces', label: 'Baseplate Surface (Alum)', mode: 'solid', opacity: 1.0, visible: true, wireColor: 0x38bdf8, allowMode: true },
        { id: 'hanger_surface', label: 'Hanger Armature (Alum)', mode: 'solid', opacity: 1.0, visible: true, wireColor: 0xfacc15, allowMode: true },
        { id: 'hanger_construction', label: 'Hanger 3D Curves', mode: 'solid', opacity: 0.90, visible: false, wireColor: 0xfacc15, allowMode: false },
        { id: 'baseplate_construction', label: 'Baseplate 3D Lines', mode: 'solid', opacity: 0.95, visible: false, wireColor: 0x00f2fe, allowMode: false },
        { id: 'midline', label: 'X=0 Centerline Contour', mode: 'solid', opacity: 1.0, visible: false, wireColor: 0x00ffaa, allowMode: false },
        { id: 'hardware', label: 'Kingpin, Screws & Axle', mode: 'solid', opacity: 1.0, visible: true, wireColor: 0xff5e7e, allowMode: true },
        { id: 'construction', label: 'Construction Axes', mode: 'solid', opacity: 0.65, visible: true, wireColor: 0xff9f43, allowMode: false },
        { id: 'guides', label: 'Wheel Guides', mode: 'solid', opacity: 0.50, visible: true, wireColor: 0x58a6ff, allowMode: false }
      ];
    }
  _buildMidlineAndConstruction(THREE, asm, ctx) {
        const { p, kpCos, kpSin, kpOriginAsm, kpAxisVec, pivotCupPos, pivotStartUnderAxle, pivotAxisDir, ringY_mm, ringZ_mm, hangerParent, steeringAxisVec } = ctx;
        const MM = 0.001;
        const bHalfW = p.baseWidth * 0.5;
        const bHalfL = p.baseLength * 0.5;
        const bT = p.baseThick;
        const rPlan = Math.max(0.5, Math.min(10, p.baseCornerR || 4.2));
        const rBot = Math.max(0, Math.min(1.5, p.baseBottomFilletR ?? 0.4));
        const rTop = Math.max(0.2, Math.min(bT * 0.65, p.baseTopFilletR ?? 1.8));
        const bx = p.boltSpacingX * 0.5;
        const bz = p.boltSpacingZ * 0.5;
        const kpBaseZ = p.kingpinBaseZ;
        const kpSeatH = p.kingpinSeatH;
        const kpLen = p.kingpinLength;

        const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

        const tangentToEdgeCircle = (py, pz, cy, cz, R, side) => {
          const dy = py - cy;
          const dz = pz - cz;
          const d = Math.hypot(dy, dz);
          const phi = Math.atan2(dy, dz);
          const beta = d > R + 1e-4 ? Math.acos(clamp(R / d, -1, 1)) : 0;
          const alpha = side > 0 ? (phi - beta) : (phi + beta);
          return {
            y: cy + R * Math.sin(alpha),
            z: cz + R * Math.cos(alpha),
            alpha
          };
        };

        const sampleCircleArcYZ = (xMM, cy, cz, R, aStart, aEnd, segs = 10) => {
          const out = [];
          for (let i = 0; i <= segs; i++) {
            const a = aStart + ((aEnd - aStart) * i) / segs;
            out.push([xMM, cy + R * Math.sin(a), cz + R * Math.cos(a)]);
          }
          return out;
        };

        const filletCornerYZ = (A, B, C, radius, segs = 10) => {
          const v1y = A[0] - B[0], v1z = A[1] - B[1];
          const v2y = C[0] - B[0], v2z = C[1] - B[1];
          const l1 = Math.hypot(v1y, v1z) || 1;
          const l2 = Math.hypot(v2y, v2z) || 1;
          const u1y = v1y / l1, u1z = v1z / l1;
          const u2y = v2y / l2, u2z = v2z / l2;
          const dot = clamp(u1y * u2y + u1z * u2z, -0.9999, 0.9999);
          const halfAng = Math.acos(dot) * 0.5;
          const tanH = Math.tan(halfAng);
          if (tanH < 1e-4 || radius < 1e-4) return { t1: B, t2: B, arc: [B] };

          const tDist = Math.min(radius / tanH, l1 * 0.42, l2 * 0.42);
          const rAct = tDist * tanH;
          const t1 = [B[0] + u1y * tDist, B[1] + u1z * tDist];
          const t2 = [B[0] + u2y * tDist, B[1] + u2z * tDist];

          const by = u1y + u2y, bz = u1z + u2z;
          const bLen = Math.hypot(by, bz) || 1;
          const distCenter = rAct / Math.sin(halfAng);
          const oy = B[0] + (by / bLen) * distCenter;
          const oz = B[1] + (bz / bLen) * distCenter;

          const a1 = Math.atan2(t1[0] - oy, t1[1] - oz);
          let a2 = Math.atan2(t2[0] - oy, t2[1] - oz);
          let diff = a2 - a1;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;

          const arc = [];
          for (let i = 0; i <= segs; i++) {
            const a = a1 + (diff * i) / segs;
            arc.push([oy + rAct * Math.sin(a), oz + rAct * Math.cos(a)]);
          }
          return { t1, t2, arc };
        };

        const sampleSmoothCurve3D = (ctrlPtsMM, segs = 36) => {
          const vecs = ctrlPtsMM.map(([x, y, z]) => new THREE.Vector3(x, y, z));
          const curve = new THREE.CatmullRomCurve3(vecs, false, 'centripetal', 0.5);
          return curve.getPoints(segs).map(v => [v.x, v.y, v.z]);
        };

        const seatCenterY = bT + kpSeatH * kpCos;
        const seatCenterZ = kpBaseZ + kpSeatH * kpSin;
        const kpPeak = [seatCenterY + 12.8 * kpSin, seatCenterZ - 12.8 * kpCos];
        const valley = [seatCenterY - 22.3 * kpSin, seatCenterZ + 22.3 * kpCos];

        const pivSlope = 0.236;
        const frontWallSlopeZPerY = -0.325;
        const cFrontY = bT - rTop, cFrontZ = bHalfL - rTop;
        const cRearY  = bT - rTop, cRearZ  = -(bHalfL - rTop);
        const zFrontRef = bHalfL - 0.15;
        const pivPeakZ = (zFrontRef - frontWallSlopeZPerY * (bT - valley[0] + pivSlope * valley[1])) / (1 - frontWallSlopeZPerY * pivSlope);
        const pivPeakY = valley[0] + pivSlope * (pivPeakZ - valley[1]);
        const pivPeak = [pivPeakY, pivPeakZ];

        const rearTan  = tangentToEdgeCircle(kpPeak[0],  kpPeak[1],  cRearY,  cRearZ,  rTop, -1);
        const frontTan = tangentToEdgeCircle(pivPeak[0], pivPeak[1], cFrontY, cFrontZ, rTop, +1);

        const kpPeakFillet  = filletCornerYZ([rearTan.y, rearTan.z], kpPeak, valley, 2.4, 8);
        const valleyFillet  = filletCornerYZ(kpPeak, valley, pivPeak, 2.8, 8);
        const pivPeakFillet = filletCornerYZ(valley, pivPeak, [frontTan.y, frontTan.z], 2.1, 8);

        const buildSpineProfilePts3D = (xFn, includeBottom = true) => {
          const pts = [];
          const pushYZ = (y, z) => pts.push([typeof xFn === 'function' ? xFn(y, z) : xFn, y, z]);
          if (includeBottom) {
            pushYZ(0, -bHalfL + rBot);
            if (rBot > 0.05) {
              for (const p3 of sampleCircleArcYZ(0, rBot, -(bHalfL - rBot), rBot, -Math.PI * 0.5, -Math.PI, 4)) pushYZ(p3[1], p3[2]);
            }
            pushYZ(cRearY, -bHalfL);
          }
          for (const p3 of sampleCircleArcYZ(0, cRearY, cRearZ, rTop, Math.PI, rearTan.alpha, 8)) pushYZ(p3[1], p3[2]);
          for (const [yy, zz] of kpPeakFillet.arc) pushYZ(yy, zz);
          for (const [yy, zz] of valleyFillet.arc) pushYZ(yy, zz);
          for (const [yy, zz] of pivPeakFillet.arc) pushYZ(yy, zz);
          for (const p3 of sampleCircleArcYZ(0, cFrontY, cFrontZ, rTop, frontTan.alpha, 0, 8)) pushYZ(p3[1], p3[2]);
          if (includeBottom) {
            pushYZ(rBot, bHalfL);
            if (rBot > 0.05) {
              for (const p3 of sampleCircleArcYZ(0, rBot, bHalfL - rBot, rBot, 0, -Math.PI * 0.5, 4)) pushYZ(p3[1], p3[2]);
            }
            pushYZ(0, bHalfL - rBot);
            pushYZ(0, -bHalfL + rBot);
          }
          return pts;
        };

        const makeThickOrThinLine = (ptsMM, hex, widthPx = 3, opacity = 0.96, name = 'Line', layer = 'baseplate_construction', dashed = false) => {
          const flat = [];
          const vecs = [];
          for (const [x, y, z] of ptsMM) {
            flat.push(x * MM, y * MM, z * MM);
            vecs.push(new THREE.Vector3(x * MM, y * MM, z * MM));
          }
          let obj;
          if (widthPx > 1.5 && globalThis.Line2 && globalThis.LineGeometry && globalThis.LineMaterial) {
            const geo = new globalThis.LineGeometry();
            geo.setPositions(flat);
            const mat = new globalThis.LineMaterial({
              color: hex,
              linewidth: widthPx,
              transparent: opacity < 1,
              opacity,
              dashed,
              dashScale: 1,
              dashSize: 0.004,
              gapSize: 0.003,
              resolution: new THREE.Vector2(window.innerWidth || 1280, window.innerHeight || 720)
            });
            obj = new globalThis.Line2(geo, mat);
            if (dashed && typeof obj.computeLineDistances === 'function') obj.computeLineDistances();
          } else {
            const geo = new THREE.BufferGeometry().setFromPoints(vecs);
            const mat = dashed
              ? new THREE.LineDashedMaterial({ color: hex, dashSize: 0.004, gapSize: 0.003, transparent: opacity < 1, opacity })
              : new THREE.LineBasicMaterial({ color: hex, transparent: opacity < 1, opacity });
            obj = new THREE.Line(geo, mat);
            if (dashed && typeof obj.computeLineDistances === 'function') obj.computeLineDistances();
          }
          obj.name = name;
          obj.userData.partName = name;
          obj.userData.cadLayer = layer;
          obj.userData.cadWireColor = hex;
          obj.userData.isPickable = true;
          return obj;
        };

        const makeRoundedRectPts = (halfW, halfL, cornerR, yMM, arcSegs = 8) => {
          const r = Math.max(0.1, Math.min(cornerR, halfW - 0.2, halfL - 0.2));
          const pts = [];
          const corners = [
            [ halfW - r,  halfL - r, 0,           Math.PI * 0.5],
            [-halfW + r,  halfL - r, Math.PI*0.5, Math.PI],
            [-halfW + r, -halfL + r, Math.PI,     Math.PI * 1.5],
            [ halfW - r, -halfL + r, Math.PI*1.5, Math.PI * 2]
          ];
          for (const [cx, cz, a0, a1] of corners) {
            for (let s = 0; s <= arcSegs; s++) {
              const a = a0 + ((a1 - a0) * s) / arcSegs;
              pts.push([cx + Math.cos(a) * r, yMM, cz + Math.sin(a) * r]);
            }
          }
          pts.push(pts[0]);
          return pts;
        };

        const makeCircleXZPts = (cx, yMM, cz, rMM, segs = 24) => {
          const pts = [];
          for (let i = 0; i <= segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            pts.push([cx + Math.cos(a) * rMM, yMM, cz + Math.sin(a) * rMM]);
          }
          return pts;
        };

        // =====================================================================
        // A. DELIBERATE 3D BASEPLATE CONSTRUCTION LINES (Stationary on asm)
        // =====================================================================
        const bpConst = new THREE.Group();
        bpConst.name = 'BaseplateConstructionGroup';
        bpConst.userData.cadLayer = 'baseplate_construction';
        asm.add(bpConst);

        const boxSegs = [];
        const addSeg = (a, b) => {
          boxSegs.push(new THREE.Vector3(a[0] * MM, a[1] * MM, a[2] * MM));
          boxSegs.push(new THREE.Vector3(b[0] * MM, b[1] * MM, b[2] * MM));
        };
        const peakBoxY = Math.max(kpPeak[0], pivPeak[0]);
        [0, bT].forEach((yy) => {
          addSeg([-bHalfW, yy, -bHalfL], [ bHalfW, yy, -bHalfL]);
          addSeg([ bHalfW, yy, -bHalfL], [ bHalfW, yy,  bHalfL]);
          addSeg([ bHalfW, yy,  bHalfL], [-bHalfW, yy,  bHalfL]);
          addSeg([-bHalfW, yy,  bHalfL], [-bHalfW, yy, -bHalfL]);
        });
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => {
          addSeg([sx * bHalfW, 0, sz * bHalfL], [sx * bHalfW, bT, sz * bHalfL]);
        });
        const twB = p.towerBaseWidth * 0.5;
        addSeg([-twB, peakBoxY, -bHalfL], [ twB, peakBoxY, -bHalfL]);
        addSeg([ twB, peakBoxY, -bHalfL], [ twB, peakBoxY,  bHalfL]);
        addSeg([ twB, peakBoxY,  bHalfL], [-twB, peakBoxY,  bHalfL]);
        addSeg([-twB, peakBoxY,  bHalfL], [-twB, peakBoxY, -bHalfL]);
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => {
          addSeg([sx * twB, bT, sz * bHalfL], [sx * twB, peakBoxY, sz * bHalfL]);
        });
        const bboxLines = new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(boxSegs),
          new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.42 })
        );
        bboxLines.name = 'Baseplate_BoundingBox';
        bboxLines.userData.partName = 'Baseplate_BoundingBox';
        bboxLines.userData.cadLayer = 'baseplate_construction';
        bpConst.add(bboxLines);

        bpConst.add(makeThickOrThinLine(makeRoundedRectPts(bHalfW - rBot, bHalfL - rBot, rPlan, 0, 10), 0x38bdf8, 3.0, 0.96, 'Baseplate_BottomContour_Y0', 'baseplate_construction'));
        bpConst.add(makeThickOrThinLine(makeRoundedRectPts(bHalfW, bHalfL, rPlan, rBot, 10), 0x0284c7, 1.5, 0.50, 'Baseplate_WallLowerTangent', 'baseplate_construction'));
        bpConst.add(makeThickOrThinLine(makeRoundedRectPts(bHalfW, bHalfL, rPlan, bT - rTop, 10), 0x0ea5e9, 2.0, 0.68, 'Baseplate_WallUpperTangent', 'baseplate_construction'));
        bpConst.add(makeThickOrThinLine(makeRoundedRectPts(bHalfW - rTop, bHalfL - rTop, Math.max(0.8, rPlan - rTop * 0.45), bT, 10), 0x00f2fe, 3.0, 0.96, 'Baseplate_TopContour_Y6', 'baseplate_construction'));

        const screwHoleR = 2.65;
        const screwGrp = new THREE.Group();
        screwGrp.name = 'Baseplate_ScrewGuides';
        screwGrp.userData.partName = 'Baseplate_ScrewGuides';
        screwGrp.userData.cadLayer = 'baseplate_construction';
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
          const x = sx * bx, z = sz * bz;
          screwGrp.add(makeThickOrThinLine(makeCircleXZPts(x, 0, z, screwHoleR, 20), 0xfacc15, 2.0, 0.9, `ScrewHoleBot_${i + 1}`, 'baseplate_construction'));
          screwGrp.add(makeThickOrThinLine(makeCircleXZPts(x, bT, z, screwHoleR, 20), 0xfacc15, 2.0, 0.9, `ScrewHoleTop_${i + 1}`, 'baseplate_construction'));
          screwGrp.add(makeThickOrThinLine([[x, -3.5, z], [x, bT + 9.5, z]], 0xf59e0b, 1.5, 0.75, `ScrewAxis_${i + 1}`, 'baseplate_construction', true));
        });
        bpConst.add(screwGrp);

        const hwFlange = p.towerBaseWidth * 0.5;
        const hwTop = p.towerTopWidth * 0.5;
        const spineHalfW = (y) => {
          const frac = clamp((y - bT) / Math.max(1, peakBoxY - bT), 0, 1);
          return hwFlange * (1 - frac) + hwTop * frac;
        };
        [-1, 1].forEach((side) => {
          const tag = side < 0 ? 'Left' : 'Right';
          bpConst.add(makeThickOrThinLine([[side * hwFlange, bT, -bHalfL + rTop], [side * hwFlange, bT, bHalfL - rTop]], 0x22d3ee, 2.0, 0.80, `Baseplate_SpineFoot_${tag}`, 'baseplate_construction'));
          bpConst.add(makeThickOrThinLine(buildSpineProfilePts3D((y) => side * spineHalfW(y), false), 0x38bdf8, 2.6, 0.92, `Baseplate_SpineEdge_${tag}`, 'baseplate_construction'));
        });

        // =====================================================================
        // B. HANGER 3D CONSTRUCTION CURVES & FLYING BUTTRESSES (Mounted inside Steering Rig!)
        // =====================================================================
        const hConst = new THREE.Group();
        hConst.name = 'HangerConstructionGroup';
        hConst.userData.cadLayer = 'hanger_construction';
        (hangerParent || asm).add(hConst);

        const axY = p.axleHeight;
        const axZ = p.axleOffsetZ;
        const halfH = p.hangerWidth * 0.5;
        const beamR = 9.1;
        const endR = 7.8;
        const stepX = Math.min(halfH - 9.5, 60.0);
        const wingEndX = Math.min(stepX - 5.0, 55.0);

        const makeStraightRail = (dyMid, dzMid, dyEnd, dzEnd, name, col, width = 3.0) => {
          const pts = [
            [-halfH, axY + dyEnd, axZ + dzEnd],
            [-stepX, axY + dyMid, axZ + dzMid],
            [0,      axY + dyMid, axZ + dzMid],
            [ stepX, axY + dyMid, axZ + dzMid],
            [ halfH, axY + dyEnd, axZ + dzEnd]
          ];
          hConst.add(makeThickOrThinLine(pts, col, width, 0.98, name, 'hanger_construction'));
        };
        makeStraightRail(+beamR, 0, +endR, 0, 'Hanger_TopGrindBar', 0xfacc15, 3.6);
        makeStraightRail(0, +beamR, 0, +endR, 'Hanger_FrontEdgeBar', 0xfacc15, 3.0);

        [-1, 1].forEach((side) => {
          const tag = side < 0 ? 'Left' : 'Right';
          hConst.add(makeThickOrThinLine([
            [side * wingEndX, axY - beamR, axZ],
            [side * stepX,    axY - beamR, axZ],
            [side * halfH,    axY - endR,  axZ]
          ], 0xeab308, 2.4, 0.88, `Hanger_OuterBottom_${tag}`, 'hanger_construction'));
          hConst.add(makeThickOrThinLine([
            [side * wingEndX, axY, axZ - beamR],
            [side * stepX,    axY, axZ - beamR],
            [side * halfH,    axY, axZ - endR]
          ], 0xeab308, 2.4, 0.88, `Hanger_OuterRear_${tag}`, 'hanger_construction'));
        });

        const makeAxleRingYZ = (xPos, rad, segs = 28) => {
          const pts = [];
          for (let i = 0; i <= segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            pts.push([xPos, axY + Math.sin(a) * rad, axZ + Math.cos(a) * rad]);
          }
          return pts;
        };
        [
          [-halfH, endR,  'Hanger_BearingFace_Left',   2.6, 0xfacc15],
          [ halfH, endR,  'Hanger_BearingFace_Right',  2.6, 0xfacc15],
          [-stepX, beamR, 'Hanger_ShoulderRing_Left',  2.2, 0xeab308],
          [ stepX, beamR, 'Hanger_ShoulderRing_Right', 2.2, 0xeab308],
          [-40,    beamR, 'Hanger_SectionRing_L40',    1.6, 0xca8a04],
          [ 40,    beamR, 'Hanger_SectionRing_R40',    1.6, 0xca8a04]
        ].forEach(([xx, rr, lbl, lw, col]) => {
          hConst.add(makeThickOrThinLine(makeAxleRingYZ(xx, rr, 28), col, lw, 0.82, lbl, 'hanger_construction'));
        });

        const collarOuterR = 16.8;
        const collarHalfT = p.ringThick * 0.5;
        const kpCollarPt = (tOffsetMM, rMM, angleDeg, xSign = 1) => {
          const a = (angleDeg * Math.PI) / 180;
          const cy = ringY_mm + tOffsetMM * kpCos;
          const cz = ringZ_mm + tOffsetMM * kpSin;
          const lx = xSign * Math.cos(a) * rMM;
          const lf = Math.sin(a) * rMM;
          return [lx, cy - lf * kpSin, cz + lf * kpCos];
        };
        const kpCollarCircle = (tOffsetMM, rMM, segs = 44) => {
          const pts = [];
          for (let i = 0; i <= segs; i++) pts.push(kpCollarPt(tOffsetMM, rMM, (i / segs) * 360, 1));
          return pts;
        };

        hConst.add(makeThickOrThinLine(kpCollarCircle(-collarHalfT, collarOuterR), 0xf59e0b, 2.8, 0.96, 'Hanger_CollarBotRim', 'hanger_construction'));
        hConst.add(makeThickOrThinLine(kpCollarCircle(+collarHalfT, collarOuterR), 0xf59e0b, 2.8, 0.96, 'Hanger_CollarTopRim', 'hanger_construction'));
        hConst.add(makeThickOrThinLine(kpCollarCircle(0, p.ringInnerR), 0xfbbf24, 2.0, 0.78, 'Hanger_CollarInnerBore', 'hanger_construction'));

        [-1, 1].forEach((side) => {
          const tag = side < 0 ? 'Left' : 'Right';
          const collarTangentDir = (deg, xSign) => {
            const a = (deg * Math.PI) / 180;
            const dlx = -xSign * Math.sin(a);
            const dlf = Math.cos(a);
            return [dlx, -dlf * kpSin, dlf * kpCos];
          };

          const botJoin = kpCollarPt(-collarHalfT, collarOuterR, -44, side);
          const botDir  = collarTangentDir(-44, side);
          const botLead = [botJoin[0] + botDir[0] * 7.0, botJoin[1] + botDir[1] * 7.0, botJoin[2] + botDir[2] * 7.0];
          const kpButtressLowerCtrl = [
            kpCollarPt(-collarHalfT, collarOuterR, -62, side),
            botJoin,
            botLead,
            [side * 25.0,     35.4,              -8.8],
            [side * 34.0,     37.7,              -2.8],
            [side * 44.0,     39.1,              +1.4],
            [side * wingEndX, 39.2,              +3.3],
            [side * stepX,    axY - beamR + 1.2, axZ - beamR + 0.5]
          ];
          hConst.add(makeThickOrThinLine(sampleSmoothCurve3D(kpButtressLowerCtrl, 36), 0xfb7185, 3.6, 1.0, `Hanger_KingpinButtressLower_${tag}`, 'hanger_construction'));

          const topJoin = kpCollarPt(+collarHalfT, collarOuterR, -38, side);
          const topDir  = collarTangentDir(-38, side);
          const topLead = [topJoin[0] + topDir[0] * 7.5, topJoin[1] + topDir[1] * 7.5, topJoin[2] + topDir[2] * 7.5];
          const kpRidgeCtrl = [
            kpCollarPt(+collarHalfT, collarOuterR, -56, side),
            topJoin,
            topLead,
            [side * 26.5,     40.8,              -5.4],
            [side * 36.0,     43.4,              -0.4],
            [side * 46.0,     45.3,              +2.3],
            [side * wingEndX, axY,               axZ - beamR]
          ];
          hConst.add(makeThickOrThinLine(sampleSmoothCurve3D(kpRidgeCtrl, 32), 0xf472b6, 3.2, 0.98, `Hanger_KingpinButtressRidge_${tag}`, 'hanger_construction'));

          const pivButtressCtrl = [
            [side * 5.2,      p.pivotCupY + 2.4, p.pivotCupZ - 0.6],
            [side * 12.0,     26.0,              20.8],
            [side * 20.0,     30.6,              18.6],
            [side * 30.0,     34.4,              16.4],
            [side * 40.0,     36.7,              14.6],
            [side * 50.0,     38.0,              13.2],
            [side * wingEndX, 37.5,              12.6],
            [side * stepX,    axY - beamR,       axZ]
          ];
          hConst.add(makeThickOrThinLine(sampleSmoothCurve3D(pivButtressCtrl, 30), 0x34d399, 3.6, 1.0, `Hanger_PivotButtress_${tag}`, 'hanger_construction'));

          const pivFrontFaceCtrl = [
            [side * 5.6,      p.pivotCupY + 3.8, p.pivotCupZ + 1.8],
            [side * 16.0,     32.5,              21.3],
            [side * 30.0,     39.5,              21.3],
            [side * 46.0,     44.2,              21.3],
            [side * wingEndX, axY,               axZ + beamR]
          ];
          hConst.add(makeThickOrThinLine(sampleSmoothCurve3D(pivFrontFaceCtrl, 22), 0x10b981, 2.2, 0.80, `Hanger_PivotFrontEdge_${tag}`, 'hanger_construction'));
        });

        const coveLeftStart  = kpCollarPt(+collarHalfT, collarOuterR, +10, -1);
        const coveRightStart = kpCollarPt(+collarHalfT, collarOuterR, +10, +1);
        const coveApexZ = axZ - 3.6;
        const coveApexY = axY + beamR - 2.0;
        const coveCtrl = [
          coveLeftStart,
          [-16.8, 43.2, +0.8],
          [-14.2, 49.4, +5.4],
          [ -8.2, 52.4, +7.9],
          [  0.0, coveApexY, coveApexZ],
          [  8.2, 52.4, +7.9],
          [ 14.2, 49.4, +5.4],
          [ 16.8, 43.2, +0.8],
          coveRightStart
        ];
        hConst.add(makeThickOrThinLine(sampleSmoothCurve3D(coveCtrl, 40), 0xfde047, 3.4, 1.0, 'Hanger_HorseshoeCoveArch', 'hanger_construction'));

        const pivTip = [0, p.pivotCupY - 5.2 * pivotAxisDir.y, p.pivotCupZ - 5.2 * pivotAxisDir.z];
        const pivFrontNeck = [0, p.pivotCupY + 3.2, p.pivotCupZ + 4.4];
        const collarFrontPt = kpCollarPt(0, collarOuterR, +90, 1);

        hConst.add(makeThickOrThinLine([pivTip, pivFrontNeck, [0, axY, axZ + beamR], [0, axY + beamR, axZ]], 0x34d399, 3.0, 0.95, 'Hanger_MidlinePivotThroat', 'hanger_construction'));
        const undersideArchCtrl = [
          collarFrontPt,
          [0, collarFrontPt[1] + 2.2, (collarFrontPt[2] + p.pivotCupZ) * 0.45],
          [0, p.pivotCupY + 6.5, p.pivotCupZ - 4.2],
          pivTip
        ];
        hConst.add(makeThickOrThinLine(sampleSmoothCurve3D(undersideArchCtrl, 20), 0x2dd4bf, 2.8, 0.92, 'Hanger_MidlineUndersideArch', 'hanger_construction'));

        const pRef = new THREE.Vector3(1, 0, 0);
        const pV = new THREE.Vector3().crossVectors(pivotAxisDir, pRef).normalize();
        const pivPinPts = [];
        for (let i = 0; i <= 28; i++) {
          const a = (i / 28) * Math.PI * 2;
          const r = 4.6;
          pivPinPts.push([
            pRef.x * Math.cos(a) * r + pV.x * Math.sin(a) * r,
            p.pivotCupY + pRef.y * Math.cos(a) * r + pV.y * Math.sin(a) * r + pivotAxisDir.y * 2.5,
            p.pivotCupZ + pRef.z * Math.cos(a) * r + pV.z * Math.sin(a) * r + pivotAxisDir.z * 2.5
          ]);
        }
        hConst.add(makeThickOrThinLine(pivPinPts, 0x34d399, 2.4, 0.90, 'Hanger_PivotPinNeckRing', 'hanger_construction'));

        // =====================================================================
        // C. EXACT X = 0 BASEPLATE CENTERLINE CONTOUR (Layer: midline)
        // =====================================================================
        const midGroup = new THREE.Group();
        midGroup.name = 'MidlineConstructionGroup';
        midGroup.userData.cadLayer = 'midline';
        asm.add(midGroup);

        midGroup.add(makeThickOrThinLine(buildSpineProfilePts3D(0, true), 0x00ffaa, 4.0, 1.0, 'MidlineBaseplateContour', 'midline'));

        // =====================================================================
        // D. CONSTRUCTION AXES + REAL STEERING PIVOT AXIS (Pivot Cup <-> Bushing Collar Center!)
        // =====================================================================
        const constGroup = new THREE.Group();
        constGroup.name = 'TruckConstructionGroup';
        constGroup.userData.cadLayer = 'construction';
        asm.add(constGroup);

        const kpA = kpOriginAsm.clone().addScaledVector(kpAxisVec, -10 * MM);
        const kpB = kpOriginAsm.clone().addScaledVector(kpAxisVec, (kpLen + 10) * MM);
        const pivA = pivotCupPos.clone().addScaledVector(pivotAxisDir, -14 * MM);
        const pivB = pivotStartUnderAxle.clone().addScaledVector(pivotAxisDir, +12 * MM);
        const halfAxle = (p.axleLength * 0.5 + 8) * MM;

        const axisPts = [
          kpA, kpB,
          pivA, pivB,
          new THREE.Vector3(-halfAxle, p.axleHeight * MM, p.axleOffsetZ * MM),
          new THREE.Vector3(halfAxle, p.axleHeight * MM, p.axleOffsetZ * MM)
        ];
        const axisLines = new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(axisPts),
          new THREE.LineBasicMaterial({ color: 0xff9f43, transparent: true, opacity: 0.85 })
        );
        axisLines.name = 'ConstructionAxes';
        axisLines.userData.partName = 'ConstructionAxes';
        axisLines.userData.cadLayer = 'construction';
        constGroup.add(axisLines);

        // Highlighted Steering Pivot Axis passing through Pivot Cup Center & Bushing Ring Center!
        if (steeringAxisVec) {
          const sA = pivotCupPos.clone().addScaledVector(steeringAxisVec, -16 * MM);
          const sB = pivotCupPos.clone().addScaledVector(steeringAxisVec, +56 * MM);
          constGroup.add(makeThickOrThinLine(
            [[sA.x / MM, sA.y / MM, sA.z / MM], [sB.x / MM, sB.y / MM, sB.z / MM]],
            0xa855f7, 2.2, 0.90, 'SteeringPivotAxis', 'construction', true
          ));
        }

        const seatCirclePts = [];
        for (let i = 0; i <= 48; i++) {
          const a = (i / 48) * Math.PI * 2;
          const lx = Math.cos(a) * p.bottomBushingR;
          const lf = Math.sin(a) * p.bottomBushingR;
          seatCirclePts.push([lx, seatCenterY - lf * kpSin, seatCenterZ + lf * kpCos]);
        }
        constGroup.add(makeThickOrThinLine(seatCirclePts, 0xff5e7e, 2.5, 0.92, 'ConstructionKingpinSeatRing', 'construction'));

        const pivCirclePts = [];
        for (let i = 0; i <= 36; i++) {
          const a = (i / 36) * Math.PI * 2;
          const r = p.pivotCupRadius;
          pivCirclePts.push([
            pRef.x * Math.cos(a) * r + pV.x * Math.sin(a) * r,
            p.pivotCupY + pRef.y * Math.cos(a) * r + pV.y * Math.sin(a) * r + pivotAxisDir.y * 2.2,
            p.pivotCupZ + pRef.z * Math.cos(a) * r + pV.z * Math.sin(a) * r + pivotAxisDir.z * 2.2
          ]);
        }
        constGroup.add(makeThickOrThinLine(pivCirclePts, 0x34d399, 2.2, 0.90, 'ConstructionPivotCupRim', 'construction'));
      }
  setSteerAngle(deg = 0) {
      const clamped = Math.max(-24, Math.min(24, Number(deg) || 0));
      this.steerAngleDeg = clamped;
      if (this.steeringRigGroup && this.steeringAxisDir && globalThis.THREE) {
        const rad = (clamped * Math.PI) / 180;
        this.steeringRigGroup.quaternion.setFromAxisAngle(this.steeringAxisDir, rad);
        this.steeringRigGroup.updateMatrixWorld(true);
      }
      return this.steerAngleDeg;
    }

  _buildQuadLoft(THREE, grid, opts = {}) {
        const MM = 0.001;
        const closedCols = Boolean(opts.closedCols);
        const uWireStride = opts.uWireStride || 1;
        const vWireStride = opts.vWireStride || 1;
        const nR = grid.length;
        const nC = grid[0].length;
        const pos = new Float32Array(nR * nC * 3);
        const uv = new Float32Array(nR * nC * 2);

        for (let r = 0; r < nR; r++) {
          for (let c = 0; c < nC; c++) {
            const pt = grid[r][c];
            const idx = r * nC + c;
            pos[idx * 3]     = pt[0] * MM;
            pos[idx * 3 + 1] = pt[1] * MM;
            pos[idx * 3 + 2] = pt[2] * MM;
            uv[idx * 2]      = (pt[0] + pt[2] * 0.5) * 0.025;
            uv[idx * 2 + 1]  = (pt[1] + pt[2] * 0.5) * 0.025;
          }
        }

        const cLimit = closedCols ? nC : (nC - 1);
        let flip = Boolean(opts.flipWinding);

        // Automatic outward-normal check for any closed-loop loft (prevents inverted mirrored patches!)
        if (opts.autoOutward && closedCols && nR >= 2 && nC >= 3) {
          const rMid = Math.floor((nR - 1) * 0.5);
          let cx = 0, cy = 0, cz = 0;
          for (let c = 0; c < nC; c++) {
            const p0 = grid[rMid][c];
            const p1 = grid[rMid + 1][c];
            cx += (p0[0] + p1[0]) * 0.5;
            cy += (p0[1] + p1[1]) * 0.5;
            cz += (p0[2] + p1[2]) * 0.5;
          }
          cx /= nC; cy /= nC; cz /= nC;

          let dotSum = 0;
          for (let c = 0; c < nC; c++) {
            const cNext = (c + 1) % nC;
            const a0 = grid[rMid][c];
            const b0 = grid[rMid + 1][c];
            const b1 = grid[rMid + 1][cNext];
            const e1x = b0[0] - a0[0], e1y = b0[1] - a0[1], e1z = b0[2] - a0[2];
            const e2x = b1[0] - a0[0], e2y = b1[1] - a0[1], e2z = b1[2] - a0[2];
            const nx = e1y * e2z - e1z * e2y;
            const ny = e1z * e2x - e1x * e2z;
            const nz = e1x * e2y - e1y * e2x;
            const qx = (a0[0] + b0[0] + b1[0]) / 3 - cx;
            const qy = (a0[1] + b0[1] + b1[1]) / 3 - cy;
            const qz = (a0[2] + b0[2] + b1[2]) / 3 - cz;
            dotSum += nx * qx + ny * qy + nz * qz;
          }
          if (dotSum < 0) flip = !flip;
        }

        const triIndices = [];
        const quadSegs = [];
        for (let r = 0; r < nR - 1; r++) {
          for (let c = 0; c < cLimit; c++) {
            const cNext = (c + 1) % nC;
            const a0 = r * nC + c;
            const b0 = (r + 1) * nC + c;
            const b1 = (r + 1) * nC + cNext;
            const a1 = r * nC + cNext;
            if (!flip) {
              triIndices.push(a0, b0, b1, a0, b1, a1);
            } else {
              triIndices.push(a0, b1, b0, a0, a1, b1);
            }
          }
        }

        const pushSeg = (iA, iB) => {
          quadSegs.push(
            pos[iA * 3], pos[iA * 3 + 1], pos[iA * 3 + 2],
            pos[iB * 3], pos[iB * 3 + 1], pos[iB * 3 + 2]
          );
        };
        for (let r = 0; r < nR; r++) {
          if (r === 0 || r === nR - 1 || r % uWireStride === 0) {
            for (let c = 0; c < cLimit; c++) {
              pushSeg(r * nC + c, r * nC + ((c + 1) % nC));
            }
          }
        }
        for (let c = 0; c < nC; c++) {
          if (c === 0 || c === nC - 1 || c % vWireStride === 0) {
            for (let r = 0; r < nR - 1; r++) {
              pushSeg(r * nC + c, (r + 1) * nC + c);
            }
          }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setIndex(triIndices);
        geo.computeVertexNormals();

        const wireGeo = new THREE.BufferGeometry();
        wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(quadSegs, 3));

        return { geo, wireGeo };
      }

  _buildParametricHanger(THREE, hangerGroup, ctx, mats) {
        const { p, kpCos, kpSin, ringY, ringZ, pivY, pivZ, pivotAxisDir } = ctx;
        const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
        const smoothstep = (e0, e1, x) => {
          const t = clamp((x - e0) / (e1 - e0), 0, 1);
          return t * t * (3 - 2 * t);
        };

        const addLoftMesh = (name, loft, wireColor = 0xfacc15) => {
          const mesh = new THREE.Mesh(loft.geo, mats.shade.hanger);
          mesh.name = name;
          mesh.userData.partName = name;
          mesh.userData.cadWireColor = wireColor;
          mesh.userData.cadQuadWireGeometry = loft.wireGeo;
          mesh.castShadow = !mats.isGhost;
          mesh.receiveShadow = !mats.isGhost;
          hangerGroup.add(mesh);
          this.meshes.push(mesh);
          return mesh;
        };

        const makeMonotoneTable = (ctrlPts) => {
          const curve = new THREE.CatmullRomCurve3(
            ctrlPts.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
            false, 'centripetal', 0.5
          );
          const samples = curve.getPoints(200);
          return (xQuery) => {
            if (xQuery <= samples[0].x) return [samples[0].y, samples[0].z];
            for (let i = 0; i < samples.length - 1; i++) {
              if (xQuery <= samples[i + 1].x) {
                const dx = Math.max(1e-5, samples[i + 1].x - samples[i].x);
                const f = (xQuery - samples[i].x) / dx;
                return [
                  samples[i].y + (samples[i + 1].y - samples[i].y) * f,
                  samples[i].z + (samples[i + 1].z - samples[i].z) * f
                ];
              }
            }
            const last = samples[samples.length - 1];
            return [last.y, last.z];
          };
        };

        const quadBez = (p0, p1, p2, t) => {
          const mt = 1 - t;
          return [
            mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
            mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1]
          ];
        };

        const axY = p.axleHeight;
        const axZ = p.axleOffsetZ;
        const halfH = p.hangerWidth * 0.5;
        const beamR0 = 9.10;
        const beamREnd = 7.45;
        const axleR = p.axleRadius;
        const collarOuterR = 16.5;
        const collarHalfT = p.ringThick * 0.5;

        // Single continuous smooth taper from |X| = 14mm all the way to the 70mm bearing face (no sudden drop!)
        const getBeamRAtX = (ax) => {
          if (ax <= 14.0) return beamR0;
          const u = clamp((ax - 14.0) / Math.max(1, halfH - 14.0), 0, 1);
          return beamR0 + (beamREnd - beamR0) * Math.pow(u, 0.92);
        };

        const kpCollarPt = (tOffsetMM, rMM, angleDeg, xSign = 1) => {
          const a = (angleDeg * Math.PI) / 180;
          const cy = ringY + tOffsetMM * kpCos;
          const cz = ringZ + tOffsetMM * kpSin;
          const lx = xSign * Math.cos(a) * rMM;
          const lf = Math.sin(a) * rMM;
          return [lx, cy - lf * kpSin, cz + lf * kpCos];
        };

        const kpLocalToYZ = (fMM, tMM) => [
          ringY + tMM * kpCos - fMM * kpSin,
          ringZ + tMM * kpSin + fMM * kpCos
        ];

        // Lower Buttress Circle Center (Y, Z):
        // At |X|=16.5mm it sits squarely at the Collar's outermost point (36.0, -10.71) with rBot = 3.30mm,
        // then sweeps cleanly along the pink buttress guide up into the tapered axle beam at |X|=58mm!
        const sampleBotCenter = makeMonotoneTable([
          [0.0,   32.6, +1.5],
          [6.5,   33.2, -0.4],
          [12.0,  34.4, -5.2],
          [16.5,  ringY, ringZ],       // Exact outer flank of Hanger_BushingCollar (36.0, -10.71)!
          [23.5,  37.6, -5.8],
          [32.5,  39.6, +0.2],
          [43.0,  42.0, +5.8],
          [52.5,  44.5, +10.2],
          [58.5,  axY,  axZ]
        ]);

        const getBotR = (ax, rBeam) => {
          if (ax <= 16.5) return 3.30;
          const u = smoothstep(16.5, 58.5, ax);
          return 3.30 * (1 - u) + rBeam * u;
        };

        const sampleUnder = makeMonotoneTable([
          [0.0,   26.6, +15.6],
          [6.5,   28.0, +15.0],
          [14.0,  31.4, +12.6],
          [23.0,  34.6, +11.6],
          [34.0,  36.8, +11.8],
          [46.0,  37.8, +12.0],
          [58.5,  axY - getBeamRAtX(58.5), axZ]
        ]);

        const samplePivBot = makeMonotoneTable([
          [0.0,   pivY + 3.4, pivZ + 3.6],
          [5.2,   pivY + 3.6, pivZ + 2.0],
          [12.0,  26.4,       21.4],
          [20.0,  31.2,       19.4],
          [30.0,  35.2,       17.8],
          [41.0,  38.0,       17.2],
          [51.0,  39.8,       17.4],
          [58.5,  axY + getBeamRAtX(58.5) * Math.sin((315 * Math.PI) / 180), axZ + getBeamRAtX(58.5) * Math.cos((315 * Math.PI) / 180)]
        ]);

        // Smooth continuous stations from center cove out to 70mm tapered bearing face
        const halfBodyStations = [
          [0.0,  getBeamRAtX(0.0)],   [2.2,  getBeamRAtX(2.2)],   [4.6,  getBeamRAtX(4.6)],
          [7.2,  getBeamRAtX(7.2)],   [9.8,  getBeamRAtX(9.8)],   [12.0, getBeamRAtX(12.0)],
          [14.0, getBeamRAtX(14.0)],  [15.8, getBeamRAtX(15.8)],  [17.4, getBeamRAtX(17.4)],
          [19.2, getBeamRAtX(19.2)],  [21.5, getBeamRAtX(21.5)],  [25.0, getBeamRAtX(25.0)],
          [29.0, getBeamRAtX(29.0)],  [33.5, getBeamRAtX(33.5)],  [38.5, getBeamRAtX(38.5)],
          [44.0, getBeamRAtX(44.0)],  [49.5, getBeamRAtX(49.5)],  [54.5, getBeamRAtX(54.5)],
          [58.5, getBeamRAtX(58.5)],  [62.5, getBeamRAtX(62.5)],  [66.2, getBeamRAtX(66.2)],
          [69.2, getBeamRAtX(69.2)],
          [69.7, beamREnd - 0.35], [halfH, beamREnd - 0.65], [halfH, 5.2], [halfH, axleR]
        ];
        const bodyStations = [
          ...halfBodyStations.slice(1).reverse().map(([x, r]) => [-x, r]),
          ...halfBodyStations
        ];

        const nSec = 40;
        const bodyGrid = bodyStations.map(([x, rBase]) => {
          const ax = Math.abs(x);
          const wSculpt = 1.0 - smoothstep(51.0, 58.5, ax);
          const crownMask = 1.0 - smoothstep(56.0, 62.0, ax);

          // Smooth cliff-free U-arch envelope (zero df/dx singularity!)
          const uCove = clamp(ax / 16.8, 0, 1);
          const coveArch = Math.pow(Math.max(0, 1 - Math.pow(uCove, 2.2)), 0.85);

          const [botY, botZ] = sampleBotCenter(ax);
          const rBot = getBotR(ax, rBase);

          // Exact 2D External Tangent between Axle Beam Circle (axY, axZ, rBase) and Buttress Circle (botY, botZ, rBot)
          const dy = botY - axY;
          const dz = botZ - axZ;
          const dist = Math.hypot(dy, dz);
          let thTan = (135 * Math.PI) / 180;
          let thBotEnd = (225 * Math.PI) / 180;

          if (dist > Math.abs(rBase - rBot) + 0.35) {
            const phi = Math.atan2(dy, dz); // Angle of C1 -> C2 in (sin, cos) coords
            const beta = Math.acos(clamp((rBase - rBot) / dist, -1, 1));
            const thTanRaw = phi - beta; // Upper-rear external tangent angle!
            const blendTip = smoothstep(50.5, 58.5, ax);
            thTan = thTanRaw * (1 - blendTip) + ((135 * Math.PI) / 180) * blendTip;
            thBotEnd = (thTan + (70 * Math.PI) / 180) * (1 - blendTip) + ((225 * Math.PI) / 180) * blendTip;
          }

          const pTan1 = [
            axY + Math.sin(thTan) * rBase - 0.12 * crownMask * Math.max(0, Math.sin(thTan)),
            axZ + Math.cos(thTan) * rBase
          ];
          const pTan2 = [
            botY + Math.sin(thTan) * rBot,
            botZ + Math.cos(thTan) * rBot
          ];
          const pBotCrest = [
            botY + Math.sin(thBotEnd) * rBot,
            botZ + Math.cos(thBotEnd) * rBot
          ];

          // Inside the horseshoe cutout (coveArch > 0), smoothly indent the taut tangent web into the pocket wall
          const fWallTarget = 14.2 * coveArch + 1.5 * (1 - coveArch);
          const [pPocketMidY, pPocketMidZ] = kpLocalToYZ(fWallTarget, 10.5 * coveArch + 6.0 * (1 - coveArch));
          const [pCollarSeatY, pCollarSeatZ] = kpLocalToYZ(14.5 * coveArch + 2.0 * (1 - coveArch), 3.6);

          // Rim corner round point (tight ~1.3mm smooth fillet at top of cutout)
          const rimTh = thTan * (1 - 0.14 * coveArch) + ((114 * Math.PI) / 180) * (0.14 * coveArch);
          const pCoveStart = [axY + Math.sin(rimTh) * rBase, axZ + Math.cos(rimTh) * rBase];
          const rTanY = Math.cos(rimTh), rTanZ = -Math.sin(rimTh);
          const pCoveCorner = [pCoveStart[0] + rTanY * 1.25, pCoveStart[1] + rTanZ * 1.25];

          const pUnder = sampleUnder(ax);
          const pPivBot = samplePivBot(ax);
          const pFront = [axY, axZ + rBase];

          const row = [];
          for (let j = 0; j < nSec; j++) {
            const deg = (j / nSec) * 360;
            const th = (deg * Math.PI) / 180;
            const st = Math.sin(th);
            const ct = Math.cos(th);

            let cy = axY + st * rBase;
            let cz = axZ + ct * rBase;
            if (st > 0.72 && crownMask > 0) {
              cy -= 0.22 * smoothstep(0.72, 1.0, st) * crownMask;
            }

            if (wSculpt <= 1e-4) {
              row.push([x, cy, cz]);
              continue;
            }

            let sy = cy;
            let sz = cz;

            if (j <= 13) {
              // j=0..13: Pure circular axle beam & flat grind crown up to tangent point
              const aEnd = thTan * (1 - coveArch) + rimTh * coveArch;
              const a = (j / 13) * aEnd;
              sy = axY + Math.sin(a) * rBase;
              sz = axZ + Math.cos(a) * rBase;
              if (Math.sin(a) > 0.72 && crownMask > 0) {
                sy -= 0.22 * smoothstep(0.72, 1.0, Math.sin(a)) * crownMask;
              }
            } else if (j <= 22) {
              // j=13..22: Taut straight External-Tangent Web on the arms (coveArch=0),
              // smoothly indented into the crisp 1.25mm-rounded Horseshoe Pocket inside |X|<16.8mm!
              const t = (j - 13) / 9;
              const armY = pTan1[0] * (1 - t) + pTan2[0] * t;
              const armZ = pTan1[1] * (1 - t) + pTan2[1] * t;

              let coveY, coveZ;
              if (j <= 15) {
                const tc = (j - 13) / 2;
                const pExit = [pCoveStart[0] * 0.65 + pPocketMidY * 0.35, pCoveStart[1] * 0.65 + pPocketMidZ * 0.35];
                [coveY, coveZ] = quadBez(pCoveStart, pCoveCorner, pExit, tc);
              } else {
                const tc = (j - 15) / 7;
                const pExit = [pCoveStart[0] * 0.65 + pPocketMidY * 0.35, pCoveStart[1] * 0.65 + pPocketMidZ * 0.35];
                [coveY, coveZ] = quadBez(pExit, [pPocketMidY, pPocketMidZ], [pCollarSeatY, pCollarSeatZ], tc);
              }

              sy = armY * (1 - coveArch) + coveY * coveArch;
              sz = armZ * (1 - coveArch) + coveZ * coveArch;
            } else if (j <= 25) {
              // j=22..25: Rounded rBot arc around Lower Buttress Crest (matches Collar flank at |X|=16.5mm!)
              const t = (j - 22) / 3;
              const a = thTan + (thBotEnd - thTan) * t;
              const arcY = botY + Math.sin(a) * rBot;
              const arcZ = botZ + Math.cos(a) * rBot;
              // Inside cove center, transition smoothly from Collar Seat down to Collar Bottom
              const botCoveY = ringY - 2.6 * kpCos - 14.5 * kpSin;
              const botCoveZ = ringZ - 2.6 * kpSin + 14.5 * kpCos;
              const coveArcY = pCollarSeatY * (1 - t) + botCoveY * t;
              const coveArcZ = pCollarSeatZ * (1 - t) + botCoveZ * t;
              sy = arcY * (1 - coveArch) + coveArcY * coveArch;
              sz = arcZ * (1 - coveArch) + coveArcZ * coveArch;
            } else if (j <= 32) {
              // j=25..32: Smooth Underside Vault bridging Lower Buttress -> Pivot Throat
              const t = (j - 25) / 7;
              const botCoveY = ringY - 2.6 * kpCos - 14.5 * kpSin;
              const botCoveZ = ringZ - 2.6 * kpSin + 14.5 * kpCos;
              const startY = pBotCrest[0] * (1 - coveArch) + botCoveY * coveArch;
              const startZ = pBotCrest[1] * (1 - coveArch) + botCoveZ * coveArch;
              [sy, sz] = quadBez([startY, startZ], pUnder, pPivBot, t);
            } else {
              // j=32..40: Gently crowned flat triangular Pivot Front Face rising to Axle Beam front
              const t = (j - 32) / (nSec - 32);
              const frontCtrl = [
                pPivBot[0] * 0.48 + pFront[0] * 0.52,
                pPivBot[1] * 0.48 + pFront[1] * 0.52 + 0.70 * (1 - smoothstep(0, 45, ax))
              ];
              [sy, sz] = quadBez(pPivBot, frontCtrl, pFront, t);
            }

            row.push([
              x,
              cy * (1 - wSculpt) + sy * wSculpt,
              cz * (1 - wSculpt) + sz * wSculpt
            ]);
          }
          return row;
        });

        addLoftMesh(
          'Hanger_Body',
          this._buildQuadLoft(THREE, bodyGrid, { closedCols: true, autoOutward: true, uWireStride: 2, vWireStride: 2 }),
          0xfacc15
        );

        // =====================================================================
        // 2. BUSHING COLLAR RING (Clean Circular Cast Ring Meeting Buttress Flush at ±16.5mm)
        // =====================================================================
        const rOutBase = collarOuterR;
        const rIn = p.ringInnerR;
        const hT = collarHalfT;
        const rCup = 13.3;
        const hCup = 2.35;
        const rf = 1.45;
        const collarProfile = [
          [rOutBase - rf,        +hT,      1.0],
          [rOutBase - rf * 0.29, +hT - rf * 0.29, 1.0],
          [rOutBase,             +hT - rf, 1.0],
          [rOutBase,             0.0,      1.0],
          [rOutBase,             -hT + rf, 1.0],
          [rOutBase - rf * 0.29, -hT + rf * 0.29, 1.0],
          [rOutBase - rf,        -hT,      1.0],
          [rCup + 0.5,           -hT,      0.0],
          [rCup,                 -hCup,    0.0],
          [rIn + 0.5,            -hCup,    0.0],
          [rIn,                  -hCup + 0.4, 0.0],
          [rIn,                  0.0,      0.0],
          [rIn,                  +hCup - 0.4, 0.0],
          [rIn + 0.5,            +hCup,    0.0],
          [rCup,                 +hCup,    0.0],
          [rCup + 0.5,           +hT,      0.0],
          [rOutBase - rf,        +hT,      1.0]
        ];
        const nCollarPhi = 48;
        const collarGrid = collarProfile.map(([rad, h, outerMask]) => {
          const row = [];
          for (let j = 0; j < nCollarPhi; j++) {
            const deg = (j / nCollarPhi) * 360;
            const a = (deg * Math.PI) / 180;
            const sa = Math.sin(a);
            const coveTuck = smoothstep(0.45, 0.96, sa);
            const rActual = Math.max(outerMask > 0 ? 15.0 : 0, rad - outerMask * 1.15 * coveTuck);
            row.push(kpCollarPt(h, rActual, deg, 1));
          }
          return row;
        });
        addLoftMesh(
          'Hanger_BushingCollar',
          this._buildQuadLoft(THREE, collarGrid, { closedCols: true, autoOutward: false, flipWinding: true, uWireStride: 2, vWireStride: 2 }),
          0xf59e0b
        );

        // =====================================================================
        // 3. PIVOT PIN (Bullet-Tipped Cast Pin Blending Cleanly Inside Pivot Throat)
        // =====================================================================
        const pU = new THREE.Vector3(1, 0, 0);
        const pV = new THREE.Vector3().crossVectors(pivotAxisDir, pU).normalize();
        const pinProfile = [
          [-5.4, 0.06],
          [-5.1, 1.95],
          [-4.2, 3.55],
          [-2.8, 4.30],
          [ 0.0, 4.55],
          [+2.8, 4.82],
          [+4.8, 5.20],
          [+6.8, 5.65]
        ];
        const nPinSegs = 24;
        const pinGrid = pinProfile.map(([tAx, rad]) => {
          const row = [];
          const cy = pivY + pivotAxisDir.y * tAx;
          const cz = pivZ + pivotAxisDir.z * tAx;
          for (let j = 0; j < nPinSegs; j++) {
            const a = (j / nPinSegs) * Math.PI * 2;
            const ca = Math.cos(a), sa = Math.sin(a);
            row.push([
              pU.x * ca * rad + pV.x * sa * rad,
              cy + pU.y * ca * rad + pV.y * sa * rad,
              cz + pU.z * ca * rad + pV.z * sa * rad
            ]);
          }
          return row;
        });
        addLoftMesh(
          'Hanger_PivotPin',
          this._buildQuadLoft(THREE, pinGrid, { closedCols: true, autoOutward: true, uWireStride: 1, vWireStride: 2 }),
          0x34d399
        );
      }

  _buildCleanHangerArmature(THREE, hangerGroup, ctx, mats) {
      const { p, kpCos, kpSin, ringY, ringZ, pivY, pivZ, pivotAxisDir } = ctx;
      const MM = 0.001;
      const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

      const addMesh = (name, geo, wireGeo, wireColor = 0xfacc15) => {
        const mesh = new THREE.Mesh(geo, mats.shade.hanger);
        mesh.name = name;
        mesh.userData.partName = name;
        mesh.userData.cadWireColor = wireColor;
        if (wireGeo) mesh.userData.cadQuadWireGeometry = wireGeo;
        mesh.castShadow = !mats.isGhost;
        mesh.receiveShadow = !mats.isGhost;
        hangerGroup.add(mesh);
        this.meshes.push(mesh);
        return mesh;
      };

      // Per-part live mesh subdivision densities (1=Coarse, 2=Normal, 3=Fine, 4=Ultra)
      const ringDens = clamp(Math.round(Number(p.ringMeshDensity) || 2), 1, 4);
      const axleDens = clamp(Math.round(Number(p.axleMeshDensity) || 2), 1, 4);
      const pinDens  = clamp(Math.round(Number(p.pinMeshDensity)  || 2), 1, 4);

      // =========================================================================
      // 1. ~120° KINGPIN BUSHING RING (Partial Surface of Revolution on Outer Side)
      // =========================================================================
      const arcDeg = clamp(Number(p.kingpinRingArcDeg) || 120, 20, 360);
      const halfArc = arcDeg * 0.5;
      const startDeg = -90 - halfArc;
      const endDeg   = -90 + halfArc;
      const degStepMap = [10, 5, 3, 1.5];
      const nPhiSegs = Math.max(8, Math.round(arcDeg / degStepMap[ringDens - 1]));

      const kpCollarPt = (tOffsetMM, rMM, deg) => {
        const a = (deg * Math.PI) / 180;
        const cy = ringY + tOffsetMM * kpCos;
        const cz = ringZ + tOffsetMM * kpSin;
        const lx = Math.cos(a) * rMM;
        const lf = Math.sin(a) * rMM;
        return [lx, cy - lf * kpSin, cz + lf * kpCos];
      };

      const rOut = p.ringOuterR || 16.5;
      const rIn  = p.ringInnerR || 10.5;
      const hT   = (p.ringThick || 6.6) * 0.5;
      const rCup = 13.3;
      const hCup = 2.35;
      const rf   = 1.45;

      const ringProfile = [
        [rOut - rf,        +hT],
        [rOut - rf * 0.29, +hT - rf * 0.29],
        [rOut,             +hT - rf],
        [rOut,              0.0],
        [rOut,             -hT + rf],
        [rOut - rf * 0.29, -hT + rf * 0.29],
        [rOut - rf,        -hT],
        [rCup + 0.5,       -hT],
        [rCup,             -hCup],
        [rIn + 0.5,        -hCup],
        [rIn,              -hCup + 0.4],
        [rIn,               0.0],
        [rIn,              +hCup - 0.4],
        [rIn + 0.5,        +hCup],
        [rCup,             +hCup],
        [rCup + 0.5,       +hT]
      ];
      const nP = ringProfile.length;

      const positions = [];
      const uvs = [];
      const indices = [];
      const quadSegs = [];

      const pushVert = (ptMM) => {
        const idx = positions.length / 3;
        positions.push(ptMM[0] * MM, ptMM[1] * MM, ptMM[2] * MM);
        uvs.push((ptMM[0] + ptMM[2] * 0.5) * 0.025, (ptMM[1] + ptMM[2] * 0.5) * 0.025);
        return idx;
      };
      const pushSeg = (iA, iB) => {
        quadSegs.push(
          positions[iA * 3], positions[iA * 3 + 1], positions[iA * 3 + 2],
          positions[iB * 3], positions[iB * 3 + 1], positions[iB * 3 + 2]
        );
      };

      const gridIdx = [];
      for (let r = 0; r <= nP; r++) {
        const [rad, h] = ringProfile[r % nP];
        const row = [];
        for (let c = 0; c <= nPhiSegs; c++) {
          const deg = startDeg + ((endDeg - startDeg) * c) / nPhiSegs;
          row.push(pushVert(kpCollarPt(h, rad, deg)));
        }
        gridIdx.push(row);
      }

      for (let r = 0; r < nP; r++) {
        for (let c = 0; c < nPhiSegs; c++) {
          const a0 = gridIdx[r][c];
          const b0 = gridIdx[r + 1][c];
          const b1 = gridIdx[r + 1][c + 1];
          const a1 = gridIdx[r][c + 1];
          indices.push(a0, b1, b0, a0, a1, b1);
        }
      }

      const ringCWireStride = ringDens >= 3 ? 2 : 3;
      for (let r = 0; r < nP; r++) {
        if (r % 2 === 0 || ringDens >= 4) {
          for (let c = 0; c < nPhiSegs; c++) pushSeg(gridIdx[r][c], gridIdx[r][c + 1]);
        }
      }
      for (let c = 0; c <= nPhiSegs; c++) {
        if (c === 0 || c === nPhiSegs || c % ringCWireStride === 0) {
          for (let r = 0; r < nP; r++) pushSeg(gridIdx[r][c], gridIdx[r + 1][c]);
        }
      }

      if (arcDeg < 359) {
        const radMid = (rIn + rOut) * 0.5;
        const addCap = (deg, flipCap) => {
          const cIdx = pushVert(kpCollarPt(0, radMid, deg));
          const rimIdx = ringProfile.map(([rad, h]) => pushVert(kpCollarPt(h, rad, deg)));
          for (let i = 0; i < nP; i++) {
            const iNext = (i + 1) % nP;
            if (!flipCap) indices.push(cIdx, rimIdx[i], rimIdx[iNext]);
            else          indices.push(cIdx, rimIdx[iNext], rimIdx[i]);
            pushSeg(rimIdx[i], rimIdx[iNext]);
          }
        };
        addCap(startDeg, false);
        addCap(endDeg,   true);
      }

      const ringGeo = new THREE.BufferGeometry();
      ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      ringGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      ringGeo.setIndex(indices);
      ringGeo.computeVertexNormals();

      const ringWireGeo = new THREE.BufferGeometry();
      ringWireGeo.setAttribute('position', new THREE.Float32BufferAttribute(quadSegs, 3));

      addMesh('Hanger_KingpinRing120', ringGeo, ringWireGeo, 0xf59e0b);

      // =========================================================================
      // 2. CLEAN REVOLVED AXLE TUBE (Pure Surface of Revolution, Live Density!)
      // =========================================================================
      const axY = p.axleHeight;
      const axZ = p.axleOffsetZ;
      const halfH = p.hangerWidth * 0.5;
      const beamR0 = p.hangerCenterR || 9.10;
      const beamREnd = 7.45;
      const axleR = p.axleRadius;
      const getBeamRAtX = (ax) => {
        if (ax <= 14.0) return beamR0;
        const u = clamp((ax - 14.0) / Math.max(1, halfH - 14.0), 0, 1);
        return beamR0 + (beamREnd - beamR0) * Math.pow(u, 0.92);
      };

      const axialCounts = [4, 7, 14, 24];
      const radialCounts = [16, 32, 48, 64];
      const nAx = axialCounts[axleDens - 1];
      const nTubeSec = radialCounts[axleDens - 1];
      const halfTubeStations = [];
      for (let i = 0; i <= nAx; i++) {
        const x = (i / nAx) * 69.2;
        halfTubeStations.push([x, getBeamRAtX(x)]);
      }
      halfTubeStations.push(
        [69.7, beamREnd - 0.35],
        [halfH, beamREnd - 0.65],
        [halfH, 5.2],
        [halfH, axleR]
      );
      const tubeStations = [
        ...halfTubeStations.slice(1).reverse().map(([x, r]) => [-x, r]),
        ...halfTubeStations
      ];
      const tubeGrid = tubeStations.map(([x, rad]) => {
        const row = [];
        for (let j = 0; j < nTubeSec; j++) {
          const a = (j / nTubeSec) * Math.PI * 2;
          row.push([x, axY + Math.sin(a) * rad, axZ + Math.cos(a) * rad]);
        }
        return row;
      });
      const tubeLoft = this._buildQuadLoft(THREE, tubeGrid, {
        closedCols: true, autoOutward: true, uWireStride: 1, vWireStride: axleDens >= 3 ? 1 : 2
      });
      addMesh('Hanger_AxleTube', tubeLoft.geo, tubeLoft.wireGeo, 0xfacc15);

      // =========================================================================
      // 3. CLEAN REVOLVED PIVOT PIN (Seated in Pivot Cup, Live Density!)
      // =========================================================================
      const pU = new THREE.Vector3(1, 0, 0);
      const pV = new THREE.Vector3().crossVectors(pivotAxisDir, pU).normalize();
      const pinProfile = [
        [-5.4, 0.06],
        [-5.1, 1.95],
        [-4.2, 3.55],
        [-2.8, 4.30],
        [ 0.0, 4.55],
        [+2.8, 4.82],
        [+4.8, 5.20],
        [+6.8, 5.20],
        [+6.8, 0.06]
      ];
      const pinRadialCounts = [12, 24, 36, 48];
      const nPinSegs = pinRadialCounts[pinDens - 1];
      const pinGrid = pinProfile.map(([tAx, rad]) => {
        const row = [];
        const cy = pivY + pivotAxisDir.y * tAx;
        const cz = pivZ + pivotAxisDir.z * tAx;
        for (let j = 0; j < nPinSegs; j++) {
          const a = (j / nPinSegs) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          row.push([
            pU.x * ca * rad + pV.x * sa * rad,
            cy + pU.y * ca * rad + pV.y * sa * rad,
            cz + pU.z * ca * rad + pV.z * sa * rad
          ]);
        }
        return row;
      });
      const pinLoft = this._buildQuadLoft(THREE, pinGrid, {
        closedCols: true, autoOutward: true, uWireStride: 1, vWireStride: pinDens >= 3 ? 1 : 2
      });
      addMesh('Hanger_PivotPin', pinLoft.geo, pinLoft.wireGeo, 0x34d399);
    }
}

globalThis.TruckBlockout = TruckBlockout;
if (typeof module !== 'undefined' && module.exports) {
  module.exports = TruckBlockout;
}