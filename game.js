
(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const $ = id => document.getElementById(id);

  const ui = {
    level: $("levelValue"),
    time: $("timeValue"),
    score: $("scoreValue"),
    chain: $("chainValue"),
    multiplier: $("multiplierValue"),
    comboFill: $("comboFill"),
    comboLabel: $("comboLabel"),
    objective: $("objectiveText"),
    overlay: $("overlay"),
    title: $("overlayTitle"),
    message: $("overlayMessage"),
    eyebrow: $("overlayEyebrow"),
    start: $("startButton"),
    restart: $("restartButton"),
    pause: $("pauseButton"),
    toast: $("toast"),
    best: $("bestScore"),
    chainButton: $("chainButton"),
    sound: $("soundButton"),
    dashButton: $("dashButton"),
    dashStatus: $("dashStatus"),
    shieldButton: $("shieldButton"),
    shieldStatus: $("shieldStatus"),
    levelStats: $("levelStats"),
    statTargets: $("statTargets"),
    statDamage: $("statDamage"),
    statPickups: $("statPickups"),
    statTime: $("statTime"),
    statScore: $("statScore")
  };

  const W = canvas.width;
  const H = canvas.height;
  const keys = new Set();

  let state = "menu";
  let level = 1;
  let score = 0;
  let timeLeft = 90;
  let combo = 0;
  let comboWindow = 0;
  let attackFlash = 0;
  let toastTimer = 0;
  let lastTime = 0;
  let soundOn = true;
  let bestScore = Number(localStorage.getItem("g0308Best") || 0);

  let player = null;
  let targets = [];
  let hazards = [];
  let particles = [];
  let obstacles = [];
  let healthPickups = [];
  let levelTwoTargetHits = 0;
  let shake = 0;

  let levelStats = {
    targetsDestroyed: 0,
    damageReceived: 0,
    pickupsCollected: 0,
    startingScore: 0,
    startTime: 0
  };

  ui.best.textContent = bestScore;

  const levels = {
    1: {
      duration: 90,
      objective: "OBJECTIVE: COMPLETE BOTH TRAINING DRONES",
      targets: [
        { x: 690, y: 185, hp: 3 },
        { x: 690, y: 365, hp: 3 }
      ],
      obstacles: [
        { x: 405, y: 270, w: 70, h: 150 },
        { x: 520, y: 120, w: 46, h: 70 },
        { x: 520, y: 350, w: 46, h: 70 }
      ],
      hazards: []
    },
    2: {
      duration: 105,
      objective: "OBJECTIVE: CLEAR BOTH MOVING TARGETS · WATCH THE PULSE ZONES",
      targets: [
        { x: 700, y: 170, hp: 4, move: true, phase: 0 },
        { x: 720, y: 365, hp: 4, move: true, phase: 2 }
      ],
      obstacles: [
        { x: 380, y: 145, w: 58, h: 90 },
        { x: 480, y: 330, w: 58, h: 90 }
      ],
      hazards: [
        { x: 555, y: 270, r: 43, phase: 0 },
        { x: 270, y: 270, r: 35, phase: 2 }
      ]
    }
  };

  function getMultiplier() {
    if (combo >= 5) return 3;
    if (combo >= 3) return 2;
    if (combo >= 2) return 1.5;
    return 1;
  }

  function resetLevelStats() {
    levelStats = {
      targetsDestroyed: 0,
      damageReceived: 0,
      pickupsCollected: 0,
      startingScore: score,
      startTime: performance.now()
    };

    if (ui.levelStats) {
      ui.levelStats.hidden = true;
    }
  }

  function showLevelStats() {
    const elapsed = Math.floor(
      (performance.now() - levelStats.startTime) / 1000
    );

    const levelScore = score - levelStats.startingScore;

    if (ui.statTargets) {
      ui.statTargets.textContent = levelStats.targetsDestroyed;
    }

    if (ui.statDamage) {
      ui.statDamage.textContent = `${levelStats.damageReceived} HP`;
    }

    if (ui.statPickups) {
      ui.statPickups.textContent = levelStats.pickupsCollected;
    }

    if (ui.statTime) {
      ui.statTime.textContent = `${elapsed}s`;
    }

    if (ui.statScore) {
      ui.statScore.textContent = levelScore;
    }

    if (ui.levelStats) {
      ui.levelStats.hidden = false;
    }
  }

  function resetLevel(n) {
    level = n;
    timeLeft = levels[n].duration;
    combo = 0;
    comboWindow = 0;
    attackFlash = 0;
    levelTwoTargetHits = 0;

    player = {
      x: 125,
      y: 270,
      r: 16,
      speed: 245,
      dir: 1,
      attack: 0,
      invuln: 0,
      health: 100,
      maxHealth: 100,
      dashTime: 0,
      dashCooldown: 0,
      dashDx: 1,
      dashDy: 0,
      dashTrailTimer: 0,
      shieldTime: 0,
      shieldCooldown: 0
    };

    targets = levels[n].targets.map((t, i) => ({
      ...t,
      id: i,
      maxHp: t.hp,
      flash: 0
    }));

    obstacles = levels[n].obstacles.map(o => ({ ...o }));
    hazards = levels[n].hazards.map(h => ({ ...h, active: false }));
    particles = [];
    healthPickups = [];

    resetLevelStats();

    ui.objective.textContent = levels[n].objective;
    updateHud();
  }

  function startGame() {
    score = 0;
    resetLevel(1);
    state = "playing";
    keys.clear();
    ui.overlay.classList.add("hidden");
    ui.pause.textContent = "Ⅱ PAUSE";
    ui.pause.setAttribute("aria-pressed", "false");
    ui.pause.setAttribute("aria-label", "Pause game");
    showToast("LEVEL 01 · TRAINING START");
    lastTime = performance.now();
  }

  function togglePause() {
    if (state === "playing") {
      state = "paused";
      keys.clear();

      document.querySelectorAll(".touch-key").forEach(btn => {
        btn.classList.remove("pressed");
      });

      showOverlay(
        "GAME <span>PAUSED</span>",
        "Your game is paused. Take your time and resume when ready.",
        "RESUME GAME",
        "PAUSE MENU"
      );

      ui.pause.textContent = "▶ RESUME";
      ui.pause.setAttribute("aria-pressed", "true");
      ui.pause.setAttribute("aria-label", "Resume game");

    } else if (state === "paused") {
      state = "playing";
      keys.clear();

      ui.overlay.classList.add("hidden");
      ui.pause.textContent = "Ⅱ PAUSE";
      ui.pause.setAttribute("aria-pressed", "false");
      ui.pause.setAttribute("aria-label", "Pause game");

      lastTime = performance.now();
    }
  }

  function showOverlay(title, message, buttonText, eyebrow = "G0308 · ACTION ARCADE") {
    ui.title.innerHTML = title;
    ui.message.textContent = message;
    ui.start.textContent = buttonText;
    ui.eyebrow.textContent = eyebrow;
    ui.overlay.classList.remove("hidden");
  }

  function showToast(message) {
    ui.toast.textContent = message;
    ui.toast.classList.add("show");
    toastTimer = 1.35;
  }

  function updateHud() {
    ui.level.textContent = `${String(level).padStart(2, "0")} / 02`;
    ui.time.textContent = Math.max(0, Math.ceil(timeLeft)).toString().padStart(2, "0");
    ui.score.textContent = String(score).padStart(4, "0");
    ui.chain.textContent = `x${combo}`;

    const multiplier = getMultiplier();
    ui.multiplier.textContent = `${multiplier.toFixed(1)}x`;

    const pct = Math.max(0, Math.min(100, comboWindow / 1.15 * 100));
    ui.comboFill.style.width = `${pct}%`;
    ui.comboLabel.textContent = comboWindow > 0 ? "CHAIN!" : "READY";

    if (player && ui.dashStatus) {
      ui.dashStatus.textContent =
        player.dashCooldown <= 0
          ? "READY"
          : `${player.dashCooldown.toFixed(1)}s`;

      ui.dashButton.disabled = player.dashCooldown > 0;
    }

    if (player && ui.shieldStatus) {
      if (player.shieldTime > 0) {
        ui.shieldStatus.textContent =
          `ACTIVE ${player.shieldTime.toFixed(1)}s`;
      } else if (player.shieldCooldown > 0) {
        ui.shieldStatus.textContent =
          `${player.shieldCooldown.toFixed(1)}s`;
      } else {
        ui.shieldStatus.textContent = "READY";
      }

      ui.shieldButton.disabled =
        player.shieldCooldown > 0 || player.shieldTime > 0;
    }
  }

  function circleRectCollision(cx, cy, r, rect) {
    const nx = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
    const ny = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
    return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
  }

  function movePlayer(dx, dy, dt, speedMultiplier = 1) {
    if (!dx && !dy) return;

    const length = Math.hypot(dx, dy) || 1;
    dx = dx / length * player.speed * speedMultiplier * dt;
    dy = dy / length * player.speed * speedMultiplier * dt;

    if (dx) player.dir = dx > 0 ? 1 : -1;

    const nx = Math.max(30, Math.min(W - 30, player.x + dx));

    if (!obstacles.some(o => circleRectCollision(nx, player.y, player.r, o))) {
      player.x = nx;
    }

    const ny = Math.max(30, Math.min(H - 30, player.y + dy));

    if (!obstacles.some(o => circleRectCollision(player.x, ny, player.r, o))) {
      player.y = ny;
    }
  }

  function doDash() {
    if (state !== "playing" || !player) return;
    if (player.dashCooldown > 0 || player.dashTime > 0) return;

    let dx = 0;
    let dy = 0;

    if (keys.has("ArrowLeft") || keys.has("a")) dx--;
    if (keys.has("ArrowRight") || keys.has("d")) dx++;
    if (keys.has("ArrowUp") || keys.has("w")) dy--;
    if (keys.has("ArrowDown") || keys.has("s")) dy++;

    if (dx === 0 && dy === 0) dx = player.dir;

    const length = Math.hypot(dx, dy) || 1;

    player.dashDx = dx / length;
    player.dashDy = dy / length;
    player.dashTime = 0.16;
    player.dashCooldown = 1.2;
    player.dashTrailTimer = 0;

    burst(player.x, player.y, "#62a9ff", 12);
    showToast("⚡ DASH!");
    playTone(720, 0.09);
    updateHud();
  }

  function doShield() {
    if (state !== "playing" || !player) return;
    if (player.shieldCooldown > 0 || player.shieldTime > 0) return;

    player.shieldTime = 2.5;
    player.shieldCooldown = 7;

    burst(player.x, player.y, "#75f5e5", 22);
    showToast("🛡 POWER SHIELD ACTIVATED!");
    playTone(620, 0.16);
    updateHud();
  }

  function spawnHealthPickup(x, y) {
    healthPickups.push({
      x,
      y,
      r: 12,
      life: 10,
      pulse: 0
    });

    burst(x, y, "#65ff91", 16);
  }

  function collectHealthPickup(pickup) {
    const oldHealth = player.health;

    player.health = Math.min(player.maxHealth, player.health + 15);
    const restored = player.health - oldHealth;

    levelStats.pickupsCollected++;

    burst(pickup.x, pickup.y, "#65ff91", 20);

    if (restored > 0) {
      showToast(`HEALTH +${restored} HP`);
      playTone(760, 0.16);
    } else {
      showToast("HEALTH ALREADY FULL!");
    }

    updateHud();
  }

  function updateHealthPickups(dt) {
    healthPickups.forEach(pickup => {
      pickup.life -= dt;
      pickup.pulse += dt * 5;

      const distance = Math.hypot(
        player.x - pickup.x,
        player.y - pickup.y
      );

      if (distance < player.r + pickup.r + 5) {
        collectHealthPickup(pickup);
        pickup.life = 0;
      }
    });

    healthPickups = healthPickups.filter(pickup => pickup.life > 0);
  }

  function drawHealthPickups() {
    healthPickups.forEach(pickup => {
      const pulse = Math.sin(pickup.pulse) * 3;

      ctx.save();
      ctx.translate(pickup.x, pickup.y);
      ctx.shadowBlur = 22;
      ctx.shadowColor = "#65ff91";
      ctx.fillStyle = "rgba(101,255,145,.2)";
      ctx.beginPath();
      ctx.arc(0, 0, pickup.r + 5 + pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#65ff91";
      ctx.beginPath();
      ctx.arc(0, 0, pickup.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = "#10251a";
      ctx.fillRect(-3, -8, 6, 16);
      ctx.fillRect(-8, -3, 16, 6);
      ctx.restore();
    });
  }

  function doChain() {
    if (state !== "playing" || !player || player.attack > 0.05) return;

    player.attack = 0.28;
    attackFlash = 0.18;

    const range = 88;

    const candidates = targets.filter(t =>
      t.hp > 0 &&
      Math.hypot(t.x - player.x, t.y - player.y) < range
    );

    if (candidates.length) {
      const target = candidates.sort((a, b) =>
        Math.hypot(a.x - player.x, a.y - player.y) -
        Math.hypot(b.x - player.x, b.y - player.y)
      )[0];

      target.hp--;
      target.flash = 0.2;

      if (comboWindow > 0) combo++;
      else combo = 1;

      comboWindow = 1.15;

      const multiplier = getMultiplier();
      const basePoints = 100;
      const gained = Math.round(basePoints * multiplier);

      score += gained;

      burst(target.x, target.y, "#42e8d1", 13);

      showToast(
        `CHAIN x${combo} · ${multiplier.toFixed(1)}x · +${gained}`
      );

      if (target.hp <= 0) {
        levelStats.targetsDestroyed++;

        const clearBonus = Math.round(150 * multiplier);
        score += clearBonus;

        burst(target.x, target.y, "#ffb454", 24);
        spawnHealthPickup(target.x, target.y);

        showToast(`TARGET CLEARED +${clearBonus} · HEALTH DROP`);

        if (level === 2) levelTwoTargetHits++;
      }

      playTone(480 + combo * 65, 0.07);
    } else {
      combo = 0;
      comboWindow = 0;
      showToast("MOVE CLOSER TO A TARGET");
      playTone(170, 0.06);
    }

    updateHud();

    if (targets.every(t => t.hp <= 0)) {
      completeLevel();
    }
  }

  function completeLevel() {
    if (level === 1) {
      player.health = Math.min(player.maxHealth, player.health + 25);
      score += 500;

      showLevelStats();

      state = "between";

      showOverlay(
        "LEVEL <span>01 CLEAR</span>",
        `Great chain work! Health restored to ${player.health}. Level 2 adds moving targets and timed hazard zones.`,
        "CONTINUE →",
        "TRAINING COMPLETE"
      );

      updateHud();
    } else {
      score += Math.ceil(timeLeft) * 10 + combo * 50;

      showLevelStats();

      state = "won";

      if (score > bestScore) {
        bestScore = score;
        localStorage.setItem("g0308Best", String(bestScore));
        ui.best.textContent = bestScore;
      }

      showOverlay(
        "YOU ARE <span>CHAMPION</span>",
        `Both levels cleared. Final score: ${score}. Your chain timing is on point.`,
        "PLAY AGAIN",
        "MISSION COMPLETE"
      );

      updateHud();
    }
  }

  function lose(message) {
    if (state !== "playing") return;

    state = "lost";

    showOverlay(
      "CHAIN <span>OVER</span>",
      `${message} Final score: ${score}. Reset and try a cleaner run.`,
      "TRY AGAIN",
      "TRAINING ENDED"
    );
  }

  function burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 170;

      particles.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: 0.35 + Math.random() * 0.45,
        max: 0.8,
        color,
        size: 2 + Math.random() * 3
      });
    }
  }

  function playTone(freq, duration) {
    if (!soundOn) return;

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const audio = playTone.ctx || (playTone.ctx = new AudioCtx());

      const osc = audio.createOscillator();
      const gain = audio.createGain();

      osc.type = "sine";
      osc.frequency.value = freq;

      gain.gain.setValueAtTime(0.045, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);

      osc.connect(gain);
      gain.connect(audio.destination);

      osc.start();
      osc.stop(audio.currentTime + duration);
    } catch (_) {}
  }

  function update(dt) {
    if (state !== "playing") return;

    timeLeft -= dt;

    if (timeLeft <= 0) {
      timeLeft = 0;
      updateHud();
      lose("Time ran out.");
      return;
    }

    comboWindow = Math.max(0, comboWindow - dt);
    if (comboWindow === 0) combo = 0;

    player.attack = Math.max(0, player.attack - dt);
    player.invuln = Math.max(0, player.invuln - dt);
    player.dashTime = Math.max(0, player.dashTime - dt);
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    player.shieldTime = Math.max(0, player.shieldTime - dt);
    player.shieldCooldown = Math.max(0, player.shieldCooldown - dt);
    attackFlash = Math.max(0, attackFlash - dt);

    toastTimer -= dt;

    if (toastTimer <= 0) {
      ui.toast.classList.remove("show");
    }

    let dx = 0;
    let dy = 0;

    if (keys.has("ArrowLeft") || keys.has("a")) dx--;
    if (keys.has("ArrowRight") || keys.has("d")) dx++;
    if (keys.has("ArrowUp") || keys.has("w")) dy--;
    if (keys.has("ArrowDown") || keys.has("s")) dy++;

    if (player.dashTime > 0) {
      movePlayer(player.dashDx, player.dashDy, dt, 3.1);
      player.dashTrailTimer -= dt;

      if (player.dashTrailTimer <= 0) {
        burst(player.x, player.y, "#62a9ff", 3);
        player.dashTrailTimer = 0.045;
      }
    } else {
      movePlayer(dx, dy, dt);
    }

    const now = performance.now() / 1000;

    hazards.forEach(h => {
      h.active = level === 2 && Math.sin(now * 1.65 + h.phase) > 0.58;
      h.pulse = (Math.sin(now * 2 + h.phase) + 1) / 2;

      if (
        h.active &&
        Math.hypot(player.x - h.x, player.y - h.y) < h.r + player.r - 5 &&
        player.invuln <= 0 &&
        player.shieldTime <= 0
      ) {
        player.invuln = 0.7;
        player.health = Math.max(0, player.health - 20);
        levelStats.damageReceived += 20;

        combo = 0;
        comboWindow = 0;
        score = Math.max(0, score - 50);

        burst(player.x, player.y, "#ff668d", 10);

        if (player.health <= 0) {
          updateHud();
          lose("Player health depleted.");
          return;
        }

        if (player.health <= 30) {
          showToast(`LOW HEALTH · ${player.health} HP LEFT!`);
        } else {
          showToast(`HAZARD HIT · -20 HP · ${player.health} LEFT`);
        }

        playTone(130, 0.12);
      }
    });

    if (state !== "playing") return;

    updateHealthPickups(dt);

    targets.forEach(t => {
      if (t.move && t.hp > 0) {
        t.x = 700 + Math.sin(now * 1.15 + t.phase) * 55;
        t.y = (t.id === 0 ? 170 : 365) + Math.cos(now * 1.4 + t.phase) * 34;
      }

      t.flash = Math.max(0, t.flash - dt);
    });

    particles.forEach(p => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.97;
      p.vy *= 0.97;
      p.life -= dt;
    });

    particles = particles.filter(p => p.life > 0);
    updateHud();
  }

  function roundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, "#101e30");
    grad.addColorStop(1, "#09111d");

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(102,160,194,.09)";
    ctx.lineWidth = 1;

    for (let x = 0; x < W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }

    for (let y = 0; y < H; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(66,232,209,.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, W - 36, H - 36);

    ctx.fillStyle = "rgba(66,232,209,.5)";
    ctx.font = "11px monospace";
    ctx.fillText("ARENA 01", 30, 39);
    ctx.fillText(`STAGE 0${level}`, W - 105, 39);
  }

  function drawHealthBar() {
    if (!player) return;

    const x = 30;
    const y = 65;
    const width = 150;
    const height = 10;
    const percent = Math.max(0, player.health / player.maxHealth);

    ctx.fillStyle = "#b7c9d8";
    ctx.font = "11px monospace";
    ctx.fillText(`HEALTH ${player.health}/${player.maxHealth}`, x, y - 9);

    ctx.fillStyle = "#26384a";
    roundedRect(x, y, width, height, 5);
    ctx.fill();

    if (percent > 0) {
      ctx.fillStyle =
        percent > 0.5 ? "#42e8d1" :
        percent > 0.3 ? "#ffb454" : "#ff668d";

      roundedRect(x, y, width * percent, height, 5);
      ctx.fill();
    }

    if (player.health <= 30) {
      ctx.strokeStyle = "rgba(255,102,141,.7)";
      ctx.lineWidth = 1;
      roundedRect(x - 2, y - 2, width + 4, height + 4, 6);
      ctx.stroke();
    }
  }

  function drawObstacles() {
    obstacles.forEach(o => {
      ctx.fillStyle = "#18283a";
      ctx.strokeStyle = "rgba(120,158,190,.42)";
      ctx.lineWidth = 2;

      roundedRect(o.x, o.y, o.w, o.h, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(93,130,158,.18)";

      for (let y = o.y + 12; y < o.y + o.h - 5; y += 15) {
        ctx.fillRect(o.x + 8, y, o.w - 16, 3);
      }
    });
  }

  function drawHazards() {
    hazards.forEach(h => {
      const pulse = h.pulse || 0;

      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r + 5 + Math.sin(performance.now() / 180) * 3, 0, Math.PI * 2);
      ctx.fillStyle = h.active
        ? `rgba(255,102,141,${0.12 + pulse * 0.1})`
        : "rgba(255,180,84,.04)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.strokeStyle = h.active ? "rgba(255,102,141,.9)" : "rgba(255,180,84,.35)";
      ctx.setLineDash([7, 7]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = h.active ? "#ff668d" : "#9d805a";
      ctx.font = "10px monospace";
      ctx.textAlign = "center";
      ctx.fillText(h.active ? "DANGER" : "PULSE", h.x, h.y + 4);
      ctx.textAlign = "left";
    });
  }

  function drawTargets() {
    targets.forEach(t => {
      if (t.hp <= 0) return;

      const glow = t.flash > 0 ? 1 : 0;

      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.shadowBlur = glow ? 30 : 17;
      ctx.shadowColor = glow ? "#fff" : "#ffb454";
      ctx.fillStyle = glow ? "#fff" : "#24364a";
      ctx.strokeStyle = "#ffb454";
      ctx.lineWidth = 3;

      ctx.beginPath();
      ctx.arc(0, 0, 23, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ffb454";
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#07111b";
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = "#31465c";
      roundedRect(t.x - 24, t.y - 37, 48, 5);
      ctx.fill();

      ctx.fillStyle = "#ffb454";
      roundedRect(t.x - 24, t.y - 37, 48 * (t.hp / t.maxHp), 5);
      ctx.fill();

      ctx.fillStyle = "#9eb0c4";
      ctx.font = "9px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`BOT ${t.id + 1}`, t.x, t.y + 39);
      ctx.textAlign = "left";
    });
  }

  function drawPlayer() {
    if (!player) return;

    ctx.save();
    ctx.translate(player.x, player.y);

    if (
      player.invuln > 0 &&
      player.shieldTime <= 0 &&
      Math.floor(performance.now() / 75) % 2 === 0
    ) {
      ctx.globalAlpha = 0.45;
    }

    if (player.shieldTime > 0) {
      const pulse = 1 + Math.sin(performance.now() / 85) * 0.06;
      ctx.save();
      ctx.scale(pulse, pulse);
      ctx.shadowBlur = 32;
      ctx.shadowColor = "#75f5e5";
      ctx.strokeStyle = "rgba(117,245,229,.95)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, player.r + 14, 0, Math.PI * 2);
      ctx.stroke();

      ctx.shadowBlur = 18;
      ctx.fillStyle = "rgba(66,232,209,.13)";
      ctx.beginPath();
      ctx.arc(0, 0, player.r + 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(117,245,229,.5)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, player.r + 19, performance.now() / 400, performance.now() / 400 + Math.PI * 1.5);
      ctx.stroke();
      ctx.restore();
    }

    if (player.dashTime > 0) {
      ctx.shadowBlur = 32;
      ctx.shadowColor = "#62a9ff";
      ctx.strokeStyle = "rgba(98,169,255,.9)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, player.r + 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.shadowBlur = player.dashTime > 0 ? 30 : 22;
    ctx.shadowColor = player.dashTime > 0 ? "#62a9ff" : "#42e8d1";
    ctx.fillStyle = player.dashTime > 0 ? "#a6d2ff" : "#42e8d1";
    ctx.beginPath();
    ctx.arc(0, 0, player.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#0b2630";
    ctx.beginPath();
    ctx.arc(player.dir * 5, -3, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#b8fff5";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-5, 10);
    ctx.lineTo(-10, 18);
    ctx.moveTo(5, 10);
    ctx.lineTo(10, 18);
    ctx.stroke();

    if (player.attack > 0) {
      ctx.strokeStyle = "rgba(66,232,209,.9)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(player.dir * 25, -2, 25, -0.8, 0.8);
      ctx.stroke();
    }

    ctx.restore();

    ctx.fillStyle = "#b7fff5";
    ctx.font = "10px monospace";
    ctx.textAlign = "center";
    ctx.fillText("YOU", player.x, player.y - 27);
    ctx.textAlign = "left";
  }

  function drawParticles() {
    particles.forEach(p => {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    });
    ctx.globalAlpha = 1;
  }

  function draw() {
    drawBackground();

    if (player) {
      drawObstacles();
      drawHazards();
      drawTargets();
      drawHealthPickups();
      drawParticles();
      drawPlayer();
      drawHealthBar();
    }

    if (state === "menu") {
      ctx.fillStyle = "rgba(66,232,209,.12)";
      ctx.font = "800 72px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("G0308", W / 2, H / 2 + 20);
      ctx.textAlign = "left";
    }
  }

  function frame(now) {
    const dt = Math.min(0.033, (now - lastTime) / 1000 || 0);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  window.addEventListener("keydown", e => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;

    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) {
      e.preventDefault();
    }

    if (k === "p" && !e.repeat) {
      togglePause();
      return;
    }

    if (e.key === "Shift" && !e.repeat) {
      doDash();
      return;
    }

    if (k === "e" && !e.repeat) {
      doShield();
      return;
    }

    keys.add(k);
    if (e.code === "Space" && !e.repeat) doChain();
    if (k === "r" && state !== "menu") startGame();
  });

  window.addEventListener("keyup", e => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    keys.delete(k);
  });

  window.addEventListener("blur", () => keys.clear());

  document.querySelectorAll(".touch-key").forEach(btn => {
    const key = btn.dataset.key;

    const down = e => {
      e.preventDefault();
      if (state !== "playing") return;
      keys.add(key);
      btn.classList.add("pressed");
    };

    const up = e => {
      e.preventDefault();
      keys.delete(key);
      btn.classList.remove("pressed");
    };

    btn.addEventListener("pointerdown", down);
    ["pointerup", "pointercancel", "pointerleave"].forEach(ev => {
      btn.addEventListener(ev, up);
    });
  });

  ui.chainButton.addEventListener("pointerdown", e => {
    e.preventDefault();
    doChain();
  });

  if (ui.dashButton) {
    ui.dashButton.addEventListener("pointerdown", e => {
      e.preventDefault();
      doDash();
    });
  }

  if (ui.shieldButton) {
    ui.shieldButton.addEventListener("pointerdown", e => {
      e.preventDefault();
      doShield();
    });
  }

  ui.start.addEventListener("click", () => {
    if (state === "paused") {
      togglePause();
    } else if (state === "between") {
      resetLevel(2);
      state = "playing";
      keys.clear();
      ui.pause.textContent = "Ⅱ PAUSE";
      ui.pause.setAttribute("aria-pressed", "false");
      ui.pause.setAttribute("aria-label", "Pause game");
      ui.overlay.classList.add("hidden");
      lastTime = performance.now();
      showToast("LEVEL 02 · DOUBLE TARGETS");
    } else {
      startGame();
    }
  });

  ui.pause.addEventListener("click", togglePause);
  ui.restart.addEventListener("click", startGame);

  ui.sound.addEventListener("click", () => {
    soundOn = !soundOn;
    ui.sound.innerHTML = `♫ <span>${soundOn ? "ON" : "OFF"}</span>`;
  });

  resetLevel(1);
  player = null;
  requestAnimationFrame(frame);
})();
