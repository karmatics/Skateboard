/**
 * PlasmaShowreel — Choreographed Plasma Sparkle, Real Truck Steering & Deep EDM Synth Bass Showreel
 * -------------------------------------------------------------------------------------------------
 * 5-act CAD showcase + real-time skateboard truck steering around the true Pivot <-> Bushing Collar
 * axis + procedural Web Audio API deep fat EDM Reese synth bass, sidechain kick & stereo sparkle plucks!
 */
class PlasmaShowreel {
  constructor(skateboardApp) {
    this.sk = skateboardApp;
    this.active = false;
    this.elapsed = 0;
    this.fxGroup = null;
    this._lights = [];
    this._particles = null;
    this._particleData = [];
    this._scanRing = null;
    this._kpRing = null;
    this._sparkTrails = [];
    this._bannerEl = null;
    this._savedState = null;
    this._lastAct = -1;
    this._escHandler = null;
    this._onStopCallback = null;

    // Web Audio EDM Bass & Plasma Synth state
    this._audioCtx = null;
    this._masterGain = null;
    this._bassFilter = null;
    this._bassGain = null;
    this._bassOscSub = null;
    this._bassOscSaw1 = null;
    this._bassOscSaw2 = null;
    this._delayIn = null;
    this._stepTimer = null;
    this._stepIdx = 0;
  }

