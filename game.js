(() => {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  // UI elements
  const hud = document.getElementById("hud");
  const spinHud = document.getElementById("spin-hud");
  const hudScore = document.getElementById("hud-score");
  const hudWave = document.getElementById("hud-wave");
  const hudTimer = document.getElementById("hud-timer");
  const hudStability = document.getElementById("hud-stability");
  const hudGyro = document.getElementById("hud-gyro");
  const hudBest = document.getElementById("hud-best");
  const comboBadge = document.getElementById("combo-badge");
  const spinFill = document.getElementById("spin-fill");
  const shieldPips = document.getElementById("shield-pips");
  const restartBtn = document.getElementById("restart-btn");
  const muteBtn = document.getElementById("mute-btn");
  const iconSoundOn = document.getElementById("icon-sound-on");
  const iconSoundOff = document.getElementById("icon-sound-off");

  const titleOverlay = document.getElementById("title-overlay");
  const gameoverOverlay = document.getElementById("gameover-overlay");
  const playBtn = document.getElementById("play-btn");
  const retryBtn = document.getElementById("retry-btn");
  const endSubtitleEl = document.getElementById("end-subtitle");
  const finalScoreEl = document.getElementById("final-score");
  const finalBestEl = document.getElementById("final-best");
  const finalWaveEl = document.getElementById("final-wave");
  const finalShattersEl = document.getElementById("final-shatters");

  // Persistent best score
  const BEST_KEY = "obsidian_gyroscope_best_v1";
  let bestScore = Number(localStorage.getItem(BEST_KEY) || 0);
  hudBest.textContent = bestScore.toLocaleString();

  // Procedural Web Audio Synthesizer
  const audio = {
    ctx: null,
    muted: false,
    ensure() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    },
    tone(freq, dur, type = "triangle", gainVal = 0.12, endFreq = null) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    },
    pickup(combo) {
      const pitch = 520 + Math.min(combo, 12) * 48;
      this.tone(pitch, 0.18, "sine", 0.14, pitch * 1.35);
      this.tone(pitch * 1.5, 0.14, "triangle", 0.06, pitch * 2);
    },
    dash() {
      this.tone(240, 0.22, "sawtooth", 0.09, 620);
      this.tone(110, 0.25, "sine", 0.14, 55);
    },
    shatter() {
      this.tone(920, 0.12, "triangle", 0.12, 220);
      this.tone(1420, 0.09, "sine", 0.08, 420);
      this.tone(140, 0.18, "square", 0.06, 48);
    },
    hurt() {
      this.tone(180, 0.36, "sawtooth", 0.18, 42);
      this.tone(95, 0.42, "triangle", 0.2, 28);
    },
    waveUp() {
      this.tone(330, 0.25, "triangle", 0.08, 440);
      setTimeout(() => this.tone(495, 0.32, "sine", 0.09, 660), 90);
    },
  };

  function toggleMute() {
    audio.muted = !audio.muted;
    iconSoundOn.classList.toggle("hidden", audio.muted);
    iconSoundOff.classList.toggle("hidden", !audio.muted);
  }
  muteBtn.addEventListener("click", toggleMute);

  function restartCurrentLevel() {
    audio.ensure();
    if (wave >= 2) startLevel2();
    else startGame();
  }
  restartBtn.addEventListener("click", restartCurrentLevel);

  // Viewport & Arena Geometry
  let width = 0;
  let height = 0;
  let dpr = 1;
  let arena = { cx: 0, cy: 0, radius: 280, sides: 8 };
  let basaltCracks = [];
  let quarryVents = [];
  let bgEmbers = [];
  let lavaRivers = [];
  let obsidianRocks = [];
  let crystalClusters = [];
  let tiltingPlatforms = [];
  let satelliteNodes = [];

  function buildQuarryGeometry() {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const radius = Math.max(180, Math.min(width, height) * 0.43);
    arena = { cx, cy, radius, sides: 8 };

    // 8 rim vents aligned with octagonal vertex angles
    quarryVents = [];
    for (let i = 0; i < arena.sides; i++) {
      const a = (Math.PI * 2 * i) / arena.sides + Math.PI / arena.sides;
      quarryVents.push({
        angle: a,
        x: cx + Math.cos(a) * (radius + 6),
        y: cy + Math.sin(a) * (radius + 6),
        glow: 0,
      });
    }

    // Outer lava rivers radiating beneath the dark quarry cliffs
    lavaRivers = [];
    const maxDim = Math.hypot(width, height) * 0.62;
    const riverCount = 6;
    for (let i = 0; i < riverCount; i++) {
      const pts = [];
      let a = (Math.PI * 2 * i) / riverCount + 0.18 + (Math.random() - 0.5) * 0.25;
      let r = radius * 0.96;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      const steps = 6;
      for (let s = 0; s < steps; s++) {
        r += (maxDim - radius * 0.96) / steps;
        a += (Math.random() - 0.5) * 0.24;
        pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      }
      lavaRivers.push({
        pts,
        width: 18 + Math.random() * 24,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Dark faceted obsidian rock outcrops framing the outer quarry rim
    obsidianRocks = [];
    const rockCount = 22;
    for (let i = 0; i < rockCount; i++) {
      const a = (Math.PI * 2 * i) / rockCount + (Math.random() - 0.5) * 0.16;
      const dist = radius + 42 + Math.random() * Math.max(40, Math.min(width, height) * 0.18);
      const size = 28 + Math.random() * 44;
      const verts = [];
      const sides = 5 + Math.floor(Math.random() * 3);
      for (let v = 0; v < sides; v++) {
        const va = (Math.PI * 2 * v) / sides;
        const vr = size * (0.68 + Math.random() * 0.48);
        verts.push({ x: Math.cos(va) * vr, y: Math.sin(va) * vr });
      }
      obsidianRocks.push({
        x: cx + Math.cos(a) * dist,
        y: cy + Math.sin(a) * dist,
        angle: a,
        size,
        verts,
        shade: 11 + Math.floor(Math.random() * 14),
      });
    }

    // Glowing volcanic crystal formations tucked into the obsidian ledges
    crystalClusters = [];
    const clusterCount = 12;
    for (let i = 0; i < clusterCount; i++) {
      const a = (Math.PI * 2 * i) / clusterCount + 0.12 + (Math.random() - 0.5) * 0.22;
      const dist = radius + 34 + Math.random() * Math.max(36, Math.min(width, height) * 0.16);
      const huePick = i % 3;
      const color = huePick === 0 ? "#4fd8f2" : huePick === 1 ? "#ff9f2b" : "#8b72ff";
      const shardsInCluster = [];
      const count = 3 + Math.floor(Math.random() * 2);
      for (let s = 0; s < count; s++) {
        shardsInCluster.push({
          angle: a + Math.PI + (s - (count - 1) * 0.5) * 0.42 + (Math.random() - 0.5) * 0.16,
          len: 18 + Math.random() * 26,
          w: 5 + Math.random() * 5.5,
        });
      }
      crystalClusters.push({
        x: cx + Math.cos(a) * dist,
        y: cy + Math.sin(a) * dist,
        color,
        phase: Math.random() * Math.PI * 2,
        shards: shardsInCluster,
      });
    }

    // Procedural magma floor fissures
    basaltCracks = [];
    const crackCount = 14;
    for (let i = 0; i < crackCount; i++) {
      const pts = [];
      let a = (Math.PI * 2 * i) / crackCount + (Math.random() - 0.5) * 0.3;
      let r = radius * (0.14 + Math.random() * 0.16);
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      const steps = 4 + Math.floor(Math.random() * 3);
      for (let s = 0; s < steps; s++) {
        r += (radius * 0.72) / steps;
        a += (Math.random() - 0.5) * 0.32;
        pts.push({
          x: cx + Math.cos(a) * Math.min(r, radius * 0.96),
          y: cy + Math.sin(a) * Math.min(r, radius * 0.96),
        });
      }
      basaltCracks.push({
        pts,
        phase: Math.random() * Math.PI * 2,
        width: 1 + Math.random() * 1.4,
      });
    }

    // Ambient floating quarry embers
    if (bgEmbers.length === 0) {
      for (let i = 0; i < 42; i++) {
        bgEmbers.push({
          x: Math.random() * width,
          y: Math.random() * height,
          r: 0.9 + Math.random() * 2.1,
          vy: -12 - Math.random() * 24,
          vx: (Math.random() - 0.5) * 14,
          alpha: 0.2 + Math.random() * 0.55,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    // 4 floating basalt platforms that tilt in response to external quarry forces
    tiltingPlatforms = [];
    const platDist = radius * 0.58;
    const platAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (let i = 0; i < platAngles.length; i++) {
      const a = platAngles[i];
      tiltingPlatforms.push({
        x: cx + Math.cos(a) * platDist,
        y: cy + Math.sin(a) * platDist,
        w: Math.max(58, radius * 0.28),
        h: Math.max(24, radius * 0.11),
        tilt: 0,
        tiltVel: 0,
        lift: 0,
        glow: 0,
        shake: 0,
        phase: i * 1.57,
      });
    }

    // Satellite gyroscope nodes introduced in Level 2+, each linked to specific platforms
    satelliteNodes = [
      { orbitDist: radius * 0.52, angle: 0, speed: 0.42, r: 24, spin: 0, color: "#a5b4fc", platformIds: [0, 2] },
      { orbitDist: radius * 0.52, angle: Math.PI, speed: 0.42, r: 24, spin: 1.5, color: "#ff9f2b", platformIds: [1, 3] },
    ];
  }

  function applyQuarryForce(fx, fy, strength = 1) {
    for (const pl of tiltingPlatforms) {
      const dx = pl.x - fx;
      const dy = pl.y - fy;
      const dist = Math.hypot(dx, dy) || 1;
      const falloff = Math.max(0.18, 1 - dist / (arena.radius * 1.25));
      const dir = dx >= 0 ? 1 : -1;
      pl.tiltVel += dir * strength * falloff * 1.8;
      pl.glow = Math.min(1, pl.glow + 0.45 * falloff);
      pl.shake = Math.min(10, pl.shake + Math.abs(strength) * falloff * 5.2);
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildQuarryGeometry();
  }

  window.addEventListener("resize", resize);
  resize();

  // Game State
  let mode = "title"; // "title" | "playing" | "gameover"
  let time = 0;
  let timeLeft = 90; // countdown timer in seconds
  let score = 0;
  let wave = 1;
  let combo = 1;
  let comboTimer = 0;
  let shatters = 0;
  let hitstop = 0;
  let shake = 0;
  let waveProgress = 0;
  let lastPolarity = 0; // 0 = none, +1 = positive, -1 = negative
  let bridgeLockedTimer = 0; // > 0 locks the quarry bridge flat
  let tutorialStep = 0; // 0 = rotate ring, 1 = pair + and - blocks, 2 = done
  let tutorialDragDist = 0;
  let tutorialDoneTimer = 0;

  // Player: Small 2D Quarry Explorer with Obsidian Gyroscope relic
  const player = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 19,
    shields: 3,
    invuln: 0,
    spin: 100,
    maxSpin: 100,
    dashTime: 0,
    spinAngle: 0,
    tiltX: 0,
    tiltY: 0,
    facing: 1,
    walkCycle: 0,
    isMoving: false,
    interactTimer: 0,
    interactColor: "#6ee7f8",
    stepTimer: 0,
    trail: [],
  };

  // Entities
  let prisms = [];
  let polarityBlocks = [];
  let cleavagePlanes = [];
  let shards = [];
  let mines = [];
  let pulses = [];
  let particles = [];
  let popups = [];

  // Spawn timers
  let shardTimer = 1.2;
  let mineTimer = 3.2;
  let pulseTimer = 7.5;
  let cleavageTimer = 5.2;

  // Input state
  const keys = new Set();
  window.addEventListener("keydown", (e) => {
    const code = e.code;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) {
      e.preventDefault();
    }
    if (code === "KeyM") {
      toggleMute();
      return;
    }
    if (code === "KeyR" && mode === "playing") {
      restartCurrentLevel();
      return;
    }
    keys.add(code);

    if (mode === "playing" && (code === "Space" || code === "ShiftLeft" || code === "ShiftRight")) {
      triggerDash();
    } else if (mode === "gameover" && (code === "Enter" || code === "Space")) {
      startGame();
    } else if (mode === "title" && (code === "Enter" || code === "Space")) {
      startGame();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  // Central Vitric-Edge Gyroscope ring state (mouse-selectable & rotatable)
  const gyroRings = [
    { scale: 0.96, angle: 0, baseSpeed: 0.35, tiltSpeed: 0.42, tiltOffset: 0, userVel: 0, width: 4.5, edge: "#6ee7f8", glow: "rgba(110, 231, 248, 0.5)", pins: 4 },
    { scale: 0.78, angle: 0.8, baseSpeed: -0.58, tiltSpeed: 0.53, tiltOffset: 0.4, userVel: 0, width: 4, edge: "#ffb72b", glow: "rgba(255, 183, 43, 0.55)", pins: 4 },
    { scale: 0.58, angle: 1.7, baseSpeed: 0.92, tiltSpeed: 0.77, tiltOffset: 1.1, userVel: 0, width: 3.5, edge: "#a5b4fc", glow: "rgba(165, 180, 252, 0.48)", pins: 2 },
    { scale: 0.38, angle: 0, baseSpeed: -1.45, tiltSpeed: 1.15, tiltOffset: 0, userVel: 0, width: 3, edge: "#ff7a33", glow: "rgba(255, 93, 31, 0.6)", pins: 2 },
  ];
  let hoveredRing = -1;
  let selectedRing = -1;
  let dragRing = -1;
  let lastPointerAngle = 0;

  function findGyroRingAt(px, py) {
    const baseR = Math.min(arena.radius * 0.25, 84);
    const dist = Math.hypot(px - arena.cx, py - arena.cy);
    let bestIdx = -1;
    let bestDiff = 13; // hit tolerance in px
    for (let i = 0; i < gyroRings.length; i++) {
      const r = baseR * gyroRings[i].scale;
      const diff = Math.abs(dist - r);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function updateCursor() {
    if (dragRing >= 0) canvas.style.cursor = "grabbing";
    else if (hoveredRing >= 0) canvas.style.cursor = "grab";
    else canvas.style.cursor = "crosshair";
  }

  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (dragRing >= 0) {
      const angle = Math.atan2(py - arena.cy, px - arena.cx);
      let delta = angle - lastPointerAngle;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      gyroRings[dragRing].angle += delta;
      gyroRings[dragRing].userVel = delta * 36;
      if (mode === "playing" && tutorialStep === 0) {
        tutorialDragDist += Math.abs(delta);
        if (tutorialDragDist >= 0.9) {
          tutorialStep = 1;
          audio.waveUp();
          addPopup(arena.cx, arena.cy - 34, "GREAT! NOW PAIR + AND -", "#6ee7f8");
        }
      }
      lastPointerAngle = angle;
      return;
    }

    hoveredRing = findGyroRingAt(px, py);
    updateCursor();
  });

  canvas.addEventListener("pointerdown", (e) => {
    audio.ensure();
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const hitIdx = findGyroRingAt(px, py);

    if (hitIdx >= 0) {
      dragRing = hitIdx;
      selectedRing = hitIdx;
      lastPointerAngle = Math.atan2(py - arena.cy, px - arena.cx);
      canvas.setPointerCapture?.(e.pointerId);
      audio.tone(360 + hitIdx * 80, 0.08, "sine", 0.06, 480 + hitIdx * 90);
      updateCursor();
      return;
    }

    selectedRing = -1;
    if (mode === "playing") {
      triggerDash();
    }
  });

  function releaseRingDrag(e) {
    if (dragRing >= 0) {
      dragRing = -1;
      if (e && e.pointerId !== undefined) {
        canvas.releasePointerCapture?.(e.pointerId);
      }
      updateCursor();
    }
  }
  canvas.addEventListener("pointerup", releaseRingDrag);
  canvas.addEventListener("pointercancel", releaseRingDrag);

  playBtn.addEventListener("click", () => {
    audio.ensure();
    startGame();
  });

  let pendingNextLevel = 0;

  retryBtn.addEventListener("click", () => {
    audio.ensure();
    if (pendingNextLevel === 2) {
      startLevel2();
    } else {
      startGame();
    }
  });

  function startLevel2() {
    pendingNextLevel = 0;
    mode = "playing";
    wave = 2;
    timeLeft = 120;
    waveProgress = 0;
    lastPolarity = 0;
    bridgeLockedTimer = 0;
    tutorialStep = 2;
    shards = [];
    mines = [];
    pulses = [];
    cleavagePlanes = [];
    particles = [];
    popups = [];
    shardTimer = 1.0;
    mineTimer = 2.6;
    pulseTimer = 5.5;
    cleavageTimer = 4.2;
    resetPlayer();
    if (prisms.length < 2) {
      spawnPrism();
      spawnPrism();
    }
    if (polarityBlocks.length < 4) {
      spawnPolarityBlock(1);
      spawnPolarityBlock(1);
      spawnPolarityBlock(-1);
      spawnPolarityBlock(-1);
    }
    titleOverlay.classList.add("hidden");
    gameoverOverlay.classList.add("hidden");
    hud.classList.remove("hidden");
    spinHud.classList.remove("hidden");
    updateHUD();
  }

  function resetPlayer() {
    player.x = arena.cx;
    player.y = arena.cy;
    player.vx = 0;
    player.vy = 0;
    player.shields = 3;
    player.invuln = 0.8;
    player.spin = 100;
    player.dashTime = 0;
    player.trail = [];
  }

  function startGame() {
    mode = "playing";
    timeLeft = 90;
    score = 0;
    wave = 1;
    combo = 1;
    comboTimer = 0;
    shatters = 0;
    hitstop = 0;
    shake = 0;
    waveProgress = 0;
    lastPolarity = 0;
    bridgeLockedTimer = 0;
    tutorialStep = 0;
    tutorialDragDist = 0;
    tutorialDoneTimer = 0;

    prisms = [];
    polarityBlocks = [];
    cleavagePlanes = [];
    shards = [];
    mines = [];
    pulses = [];
    particles = [];
    popups = [];

    shardTimer = 1.1;
    mineTimer = 3.0;
    pulseTimer = 8.0;
    cleavageTimer = 5.2;

    resetPlayer();
    spawnPrism();
    spawnPrism();
    spawnPolarityBlock(1);
    spawnPolarityBlock(1);
    spawnPolarityBlock(-1);
    spawnPolarityBlock(-1);

    titleOverlay.classList.add("hidden");
    gameoverOverlay.classList.add("hidden");
    hud.classList.remove("hidden");
    spinHud.classList.remove("hidden");
    updateHUD();
  }

  function showVictoryScreen(completedLevel) {
    mode = "gameover";
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem(BEST_KEY, String(bestScore));
    }
    endSubtitleEl.textContent = `LEVEL ${completedLevel} VICTORY`;
    endSubtitleEl.className = "subtitle victory";
    if (completedLevel === 1) {
      pendingNextLevel = 2;
      retryBtn.textContent = "NEXT LEVEL";
    } else {
      pendingNextLevel = 0;
      retryBtn.textContent = "PLAY AGAIN";
    }
    hudBest.textContent = bestScore.toLocaleString();
    finalScoreEl.textContent = score.toLocaleString();
    finalBestEl.textContent = bestScore.toLocaleString();
    finalWaveEl.textContent = String(completedLevel);
    finalShattersEl.textContent = String(shatters);
    hud.classList.add("hidden");
    spinHud.classList.add("hidden");
    gameoverOverlay.classList.remove("hidden");
  }

  function endGame(reason = "CORE SHATTERED") {
    mode = "gameover";
    pendingNextLevel = 0;
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem(BEST_KEY, String(bestScore));
    }
    endSubtitleEl.textContent = `LEVEL ${wave} DEFEAT · ${reason}`;
    endSubtitleEl.className = "subtitle accent";
    retryBtn.textContent = "RETRY LEVEL";
    hudBest.textContent = bestScore.toLocaleString();
    finalScoreEl.textContent = score.toLocaleString();
    finalBestEl.textContent = bestScore.toLocaleString();
    finalWaveEl.textContent = String(wave);
    finalShattersEl.textContent = String(shatters);
    hud.classList.add("hidden");
    spinHud.classList.add("hidden");
    gameoverOverlay.classList.remove("hidden");
  }

  function updateTelemetryHUD() {
    const mins = Math.floor(timeLeft / 60);
    const secs = Math.floor(timeLeft % 60);
    hudTimer.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    hudTimer.classList.toggle("status-danger", timeLeft <= 10);
    hudTimer.classList.toggle("status-warn", timeLeft > 10 && timeLeft <= 30);

    let stability = 100;
    if (bridgeLockedTimer <= 0 && tiltingPlatforms.length > 0) {
      let avgTilt = 0;
      for (const pl of tiltingPlatforms) avgTilt += Math.abs(pl.tilt);
      avgTilt /= tiltingPlatforms.length;
      stability = Math.round(Math.max(0, Math.min(100, (1 - avgTilt / 0.42) * 100)));
    }
    hudStability.textContent = `${stability}%`;
    hudStability.classList.toggle("status-ok", stability >= 75);
    hudStability.classList.toggle("status-warn", stability >= 45 && stability < 75);
    hudStability.classList.toggle("status-danger", stability < 45);

    if (bridgeLockedTimer > 0) {
      hudGyro.textContent = `LOCKED ${Math.ceil(bridgeLockedTimer)}S`;
      hudGyro.style.color = "#6ee7f8";
    } else if (dragRing >= 0) {
      hudGyro.textContent = `RING ${dragRing + 1} DRAG`;
      hudGyro.style.color = "#ffb72b";
    } else if (gyroRings.some((r) => Math.abs(r.userVel) > 0.25)) {
      hudGyro.textContent = "COUPLED";
      hudGyro.style.color = "#ffd166";
    } else {
      hudGyro.textContent = wave >= 2 ? "MULTI-NODE" : "TUTORIAL";
      hudGyro.style.color = "#a5b4fc";
    }
  }

  function updateHUD() {
    hudScore.textContent = score.toLocaleString();
    hudWave.textContent = String(wave);
    if (combo > 1) {
      comboBadge.textContent = `x${combo}`;
      comboBadge.classList.remove("hidden");
    } else {
      comboBadge.classList.add("hidden");
    }
    const pips = shieldPips.children;
    for (let i = 0; i < pips.length; i++) {
      pips[i].classList.toggle("active", i < player.shields);
    }
    spinFill.style.width = `${Math.max(0, Math.min(100, (player.spin / player.maxSpin) * 100))}%`;
  }

  function triggerDash() {
    if (player.dashTime > 0 || player.spin < 32) return;
    player.spin -= 32;
    player.dashTime = 0.28;
    player.invuln = Math.max(player.invuln, 0.32);
    player.interactTimer = 0.34;
    player.interactColor = "#ffb72b";

    // Determine dash direction from input or current velocity
    let dx = 0;
    let dy = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) dy -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) dy += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) dx -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) dx += 1;
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      dx /= len;
      dy /= len;
    } else {
      const vLen = Math.hypot(player.vx, player.vy);
      if (vLen > 10) {
        dx = player.vx / vLen;
        dy = player.vy / vLen;
      } else {
        dx = Math.cos(player.spinAngle);
        dy = Math.sin(player.spinAngle);
      }
    }

    player.vx = dx * 690;
    player.vy = dy * 690;
    shake = Math.max(shake, 5);
    applyQuarryForce(player.x, player.y, 0.75);
    audio.dash();
    spawnRing(player.x, player.y, "#ffb72b", 18, 68, 0.26);
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 190;
      particles.push({
        x: player.x,
        y: player.y,
        vx: Math.cos(a) * spd - dx * 90,
        vy: Math.sin(a) * spd - dy * 90,
        size: 3 + Math.random() * 4,
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 10,
        life: 0.32 + Math.random() * 0.2,
        maxLife: 0.52,
        color: i % 2 === 0 ? "#ffb72b" : "#ff5d1f",
        kind: "shard",
      });
    }
  }

  // Spawners
  function spawnCleavagePlane() {
    const angle = Math.random() * Math.PI;
    const offset = (Math.random() - 0.5) * arena.radius * 0.72;
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    cleavagePlanes.push({
      cx: arena.cx + nx * offset,
      cy: arena.cy + ny * offset,
      angle,
      len: arena.radius * 1.95,
      warn: 1.45,
      maxWarn: 1.45,
      shattered: false,
      life: 0.45,
      maxLife: 0.45,
      halfWidth: 16,
    });
  }

  function spawnPolarityBlock(polarity = Math.random() < 0.5 ? 1 : -1) {
    const angle = Math.random() * Math.PI * 2;
    const dist = arena.radius * (0.32 + Math.random() * 0.44);
    polarityBlocks.push({
      x: arena.cx + Math.cos(angle) * dist,
      y: arena.cy + Math.sin(angle) * dist,
      size: 24,
      polarity, // +1 positive, -1 negative
      phase: Math.random() * Math.PI * 2,
      rot: (Math.random() - 0.5) * 0.25,
    });
  }

  function spawnPrism() {
    const angle = Math.random() * Math.PI * 2;
    const dist = arena.radius * (0.2 + Math.random() * 0.56);
    prisms.push({
      x: arena.cx + Math.cos(angle) * dist,
      y: arena.cy + Math.sin(angle) * dist,
      r: 11,
      phase: Math.random() * Math.PI * 2,
      color: Math.random() < 0.72 ? "#6ee7f8" : "#ffb72b",
    });
  }

  function spawnShard() {
    const vent = quarryVents[Math.floor(Math.random() * quarryVents.length)];
    vent.glow = 1.0;

    // Aim near player with slight lead/randomness
    const spread = (Math.random() - 0.5) * 0.26;
    const targetX = player.x + (Math.random() - 0.5) * 40;
    const targetY = player.y + (Math.random() - 0.5) * 40;
    const angle = Math.atan2(targetY - vent.y, targetX - vent.x) + spread;
    const speed = 260 + wave * 28 + Math.random() * 60;

    shards.push({
      x: vent.x,
      y: vent.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      len: 30,
      width: 10,
      telegraph: 0.62,
      maxTelegraph: 0.62,
      life: 0,
    });
  }

  function spawnMine() {
    const vent = quarryVents[Math.floor(Math.random() * quarryVents.length)];
    vent.glow = 0.85;
    mines.push({
      x: vent.x * 0.92 + arena.cx * 0.08,
      y: vent.y * 0.92 + arena.cy * 0.08,
      vx: 0,
      vy: 0,
      r: 16,
      pulse: Math.random() * Math.PI * 2,
      speed: 62 + Math.min(wave * 7, 72),
    });
  }

  function spawnPulse() {
    pulses.push({
      x: arena.cx,
      y: arena.cy,
      r: 18,
      maxR: arena.radius * 0.98,
      speed: 140 + wave * 12,
      hit: false,
    });
  }

  function spawnRing(x, y, color, startR, endR, duration) {
    particles.push({
      x,
      y,
      r: startR,
      endR,
      life: duration,
      maxLife: duration,
      color,
      kind: "ring",
    });
  }

  function spawnGlassShatter(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 90 + Math.random() * 240;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 3 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 14,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        color,
        kind: "shard",
      });
    }
  }

  function addPopup(x, y, text, color = "#ffb72b") {
    popups.push({ x, y, text, color, life: 0.75, maxLife: 0.75 });
  }

  function rewardLevelComplete(completedLevel) {
    const bonus = 250 * completedLevel;
    score += bonus;
    player.spin = player.maxSpin;
    if (player.shields < 3) {
      player.shields += 1;
      addPopup(player.x, player.y - 26, "+1 SHIELD", "#6ee7f8");
    }
    audio.waveUp();
    spawnRing(arena.cx, arena.cy, "#ffd166", 24, arena.radius * 0.95, 0.55);
    spawnRing(arena.cx, arena.cy, "#6ee7f8", 12, arena.radius * 0.72, 0.45);
    spawnGlassShatter(arena.cx, arena.cy, "#ffd166", 18);
    addPopup(arena.cx, arena.cy - 44, `LEVEL ${completedLevel} COMPLETE +${bonus}`, "#ffd166");
    updateHUD();
  }

  function addScore(base, x, y, color) {
    const gained = base * combo;
    score += gained;
    addPopup(x, y, `+${gained}`, color);
    combo = Math.min(combo + 1, 12);
    comboTimer = 3.2;
    waveProgress += gained;

    const nextWaveReq = wave * 420;
    if (waveProgress >= nextWaveReq) {
      waveProgress -= nextWaveReq;
      const completed = wave;
      if (completed === 2) {
        rewardLevelComplete(2);
        showVictoryScreen(2);
        return;
      }
      wave += 1;
      rewardLevelComplete(completed);
    }
    updateHUD();
  }

  function damagePlayer(sourceX, sourceY) {
    if (player.invuln > 0) return;
    player.shields -= 1;
    player.invuln = 1.45;
    combo = 1;
    comboTimer = 0;
    hitstop = 0.08;
    shake = 14;
    applyQuarryForce(sourceX, sourceY, 1.8);
    audio.hurt();

    const angle = Math.atan2(player.y - sourceY, player.x - sourceX);
    player.vx = Math.cos(angle) * 320;
    player.vy = Math.sin(angle) * 320;

    spawnGlassShatter(player.x, player.y, "#6ee7f8", 18);
    spawnRing(player.x, player.y, "#ff5d1f", 16, 95, 0.35);
    updateHUD();

    if (player.shields <= 0) {
      spawnGlassShatter(player.x, player.y, "#ffb72b", 28);
      endGame();
    }
  }

  // Accurate oriented bounding box (OBB) collision between a circle entity and a tilted platform
  function resolveCirclePlatformCollision(entity, pl) {
    const px = pl.x;
    const py = pl.y + pl.lift;
    const cos = Math.cos(-pl.tilt);
    const sin = Math.sin(-pl.tilt);
    const dx = entity.x - px;
    const dy = entity.y - py;

    // Transform circle center into platform local space
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;

    const hw = pl.w * 0.5;
    const hh = pl.h * 0.5;
    const closestX = Math.max(-hw, Math.min(hw, lx));
    const closestY = Math.max(-hh, Math.min(hh, ly));

    const diffX = lx - closestX;
    const diffY = ly - closestY;
    const distSq = diffX * diffX + diffY * diffY;
    const r = entity.radius;

    if (distSq < r * r) {
      let lnx = 0;
      let lny = -1;
      let overlap = r;
      if (distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        lnx = diffX / dist;
        lny = diffY / dist;
        overlap = r - dist;
      }

      // Rotate normal back into world space
      const wCos = Math.cos(pl.tilt);
      const wSin = Math.sin(pl.tilt);
      const nx = lnx * wCos - lny * wSin;
      const ny = lnx * wSin + lny * wCos;

      // Positional separation
      entity.x += nx * overlap;
      entity.y += ny * overlap;

      // Slide / subtle bounce along contact normal
      const vDotN = entity.vx * nx + entity.vy * ny;
      if (vDotN < 0) {
        entity.vx -= 1.2 * vDotN * nx;
        entity.vy -= 1.2 * vDotN * ny;
      }
      return true;
    }
    return false;
  }

  // Clamp player inside octagon arena (approximated smoothly by inscribed circle with rim bounce)
  function constrainToQuarry(entity, bounce = 0.45) {
    const dx = entity.x - arena.cx;
    const dy = entity.y - arena.cy;
    const dist = Math.hypot(dx, dy);
    const maxDist = arena.radius * 0.92 - entity.radius;
    if (dist > maxDist && dist > 0.001) {
      const nx = dx / dist;
      const ny = dy / dist;
      entity.x = arena.cx + nx * maxDist;
      entity.y = arena.cy + ny * maxDist;
      const dot = entity.vx * nx + entity.vy * ny;
      if (dot > 0) {
        entity.vx -= (1 + bounce) * dot * nx;
        entity.vy -= (1 + bounce) * dot * ny;
      }
      return true;
    }
    return false;
  }

  // Update loop
  function update(dt) {
    time += dt;

    // Ambient embers always drift
    for (const e of bgEmbers) {
      e.x += e.vx * dt + Math.sin(time + e.phase) * 8 * dt;
      e.y += e.vy * dt;
      if (e.y < -12) {
        e.y = height + 12;
        e.x = Math.random() * width;
      }
      if (e.x < -12) e.x = width + 12;
      if (e.x > width + 12) e.x = -12;
    }

    // Decay vent glow
    for (const v of quarryVents) {
      v.glow = Math.max(0, v.glow - dt * 1.8);
    }

    // Decay camera shake
    shake = Math.max(0, shake - dt * 36);

    // Update central gyroscope ring rotation with gradual neighbor coupling
    const gyroSpeedScale = 1 + (wave - 1) * 0.14;
    const couplingStrength = 1.6; // gradual angular torque transfer rate
    const velDeltas = new Array(gyroRings.length).fill(0);
    for (let i = 0; i < gyroRings.length; i++) {
      const srcVel = gyroRings[i].userVel;
      if (Math.abs(srcVel) > 0.02) {
        // Counter-couple adjacent rings smoothly (gear/gimbal cascade)
        const targetVel = -srcVel * 0.52;
        if (i - 1 >= 0 && i - 1 !== dragRing) {
          velDeltas[i - 1] += (targetVel - gyroRings[i - 1].userVel) * couplingStrength * dt;
        }
        if (i + 1 < gyroRings.length && i + 1 !== dragRing) {
          velDeltas[i + 1] += (targetVel - gyroRings[i + 1].userVel) * couplingStrength * dt;
        }
      }
    }

    for (let i = 0; i < gyroRings.length; i++) {
      const rg = gyroRings[i];
      if (i !== dragRing) {
        rg.userVel += velDeltas[i];
        rg.angle += (rg.baseSpeed * gyroSpeedScale + rg.userVel) * dt;
        rg.userVel *= Math.pow(0.93, dt * 60);
        if (Math.abs(rg.userVel) < 0.01) rg.userVel = 0;
      }
    }

    // Update tilting basalt platforms from external quarry forces (unless bridge is locked)
    for (const pl of tiltingPlatforms) {
      pl.shake = Math.max(0, pl.shake - dt * 16);
    }
    if (bridgeLockedTimer > 0) {
      bridgeLockedTimer = Math.max(0, bridgeLockedTimer - dt);
      for (const pl of tiltingPlatforms) {
        pl.tilt *= Math.pow(0.82, dt * 60);
        pl.tiltVel = 0;
        pl.lift = 0;
        pl.glow = Math.max(pl.glow, 0.85);
      }
    } else {
      // Torque from specific gyroscope assemblies affecting their linked platforms
      for (let i = 0; i < tiltingPlatforms.length; i++) {
        const pl = tiltingPlatforms[i];
        const ringIdx = i < 2 ? 0 : 1; // Ring 0 drives platforms 0 & 1; Ring 1 drives platforms 2 & 3
        const linkedRingVel = gyroRings[ringIdx].userVel;
        let targetTilt = Math.sin(time * 1.1 + pl.phase) * 0.025; // subtle volcanic tremor

        if (Math.abs(linkedRingVel) > 0.05) {
          targetTilt += Math.max(-0.28, Math.min(0.28, linkedRingVel * 0.055));
          pl.glow = Math.min(1, pl.glow + Math.abs(linkedRingVel) * dt * 0.16);
        }

        // Satellite gyroscope nodes affect only their linked platforms in Level 2+
        if (wave >= 2) {
          for (const node of satelliteNodes) {
            if (node.platformIds.includes(i)) {
              targetTilt += Math.sin(node.spin * 0.9) * 0.09;
            }
          }
        }

        // Weight lean when the player moves across the platform
        const pdx = player.x - pl.x;
        const pdy = player.y - pl.y;
        if (Math.abs(pdx) < pl.w * 0.6 && Math.abs(pdy) < pl.h * 0.9) {
          targetTilt += (pdx / (pl.w * 0.5)) * 0.22;
          pl.glow = Math.min(1, pl.glow + dt * 1.6);
        }

        // Impulse when an expanding Fracture Pulse sweeps across the platform
        const distCenter = Math.hypot(pl.x - arena.cx, pl.y - arena.cy);
        for (const pulse of pulses) {
          if (Math.abs(pulse.r - distCenter) < 18) {
            pl.tiltVel += (pl.x >= arena.cx ? 1 : -1) * 2.4 * dt;
            pl.glow = 1;
            pl.shake = Math.min(10, pl.shake + 4.5);
          }
        }

        // Unstable platform tremors starting in Level 2
        if (wave >= 2) {
          targetTilt += Math.sin(time * 3.8 + pl.phase * 2.1) * 0.085;
          pl.shake = Math.max(pl.shake, Math.abs(Math.sin(time * 2.7 + pl.phase)) * 2.4);
        }

        // Spring-damper physics back toward targetTilt
        const spring = 26;
        const damping = 4.6;
        pl.tiltVel += (targetTilt - pl.tilt) * spring * dt;
        pl.tiltVel *= Math.max(0, 1 - damping * dt);
        pl.tilt += pl.tiltVel * dt;
        pl.tilt = Math.max(-0.42, Math.min(0.42, pl.tilt));
        pl.lift = Math.sin(time * 1.8 + pl.phase) * 2.5;
        pl.glow = Math.max(0, pl.glow - dt * 1.2);
      }
    }

    // Title screen idle animation
    if (mode !== "playing") {
      player.spinAngle += dt * 1.8;
      player.x = arena.cx + Math.cos(time * 0.55) * arena.radius * 0.14;
      player.y = arena.cy + Math.sin(time * 0.9) * arena.radius * 0.09;
      updateParticles(dt);
      return;
    }

    // Hitstop freeze frame for tactile shatter feel
    if (hitstop > 0) {
      hitstop -= dt;
      return;
    }

    timeLeft = Math.max(0, timeLeft - dt);
    updateTelemetryHUD();
    if (timeLeft <= 0) {
      audio.hurt();
      endGame("TIME UP");
      return;
    }

    // Combo decay
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 1;
        updateHUD();
      }
    }

    // Player movement
    let ix = 0;
    let iy = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) iy -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) iy += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) ix -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) ix += 1;
    const ilen = Math.hypot(ix, iy);
    if (ilen > 0) {
      ix /= ilen;
      iy /= ilen;
    }

    const accel = player.dashTime > 0 ? 420 : 1480;
    player.vx += ix * accel * dt;
    player.vy += iy * accel * dt;

    const drag = player.dashTime > 0 ? 0.94 : 0.88;
    const dragPow = Math.pow(drag, dt * 60);
    player.vx *= dragPow;
    player.vy *= dragPow;

    player.x += player.vx * dt;
    player.y += player.vy * dt;
    constrainToQuarry(player, 0.5);
    for (const pl of tiltingPlatforms) {
      if (resolveCirclePlatformCollision(player, pl)) {
        pl.glow = Math.min(1, pl.glow + 0.18);
      }
    }

    player.invuln = Math.max(0, player.invuln - dt);
    player.dashTime = Math.max(0, player.dashTime - dt);
    player.interactTimer = Math.max(0, player.interactTimer - dt);
    player.spin = Math.min(player.maxSpin, player.spin + dt * 16);
    player.spinAngle += dt * (player.dashTime > 0 ? 18 : 3.8);
    player.tiltX += (player.vx * 0.0022 - player.tiltX) * Math.min(1, dt * 10);
    player.tiltY += (player.vy * 0.0022 - player.tiltY) * Math.min(1, dt * 10);

    // Character facing & walk/idle animation cycle
    const speed = Math.hypot(player.vx, player.vy);
    player.isMoving = ilen > 0 || speed > 36;
    if (Math.abs(ix) > 0.1) player.facing = ix > 0 ? 1 : -1;
    else if (Math.abs(player.vx) > 25) player.facing = player.vx > 0 ? 1 : -1;

    if (player.isMoving) {
      player.walkCycle += dt * (8 + Math.min(speed / 45, 7));
      player.stepTimer -= dt;
      if (player.stepTimer <= 0 && player.dashTime <= 0) {
        player.stepTimer = 0.18;
        particles.push({
          x: player.x + (Math.random() - 0.5) * 6,
          y: player.y + 13,
          vx: -player.vx * 0.12 + (Math.random() - 0.5) * 20,
          vy: -8 - Math.random() * 14,
          size: 2.2 + Math.random() * 2,
          rot: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 6,
          life: 0.28,
          maxLife: 0.28,
          color: "rgba(255, 160, 90, 0.65)",
          kind: "shard",
        });
      }
    } else {
      player.walkCycle += dt * 1.4;
    }

    // Player trail
    player.trail.push({ x: player.x, y: player.y, dash: player.dashTime > 0 });
    if (player.trail.length > 14) player.trail.shift();

    // Update spin bar
    spinFill.style.width = `${(player.spin / player.maxSpin) * 100}%`;

    // Level 1 is a calm guided tutorial — pause hostile spawns until Level 2
    if (wave > 1) {
      shardTimer -= dt;
      if (shardTimer <= 0) {
        spawnShard();
        shardTimer = Math.max(0.42, 1.35 - wave * 0.09);
      }

      mineTimer -= dt;
      if (mineTimer <= 0 && mines.length < Math.min(2 + wave, 7)) {
        spawnMine();
        mineTimer = Math.max(1.8, 3.8 - wave * 0.18);
      }

      pulseTimer -= dt;
      if (pulseTimer <= 0) {
        spawnPulse();
        pulseTimer = Math.max(4.4, 8.2 - wave * 0.35);
      }

      // Shattering obsidian cleavage planes (more frequent glass hazards in Level 2+)
      cleavageTimer -= dt;
      if (cleavageTimer <= 0) {
        spawnCleavagePlane();
        cleavageTimer = Math.max(3.0, 5.4 - wave * 0.35);
      }

      // Orbiting satellite gyroscope nodes (Level 2+)
      for (const node of satelliteNodes) {
        node.angle += node.speed * (1 + (wave - 2) * 0.12) * dt;
        node.spin += dt * 3.2;
      }
    } else if (tutorialStep === 2) {
      tutorialDoneTimer -= dt;
      if (tutorialDoneTimer <= 0) {
        rewardLevelComplete(1);
        showVictoryScreen(1);
      }
    }

    for (let i = cleavagePlanes.length - 1; i >= 0; i--) {
      const cp = cleavagePlanes[i];
      if (!cp.shattered) {
        cp.warn -= dt;
        if (cp.warn <= 0) {
          cp.shattered = true;
          shake = Math.max(shake, 10);
          audio.shatter();
          applyQuarryForce(cp.cx, cp.cy, 1.3);

          const dx = Math.cos(cp.angle);
          const dy = Math.sin(cp.angle);
          // Burst of obsidian glass shards along the cleavage line
          for (let s = -4; s <= 4; s++) {
            const sx = cp.cx + dx * (s * arena.radius * 0.16);
            const sy = cp.cy + dy * (s * arena.radius * 0.16);
            spawnGlassShatter(sx, sy, s % 2 === 0 ? "#ffb72b" : "#94a3b8", 4);
          }

          // Damage player if standing on the fault line without dashing
          const nx = -dy;
          const ny = dx;
          const perpDist = Math.abs((player.x - cp.cx) * nx + (player.y - cp.cy) * ny);
          if (perpDist < cp.halfWidth + player.radius * 0.65 && player.dashTime <= 0) {
            damagePlayer(cp.cx, cp.cy);
          }
        }
      } else {
        cp.life -= dt;
        if (cp.life <= 0) {
          cleavagePlanes.splice(i, 1);
        }
      }
    }

    // Prisms
    for (let i = prisms.length - 1; i >= 0; i--) {
      const p = prisms[i];
      p.phase += dt * 3.5;
      if (Math.hypot(player.x - p.x, player.y - p.y) < player.radius + p.r + 4) {
        prisms.splice(i, 1);
        player.spin = Math.min(player.maxSpin, player.spin + 22);
        player.interactTimer = 0.36;
        player.interactColor = p.color;
        audio.pickup(combo);
        spawnGlassShatter(p.x, p.y, p.color, 10);
        spawnRing(p.x, p.y, p.color, 8, 42, 0.25);
        addScore(50, p.x, p.y - 10, p.color);
        spawnPrism();
      }
    }

    // Positive (+) and Negative (-) polarity blocks
    for (let i = polarityBlocks.length - 1; i >= 0; i--) {
      const b = polarityBlocks[i];
      b.phase += dt * 2.6;
      const dist = Math.hypot(player.x - b.x, player.y - b.y);
      if (dist < player.radius + b.size * 0.55) {
        polarityBlocks.splice(i, 1);
        const isPos = b.polarity > 0;
        const color = isPos ? "#38bdf8" : "#f43f5e";
        player.interactTimer = 0.34;
        player.interactColor = color;

        if (isPos) {
          player.spin = Math.min(player.maxSpin, player.spin + 28);
          for (const rg of gyroRings) rg.userVel += 0.9;
          applyQuarryForce(b.x, b.y, 0.85);
          audio.pickup(combo + 2);
          spawnGlassShatter(b.x, b.y, color, 12);
          spawnRing(b.x, b.y, color, 10, 48, 0.28);
          addScore(75, b.x, b.y - 12, color);
        } else {
          for (const rg of gyroRings) rg.userVel -= 1.4;
          applyQuarryForce(b.x, b.y, -1.35);
          spawnGlassShatter(b.x, b.y, color, 14);
          spawnRing(b.x, b.y, color, 10, 56, 0.3);
          if (player.dashTime > 0) {
            shatters += 1;
            audio.shatter();
            addScore(120, b.x, b.y - 12, "#fb7185");
          } else {
            audio.tone(170, 0.16, "sawtooth", 0.08, 95);
            const pushA = Math.atan2(player.y - b.y, player.x - b.x);
            player.vx += Math.cos(pushA) * 210;
            player.vy += Math.sin(pushA) * 210;
            addPopup(b.x, b.y - 12, "- CHARGE", color);
          }
        }
        // Check for opposite polarity pairing (+ and -) to lock the bridge
        if (lastPolarity !== 0 && lastPolarity !== b.polarity) {
          lastPolarity = 0;
          bridgeLockedTimer = 6.0;
          for (const pl of tiltingPlatforms) {
            pl.tiltVel = 0;
            pl.glow = 1;
            pl.shake = 6.5;
          }
          // Reward successful bridge creation
          player.spin = player.maxSpin;
          if (player.shields < 3) {
            player.shields += 1;
            addPopup(player.x, player.y - 26, "+1 SHIELD", "#6ee7f8");
          }
          audio.waveUp();
          spawnRing(arena.cx, arena.cy, "#6ee7f8", 22, arena.radius * 0.82, 0.55);
          spawnGlassShatter(arena.cx, arena.cy, "#6ee7f8", 16);
          addPopup(arena.cx, arena.cy - 28, "BRIDGE LOCKED", "#6ee7f8");
          addScore(200, arena.cx, arena.cy + 6, "#ffb72b");
          if (wave === 1 && tutorialStep === 1) {
            tutorialStep = 2;
            tutorialDoneTimer = 2.0;
            addPopup(arena.cx, arena.cy - 56, "TUTORIAL COMPLETE", "#ffd166");
          }
        } else {
          lastPolarity = b.polarity;
        }
        spawnPolarityBlock(b.polarity);
      }
    }

    // Shards
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      if (s.telegraph > 0) {
        s.telegraph -= dt;
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life += dt;

      const distFromCenter = Math.hypot(s.x - arena.cx, s.y - arena.cy);
      if (distFromCenter > arena.radius + 70 || s.life > 4.5) {
        shards.splice(i, 1);
        continue;
      }

      if (Math.hypot(player.x - s.x, player.y - s.y) < player.radius + 11) {
        if (player.dashTime > 0) {
          shards.splice(i, 1);
          shatters += 1;
          player.interactTimer = 0.3;
          player.interactColor = "#ffb72b";
          hitstop = 0.032;
          shake = Math.max(shake, 8);
          audio.shatter();
          spawnGlassShatter(s.x, s.y, "#ffb72b", 16);
          spawnRing(s.x, s.y, "#ffb72b", 10, 52, 0.26);
          addScore(100, s.x, s.y, "#ffb72b");
        } else {
          shards.splice(i, 1);
          damagePlayer(s.x, s.y);
        }
      }
    }

    // Mines
    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i];
      m.pulse += dt * 4.2;
      const dx = player.x - m.x;
      const dy = player.y - m.y;
      const dist = Math.hypot(dx, dy) || 1;
      m.vx += (dx / dist) * m.speed * 1.4 * dt;
      m.vy += (dy / dist) * m.speed * 1.4 * dt;
      m.vx *= 0.96;
      m.vy *= 0.96;
      m.x += m.vx * dt;
      m.y += m.vy * dt;

      if (dist < player.radius + m.r) {
        if (player.dashTime > 0) {
          mines.splice(i, 1);
          shatters += 1;
          hitstop = 0.045;
          shake = Math.max(shake, 10);
          audio.shatter();
          spawnGlassShatter(m.x, m.y, "#ff5d1f", 20);
          spawnRing(m.x, m.y, "#ff5d1f", 14, 66, 0.3);
          addScore(150, m.x, m.y, "#ff8a3d");
        } else {
          mines.splice(i, 1);
          damagePlayer(m.x, m.y);
        }
      }
    }

    // Fracture Pulses (expanding molten rings)
    for (let i = pulses.length - 1; i >= 0; i--) {
      const pl = pulses[i];
      pl.r += pl.speed * dt;
      if (pl.r > pl.maxR) {
        pulses.splice(i, 1);
        continue;
      }
      if (!pl.hit && player.dashTime <= 0) {
        const d = Math.hypot(player.x - pl.x, player.y - pl.y);
        if (Math.abs(d - pl.r) < player.radius * 0.72) {
          pl.hit = true;
          damagePlayer(pl.x, pl.y);
        }
      }
    }

    updateParticles(dt);
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      if (p.kind === "shard") {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.rot += p.vRot * dt;
      } else if (p.kind === "ring") {
        const t = 1 - p.life / p.maxLife;
        p.r = p.endR * t;
      }
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      const pp = popups[i];
      pp.life -= dt;
      pp.y -= 42 * dt;
      if (pp.life <= 0) popups.splice(i, 1);
    }
  }

  // Drawing Helpers
  function traceOctagon(cx, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < arena.sides; i++) {
      const a = (Math.PI * 2 * i) / arena.sides + Math.PI / arena.sides;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawQuarry() {
    // Deep volcanic background with warm magma halo around the quarry pit
    const bgGrad = ctx.createRadialGradient(
      arena.cx,
      arena.cy,
      arena.radius * 0.35,
      arena.cx,
      arena.cy,
      Math.max(width, height) * 0.78
    );
    bgGrad.addColorStop(0, "#2b1615");
    bgGrad.addColorStop(0.45, "#14101a");
    bgGrad.addColorStop(1, "#05060a");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Flowing molten lava rivers beneath the outer cliffs
    for (const rv of lavaRivers) {
      const pulse = 0.65 + 0.25 * Math.sin(time * 1.7 + rv.phase);
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      rv.pts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.strokeStyle = `rgba(180, 40, 12, ${0.42 * pulse})`;
      ctx.lineWidth = rv.width + 18;
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 93, 31, ${0.65 * pulse})`;
      ctx.lineWidth = rv.width * 0.72;
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 210, 95, ${0.55 * pulse})`;
      ctx.lineWidth = rv.width * 0.28;
      ctx.stroke();
      ctx.restore();
    }

    // Dark faceted obsidian rock outcrops around the outer quarry
    for (const rock of obsidianRocks) {
      ctx.save();
      ctx.translate(rock.x, rock.y);
      ctx.beginPath();
      rock.verts.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();
      ctx.fillStyle = `rgb(${rock.shade}, ${rock.shade + 3}, ${rock.shade + 11})`;
      ctx.fill();

      // Inner dark glassy facet plane
      ctx.beginPath();
      rock.verts.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x * 0.55, v.y * 0.55 - 4);
        else ctx.lineTo(v.x * 0.55, v.y * 0.55 - 4);
      });
      ctx.closePath();
      ctx.fillStyle = `rgba(54, 66, 98, 0.35)`;
      ctx.fill();

      // Subtle lava rim highlight on the side facing the pit
      ctx.strokeStyle = "rgba(255, 118, 42, 0.26)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // Glowing crystal formations nestled in the basalt cliffs
    for (const cl of crystalClusters) {
      const glint = 0.55 + 0.3 * Math.sin(time * 2.2 + cl.phase);
      ctx.save();
      ctx.translate(cl.x, cl.y);
      ctx.shadowColor = cl.color;
      ctx.shadowBlur = 14 * glint;
      for (const sh of cl.shards) {
        ctx.save();
        ctx.rotate(sh.angle);
        ctx.beginPath();
        ctx.moveTo(0, -sh.w);
        ctx.lineTo(sh.len, 0);
        ctx.lineTo(0, sh.w);
        ctx.lineTo(-sh.w * 0.6, 0);
        ctx.closePath();
        ctx.fillStyle = cl.color;
        ctx.globalAlpha = 0.52 + glint * 0.28;
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // Outer stepped basalt rim
    traceOctagon(arena.cx, arena.cy, arena.radius + 36);
    ctx.fillStyle = "#0b0d14";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 93, 31, 0.32)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    traceOctagon(arena.cx, arena.cy, arena.radius + 16);
    ctx.fillStyle = "#141824";
    ctx.fill();
    ctx.strokeStyle = "#2b334a";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Inner obsidian quarry floor
    ctx.save();
    traceOctagon(arena.cx, arena.cy, arena.radius);
    const floorGrad = ctx.createRadialGradient(
      arena.cx,
      arena.cy,
      20,
      arena.cx,
      arena.cy,
      arena.radius
    );
    floorGrad.addColorStop(0, "#191e2e");
    floorGrad.addColorStop(0.7, "#0f131e");
    floorGrad.addColorStop(1, "#090b12");
    ctx.fillStyle = floorGrad;
    ctx.fill();
    ctx.clip();

    // Subtle concentric quarry rings
    ctx.strokeStyle = "rgba(120, 140, 185, 0.08)";
    ctx.lineWidth = 1;
    for (let r = arena.radius * 0.25; r < arena.radius; r += arena.radius * 0.25) {
      ctx.beginPath();
      ctx.arc(arena.cx, arena.cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Glowing magma fissures
    for (const c of basaltCracks) {
      const pulse = 0.28 + 0.16 * Math.sin(time * 2.1 + c.phase);
      ctx.beginPath();
      c.pts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.strokeStyle = `rgba(255, 93, 31, ${pulse})`;
      ctx.lineWidth = c.width + 1.5;
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 198, 75, ${pulse * 0.8})`;
      ctx.lineWidth = c.width * 0.6;
      ctx.stroke();
    }

    ctx.restore();

    // Crisp glass rim bevel
    traceOctagon(arena.cx, arena.cy, arena.radius);
    ctx.strokeStyle = "#3f4c6e";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 183, 43, 0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Rim Vents
    for (const v of quarryVents) {
      ctx.save();
      ctx.translate(v.x, v.y);
      ctx.rotate(v.angle);
      const g = v.glow;
      ctx.fillStyle = g > 0.05 ? `rgba(255, 140, 40, ${0.4 + g * 0.6})` : "#232a3d";
      ctx.beginPath();
      ctx.moveTo(-6, -10);
      ctx.lineTo(8, 0);
      ctx.lineTo(-6, 10);
      ctx.closePath();
      ctx.fill();
      if (g > 0.05) {
        ctx.shadowColor = "#ff5d1f";
        ctx.shadowBlur = 18 * g;
        ctx.strokeStyle = "#ffd166";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawEmbers() {
    for (const e of bgEmbers) {
      ctx.fillStyle = `rgba(255, 145, 50, ${e.alpha * (0.65 + 0.35 * Math.sin(time * 3 + e.phase))})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPrisms() {
    for (const p of prisms) {
      const bob = Math.sin(p.phase) * 3;
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      ctx.rotate(p.phase * 0.6);

      ctx.shadowColor = p.color;
      ctx.shadowBlur = 16;

      ctx.beginPath();
      ctx.moveTo(0, -p.r);
      ctx.lineTo(p.r * 0.78, 0);
      ctx.lineTo(0, p.r);
      ctx.lineTo(-p.r * 0.78, 0);
      ctx.closePath();
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawShards() {
    for (const s of shards) {
      if (s.telegraph > 0) {
        const progress = 1 - s.telegraph / s.maxTelegraph;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 93, 31, ${0.22 + progress * 0.55})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(
          s.x + Math.cos(s.angle) * arena.radius * 1.6,
          s.y + Math.sin(s.angle) * arena.radius * 1.6
        );
        ctx.stroke();
        ctx.restore();
        continue;
      }

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.shadowColor = "#ff5d1f";
      ctx.shadowBlur = 12;

      ctx.beginPath();
      ctx.moveTo(s.len * 0.65, 0);
      ctx.lineTo(-s.len * 0.5, -s.width);
      ctx.lineTo(-s.len * 0.28, 0);
      ctx.lineTo(-s.len * 0.5, s.width);
      ctx.closePath();
      ctx.fillStyle = "#161925";
      ctx.fill();
      ctx.strokeStyle = "#ff7a33";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawMines() {
    for (const m of mines) {
      const s = 1 + Math.sin(m.pulse) * 0.1;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.scale(s, s);
      ctx.rotate(time * 1.4);

      ctx.shadowColor = "#ff4518";
      ctx.shadowBlur = 16;

      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6;
        const r = i % 2 === 0 ? m.r : m.r * 0.72;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = "#221010";
      ctx.fill();
      ctx.strokeStyle = "#ff5d1f";
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffb72b";
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPulses() {
    for (const pl of pulses) {
      const alpha = Math.max(0, 1 - pl.r / pl.maxR);
      ctx.save();
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 93, 31, ${0.35 + alpha * 0.6})`;
      ctx.lineWidth = 4;
      ctx.shadowColor = "#ff5d1f";
      ctx.shadowBlur = 14;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawGyroscope() {
    // Motion trail
    for (let i = 0; i < player.trail.length; i++) {
      const t = player.trail[i];
      const frac = i / player.trail.length;
      ctx.beginPath();
      ctx.arc(t.x, t.y, player.radius * (0.35 + frac * 0.55), 0, Math.PI * 2);
      ctx.fillStyle = t.dash
        ? `rgba(255, 183, 43, ${frac * 0.34})`
        : `rgba(110, 231, 248, ${frac * 0.14})`;
      ctx.fill();
    }

    const blink = player.invuln > 0 && player.dashTime <= 0 && Math.floor(time * 18) % 2 === 0;
    if (blink) return;

    const dashing = player.dashTime > 0;
    const interacting = player.interactTimer > 0;
    const walking = player.isMoving && !dashing;
    const bob = walking
      ? Math.abs(Math.sin(player.walkCycle)) * -3.2
      : Math.sin(time * 3.1) * 1.6;
    const stride = walking ? Math.sin(player.walkCycle) : 0;
    const lean = dashing ? 0.24 * player.facing : walking ? 0.08 * player.facing : 0;

    ctx.save();
    ctx.translate(player.x, player.y);

    // Ground contact shadow
    ctx.beginPath();
    ctx.ellipse(0, 15, dashing ? 13 : 10, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fill();

    // Diegetic outer spin aura
    ctx.beginPath();
    ctx.arc(0, 0, player.radius + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (player.spin / player.maxSpin));
    ctx.strokeStyle = dashing ? "rgba(255, 224, 130, 0.9)" : "rgba(255, 183, 43, 0.4)";
    ctx.lineWidth = dashing ? 3 : 2;
    ctx.stroke();

    // Orbiting outer Obsidian Gyroscope gimbal ring (behind/around character)
    ctx.save();
    ctx.rotate(player.spinAngle);
    ctx.scale(1, 0.44 + 0.26 * Math.sin(player.spinAngle * 0.7));
    ctx.beginPath();
    ctx.arc(0, 0, player.radius + 5, 0, Math.PI * 2);
    ctx.strokeStyle = dashing ? "#ffd166" : interacting ? player.interactColor : "#ffb72b";
    ctx.lineWidth = dashing || interacting ? 3 : 2.1;
    ctx.shadowColor = dashing ? "#ff5d1f" : interacting ? player.interactColor : "#ffb72b";
    ctx.shadowBlur = dashing || interacting ? 18 : 8;
    ctx.stroke();
    ctx.restore();

    // Inner counter-rotating gimbal ring
    ctx.save();
    ctx.rotate(-player.spinAngle * 1.45 + 0.9);
    ctx.scale(0.46 + 0.24 * Math.cos(player.spinAngle), 1);
    ctx.beginPath();
    ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
    ctx.strokeStyle = dashing ? "#fff3b0" : "rgba(110, 231, 248, 0.72)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // --- Small 2D Player Character ---
    ctx.save();
    ctx.translate(0, bob);
    ctx.rotate(lean);
    ctx.scale(player.facing, 1);

    // Flowing scarf (sways on idle, streams behind while walking/dashing)
    const scarfWave = Math.sin(time * (walking ? 12 : 4)) * (walking ? 4 : 2.2);
    ctx.beginPath();
    ctx.moveTo(-2, -1);
    ctx.quadraticCurveTo(-11, 2 + scarfWave, -17 - (dashing ? 5 : 0), 5 - scarfWave * 0.4);
    ctx.strokeStyle = dashing ? "#ffd166" : "#ff6a2b";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.stroke();

    // Back leg
    ctx.strokeStyle = "#1b2234";
    ctx.lineWidth = 3.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-2, 7);
    ctx.lineTo(-2 - stride * 5, 13.5);
    ctx.stroke();

    // Front leg
    ctx.strokeStyle = "#2b354f";
    ctx.beginPath();
    ctx.moveTo(2, 7);
    ctx.lineTo(2 + stride * 5, 13.5);
    ctx.stroke();

    // Cloak / Tunic torso
    ctx.fillStyle = "#151b2a";
    ctx.strokeStyle = dashing ? "#ffb72b" : "#6ee7f8";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-6.5, -2);
    ctx.lineTo(6.5, -2);
    ctx.lineTo(8, 8.5);
    ctx.lineTo(-8, 8.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hooded obsidian head
    ctx.fillStyle = "#0e121d";
    ctx.strokeStyle = "#3f4f73";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -7.5, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing visor / eyes (blinks softly on idle, flares on interaction)
    const isBlinking = !walking && !dashing && !interacting && Math.sin(time * 0.9) > 0.97;
    if (!isBlinking) {
      ctx.fillStyle = interacting ? player.interactColor : dashing ? "#fff3b0" : "#6ee7f8";
      ctx.shadowColor = interacting ? player.interactColor : "#6ee7f8";
      ctx.shadowBlur = interacting || dashing ? 10 : 5;
      ctx.fillRect(1.2, -9.2, 4.4, 2.5);
      ctx.shadowBlur = 0;
    }

    // Front arm & arcane gauntlet (raises during interaction animation)
    ctx.strokeStyle = "#2b354f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (interacting) {
      ctx.moveTo(4, 1);
      ctx.lineTo(13, -3.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(14, -4, 3.6 + Math.sin(time * 28) * 0.9, 0, Math.PI * 2);
      ctx.fillStyle = player.interactColor;
      ctx.shadowColor = player.interactColor;
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      ctx.moveTo(3, 1);
      ctx.lineTo(4 - stride * 4.5, 6.5);
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      if (p.kind === "ring") {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = alpha * 0.8;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(p.size, 0);
        ctx.lineTo(-p.size * 0.7, -p.size * 0.65);
        ctx.lineTo(-p.size * 0.5, p.size * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    for (const pp of popups) {
      const alpha = Math.max(0, pp.life / pp.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = "800 15px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = pp.color;
      ctx.shadowColor = "rgba(0,0,0,0.85)";
      ctx.shadowBlur = 8;
      ctx.fillText(pp.text, pp.x, pp.y);
      ctx.restore();
    }
  }

  function drawCentralGyroscope() {
    const cx = arena.cx;
    const cy = arena.cy;
    const baseR = Math.min(arena.radius * 0.25, 84);
    const speedScale = 1 + (wave - 1) * 0.14;
    const t = time * speedScale;
    const pulseGlow = pulses.length > 0 ? 1 : 0.45 + 0.2 * Math.sin(time * 2.4);

    ctx.save();
    ctx.translate(cx, cy);

    // Stepped obsidian socket pedestal
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 1.18, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(8, 10, 16, 0.78)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 130, 50, 0.28)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Subtle radial calibration ticks
    ctx.strokeStyle = "rgba(110, 231, 248, 0.22)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 16; i++) {
      const a = (Math.PI * 2 * i) / 16 + t * 0.08;
      const r1 = baseR * (i % 4 === 0 ? 1.02 : 1.08);
      const r2 = baseR * 1.15;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      ctx.stroke();
    }

    // Helper for a 3D-projected vitric-edge gimbal ring
    const drawVitricRing = (rg, isActive, isSelected) => {
      const r = baseR * rg.scale;
      const tilt = Math.cos(t * rg.tiltSpeed + rg.tiltOffset);
      ctx.save();
      ctx.rotate(rg.angle);
      ctx.scale(1, Math.max(0.22, Math.abs(tilt)));

      // Soft outer glass glow
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = rg.glow;
      ctx.lineWidth = rg.width + (isActive ? 7 : 2.6);
      ctx.globalAlpha = isActive ? 0.55 : 0.22 * pulseGlow + 0.16;
      ctx.stroke();

      // Main vitric body
      ctx.globalAlpha = isActive ? 0.98 : 0.85;
      ctx.strokeStyle = isSelected ? "#263350" : "#161d2e";
      ctx.lineWidth = rg.width + (isActive ? 1.5 : 0);
      ctx.stroke();

      // Razor specular edge
      ctx.strokeStyle = isActive ? "#ffffff" : rg.edge;
      ctx.lineWidth = isActive ? 2.2 : 1.5;
      ctx.shadowColor = rg.edge;
      ctx.shadowBlur = isActive ? 20 : 10 * pulseGlow;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Cardinal gimbal pivot pins
      if (rg.pins) {
        ctx.fillStyle = isActive ? "#ffffff" : rg.edge;
        for (let p = 0; p < rg.pins; p++) {
          const pa = (Math.PI * 2 * p) / rg.pins;
          ctx.beginPath();
          ctx.arc(Math.cos(pa) * r, Math.sin(pa) * r, isActive ? 3.4 : 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    // Draw all 4 central vitric-edge gimbal rings (mouse hover/selection highlighted)
    for (let i = 0; i < gyroRings.length; i++) {
      const isSelected = i === selectedRing || i === dragRing;
      const isActive = isSelected || i === hoveredRing;
      drawVitricRing(gyroRings[i], isActive, isSelected);
    }

    // Central faceted obsidian glass core
    const coreR = baseR * 0.2;
    ctx.save();
    ctx.rotate(t * 0.6);
    ctx.shadowColor = pulses.length > 0 ? "#ff5d1f" : "#6ee7f8";
    ctx.shadowBlur = 18 * pulseGlow;
    ctx.beginPath();
    ctx.moveTo(0, -coreR);
    ctx.lineTo(coreR * 0.88, 0);
    ctx.lineTo(0, coreR);
    ctx.lineTo(-coreR * 0.88, 0);
    ctx.closePath();
    ctx.fillStyle = "#0e1320";
    ctx.fill();
    ctx.strokeStyle = "#e0f7ff";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Inner incandescent spark
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = pulses.length > 0 ? "#ffb72b" : "#6ee7f8";
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawTiltingPlatforms() {
    const locked = bridgeLockedTimer > 0;

    // Draw locked energy bridge beams connecting the 4 platforms when paired
    if (locked && tiltingPlatforms.length === 4) {
      const pulse = 0.65 + 0.3 * Math.sin(time * 8);
      ctx.save();
      ctx.strokeStyle = `rgba(110, 231, 248, ${0.55 * pulse})`;
      ctx.lineWidth = 5;
      ctx.shadowColor = "#6ee7f8";
      ctx.shadowBlur = 16;
      ctx.beginPath();
      for (let i = 0; i < tiltingPlatforms.length; i++) {
        const a = tiltingPlatforms[i];
        const b = tiltingPlatforms[(i + 1) % tiltingPlatforms.length];
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 214, 102, ${0.75 * pulse})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    for (const pl of tiltingPlatforms) {
      const sx = pl.shake > 0.1 ? (Math.random() - 0.5) * pl.shake : 0;
      const sy = pl.shake > 0.1 ? (Math.random() - 0.5) * pl.shake : 0;
      ctx.save();
      ctx.translate(pl.x + sx, pl.y + pl.lift + sy);
      ctx.rotate(pl.tilt);

      const hw = pl.w * 0.5;
      const hh = pl.h * 0.5;

      // Cast magma shadow beneath the tilted slab
      ctx.beginPath();
      ctx.roundRect(-hw + 3, hh * 0.65, pl.w - 6, 8, 4);
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      ctx.fill();

      // Underside lava-lit bevel
      ctx.beginPath();
      ctx.roundRect(-hw, -hh + 5, pl.w, pl.h, 5);
      ctx.fillStyle = locked
        ? "rgba(110, 231, 248, 0.35)"
        : pl.glow > 0.1
          ? `rgba(255, 110, 40, ${0.28 + pl.glow * 0.42})`
          : "#1c1518";
      ctx.fill();

      // Obsidian slab top surface
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, pl.w, pl.h, 5);
      ctx.fillStyle = locked ? "#122436" : "#151c2c";
      ctx.fill();
      ctx.strokeStyle = locked ? "#6ee7f8" : pl.glow > 0.15 ? "#ffb72b" : "#3a4a6e";
      ctx.lineWidth = locked || pl.glow > 0.15 ? 2 : 1.4;
      ctx.stroke();

      // Center equilibrium notch
      ctx.fillStyle = locked ? "#ffd166" : pl.glow > 0.15 ? "#6ee7f8" : "rgba(110, 231, 248, 0.35)";
      ctx.fillRect(-10, -2, 20, 4);

      ctx.restore();
    }
  }

  function drawPolarityBlocks() {
    for (const b of polarityBlocks) {
      const isPos = b.polarity > 0;
      const color = isPos ? "#38bdf8" : "#f43f5e";
      const glow = isPos ? "rgba(56, 189, 248, 0.65)" : "rgba(244, 63, 94, 0.65)";
      const bob = Math.sin(b.phase) * 2.5;
      const half = b.size * 0.5;

      ctx.save();
      ctx.translate(b.x, b.y + bob);
      ctx.rotate(b.rot + Math.sin(b.phase * 0.7) * 0.08);

      // Soft outer polarity glow
      ctx.shadowColor = glow;
      ctx.shadowBlur = 14;

      // Dark obsidian block body
      ctx.beginPath();
      ctx.roundRect(-half, -half, b.size, b.size, 5);
      ctx.fillStyle = isPos ? "#0e1a2b" : "#261018";
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner crisp + / - glyph
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(6, 0);
      if (isPos) {
        ctx.moveTo(0, -6);
        ctx.lineTo(0, 6);
      }
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawCleavagePlanes() {
    for (const cp of cleavagePlanes) {
      ctx.save();
      ctx.translate(cp.cx, cp.cy);
      ctx.rotate(cp.angle);
      const half = cp.len * 0.5;

      if (!cp.shattered) {
        const progress = 1 - cp.warn / cp.maxWarn;
        const blink = 0.55 + 0.45 * Math.sin(time * (14 + progress * 22));
        // Warning danger band
        ctx.fillStyle = `rgba(255, 93, 31, ${(0.06 + progress * 0.18) * blink})`;
        ctx.fillRect(-half, -cp.halfWidth, cp.len, cp.halfWidth * 2);

        // Pulsing dashed cleavage edge lines
        ctx.strokeStyle = `rgba(255, 183, 43, ${(0.4 + progress * 0.6) * blink})`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(-half, -cp.halfWidth);
        ctx.lineTo(half, -cp.halfWidth);
        ctx.moveTo(-half, cp.halfWidth);
        ctx.lineTo(half, cp.halfWidth);
        ctx.stroke();
        ctx.setLineDash([]);

        // Central glowing fault seam
        ctx.strokeStyle = `rgba(255, 224, 130, ${0.45 + progress * 0.55})`;
        ctx.lineWidth = 1.5 + progress * 2;
        ctx.shadowColor = "#ff5d1f";
        ctx.shadowBlur = 12 * progress;
        ctx.beginPath();
        ctx.moveTo(-half, 0);
        ctx.lineTo(half, 0);
        ctx.stroke();
      } else {
        const alpha = Math.max(0, cp.life / cp.maxLife);
        ctx.fillStyle = `rgba(255, 240, 200, ${alpha * 0.55})`;
        ctx.fillRect(-half, -cp.halfWidth * (0.4 + alpha * 0.7), cp.len, cp.halfWidth * 2 * (0.4 + alpha * 0.7));
        ctx.strokeStyle = `rgba(255, 110, 40, ${alpha})`;
        ctx.lineWidth = 3 * alpha;
        ctx.shadowColor = "#ff5d1f";
        ctx.shadowBlur = 20 * alpha;
        ctx.beginPath();
        ctx.moveTo(-half, 0);
        ctx.lineTo(half, 0);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawTutorialPrompt() {
    if (mode !== "playing" || wave !== 1) return;
    let label = "";
    if (tutorialStep === 0) label = "LEVEL 1 · DRAG ANY GYROSCOPE RING TO ROTATE IT";
    else if (tutorialStep === 1) {
      label = lastPolarity === 0
        ? "LEVEL 1 · COLLECT A (+) AND (-) BLOCK TO LOCK THE BRIDGE"
        : lastPolarity > 0
          ? "LEVEL 1 · (+) CHARGED — NOW COLLECT A (-) BLOCK"
          : "LEVEL 1 · (-) CHARGED — NOW COLLECT A (+) BLOCK";
    } else {
      label = "LEVEL 1 COMPLETE · ENTERING THE QUARRY...";
    }

    ctx.save();
    ctx.font = "700 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    const textW = ctx.measureText(label).width;
    const bx = arena.cx - textW * 0.5 - 18;
    const by = 68;
    ctx.fillStyle = "rgba(10, 14, 24, 0.78)";
    ctx.strokeStyle = tutorialStep === 2 ? "#ffd166" : "rgba(110, 231, 248, 0.55)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx, by, textW + 36, 32, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = tutorialStep === 2 ? "#ffd166" : "#e2f7ff";
    ctx.fillText(label, arena.cx, by + 20.5);
    ctx.restore();
  }

  function drawSatelliteNodes() {
    if (wave < 2) return;
    for (const node of satelliteNodes) {
      const nx = arena.cx + Math.cos(node.angle) * node.orbitDist;
      const ny = arena.cy + Math.sin(node.angle) * node.orbitDist;

      // Energy tether connecting satellite node to the central gyroscope and its linked platforms
      ctx.save();
      ctx.strokeStyle = node.color;
      ctx.globalAlpha = 0.22 + 0.12 * Math.sin(time * 5 + node.spin);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(arena.cx, arena.cy);
      ctx.lineTo(nx, ny);
      for (const pid of node.platformIds) {
        const pl = tiltingPlatforms[pid];
        if (pl) {
          ctx.moveTo(nx, ny);
          ctx.lineTo(pl.x, pl.y + pl.lift);
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Dual counter-rotating mini gimbal rings
      ctx.save();
      ctx.translate(nx, ny);
      ctx.rotate(node.spin);
      ctx.scale(1, 0.55 + 0.25 * Math.sin(node.spin * 0.7));
      ctx.beginPath();
      ctx.arc(0, 0, node.r, 0, Math.PI * 2);
      ctx.strokeStyle = node.color;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = node.color;
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(nx, ny);
      ctx.rotate(-node.spin * 1.4);
      ctx.scale(0.55, 1);
      ctx.beginPath();
      ctx.arc(0, 0, node.r * 0.72, 0, Math.PI * 2);
      ctx.strokeStyle = "#e0f7ff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // Core node crystal
      ctx.save();
      ctx.translate(nx, ny);
      ctx.fillStyle = "#0e1320";
      ctx.strokeStyle = node.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function render() {
    ctx.save();
    if (shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }

    drawQuarry();
    drawCleavagePlanes();
    drawCentralGyroscope();
    drawSatelliteNodes();
    drawTiltingPlatforms();
    drawEmbers();
    drawPulses();
    drawPrisms();
    drawPolarityBlocks();
    drawMines();
    drawShards();
    drawGyroscope();
    drawParticles();
    drawTutorialPrompt();

    ctx.restore();
  }

  // Main Loop
  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
