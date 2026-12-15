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
        // Baseplate (mm) — Standard New School footprint
        baseWidth: 55.5,
        baseLength: 76.0,
        baseThick: 6.0,
        baseCornerR: 5.5,
        boltSpacingX: 41.275,
        boltSpacingZ: 53.975,

        // Uniform ~3/4" (19 mm) Raised Baseplate Casting: Kingpin Pedestal & Pivot Tower (mm)
        pivotCupZ: 22.5,
        pivotCupY: 21.0,
        pivotCupRadius: 6.2,
        towerBaseWidth: 21.5,   // Sleek ~3/4"–7/8" base width (narrower than 25.4mm bushings!)
        towerTopWidth: 19.0,    // Uniform 3/4" (19.05 mm) raised spine width front-to-back
        kingpinSeatH: 14.0,

        // Kingpin & Bushings (mm / deg)
        kingpinBaseZ: -18.5,
        kingpinAngleDeg: 10.5,
        kingpinLength: 47.0,
        kingpinRadius: 4.7625,  // 3/8"
        bottomBushingH: 10.5,
        bottomBushingR: 12.7,   // 1.0" OD
        topBushingH: 8.0,
        topBushingRBottom: 12.4,
        topBushingRTop: 9.4,

        // Hanger Bushing Collar Ring (mm)
        ringOuterR: 17.4,
        ringInnerR: 10.5,
        ringThick: 6.6,
        ringOffsetT: 0.0,

        // Smooth Contiguous Hanger, Flying Buttresses & 5/16" Axle (mm)
        axleHeight: 48.0,
        axleOffsetZ: 11.5,
        hangerWidth: 142.0,
        axleLength: 203.2,      // 8.0"
        hangerCenterR: 10.2,
        hangerEndR: 7.4,
        wingSpanX: 58.0,
        axleRadius: 3.96875,    // 5/16"

        // Wheels (mm — crisp circles for now; full surfaced wheels in Step 4)
        wheelDiameter: 58.0,
        wheelWidth: 35.0,
        wheelCenterOffsetX: 90.5,

        // Display modes
        renderMode: 'solid',       // 'lines' | 'ghost' | 'solid'
        showFeatureLines: false,
        wheelStyle: 'rim-circles', // 'two-circles' | 'rim-circles' | 'ghost'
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

    const makeCastAluminum = (hex, roughness = 0.34, metalness = 0.85) => new THREE.MeshStandardMaterial({
      color: hex,
      metalness,
      roughness,
      bumpMap: maps.bump,
      bumpScale: 0.00012,
      transparent: isGhost,
      opacity: shadeOp,
      depthWrite: !isGhost
    });

    const makeSteel = (hex, roughness = 0.24, metalness = 0.90) => new THREE.MeshStandardMaterial({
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
        baseplate: makeCastAluminum(0xc2c8d0, 0.37, 0.83),
        hanger: makeCastAluminum(0xd4d9e0, 0.31, 0.86),
        steel: makeSteel(0x8a93a0, 0.24, 0.92),
        chromeWasher: makeSteel(0xd6dee8, 0.15, 0.96),
        hardware: makeSteel(0x636c78, 0.30, 0.88),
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
          roughness: 0.32,
          clearcoat: 0.35,
          clearcoatRoughness: 0.28,
          transparent: isGhost,
          opacity: shadeOp,
          depthWrite: !isGhost
        }),
        ruckusDecal: new THREE.MeshBasicMaterial({
          map: maps.ruckus,
          transparent: true,
          opacity: isGhost ? 0.35 : 0.82,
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
      const { p, kpCos, kpSin, pivotAxisDir } = ctx;
      const bHalfW = p.baseWidth * 0.5;
      const bHalfL = p.baseLength * 0.5;
      const bT = p.baseThick;
      const cornerR = p.baseCornerR;
      const kpBaseZ = p.kingpinBaseZ;
      const kpSeatH = p.kingpinSeatH;
      const pivZ = p.pivotCupZ;
      const pivY = p.pivotCupY;
      const cupR = p.pivotCupRadius;
      const kpBoreR = p.kingpinRadius + 0.45;

      // Uniform sleek ~3/4" (19 mm top, 21.5 mm base) width uninterrupted front-to-back
      const hwBot = p.towerBaseWidth * 0.5;
      const hwTop = p.towerTopWidth * 0.5;
      const pivDx = pivotAxisDir.x, pivDy = pivotAxisDir.y, pivDz = pivotAxisDir.z;

      const kpTopY = bT + kpSeatH * kpCos;
      const kpTopZ = kpBaseZ + kpSeatH * kpSin;
      const maxTowerH = Math.max(8, Math.max(kpTopY + 3.0, pivY + 2.5) - bT);

      // Exact V-valley ramp geometry matching Image 1's green silhouette:
      // 1) Left slope = exact Kingpin Seat plane (perpendicular to kingpin, parallel to bottom bushing!)
      //    (y - bT)*kpCos + (z - kpBaseZ)*kpSin - kpSeatH <= 0
      //    Notice as z increases (+Z toward center), y decreases cleanly down into the center valley!
      // 2) Right slope = climbs cleanly UP from the valley (zValley, yValley) to Pivot Tower peak (pivPeakZ, pivPeakY)
      const zValley = Math.max(kpTopZ + 11.5, (kpTopZ + pivZ) * 0.52);
      const yValley = bT + (kpSeatH - (zValley - kpBaseZ) * kpSin) / kpCos;
      const pivPeakZ = pivZ + 4.5;
      const pivPeakY = pivY + 2.2;
      const rampDz = Math.max(4.0, pivPeakZ - zValley);
      const rampDy = Math.max(2.0, pivPeakY - yValley);
      const rampLen = Math.sqrt(rampDz * rampDz + rampDy * rampDy);
      // Outward normal of upward-sloping right ramp (pointing up and slightly -Z):
      const rampNy = rampDz / rampLen;
      const rampNz = -rampDy / rampLen;

      // Flush front & back drafted walls rising straight from ±bHalfL
      const endDraft = 0.25;
      const invNormDraft = 1 / Math.sqrt(1 + endDraft * endDraft);

      const baseSDF = (x, y, z) => {
        const ax = Math.abs(x);

        // A) Rounded Beveled Baseplate Flange (y in [0 .. bT])
        const qx = ax - (bHalfW - cornerR);
        const qz = Math.abs(z) - (bHalfL - cornerR);
        const dRect2D = Math.sqrt((qx > 0 ? qx : 0) ** 2 + (qz > 0 ? qz : 0) ** 2) + Math.min(Math.max(qx, qz), 0) - cornerR;
        const dPlateY = Math.abs(y - bT * 0.5) - (bT * 0.5 - 0.9);
        const dxF = dRect2D + 0.9;
        const dFlange = Math.sqrt((dxF > 0 ? dxF : 0) ** 2 + (dPlateY > 0 ? dPlateY : 0) ** 2) + Math.min(Math.max(dxF, dPlateY), 0) - 0.9;

        // B) SINGLE UNIFORM-WIDTH (~3/4") RAISED CENTRAL SPINE FLUSH TO ±bHalfL
        const hAbove = Math.max(0, y - bT);
        const hFrac = Math.min(1, hAbove / maxTowerH);
        const uniformHalfW = hwBot * (1 - hFrac) + hwTop * hFrac;

        const dSideX = ax - uniformHalfW;
        const dBackWall = ((-bHalfL + hAbove * endDraft) - z) * invNormDraft;
        const dFrontWall = (z - (bHalfL - hAbove * endDraft)) * invNormDraft;

        // Pure tilted Kingpin Seat plane (100% parallel to bottom steel washer & red bushing!)
        const dKpSeatPlane = (y - bT) * kpCos + (z - kpBaseZ) * kpSin - kpSeatH;

        // Clean upward-sloping Pivot Ramp climbing from center valley to Pivot Tower peak
        const dPivRampPlane = (y - yValley) * rampNy + (z - zValley) * rampNz;

        // Smooth concave V-valley union: follows tilted Kingpin Seat down into valley, then climbs up to Pivot Tower!
        let dRoof = this._smin(dKpSeatPlane, dPivRampPlane, 3.6);

        // Gently cap the Pivot Tower peak perpendicular to pivot axis
        const dPivTopCap = (y - (pivY + 2.0)) * pivDy + (z - pivZ) * pivDz;
        dRoof = this._smax(dRoof, dPivTopCap, 1.5);

        // Combine side walls, flush drafted end walls, and clean V-valley roof
        let dHousing = this._smax(dSideX, dBackWall, 1.6);
        dHousing = this._smax(dHousing, dFrontWall, 1.6);
        dHousing = this._smax(dHousing, dRoof, 1.3);
        dHousing = this._smax(dHousing, Math.abs(z) - bHalfL, 0.8);

        // Smooth cast fillet into the flat baseplate shelf
        let dBase = this._smin(dFlange, dHousing, 2.0);
        dBase = this._smax(dBase, Math.abs(z) - bHalfL, 0.85);
        dBase = this._smax(dBase, -y, 0.30);

        // C) Subtract Rounded Blind Pivot Cup Pocket (fully enclosed inside Pivot Tower)
        const dCupCavity = this._sdTaperedCapsule(
          ax, y, z,
          0, pivY - 6.8 * pivDy, pivZ - 6.8 * pivDz,
          0, pivY + 6.0 * pivDy, pivZ + 6.0 * pivDz,
          cupR * 0.88, cupR
        );
        dBase = this._smax(dBase, -dCupCavity, 0.65);

        // D) Subtract Kingpin Through-Bore
        const kpy = y - bT;
        const kpz = z - kpBaseZ;
        const kpPerpZ = -kpy * kpSin + kpz * kpCos;
        const kpRad = Math.sqrt(ax * ax + kpPerpZ * kpPerpZ);
        dBase = this._smax(dBase, -(kpRad - kpBoreR), 0.45);

        return dBase;
      };

      const bounds = {
        minX: -bHalfW, maxX: bHalfW,
        minY: 0, maxY: Math.max(kpTopY + 4.5, pivY + 3.5) + 1.0,
        minZ: -bHalfL, maxZ: bHalfL
      };

      const { geo, contourGeo } = this._meshSDFSurfaceNets(
        THREE, baseSDF, bounds, p.voxelPitchMM, mats.showLines, 5
      );

      const holder = new THREE.Group();
      holder.name = 'BaseplateUnifiedCasting';
      if (!mats.isLines) {
        const mesh = new THREE.Mesh(geo, mats.shade.baseplate);
        mesh.name = 'BaseplateUnifiedCasting';
        mesh.castShadow = !mats.isGhost;
        mesh.receiveShadow = !mats.isGhost;
        mesh.userData.partName = 'BaseplateUnifiedCasting';
        holder.add(mesh);
        this.meshes.push(mesh);
      }
      if (mats.showLines && contourGeo) {
        const lines = new THREE.LineSegments(contourGeo, mats.edge.baseplate);
        lines.name = 'BaseplateContours';
        holder.add(lines);
      }
      baseGroup.add(holder);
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

        this.meshes = [];

        const root = new THREE.Group();
        root.name = 'SkateboardTruckRoot';
        root.userData.isRoomPropRoot = true;
        root.userData.roomPropId = 'skateboard_truck';
        root.userData.roomPropLabel = 'Skateboard Truck';

        const asm = new THREE.Group();
        asm.name = 'TruckAssembly';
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
        const pivotStartUnderAxle = new THREE.Vector3(0, axlePos.y - 2.5 * MM, axlePos.z + 0.5 * MM);
        const pivotAxisDir = new THREE.Vector3().subVectors(pivotStartUnderAxle, pivotCupPos).normalize();

        const ringT_mm = this.getComputedRingCenterT();
        const ringT = ringT_mm * MM;
        const ringY_mm = p.baseThick + ringT_mm * kpCos;
        const ringZ_mm = p.kingpinBaseZ + ringT_mm * kpSin;

        const tagLayer = (obj, layerId, wireColor = null) => {
          if (!obj) return;
          obj.traverse((child) => {
            child.userData.cadLayer = layerId;
            if (wireColor !== null) child.userData.cadWireColor = wireColor;
          });
        };

        // ---------------------------------------------------------------------
        // 1. UNIFORM ~3/4" SINGLE-PIECE BASEPLATE CASTING + BOLTS + PIVOT CUP
        // ---------------------------------------------------------------------
        const baseGroup = new THREE.Group();
        baseGroup.name = 'BaseplateGroup';
        asm.add(baseGroup);

        this._buildUnifiedBaseplateSDF(THREE, baseGroup, {
          p, kpAngleRad, kpCos, kpSin, pivotAxisDir
        }, mats);
        tagLayer(baseGroup, 'surfaces', 0x00f2fe);

        if (!mats.isLines) {
          const decalGeo = new THREE.PlaneGeometry(34 * MM, 8.8 * MM);
          [-1, 1].forEach((side) => {
            const stamp = new THREE.Mesh(decalGeo, mats.shade.ruckusDecal);
            stamp.rotation.x = -Math.PI * 0.5;
            stamp.rotation.z = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
            stamp.position.set(side * (bW * 0.5 - 6.8 * MM), bT + 0.20 * MM, 1.5 * MM);
            stamp.name = side > 0 ? 'RuckusStampRight' : 'RuckusStampLeft';
            stamp.userData.cadLayer = 'surfaces';
            stamp.userData.isPickable = false;
            baseGroup.add(stamp);
          });
        }

        const mountHardwareGroup = new THREE.Group();
        mountHardwareGroup.name = 'MountHardwareGroup';
        asm.add(mountHardwareGroup);

        const bx = (p.boltSpacingX * 0.5) * MM;
        const bz = (p.boltSpacingZ * 0.5) * MM;
        const mountBoltR = (4.83 * 0.5) * MM;
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], idx) => {
          const pos = new THREE.Vector3(sx * bx, bT, sz * bz);
          this._addNylocNut(THREE, 9.525, 4.8, pos, new THREE.Vector3(0, 1, 0), `MountNut_${idx + 1}`, mountHardwareGroup, mats);

          const boltGeo = new THREE.CylinderGeometry(mountBoltR, mountBoltR, 6.4 * MM, 12);
          boltGeo.translate(sx * bx, bT + 3.2 * MM, sz * bz);
          this._addPart(THREE, boltGeo, mats.shade.steel, mats.edge.hardware, `MountBolt_${idx + 1}`, mountHardwareGroup, mats, 28);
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
        this._addLathePart(THREE, cupPts, 24, mats.shade.pivotCup, mats.edge.pivotCup, 'PivotCup', mountHardwareGroup, mats, (geo) => {
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pivotAxisDir);
          geo.applyQuaternion(q);
          geo.translate(pivotCupPos.x, pivotCupPos.y, pivotCupPos.z);
        });
        tagLayer(mountHardwareGroup, 'hardware', 0x3fb950);

        // ---------------------------------------------------------------------
        // 2. KINGPIN BOLT + ROUNDED URETHANE BUSHINGS + CUPPED WASHERS + LOCKNUT
        // ---------------------------------------------------------------------
        const kpGroup = new THREE.Group();
        kpGroup.name = 'KingpinGroup';
        kpGroup.position.copy(kpOriginAsm);
        kpGroup.rotation.x = kpAngleRad;
        asm.add(kpGroup);

        const kpLen = p.kingpinLength * MM;
        const kpR = p.kingpinRadius * MM;
        const washerT = 1.6 * MM;

        const kpPts = [
          [0.0001, -1.5 * MM],
          [kpR, -1.5 * MM],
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
        this._addLathePart(THREE, kpPts, 22, mats.shade.steel, mats.edge.hardware, 'KingpinBolt', kpGroup, mats);

        const bwPts = [
          [kpR + 0.4 * MM, kpSeatH],
          [13.4 * MM, kpSeatH],
          [13.9 * MM, kpSeatH + 0.9 * MM],
          [13.6 * MM, kpSeatH + washerT + 0.9 * MM],
          [12.9 * MM, kpSeatH + washerT + 0.9 * MM],
          [12.8 * MM, kpSeatH + washerT],
          [kpR + 0.4 * MM, kpSeatH + washerT]
        ];
        this._addLathePart(THREE, bwPts, 28, mats.shade.chromeWasher, mats.edge.hardware, 'BottomWasher', kpGroup, mats);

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
        this._addLathePart(THREE, botPts, 32, mats.shade.bushing, mats.edge.bushing, 'BottomBushing', kpGroup, mats);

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
        this._addLathePart(THREE, topPts, 32, mats.shade.bushing, mats.edge.bushing, 'TopBushing', kpGroup, mats);

        const twY = topStart + topH;
        const twPts = [
          [kpR + 0.3 * MM, twY - 0.1 * MM],
          [topRT * 0.96, twY - 0.1 * MM],
          [topRT * 1.06, twY - 1.4 * MM],
          [topRT * 1.14, twY - 1.1 * MM],
          [topRT * 1.04, twY + 1.1 * MM],
          [kpR + 0.3 * MM, twY + 1.8 * MM]
        ];
        this._addLathePart(THREE, twPts, 28, mats.shade.chromeWasher, mats.edge.hardware, 'TopCuppedWasher', kpGroup, mats);

        this._addNylocNut(
          THREE, 14.29, 7.6,
          new THREE.Vector3(0, twY + 1.8 * MM, 0),
          new THREE.Vector3(0, 1, 0),
          'KingpinLocknut', kpGroup, mats
        );
        tagLayer(kpGroup, 'hardware', 0xff5e7e);

        // ---------------------------------------------------------------------
        // 3. UNIFIED HANGER CASTING + 5/16" AXLE & NUTS
        // ---------------------------------------------------------------------
        const hangerGroup = new THREE.Group();
        hangerGroup.name = 'HangerGroup';
        asm.add(hangerGroup);

        this._buildUnifiedHangerSDF(THREE, hangerGroup, {
          p, kpCos, kpSin, ringY: ringY_mm, ringZ: ringZ_mm,
          pivZ: p.pivotCupZ, pivY: p.pivotCupY, pivotAxisDir
        }, mats);
        tagLayer(hangerGroup, 'surfaces', 0xfacc15);

        const axleHardwareGroup = new THREE.Group();
        axleHardwareGroup.name = 'AxleHardwareGroup';
        asm.add(axleHardwareGroup);

        const halfHanger = (p.hangerWidth * 0.5) * MM;
        const halfAxle = (p.axleLength * 0.5) * MM;
        const axleGeo = new THREE.CylinderGeometry(p.axleRadius * MM, p.axleRadius * MM, p.axleLength * MM, 20);
        axleGeo.rotateZ(Math.PI * 0.5);
        axleGeo.translate(axlePos.x, axlePos.y, axlePos.z);
        this._addPart(THREE, axleGeo, mats.shade.steel, mats.edge.hardware, 'AxleRod_5_16', axleHardwareGroup, mats, 25);

        const nutX = Math.min((p.wheelCenterOffsetX + p.wheelWidth * 0.5 + 1.0) * MM, halfAxle - 3.2 * MM);
        [-1, 1].forEach((side) => {
          const srGeo = new THREE.CylinderGeometry(6.0 * MM, 6.0 * MM, 0.9 * MM, 18);
          srGeo.rotateZ(Math.PI * 0.5);
          srGeo.translate(side * (halfHanger + 0.5 * MM), axlePos.y, axlePos.z);
          this._addPart(THREE, srGeo, mats.shade.chromeWasher, mats.edge.hardware, side < 0 ? 'SpeedRingLeft' : 'SpeedRingRight', axleHardwareGroup, mats, 24);

          this._addNylocNut(
            THREE, 12.7, 6.4,
            new THREE.Vector3(side * (nutX - 3.0 * MM), axlePos.y, axlePos.z),
            new THREE.Vector3(side, 0, 0),
            side < 0 ? 'AxleNutLeft' : 'AxleNutRight',
            axleHardwareGroup, mats
          );
        });
        tagLayer(axleHardwareGroup, 'hardware', 0xe6edf3);

        // ---------------------------------------------------------------------
        // 4. GUIDES LAYER (Wheels + Optional Deck Footprint)
        // ---------------------------------------------------------------------
        const wheelsGroup = new THREE.Group();
        wheelsGroup.name = 'WheelsBlockoutGroup';
        asm.add(wheelsGroup);

        const wRadius = (p.wheelDiameter * 0.5) * MM;
        const wWidth = p.wheelWidth * MM;
        const wOffsetX = p.wheelCenterOffsetX * MM;

        [-1, 1].forEach((side) => {
          const cx = side * wOffsetX;
          const sideLabel = side < 0 ? 'Left' : 'Right';

          if (p.wheelStyle === 'two-circles') {
            const ring = this._makeCircleLine(THREE, wRadius, 72, mats.edge.wheel);
            ring.position.set(cx, axlePos.y, axlePos.z);
            ring.name = `WheelCircle_${sideLabel}`;
            wheelsGroup.add(ring);
          } else {
            const innerX = cx - side * (wWidth * 0.5);
            const outerX = cx + side * (wWidth * 0.5);

            const outerCircle = this._makeCircleLine(THREE, wRadius, 72, mats.edge.wheel);
            outerCircle.position.set(outerX, axlePos.y, axlePos.z);
            outerCircle.name = `WheelOuterCircle_${sideLabel}`;
            wheelsGroup.add(outerCircle);

            const innerCircle = this._makeCircleLine(THREE, wRadius, 72, mats.edge.wheel);
            innerCircle.position.set(innerX, axlePos.y, axlePos.z);
            innerCircle.name = `WheelInnerCircle_${sideLabel}`;
            wheelsGroup.add(innerCircle);

            const tiePts = [];
            for (let k = 0; k < 4; k++) {
              const ang = (k * Math.PI) / 2;
              const dy = Math.sin(ang) * wRadius;
              const dz = Math.cos(ang) * wRadius;
              tiePts.push(
                new THREE.Vector3(innerX, axlePos.y + dy, axlePos.z + dz),
                new THREE.Vector3(outerX, axlePos.y + dy, axlePos.z + dz)
              );
            }
            const tieLines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tiePts), mats.edge.wheelMinor);
            tieLines.name = `WheelWidthLines_${sideLabel}`;
            wheelsGroup.add(tieLines);

            if (p.wheelStyle === 'ghost') {
              const ghostGeo = new THREE.CylinderGeometry(wRadius, wRadius, wWidth, 40);
              ghostGeo.rotateZ(Math.PI * 0.5);
              const ghostMesh = new THREE.Mesh(ghostGeo, mats.shade.wheelGhost);
              ghostMesh.position.set(cx, axlePos.y, axlePos.z);
              ghostMesh.name = `WheelGhost_${sideLabel}`;
              wheelsGroup.add(ghostMesh);
            }
          }
        });
        tagLayer(wheelsGroup, 'guides', 0x58a6ff);

        if (p.showDeckGuide) {
          const halfW = (203.2 * 0.5) * MM;
          const noseStraightZ = 92 * MM;
          const noseTipZ = 188 * MM;
          const tailCutZ = -140 * MM;

          const pts = [];
          pts.push(new THREE.Vector3(-halfW, -0.5 * MM, tailCutZ));
          pts.push(new THREE.Vector3(-halfW, -0.5 * MM, noseStraightZ));
          const segs = 28;
          for (let i = 0; i <= segs; i++) {
            const ang = Math.PI - (i / segs) * Math.PI;
            pts.push(new THREE.Vector3(
              Math.cos(ang) * halfW,
              -0.5 * MM,
              noseStraightZ + Math.sin(ang) * (noseTipZ - noseStraightZ)
            ));
          }
          pts.push(new THREE.Vector3(halfW, -0.5 * MM, tailCutZ));
          pts.push(new THREE.Vector3(-halfW, -0.5 * MM, tailCutZ));

          const outline = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mats.edge.deck);
          outline.name = 'DeckFootprintGuide';
          outline.userData.cadLayer = 'guides';
          asm.add(outline);

          if (!mats.isLines) {
            const dShape = new THREE.Shape();
            pts.forEach((pt, idx) => {
              if (idx === 0) dShape.moveTo(pt.x, pt.z);
              else dShape.lineTo(pt.x, pt.z);
            });
            const dGeo = new THREE.ShapeGeometry(dShape);
            dGeo.rotateX(Math.PI * 0.5);
            const dFill = new THREE.Mesh(dGeo, mats.deckFill);
            dFill.position.y = -0.6 * MM;
            dFill.name = 'DeckFootprintPlane';
            dFill.userData.cadLayer = 'guides';
            dFill.userData.isPickable = false;
            asm.add(dFill);
          }
        }

        if (!p.flippedForPhoto) {
          const totalHeight = (p.axleHeight + p.wheelDiameter * 0.5) * MM;
          asm.rotation.z = Math.PI;
          asm.position.y = totalHeight;
        }

        if (opts.scale !== undefined) {
          root.scale.setScalar(opts.scale);
        }

        root.userData.getSnapPoints = () => this.getSnapPoints(THREE);
        root.userData.getLayerSpecs = () => TruckBlockout.getLayerSpecs();

        this.rootGroup = root;
        return root;
      }
  getSnapPoints(THREE) {
        if (!this.assemblyGroup || !THREE) return [];
        this.assemblyGroup.updateMatrixWorld(true);

        const MM = 0.001;
        const p = this.params;
        const bW = p.baseWidth * MM;
        const bL = p.baseLength * MM;
        const bHalfL = p.baseLength * 0.5;
        const bT = p.baseThick * MM;
        const kpAngleRad = (p.kingpinAngleDeg * Math.PI) / 180;
        const kpCos = Math.cos(kpAngleRad);
        const kpSin = Math.sin(kpAngleRad);
        const kpBaseZ = p.kingpinBaseZ * MM;
        const kpLen = p.kingpinLength * MM;
        const kpSeatH = p.kingpinSeatH * MM;
        const ringT_mm = this.getComputedRingCenterT();
        const ringT = ringT_mm * MM;
        const ringY_mm = p.baseThick + ringT_mm * kpCos;
        const ringZ_mm = p.kingpinBaseZ + ringT_mm * kpSin;
        const axleY = p.axleHeight * MM;
        const axleZ = p.axleOffsetZ * MM;
        const halfHanger = (p.hangerWidth * 0.5) * MM;
        const halfAxle = (p.axleLength * 0.5) * MM;
        const bx = (p.boltSpacingX * 0.5) * MM;
        const bz = (p.boltSpacingZ * 0.5) * MM;

        const pivZ = p.pivotCupZ;
        const pivY = p.pivotCupY;
        const pivotCupPos = new THREE.Vector3(0, pivY * MM, pivZ * MM);
        const pivotStartUnderAxle = new THREE.Vector3(0, axleY - 2.5 * MM, axleZ + 0.5 * MM);
        const pivotAxisDir = new THREE.Vector3().subVectors(pivotStartUnderAxle, pivotCupPos).normalize();

        const kpTopY = p.baseThick + p.kingpinSeatH * kpCos;
        const kpTopZ = p.kingpinBaseZ + p.kingpinSeatH * kpSin;
        const zValley = Math.max(kpTopZ + 11.5, (kpTopZ + pivZ) * 0.52);
        const yValley = p.baseThick + (p.kingpinSeatH - (zValley - p.kingpinBaseZ) * kpSin) / kpCos;
        const pivPeakZ = pivZ + 4.5;
        const pivPeakY = pivY + 2.2;

        const pivTipY = pivY - 5.2 * pivotAxisDir.y;
        const pivTipZ = pivZ - 5.2 * pivotAxisDir.z;
        const pivNeckY = pivY + 3.2;
        const pivNeckZ = pivZ + 0.2;
        const pfTopY = p.axleHeight - 0.5;
        const pfTopZ = p.axleOffsetZ + p.hangerCenterR * 0.88;
        const pfBotY = pivNeckY;
        const pfBotZ = pivNeckZ + 4.8;

        const washerT = 1.6;
        const botStartMM = p.kingpinSeatH + washerT;
        const topStartMM = ringT_mm + p.ringThick * 0.5 * 0.55;
        const topWasherMM = topStartMM + p.topBushingH;

        const toW = (x, y, z) => {
          const v = new THREE.Vector3(x, y, z).applyMatrix4(this.assemblyGroup.matrixWorld);
          return [v.x, v.y, v.z];
        };
        const toWmm = (xmm, ymm, zmm) => toW(xmm * MM, ymm * MM, zmm * MM);

        const kpPt = (t) => toW(0, bT + t * kpCos, kpBaseZ + t * kpSin);
        const kpOffMM = (tMM, fwdMM) => toWmm(
          0,
          p.baseThick + tMM * kpCos - fwdMM * kpSin,
          p.kingpinBaseZ + tMM * kpSin + fwdMM * kpCos
        );

        const pts = [
          // --- X = 0 MIDLINE LANDMARKS (Baseplate & Spine) ---
          { label: 'Midline Base Origin', kind: 'midline', onMidline: true, point: toW(0, 0, 0) },
          { label: 'Midline Base Top Center', kind: 'midline', onMidline: true, point: toW(0, bT, 0) },
          { label: 'Midline Base Rear Bottom', kind: 'midline', onMidline: true, point: toWmm(0, 0, -bHalfL) },
          { label: 'Midline Base Rear Top', kind: 'midline', onMidline: true, point: toWmm(0, p.baseThick, -bHalfL) },
          { label: 'Midline Base Front Bottom', kind: 'midline', onMidline: true, point: toWmm(0, 0, bHalfL) },
          { label: 'Midline Base Front Top', kind: 'midline', onMidline: true, point: toWmm(0, p.baseThick, bHalfL) },
          { label: 'Midline Spine Valley Bottom', kind: 'midline', onMidline: true, point: toWmm(0, yValley, zValley) },
          { label: 'Midline Pivot Tower Peak', kind: 'midline', onMidline: true, point: toWmm(0, pivPeakY, pivPeakZ) },
          { label: 'Midline Pivot Cup Center', kind: 'midline', onMidline: true, point: toWmm(0, pivY, pivZ) },
          { label: 'Midline Pivot Cup Bottom', kind: 'midline', onMidline: true, point: toWmm(0, pivY - 6.0 * pivotAxisDir.y, pivZ - 6.0 * pivotAxisDir.z) },

          // --- X = 0 MIDLINE LANDMARKS (Kingpin, Washers, Bushings, Collar) ---
          { label: 'Midline Kingpin Base', kind: 'midline', onMidline: true, point: kpPt(0) },
          { label: 'Midline Kingpin Seat Center', kind: 'midline', onMidline: true, point: kpPt(kpSeatH) },
          { label: 'Midline Kingpin Seat Back', kind: 'midline', onMidline: true, point: kpOffMM(p.kingpinSeatH, -11.0) },
          { label: 'Midline Kingpin Seat Front', kind: 'midline', onMidline: true, point: kpOffMM(p.kingpinSeatH, 11.0) },
          { label: 'Midline Bottom Bushing Mid', kind: 'midline', onMidline: true, point: kpOffMM(botStartMM + p.bottomBushingH * 0.5, 0) },
          { label: 'Midline Bottom Bushing Back', kind: 'midline', onMidline: true, point: kpOffMM(botStartMM + p.bottomBushingH * 0.5, -p.bottomBushingR) },
          { label: 'Midline Bottom Bushing Front', kind: 'midline', onMidline: true, point: kpOffMM(botStartMM + p.bottomBushingH * 0.5, p.bottomBushingR) },
          { label: 'Midline Collar Ring Center', kind: 'midline', onMidline: true, point: kpPt(ringT) },
          { label: 'Midline Collar Ring Back Rim', kind: 'midline', onMidline: true, point: kpOffMM(ringT_mm, -p.ringOuterR) },
          { label: 'Midline Collar Ring Front Rim', kind: 'midline', onMidline: true, point: kpOffMM(ringT_mm, p.ringOuterR) },
          { label: 'Midline Top Bushing Mid', kind: 'midline', onMidline: true, point: kpOffMM(topStartMM + p.topBushingH * 0.5, 0) },
          { label: 'Midline Top Washer Center', kind: 'midline', onMidline: true, point: kpOffMM(topWasherMM, 0) },
          { label: 'Midline Kingpin Top Tip', kind: 'midline', onMidline: true, point: kpPt(kpLen) },

          // --- X = 0 MIDLINE LANDMARKS (Hanger, Throat, Arch, Axle) ---
          { label: 'Midline Axle Center', kind: 'midline', onMidline: true, point: toW(0, axleY, axleZ) },
          { label: 'Midline Hanger Top Crown', kind: 'midline', onMidline: true, point: toWmm(0, p.axleHeight + p.hangerCenterR - 0.45, p.axleOffsetZ) },
          { label: 'Midline Hanger Back', kind: 'midline', onMidline: true, point: toWmm(0, p.axleHeight, p.axleOffsetZ - p.hangerCenterR) },
          { label: 'Midline Pivot Throat Top', kind: 'midline', onMidline: true, point: toWmm(0, pfTopY, pfTopZ) },
          { label: 'Midline Pivot Throat Mid', kind: 'midline', onMidline: true, point: toWmm(0, (pfTopY + pfBotY) * 0.5, (pfTopZ + pfBotZ) * 0.5) },
          { label: 'Midline Pivot Throat Base', kind: 'midline', onMidline: true, point: toWmm(0, pfBotY, pfBotZ) },
          { label: 'Midline Pivot Pin Tip', kind: 'midline', onMidline: true, point: toWmm(0, pivTipY, pivTipZ) },
          { label: 'Midline Arch Underside', kind: 'midline', onMidline: true, point: toWmm(0, (ringY_mm + 1.0 + pivNeckY + 5.5) * 0.5, (ringZ_mm + 13.5 + pivNeckZ - 4.5) * 0.5) },

          // --- LATERAL AXLE, HANGER, WING, BOLT, CORNER & WHEEL LANDMARKS ---
          { label: 'Axle Left Tip', kind: 'axle', point: toW(-halfAxle, axleY, axleZ) },
          { label: 'Axle Right Tip', kind: 'axle', point: toW(halfAxle, axleY, axleZ) },
          { label: 'Hanger Left Shoulder', kind: 'hanger', point: toW(-halfHanger, axleY, axleZ) },
          { label: 'Hanger Right Shoulder', kind: 'hanger', point: toW(halfHanger, axleY, axleZ) },
          { label: 'Hanger Left Shoulder Top', kind: 'hanger', point: toWmm(-p.hangerWidth * 0.5, p.axleHeight + p.hangerEndR * 0.8, p.axleOffsetZ) },
          { label: 'Hanger Right Shoulder Top', kind: 'hanger', point: toWmm(p.hangerWidth * 0.5, p.axleHeight + p.hangerEndR * 0.8, p.axleOffsetZ) },
          { label: 'Wing Buttress Left', kind: 'hanger', point: toWmm(-p.wingSpanX, p.axleHeight, p.axleOffsetZ) },
          { label: 'Wing Buttress Right', kind: 'hanger', point: toWmm(p.wingSpanX, p.axleHeight, p.axleOffsetZ) },
          { label: 'Wheel Center Left', kind: 'wheel', point: toWmm(-p.wheelCenterOffsetX, p.axleHeight, p.axleOffsetZ) },
          { label: 'Wheel Center Right', kind: 'wheel', point: toWmm(p.wheelCenterOffsetX, p.axleHeight, p.axleOffsetZ) },
          { label: 'Mount Bolt FL', kind: 'bolt', point: toW(-bx, bT, bz) },
          { label: 'Mount Bolt FR', kind: 'bolt', point: toW(bx, bT, bz) },
          { label: 'Mount Bolt RL', kind: 'bolt', point: toW(-bx, bT, -bz) },
          { label: 'Mount Bolt RR', kind: 'bolt', point: toW(bx, bT, -bz) },
          { label: 'Baseplate Corner FL', kind: 'corner', point: toW(-bW * 0.5, bT, bL * 0.5) },
          { label: 'Baseplate Corner FR', kind: 'corner', point: toW(bW * 0.5, bT, bL * 0.5) },
          { label: 'Baseplate Corner RL', kind: 'corner', point: toW(-bW * 0.5, bT, -bL * 0.5) },
          { label: 'Baseplate Corner RR', kind: 'corner', point: toW(bW * 0.5, bT, -bL * 0.5) }
        ];

        return pts;
      }

  static getLayerSpecs() {
      return [
        { id: 'surfaces', label: 'Outer Surfaces', mode: 'solid', opacity: 1.0, visible: true, wireColor: 0x00f2fe, allowMode: true },
        { id: 'hardware', label: 'Hardware & Bushings', mode: 'solid', opacity: 1.0, visible: true, wireColor: 0xff5e7e, allowMode: true },
        { id: 'guides', label: 'Wheels & Deck', mode: 'solid', opacity: 1.0, visible: true, wireColor: 0x58a6ff, allowMode: false }
      ];
    }
  _buildMidlineAndConstruction(THREE, asm, ctx) {
      const { p, kpCos, kpSin, kpOriginAsm, kpAxisVec, pivotCupPos, pivotStartUnderAxle, pivotAxisDir, ringT_mm, ringY_mm, ringZ_mm } = ctx;
      const MM = 0.001;
      const bHalfL = p.baseLength * 0.5;
      const bT = p.baseThick;
      const kpBaseZ = p.kingpinBaseZ;
      const kpSeatH = p.kingpinSeatH;
      const kpLen = p.kingpinLength;
      const pivZ = p.pivotCupZ;
      const pivY = p.pivotCupY;

      const kpTopY = bT + kpSeatH * kpCos;
      const kpTopZ = kpBaseZ + kpSeatH * kpSin;
      const zValley = Math.max(kpTopZ + 11.5, (kpTopZ + pivZ) * 0.52);
      const yValley = bT + (kpSeatH - (zValley - kpBaseZ) * kpSin) / kpCos;
      const pivPeakZ = pivZ + 4.5;
      const pivPeakY = pivY + 2.2;

      const midGroup = new THREE.Group();
      midGroup.name = 'MidlineConstructionGroup';
      midGroup.userData.cadLayer = 'midline';
      asm.add(midGroup);

      const makeLine = (ptsArr, hex, opacity = 0.95, name = 'MidlineCurve', layer = 'midline', pickable = true) => {
        const vecs = ptsArr.map(([x, y, z]) => new THREE.Vector3(x * MM, y * MM, z * MM));
        const geo = new THREE.BufferGeometry().setFromPoints(vecs);
        const mat = new THREE.LineBasicMaterial({ color: hex, transparent: opacity < 1, opacity });
        const ln = new THREE.Line(geo, mat);
        ln.name = name;
        ln.userData.cadLayer = layer;
        ln.userData.partName = name;
        ln.userData.isPickable = pickable;
        return ln;
      };

      const spineProfilePts = [
        [0, 0, -bHalfL],
        [0, bT, -bHalfL],
        [0, kpTopY, kpTopZ - 11.0],
        [0, kpTopY, kpTopZ],
        [0, yValley, zValley],
        [0, pivPeakY, pivPeakZ],
        [0, bT, bHalfL],
        [0, 0, bHalfL],
        [0, 0, -bHalfL]
      ];
      midGroup.add(makeLine(spineProfilePts, 0x00ffaa, 0.96, 'MidlineSpineProfile', 'midline', true));

      const axleY = p.axleHeight;
      const axleZ = p.axleOffsetZ;
      const cR = p.hangerCenterR;
      const pivTipY = pivY - 5.2 * pivotAxisDir.y;
      const pivTipZ = pivZ - 5.2 * pivotAxisDir.z;
      const pivNeckY = pivY + 3.2;
      const pivNeckZ = pivZ + 0.2;
      const pfTopY = axleY - 0.5;
      const pfTopZ = axleZ + cR * 0.88;
      const pfBotY = pivNeckY;
      const pfBotZ = pivNeckZ + 4.8;
      const collarBackY = ringY_mm + p.ringOuterR * kpSin;
      const collarBackZ = ringZ_mm - p.ringOuterR * kpCos;
      const collarFrontY = ringY_mm - p.ringOuterR * kpSin;
      const collarFrontZ = ringZ_mm + p.ringOuterR * kpCos;

      const hangerMidPts = [
        [0, axleY + cR - 0.45, axleZ],
        [0, pfTopY, pfTopZ],
        [0, pfBotY, pfBotZ],
        [0, pivTipY, pivTipZ],
        [0, pivNeckY + 5.5, pivNeckZ - 4.5],
        [0, ringY_mm + 1.0, ringZ_mm + 13.5],
        [0, collarFrontY, collarFrontZ],
        [0, collarBackY, collarBackZ],
        [0, axleY, axleZ - cR],
        [0, axleY + cR - 0.45, axleZ]
      ];
      midGroup.add(makeLine(hangerMidPts, 0xfde047, 0.94, 'MidlineHangerProfile', 'midline', true));

      const frameH = p.axleHeight + p.wheelDiameter * 0.5 + 8;
      const frameZ0 = -bHalfL - 10;
      const frameZ1 = bHalfL + 10;
      midGroup.add(makeLine([
        [0, 0, frameZ0], [0, 0, frameZ1],
        [0, frameH, frameZ1], [0, frameH, frameZ0], [0, 0, frameZ0]
      ], 0x2dd4bf, 0.34, 'MidlinePlaneFrame', 'midline', false));

      const constGroup = new THREE.Group();
      constGroup.name = 'TruckConstructionGroup';
      constGroup.userData.cadLayer = 'construction';
      asm.add(constGroup);

      const kpA = kpOriginAsm.clone().addScaledVector(kpAxisVec, -8 * MM);
      const kpB = kpOriginAsm.clone().addScaledVector(kpAxisVec, (kpLen + 12) * MM);
      const pivA = pivotCupPos.clone().addScaledVector(pivotAxisDir, -16 * MM);
      const pivB = pivotStartUnderAxle.clone().addScaledVector(pivotAxisDir, +14 * MM);
      const halfAxle = (p.axleLength * 0.5 + 8) * MM;

      const axisPts = [
        kpA, kpB,
        pivA, pivB,
        new THREE.Vector3(-halfAxle, axleY * MM, axleZ * MM),
        new THREE.Vector3(halfAxle, axleY * MM, axleZ * MM)
      ];
      const axisGeo = new THREE.BufferGeometry().setFromPoints(axisPts);
      const axisMat = new THREE.LineBasicMaterial({ color: 0xff9f43, transparent: true, opacity: 0.92 });
      const axisLines = new THREE.LineSegments(axisGeo, axisMat);
      axisLines.name = 'ConstructionAxes';
      axisLines.userData.cadLayer = 'construction';
      axisLines.userData.partName = 'ConstructionAxes';
      constGroup.add(axisLines);

      const addKpRing = (tMM, rMM, colorHex, name) => {
        const segs = 48;
        const pts = [];
        const cx = 0;
        const cy = (bT + tMM * kpCos) * MM;
        const cz = (kpBaseZ + tMM * kpSin) * MM;
        const r = rMM * MM;
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const lx = Math.cos(a) * r;
          const lf = Math.sin(a) * r;
          pts.push(new THREE.Vector3(
            cx + lx,
            cy - lf * kpSin,
            cz + lf * kpCos
          ));
        }
        const ln = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72 })
        );
        ln.name = name;
        ln.userData.cadLayer = 'construction';
        ln.userData.partName = name;
        constGroup.add(ln);
      };

      addKpRing(kpSeatH, p.bottomBushingR, 0x38bdf8, 'ConstructionKingpinSeatRing');
      addKpRing(ringT_mm, p.ringOuterR, 0xfacc15, 'ConstructionCollarOuterRing');
    }
}

globalThis.TruckBlockout = TruckBlockout;
if (typeof module !== 'undefined' && module.exports) {
  module.exports = TruckBlockout;
}