  _makeGlowTexture(THREE) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.22, 'rgba(210,250,255,0.92)');
    g.addColorStop(0.55, 'rgba(0,210,255,0.34)');
    g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  // =========================================================================
  // DEEP FAT EDM SYNTH BASS + SPACE SPARKLE AUDIO ENGINE (Pure Web Audio API)
  // =========================================================================
  _startAudio() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this._audioCtx = ctx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});

      const now = ctx.currentTime;

      // Master Glue Compressor + Warm Soft-Clip Saturation + Fade-In Master Gain
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-16, now);
      comp.knee.setValueAtTime(18, now);
      comp.ratio.setValueAtTime(5, now);
      comp.attack.setValueAtTime(0.005, now);
      comp.release.setValueAtTime(0.16, now);

      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) {
        const x = (i * 2) / 1024 - 1;
        curve[i] = Math.tanh(x * 1.45);
      }
      shaper.curve = curve;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(0.42, now + 0.7);
      this._masterGain = master;

      shaper.connect(comp);
      comp.connect(master);
      master.connect(ctx.destination);

      // Stereo Space Feedback Delay (dotted 8th at 120 BPM = 0.375s!)
      const delayIn = ctx.createGain();
      delayIn.gain.value = 0.55;
      const delayNode = ctx.createDelay(1.0);
      delayNode.delayTime.value = 0.375;
      const delayFB = ctx.createGain();
      delayFB.gain.value = 0.44;
      const delayLP = ctx.createBiquadFilter();
      delayLP.type = 'lowpass';
      delayLP.frequency.value = 2400;

      delayIn.connect(delayNode);
      delayNode.connect(delayLP);
      delayLP.connect(delayFB);
      delayFB.connect(delayNode);
      delayLP.connect(shaper);
      this._delayIn = delayIn;

      // DEEP FAT REESE + SUB SYNTH BASS BUS
      const bassLP = ctx.createBiquadFilter();
      bassLP.type = 'lowpass';
      bassLP.frequency.setValueAtTime(220, now);
      bassLP.Q.setValueAtTime(5.2, now);
      this._bassFilter = bassLP;

      const bassGain = ctx.createGain();
      bassGain.gain.setValueAtTime(0.32, now);
      this._bassGain = bassGain;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.65;
      const sawGain = ctx.createGain();
      sawGain.gain.value = 0.34;

      const oscSub = ctx.createOscillator();
      oscSub.type = 'sine';
      oscSub.frequency.setValueAtTime(36.71, now); // D1 deep sub!

      const oscSaw1 = ctx.createOscillator();
      oscSaw1.type = 'sawtooth';
      oscSaw1.frequency.setValueAtTime(73.42, now); // D2 fat unison
      oscSaw1.detune.setValueAtTime(-10, now);

      const oscSaw2 = ctx.createOscillator();
      oscSaw2.type = 'sawtooth';
      oscSaw2.frequency.setValueAtTime(73.42, now);
      oscSaw2.detune.setValueAtTime(+10, now);

      oscSub.connect(subGain);
      subGain.connect(bassGain);
      oscSaw1.connect(sawGain);
      oscSaw2.connect(sawGain);
      sawGain.connect(bassLP);
      bassLP.connect(bassGain);
      bassGain.connect(shaper);

      oscSub.start(now);
      oscSaw1.start(now);
      oscSaw2.start(now);
      this._bassOscSub = oscSub;
      this._bassOscSaw1 = oscSaw1;
      this._bassOscSaw2 = oscSaw2;

      // 120 BPM 16th-note EDM groove sequencer (125 ms per step)
      // Chord progression: Dm -> F -> G -> C (D1=36.71, F1=43.65, G1=49.00, C1=32.70)
      const bassRoots = [36.71, 36.71, 43.65, 49.00, 36.71, 36.71, 32.70, 43.65];
      const sparkleNotes = [293.66, 349.23, 392.00, 440.00, 523.25, 587.33, 659.25, 698.46, 880.00];
      const sparklePattern = [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1];

      this._stepIdx = 0;
      const tickStep = () => {
        if (!this.active || !this._audioCtx) return;
        const t = this._audioCtx.currentTime;
        const step = this._stepIdx++;
        const bar = Math.floor(step / 16) % bassRoots.length;
        const stepInBar = step % 16;

        // Glide bass root cleanly on bar boundaries
        const rootHz = bassRoots[bar];
        const glideT = 0.09;
        this._bassOscSub.frequency.setTargetAtTime(rootHz, t, glideT);
        this._bassOscSaw1.frequency.setTargetAtTime(rootHz * 2, t, glideT);
        this._bassOscSaw2.frequency.setTargetAtTime(rootHz * 2, t, glideT);

        // 4-on-the-floor deep EDM Kick + sidechain bass ducking!
        if (stepInBar % 4 === 0) {
          this._playKick(t);
          if (this._bassGain) {
            this._bassGain.gain.cancelScheduledValues(t);
            this._bassGain.gain.setValueAtTime(0.11, t);
            this._bassGain.gain.exponentialRampToValueAtTime(0.36, t + 0.19);
          }
        }

        // Crisp filtered offbeat hi-hat shimmer
        if (stepInBar % 4 === 2) {
          this._playHiHat(t, 0.055);
        } else if (stepInBar % 2 === 1) {
          this._playHiHat(t, 0.022);
        }

        // Crystalline plasma sparkle arpeggio notes fed into stereo delay
        if (sparklePattern[stepInBar]) {
          const noteIdx = (step * 3 + bar * 2) % sparkleNotes.length;
          const oct = (step % 7 === 0) ? 2 : 1;
          this._playSparklePluck(t, sparkleNotes[noteIdx] * oct, 0.075);
        }
      };

      tickStep();
      this._stepTimer = setInterval(tickStep, 125); // 120 BPM 16th-note pulse
    } catch (e) {
      console.warn('[PlasmaShowreel] Audio init skipped:', e.message);
    }
  }

  _playKick(t) {
    const ctx = this._audioCtx;
    if (!ctx || !this._masterGain) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(142, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.085);
    g.gain.setValueAtTime(0.52, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g);
    g.connect(this._masterGain);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  _playHiHat(t, amp = 0.04) {
    const ctx = this._audioCtx;
    if (!ctx || !this._masterGain) return;
    const len = Math.floor(ctx.sampleRate * 0.045);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    src.connect(hp);
    hp.connect(g);
    g.connect(this._masterGain);
    src.start(t);
  }

  _playSparklePluck(t, freq, amp = 0.07) {
    const ctx = this._audioCtx;
    if (!ctx || !this._masterGain) return;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0, t);

    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(3600, t);
    filt.frequency.exponentialRampToValueAtTime(700, t + 0.28);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);

    osc.connect(filt);
    osc2.connect(filt);
    filt.connect(g);
    g.connect(this._masterGain);
    if (this._delayIn) g.connect(this._delayIn);

    osc.start(t);
    osc2.start(t);
    osc.stop(t + 0.36);
    osc2.stop(t + 0.36);
  }

  _playPlasmaWhoosh() {
    const ctx = this._audioCtx;
    if (!ctx || !this._masterGain) return;
    const t = ctx.currentTime;
    const dur = 0.75;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3.2;
    bp.frequency.setValueAtTime(240, t);
    bp.frequency.exponentialRampToValueAtTime(2400, t + dur * 0.55);
    bp.frequency.exponentialRampToValueAtTime(380, t + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.16, t + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(this._masterGain);
    if (this._delayIn) g.connect(this._delayIn);
    src.start(t);
  }

  _stopAudio() {
    if (this._stepTimer) {
      clearInterval(this._stepTimer);
      this._stepTimer = null;
    }
    const ctx = this._audioCtx;
    if (ctx) {
      try {
        const now = ctx.currentTime;
        if (this._masterGain) {
          this._masterGain.gain.cancelScheduledValues(now);
          this._masterGain.gain.setTargetAtTime(0.0001, now, 0.06);
        }
        setTimeout(() => {
          try { this._bassOscSub?.stop(); } catch (e) {}
          try { this._bassOscSaw1?.stop(); } catch (e) {}
          try { this._bassOscSaw2?.stop(); } catch (e) {}
          try { ctx.close(); } catch (e) {}
        }, 220);
      } catch (e) {}
    }
    this._audioCtx = null;
    this._masterGain = null;
    this._bassFilter = null;
    this._bassGain = null;
    this._bassOscSub = null;
    this._bassOscSaw1 = null;
    this._bassOscSaw2 = null;
    this._delayIn = null;
  }

  // =========================================================================
  // SHOWREEL START / CHOREOGRAPHY / STOP
  // =========================================================================
  start(onStopCallback = null) {
    if (this.active || !this.sk?.app?.THREE || !this.sk?.app?.scene) return;
    const THREE = this.sk.app.THREE;
    const sk = this.sk;
    this._onStopCallback = onStopCallback;
    this.active = true;
    this.elapsed = 0;
    this._lastAct = -1;

    const savedLayers = {};
    if (sk.layerManager) {
      for (const l of sk.layerManager.getLayers()) {
        savedLayers[l.id] = { visible: l.visible, mode: l.mode, opacity: l.opacity, wireColor: l.wireColor };
      }
    }
    this._savedState = {
      camPos: sk.app.camera.position.clone(),
      target: sk.app.controls?.target?.clone() || new THREE.Vector3(0, 0.036, 0),
      isOrtho: sk.isOrthoCamera,
      steerAngleDeg: sk.truckBuilder?.steerAngleDeg || 0,
      layers: savedLayers
    };

    if (sk.isOrthoCamera && sk._perspCamera) {
      sk.isOrthoCamera = false;
      sk.app.camera = sk._perspCamera;
      if (sk.app.controls) sk.app.controls.object = sk._perspCamera;
    }

    this.fxGroup = new THREE.Group();
    this.fxGroup.name = 'PlasmaShowreelFX';
    this.fxGroup.userData.isPickable = false;
    sk.app.scene.add(this.fxGroup);

    const lightDefs = [
      { col: 0x00f2fe, intensity: 2.3, dist: 0.68, r: 0.16, y: 0.08, speed: 1.35, phase: 0.0 },
      { col: 0xff2a85, intensity: 2.2, dist: 0.68, r: 0.15, y: 0.05, speed: -1.10, phase: 1.6 },
      { col: 0xa855f7, intensity: 2.0, dist: 0.68, r: 0.18, y: 0.11, speed: 0.85, phase: 3.1 },
      { col: 0xfacc15, intensity: 1.8, dist: 0.62, r: 0.14, y: 0.03, speed: -1.55, phase: 4.7 }
    ];
    this._lights = lightDefs.map((ld) => {
      const ptLight = new THREE.PointLight(ld.col, ld.intensity, ld.dist, 1.6);
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.0045, 12, 12),
        new THREE.MeshBasicMaterial({ color: ld.col, transparent: true, opacity: 0.92 })
      );
      orb.userData.isPickable = false;
      ptLight.add(orb);
      this.fxGroup.add(ptLight);
      return { ...ld, light: ptLight, orb };
    });

    const pCount = 460;
    const pPos = new Float32Array(pCount * 3);
    const pCol = new Float32Array(pCount * 3);
    const palette = [
      new THREE.Color(0x00f2fe), new THREE.Color(0xff2a85), new THREE.Color(0xa855f7),
      new THREE.Color(0x34d399), new THREE.Color(0xfacc15), new THREE.Color(0xffffff)
    ];
    this._particleData = [];
    for (let i = 0; i < pCount; i++) {
      const c = palette[i % palette.length];
      pCol[i * 3] = c.r; pCol[i * 3 + 1] = c.g; pCol[i * 3 + 2] = c.b;
      this._particleData.push({
        ang: Math.random() * Math.PI * 2,
        rad: 0.032 + Math.pow(Math.random(), 0.7) * 0.19,
        yBase: -0.02 + Math.random() * 0.16,
        spd: (0.45 + Math.random() * 1.4) * (Math.random() < 0.5 ? 1 : -1),
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleAmp: 0.008 + Math.random() * 0.022,
        riseSpeed: 0.012 + Math.random() * 0.025
      });
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    const glowTex = this._makeGlowTexture(THREE);
    const pMat = new THREE.PointsMaterial({
      size: 0.0115,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this._particles = new THREE.Points(pGeo, pMat);
    this._particles.userData.isPickable = false;
    this.fxGroup.add(this._particles);

    const scanGeo = new THREE.RingGeometry(0.068, 0.072, 72);
    scanGeo.rotateX(-Math.PI * 0.5);
    this._scanRing = new THREE.Mesh(scanGeo, new THREE.MeshBasicMaterial({
      color: 0x00f2fe, side: THREE.DoubleSide, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    this._scanRing.userData.isPickable = false;
    this.fxGroup.add(this._scanRing);

    const kpHaloGeo = new THREE.TorusGeometry(0.022, 0.0012, 12, 48);
    kpHaloGeo.rotateX(Math.PI * 0.5);
    this._kpRing = new THREE.Mesh(kpHaloGeo, new THREE.MeshBasicMaterial({
      color: 0xff2a85, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    this._kpRing.rotation.x = ((sk.truckBuilder.params.kingpinAngleDeg || 18.9) * Math.PI) / 180;
    this._kpRing.userData.isPickable = false;
    this.fxGroup.add(this._kpRing);

    this._sparkTrails = [];
    const sparkCols = [0x00f2fe, 0xff2a85, 0xfacc15, 0x34d399, 0xa855f7, 0x38bdf8];
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: sparkCols[i % sparkCols.length],
        transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false
      }));
      sp.scale.set(0.018, 0.018, 1);
      sp.userData.isPickable = false;
      this.fxGroup.add(sp);
      this._sparkTrails.push({ sprite: sp, idx: i });
    }

    try {
      if (typeof sk.app.setupBloom === 'function') {
        sk.app.setupBloom({ strength: 0.68, radius: 0.55, threshold: 0.42 }).catch(() => {});
      }
    } catch (e) {}

    // Launch Deep Fat EDM Synth Bass + Space Sparkles!
    this._startAudio();

    if (sk._stageWrap) {
      const banner = document.createElement('div');
      banner.style.cssText = [
        'position:absolute', 'bottom:16px', 'left:50%', 'transform:translateX(-50%)',
        'z-index:40', 'padding:7px 16px', 'border-radius:999px',
        'background:linear-gradient(90deg, rgba(13,17,23,0.92), rgba(32,12,48,0.92), rgba(13,17,23,0.92))',
        'border:1.5px solid #00f2fe', 'color:#f0f6fc',
        'font-family:ui-monospace, monospace', 'font-size:11.5px', 'font-weight:700',
        'letter-spacing:0.04em', 'box-shadow:0 0 24px rgba(0,242,254,0.38), 0 0 42px rgba(255,42,133,0.24)',
        'pointer-events:auto', 'cursor:pointer', 'white-space:nowrap'
      ].join(';');
      banner.title = 'Click or press Esc to stop Plasma Showreel & Synth';
      banner.onclick = () => this.stop();
      banner.textContent = '🔊✨ PLASMA CAD SHOWREEL • ACT I • CARVING ON PIVOT AXIS (click / Esc to stop)';
      sk._stageWrap.appendChild(banner);
      this._bannerEl = banner;
    }

    this._escHandler = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.stop();
      }
    };
    window.addEventListener('keydown', this._escHandler);

    if (sk.app.controls) sk.app.controls.enabled = false;
  }

  _enterAct(actIdx) {
      if (actIdx === this._lastAct) return;
      this._lastAct = actIdx;
      this._playPlasmaWhoosh();

      const sk = this.sk;
      const lm = sk.layerManager;
      if (!lm) return;

      const titles = [
        '🔊✨ ACT I • 4-VIEW BLUEPRINT & STEERING AXIS AWAKENING',
        '⚡ ACT II • CLASS-A QUAD WIREFRAME & CARVE KINEMATICS',
        '🔥 ACT III • LIQUID PLASMA SATIN CAST ALUMINUM',
        '💜 ACT IV • GHOST X-RAY & FLYING BUTTRESS CARVE',
        '🌌 ACT V • FULL HOLOGRAPHIC SPARKLE VORTEX'
      ];
      if (this._bannerEl) {
        this._bannerEl.textContent = `${titles[actIdx]}  [Esc to stop]`;
      }

      const setBothSurfaces = (state) => {
        lm.setLayerState('surfaces', state, false);
        if (lm.getLayer('hanger_surface')) lm.setLayerState('hanger_surface', state, false);
      };

      if (actIdx === 0) {
        setBothSurfaces({ visible: true, mode: 'wireframe', opacity: 0.78 });
        lm.setLayerState('baseplate_construction', { visible: true, opacity: 0.95 }, false);
        lm.setLayerState('midline', { visible: true, opacity: 1.0 }, false);
        lm.setLayerState('hanger_construction', { visible: true, opacity: 0.95 }, false);
        lm.setLayerState('blueprint_4view', { visible: true, opacity: 0.90 }, false);
        lm.setLayerState('construction', { visible: true, opacity: 0.95 }, false);
        lm.setLayerState('hardware', { visible: true, mode: 'solid', opacity: 1.0 }, false);
      } else if (actIdx === 1) {
        setBothSurfaces({ visible: true, mode: 'wireframe', opacity: 1.0 });
        lm.setLayerState('baseplate_construction', { visible: false }, false);
        lm.setLayerState('midline', { visible: true, opacity: 1.0 }, false);
        lm.setLayerState('hanger_construction', { visible: true, opacity: 0.92 }, false);
        lm.setLayerState('blueprint_4view', { visible: true, opacity: 0.45 }, false);
      } else if (actIdx === 2) {
        setBothSurfaces({ visible: true, mode: 'solid', opacity: 1.0 });
        lm.setLayerState('baseplate_construction', { visible: false }, false);
        lm.setLayerState('midline', { visible: false }, false);
        lm.setLayerState('hanger_construction', { visible: false }, false);
        lm.setLayerState('blueprint_4view', { visible: true, opacity: 0.62 }, false);
      } else if (actIdx === 3) {
        setBothSurfaces({ visible: true, mode: 'xray', opacity: 0.34 });
        lm.setLayerState('baseplate_construction', { visible: true, opacity: 0.65 }, false);
        lm.setLayerState('midline', { visible: true, opacity: 1.0 }, false);
        lm.setLayerState('hanger_construction', { visible: true, opacity: 1.0 }, false);
        lm.setLayerState('blueprint_4view', { visible: true, opacity: 0.85 }, false);
      } else {
        setBothSurfaces({ visible: true, mode: 'solid', opacity: 1.0 });
        lm.setLayerState('baseplate_construction', { visible: false }, false);
        lm.setLayerState('midline', { visible: true, opacity: 0.92 }, false);
        lm.setLayerState('hanger_construction', { visible: false }, false);
        lm.setLayerState('blueprint_4view', { visible: true, opacity: 0.92 }, false);
      }
      lm.applyAll();
    }
  step(dtSec) {
    if (!this.active || !this.sk?.app?.THREE || !this.sk?.app?.camera) return;
    const THREE = this.sk.app.THREE;
    const sk = this.sk;
    this.elapsed += dtSec;
    const t = this.elapsed;

    const cycleT = t % 25.0;
    const actIdx = Math.min(4, Math.floor(cycleT / 5.0));
    const actU = (cycleT % 5.0) / 5.0;
    this._enterAct(actIdx);

    // REAL SKATEBOARD TRUCK CARVING ANIMATION around Pivot Cup <-> Bushing Ring Center!
    // Beats in sync with 120 BPM (0.5 Hz smooth deep carve + subtle harmonic turn!)
    const carveAmp = (actIdx === 2 || actIdx === 3) ? 16.5 : 13.5;
    const steerDeg = Math.sin(t * Math.PI * 0.5) * carveAmp + Math.sin(t * Math.PI * 1.0) * 2.5;
    if (sk.truckBuilder && typeof sk.truckBuilder.setSteerAngle === 'function') {
      sk.truckBuilder.setSteerAngle(steerDeg);
    }

    // Couple Fat EDM Synth Bass filter cutoff directly to truck lean & plasma groove!
    if (this._bassFilter && this._audioCtx) {
      const leanNorm = Math.min(1, Math.abs(steerDeg) / 18.0);
      const lfo = 0.5 + 0.5 * Math.sin(t * Math.PI * 2.0); // 120 BPM wobble!
      const cutoff = 150 + leanNorm * 620 + lfo * 240;
      this._bassFilter.frequency.setTargetAtTime(cutoff, this._audioCtx.currentTime, 0.04);
    }

    // Smooth camera choreography
    const cam = sk.app.camera;
    const tgt = sk.app.controls ? sk.app.controls.target : new THREE.Vector3();
    let desiredPos, desiredTgt;

    if (actIdx === 0) {
      const ang = -0.6 + actU * 1.45;
      const dist = 0.27 - 0.04 * Math.sin(actU * Math.PI);
      desiredPos = new THREE.Vector3(Math.sin(ang) * dist, 0.11 + 0.04 * Math.cos(actU * Math.PI), Math.cos(ang) * dist);
      desiredTgt = new THREE.Vector3(0, 0.032, 0.0);
    } else if (actIdx === 1) {
      const ang = 0.85 + actU * 1.3;
      const dist = 0.15 + 0.025 * Math.cos(actU * Math.PI * 2);
      desiredPos = new THREE.Vector3(Math.sin(ang) * dist, 0.068 + 0.025 * Math.sin(actU * Math.PI), Math.cos(ang) * dist);
      desiredTgt = new THREE.Vector3(0, 0.020, 0.012);
    } else if (actIdx === 2) {
      const ang = 2.15 + actU * 1.65;
      const dist = 0.16 + 0.02 * Math.sin(actU * Math.PI);
      desiredPos = new THREE.Vector3(Math.sin(ang) * dist, 0.090 + 0.03 * Math.sin(actU * Math.PI * 2), Math.cos(ang) * dist);
      desiredTgt = new THREE.Vector3(0, 0.032, -0.008);
    } else if (actIdx === 3) {
      const ang = 3.8 + actU * 1.4;
      const dist = 0.175;
      desiredPos = new THREE.Vector3(Math.sin(ang) * dist, 0.135 + 0.02 * Math.cos(actU * Math.PI), Math.cos(ang) * dist);
      desiredTgt = new THREE.Vector3(0, 0.042, 0.002);
    } else {
      const ang = 5.2 + actU * 1.68;
      const dist = 0.25 + 0.09 * Math.sin(actU * Math.PI);
      desiredPos = new THREE.Vector3(Math.sin(ang) * dist, 0.12 + 0.07 * Math.sin(actU * Math.PI), Math.cos(ang) * dist);
      desiredTgt = new THREE.Vector3(0, 0.036, 0.0);
    }

    const smooth = 1 - Math.exp(-dtSec * 3.8);
    cam.position.lerp(desiredPos, smooth);
    tgt.lerp(desiredTgt, smooth);
    cam.lookAt(tgt);

    const tmpCol = new THREE.Color();
    for (let i = 0; i < this._lights.length; i++) {
      const ld = this._lights[i];
      const a = ld.phase + t * ld.speed;
      const r = ld.r * (0.82 + 0.22 * Math.sin(t * 1.7 + i));
      const y = ld.y + 0.035 * Math.sin(t * 2.1 + ld.phase);
      ld.light.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      const hue = ((t * 0.12 + i * 0.25) % 1 + 1) % 1;
      tmpCol.setHSL(hue, 1.0, 0.56);
      ld.light.color.copy(tmpCol);
      ld.light.intensity = 1.9 + 0.8 * Math.sin(t * Math.PI * 4.0 + i * 1.3);
      if (ld.orb?.material) ld.orb.material.color.copy(tmpCol);
    }

    if (actIdx === 1 && sk.rootGroup) {
      const wHue = (0.50 + 0.14 * Math.sin(t * 2.2)) % 1;
      tmpCol.setHSL(wHue, 1.0, 0.62);
      sk.rootGroup.traverse((o) => {
        if (o.userData?.isLayerOverlay && o.material?.color) o.material.color.copy(tmpCol);
      });
    }

    if (this._particles) {
      const arr = this._particles.geometry.attributes.position.array;
      for (let i = 0; i < this._particleData.length; i++) {
        const d = this._particleData[i];
        const a = d.ang + t * d.spd;
        const r = d.rad + Math.sin(t * 2.3 + d.wobblePhase) * d.wobbleAmp;
        const y = ((d.yBase + t * d.riseSpeed + 0.03) % 0.18) - 0.02;
        arr[i * 3]     = Math.cos(a) * r;
        arr[i * 3 + 1] = y;
        arr[i * 3 + 2] = Math.sin(a) * r;
      }
      this._particles.geometry.attributes.position.needsUpdate = true;
      this._particles.material.opacity = 0.72 + 0.25 * Math.sin(t * Math.PI * 4.0);
    }

    if (this._scanRing) {
      const scanY = 0.002 + 0.062 * (0.5 + 0.5 * Math.sin(t * 1.4));
      this._scanRing.position.set(0, scanY, 0);
      const sc = 0.92 + 0.16 * Math.sin(t * 2.8);
      this._scanRing.scale.set(sc, sc, sc);
      tmpCol.setHSL((0.52 + t * 0.08) % 1, 1.0, 0.58);
      this._scanRing.material.color.copy(tmpCol);
      this._scanRing.material.opacity = 0.28 + 0.30 * Math.abs(Math.cos(t * 1.4));
    }

    if (this._kpRing) {
      const tp = sk.truckBuilder.params;
      const rad = ((tp.kingpinAngleDeg || 18.9) * Math.PI) / 180;
      const distMM = 12 + 34 * (0.5 + 0.5 * Math.sin(t * 3.1));
      const y = (tp.baseThick + distMM * Math.cos(rad)) * 0.001;
      const z = (tp.kingpinBaseZ + distMM * Math.sin(rad)) * 0.001;
      this._kpRing.position.set(0, y, z);
      const sc = 0.85 + 0.35 * Math.sin(t * 4.5);
      this._kpRing.scale.set(sc, sc, sc);
      tmpCol.setHSL((0.88 + t * 0.12) % 1, 1.0, 0.60);
      this._kpRing.material.color.copy(tmpCol);
    }

    // Race plasma tracer orbs in steered truck space so they carve RIGHT WITH the hanger & axle!
    const tp = sk.truckBuilder.params;
    const axY = tp.axleHeight * 0.001;
    const axZ = tp.axleOffsetZ * 0.001;
    const halfH = (tp.hangerWidth * 0.5) * 0.001;
    const steerQuat = sk.truckBuilder?.steeringRigGroup?.quaternion || new THREE.Quaternion();
    const pivPt = sk.truckBuilder?.steeringRigGroup?.position || new THREE.Vector3(0, tp.pivotCupY * 0.001, tp.pivotCupZ * 0.001);
    const localV = new THREE.Vector3();

    for (const tr of this._sparkTrails) {
      const u = ((t * 0.55 + tr.idx * 0.167) % 1);
      if (tr.idx < 2) {
        const x = (tr.idx === 0 ? 1 : -1) * (-halfH + u * 2 * halfH);
        localV.set(x, axY + 0.0091, axZ);
      } else {
        const side = tr.idx % 2 === 0 ? 1 : -1;
        const x = side * (0.013 + u * 0.045);
        const y = 0.033 + u * 0.011 + 0.003 * Math.sin(u * Math.PI);
        const z = -0.020 + Math.pow(u, 0.72) * 0.024;
        localV.set(x, y, z);
      }
      localV.sub(pivPt).applyQuaternion(steerQuat).add(pivPt);
      tr.sprite.position.copy(localV);
      const pulse = 0.012 + 0.009 * Math.sin(t * 10 + tr.idx * 1.4);
      tr.sprite.scale.set(pulse, pulse, 1);
    }
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    const sk = this.sk;

    this._stopAudio();

    if (this._escHandler) {
      window.removeEventListener('keydown', this._escHandler);
      this._escHandler = null;
    }

    if (this._bannerEl && this._bannerEl.parentElement) {
      this._bannerEl.remove();
      this._bannerEl = null;
    }

    try {
      if (sk?.app && typeof sk.app.setBloom === 'function') sk.app.setBloom(false);
    } catch (e) {}

    if (this.fxGroup) {
      if (sk?.app?.scene) sk.app.scene.remove(this.fxGroup);
      this.fxGroup.traverse((o) => {
        o.geometry?.dispose?.();
        if (o.material) {
          o.material.map?.dispose?.();
          o.material.dispose?.();
        }
      });
      this.fxGroup = null;
    }
    this._lights = [];
    this._particles = null;
    this._scanRing = null;
    this._kpRing = null;
    this._sparkTrails = [];

    if (this._savedState && sk) {
      const st = this._savedState;
      sk.truckBuilder?.setSteerAngle?.(st.steerAngleDeg || 0);
      if (sk.layerManager) {
        for (const [id, lState] of Object.entries(st.layers)) {
          if (sk.layerManager.getLayer(id)) sk.layerManager.setLayerState(id, lState, false);
        }
        sk.layerManager.applyAll();
      }
      if (sk.app?.camera && st.camPos) sk.app.camera.position.copy(st.camPos);
      if (sk.app?.controls) {
        if (st.target) sk.app.controls.target.copy(st.target);
        sk.app.controls.enabled = true;
        sk.app.controls.update();
      }
      this._savedState = null;
    }

    if (typeof this._onStopCallback === 'function') {
      try { this._onStopCallback(); } catch (e) {}
    }
    this._onStopCallback = null;
  }
}

globalThis.PlasmaShowreel = PlasmaShowreel;
if (typeof window !== 'undefined') window.PlasmaShowreel = PlasmaShowreel;
if (typeof module !== 'undefined' && module.exports) module.exports = PlasmaShowreel;