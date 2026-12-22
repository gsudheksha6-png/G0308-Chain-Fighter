(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  if (!canvas) {
    console.error("gameCanvas not found");
    return;
  }

  const ctx = canvas.getContext("2d");
  const $ = id => document.getElementById(id);
  const W = canvas.width;
  const H = canvas.height;
  const keys = new Set();

  const ui = {
    level: $("levelValue"), time: $("timeValue"), score: $("scoreValue"),
    chain: $("chainValue"), multiplier: $("multiplierValue"),
    comboFill: $("comboFill"), comboLabel: $("comboLabel"),
    objective: $("objectiveText"), overlay: $("overlay"),
    title: $("overlayTitle"), message: $("overlayMessage"),
    eyebrow: $("overlayEyebrow"), start: $("startButton"),
    restart: $("restartButton"), pause: $("pauseButton"),
    toast: $("toast"), best: $("bestScore"),
    chainButton: $("chainButton"), sound: $("soundButton"),
    dashButton: $("dashButton"), dashStatus: $("dashStatus"),
    shieldButton: $("shieldButton"), shieldStatus: $("shieldStatus"),
    levelStats: $("levelStats"), statTargets: $("statTargets"),
    statDamage: $("statDamage"), statPickups: $("statPickups"),
    statTime: $("statTime"), statScore: $("statScore")
  };

  let state = "menu";
  let level = 1;
  let score = 0;
  let timeLeft = 90;
  let combo = 0;
  let comboWindow = 0;
  let comboMilestones = new Set();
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
  let powerUps = [];
  let shake = 0;

  let levelStats = {
    targetsDestroyed: 0,
    damageReceived: 0,
    pickupsCollected: 0,
    startingScore: 0,
    startTime: 0
  };

  const comboRewards = { 3: 250, 5: 500, 8: 1000 };

  const levels = {
    1: {
      duration: 90,
      objective: "OBJECTIVE: COMPLETE BOTH TRAINING DRONES",
      targets: [
        { x: 690, y: 185, hp: 3, r: 22 },
        { x: 690, y: 365, hp: 3, r: 22 }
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
        { x: 700, y: 170, hp: 4, r: 22, move: true, phase: 0 },
        { x: 720, y: 365, hp: 4, r: 22, move: true, phase: 2 }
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

  // ACHIEVEMENT SYSTEM
  const achievementDefinitions = {
    comboMaster: {
      title: "COMBO MASTER",
      description: "Reach a 5-hit combo",
      icon: "⚡"
    },
    dashExpert: {
      title: "DASH EXPERT",
      description: "Use your dash ability",
      icon: "💨"
    },
    shieldHero: {
      title: "SHIELD HERO",
      description: "Activate your power shield",
      icon: "🛡"
    },
    targetHunter: {
      title: "TARGET HUNTER",
      description: "Destroy 4 targets",
      icon: "🎯"
    },
    champion: {
      title: "ULTIMATE CHAMPION",
      description: "Complete both levels",
      icon: "🏆"
    }
  };

  let achievements = {};
  try {
    achievements = JSON.parse(
      localStorage.getItem("g0308Achievements") || "{}"
    );
  } catch (_) {
    achievements = {};
  }


  // TOP 5 LEVEL-WISE LEADERBOARD
  function getLeaderboard(levelNumber) {
    const key = `g0308LeaderboardLevel${levelNumber}`;
    try {
      const data = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(data) ? data : [];
    } catch (_) {
      return [];
    }
  }

  function saveLeaderboard(levelNumber, newScore) {
    const key = `g0308LeaderboardLevel${levelNumber}`;
    const scores = getLeaderboard(levelNumber);

    scores.push({
      score: Math.max(0, Math.floor(newScore)),
      date: new Date().toLocaleDateString()
    });

    scores.sort((a, b) => b.score - a.score);

    try {
      localStorage.setItem(key, JSON.stringify(scores.slice(0, 5)));
    } catch (_) {}

    renderLeaderboard();
  }

  function renderLeaderboard() {
    let panel = $("leaderboardPanel");

    if (!panel) {
      panel = document.createElement("section");
      panel.id = "leaderboardPanel";

      Object.assign(panel.style, {
        boxSizing: "border-box",
        width: "100%",
        maxWidth: "900px",
        margin: "14px auto",
        padding: "16px",
        border: "1px solid rgba(66,232,209,.35)",
        borderRadius: "12px",
        background: "#111d2c",
        color: "#eaf6ff",
        fontFamily: "monospace"
      });

      canvas.insertAdjacentElement("afterend", panel);
    }

    function rows(levelNumber) {
      const scores = getLeaderboard(levelNumber);

      if (!scores.length) {
        return '<div style="padding:10px;color:#9aafc2">No scores yet!</div>';
      }

      return scores.map((entry, index) => `
        <div style="
          display:flex;
          justify-content:space-between;
          gap:8px;
          padding:9px;
          margin-top:6px;
          border-radius:7px;
          background:#18283a;
        ">
          <span>${["🥇","🥈","🥉","4.","5."][index]}</span>
          <strong style="color:#42e8d1">${entry.score} PTS</strong>
          <small>${entry.date || ""}</small>
        </div>
      `).join("");
    }

    panel.innerHTML = `
      <div style="color:#42e8d1;font-weight:bold;margin-bottom:14px">
        🏆 TOP 5 LEADERBOARD
      </div>
      <div style="
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(220px,1fr));
        gap:16px;
      ">
        <div>
          <strong>LEVEL 01</strong>
          ${rows(1)}
        </div>
        <div>
          <strong>LEVEL 02</strong>
          ${rows(2)}
        </div>
      </div>
    `;
  }


  // GAME STATISTICS DASHBOARD
  function getStat(key) {
    return Number(localStorage.getItem("g0308Stat_" + key) || 0);
  }

  function setStat(key, value) {
    try {
      localStorage.setItem("g0308Stat_" + key, String(value));
    } catch (_) {}
  }

  function addStat(key, amount = 1) {
    setStat(key, getStat(key) + amount);
    renderStatistics();
  }

  function updateMaxStat(key, value) {
    setStat(key, Math.max(getStat(key), value));
    renderStatistics();
  }


  // DAILY CHALLENGE SYSTEM
  function getDailyChallenge() {
    const today = new Date().toLocaleDateString("en-CA");
    const saved = localStorage.getItem("g0308DailyChallenge");

    if (saved) {
      try {
        const data = JSON.parse(saved);
        if (data.date === today) return data;
      } catch (_) {}
    }

    const missions = [
      { text: "Destroy 2 targets", goal: 2, type: "targets", reward: 300 },
      { text: "Reach a 5-hit combo", goal: 5, type: "combo", reward: 400 },
      { text: "Use Dash 3 times", goal: 3, type: "dash", reward: 250 },
      { text: "Collect 2 health pickups", goal: 2, type: "pickups", reward: 300 }
    ];

    const dayNumber = Math.floor(new Date(today).getTime() / 86400000);
    const mission = missions[((dayNumber % missions.length) + missions.length) % missions.length];

    const data = {
      date: today,
      ...mission,
      progress: 0,
      claimed: false
    };

    localStorage.setItem("g0308DailyChallenge", JSON.stringify(data));
    return data;
  }

  function updateDailyChallenge(type, amount = 1) {
    const data = getDailyChallenge();
    if (data.type !== type || data.claimed) return;

    data.progress = Math.min(data.goal, data.progress + amount);

    if (data.progress >= data.goal) {
      data.progress = data.goal;
      data.claimed = true;
      score += data.reward;
      showToast(`DAILY CHALLENGE COMPLETE · +${data.reward} PTS!`);
      playTone(900, 0.25);
    }

    localStorage.setItem("g0308DailyChallenge", JSON.stringify(data));
    renderDailyChallenge();
    updateHud();
  }

  function renderDailyChallenge() {
    let panel = $("dailyChallengePanel");

    if (!panel) {
      panel = document.createElement("section");
      panel.id = "dailyChallengePanel";

      Object.assign(panel.style, {
        boxSizing: "border-box",
        width: "100%",
        maxWidth: "900px",
        margin: "14px auto",
        padding: "16px",
        border: "1px solid rgba(255,180,84,.4)",
        borderRadius: "12px",
        background: "#111d2c",
        color: "#eaf6ff",
        fontFamily: "monospace"
      });

      const stats = $("statisticsPanel");
      if (stats) stats.insertAdjacentElement("afterend", panel);
      else canvas.insertAdjacentElement("afterend", panel);
    }

    const data = getDailyChallenge();
    const percent = Math.round(data.progress / data.goal * 100);

    panel.innerHTML = `
      <div style="color:#ffb454;font-weight:bold;margin-bottom:12px">
        🌟 DAILY CHALLENGE
      </div>
      <div style="font-weight:bold;margin-bottom:8px">${data.text}</div>
      <div style="height:9px;background:#26384a;border-radius:8px;overflow:hidden">
        <div style="
          width:${percent}%;
          height:100%;
          background:#ffb454;
          border-radius:8px;
        "></div>
      </div>
      <div style="display:flex;justify-content:space-between;gap:8px;margin-top:9px;font-size:12px">
        <span>${data.progress}/${data.goal} completed</span>
        <strong style="color:#ffb454">+${data.reward} PTS</strong>
      </div>
      <div style="margin-top:9px;color:${data.claimed ? "#42e8d1" : "#a9bbca"};font-size:11px">
        ${data.claimed ? "✓ CHALLENGE COMPLETED" : "Keep playing to complete today's mission!"}
      </div>
    `;
  }

  function renderStatistics() {
    let panel = $("statisticsPanel");

    if (!panel) {
      panel = document.createElement("section");
      panel.id = "statisticsPanel";

      Object.assign(panel.style, {
        boxSizing: "border-box",
        width: "100%",
        maxWidth: "900px",
        margin: "14px auto",
        padding: "16px",
        border: "1px solid rgba(66,232,209,.35)",
        borderRadius: "12px",
        background: "#111d2c",
        color: "#eaf6ff",
        fontFamily: "monospace"
      });

      const leaderboard = $("leaderboardPanel");
      if (leaderboard) {
        leaderboard.insertAdjacentElement("afterend", panel);
      } else {
        canvas.insertAdjacentElement("afterend", panel);
      }
    }

    const items = [
      ["GAMES PLAYED", getStat("gamesPlayed"), "🎮"],
      ["TOTAL WINS", getStat("wins"), "🏆"],
      ["TARGETS DESTROYED", getStat("targets"), "🎯"],
      ["HIGHEST COMBO", "x" + getStat("highestCombo"), "⚡"],
      ["BEST FINAL SCORE", getStat("bestFinalScore"), "⭐"]
    ];

    panel.innerHTML = `
      <div style="color:#42e8d1;font-weight:bold;margin-bottom:14px">
        📊 PLAYER STATISTICS
      </div>
      <div style="
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(135px,1fr));
        gap:10px;
      ">
        ${items.map(item => `
          <div style="
            padding:13px 9px;
            border-radius:9px;
            background:#18283a;
            border:1px solid #34445a;
            text-align:center;
          ">
            <div style="font-size:22px">${item[2]}</div>
            <div style="font-size:20px;font-weight:bold;color:#42e8d1;margin:7px 0">
              ${item[1]}
            </div>
            <div style="font-size:10px;color:#a9bbca">${item[0]}</div>
          </div>
        `).join("")}
      </div>
    `;
  }

  function renderAchievements() {
    let panel = $("achievementPanel");

    if (!panel) {
      panel = document.createElement("section");
      panel.id = "achievementPanel";
      Object.assign(panel.style, {
        boxSizing: "border-box",
        width: "100%",
        maxWidth: "900px",
        margin: "14px auto",
        padding: "14px",
        border: "1px solid rgba(66,232,209,.35)",
        borderRadius: "12px",
        background: "#111d2c",
        color: "#eaf6ff",
        fontFamily: "monospace"
      });
      canvas.insertAdjacentElement("afterend", panel);
    }

    const ids = Object.keys(achievementDefinitions);
    const unlocked = ids.filter(id => achievements[id]).length;

    panel.innerHTML = `
      <div style="font-weight:bold;margin-bottom:12px;color:#42e8d1">
        🏆 ACHIEVEMENTS ${unlocked}/${ids.length}
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:9px">
        ${ids.map(id => {
          const item = achievementDefinitions[id];
          const done = Boolean(achievements[id]);
          return `
            <div style="
              padding:10px;border-radius:9px;
              background:${done ? "rgba(66,232,209,.13)" : "#18283a"};
              border:1px solid ${done ? "#42e8d1" : "#34445a"};
              opacity:${done ? "1" : ".65"};
            ">
              <div style="font-size:21px">${done ? item.icon : "🔒"}</div>
              <div style="font-size:11px;font-weight:bold;margin-top:5px">${item.title}</div>
              <div style="font-size:10px;margin-top:4px">${item.description}</div>
              <div style="font-size:9px;margin-top:6px;color:#42e8d1">
                ${done ? "UNLOCKED" : "LOCKED"}
              </div>
            </div>`;
        }).join("")}
      </div>`;
  }

  function unlockAchievement(id) {
    const item = achievementDefinitions[id];
    if (!item || achievements[id]) return;

    achievements[id] = true;

    try {
      localStorage.setItem(
        "g0308Achievements",
        JSON.stringify(achievements)
      );
    } catch (_) {}

    renderAchievements();
    showToast(`${item.icon} ACHIEVEMENT UNLOCKED: ${item.title}`);
    playTone(950, 0.25);
  }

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
    if (ui.levelStats) ui.levelStats.hidden = true;
  }

  function showLevelStats() {
    const elapsed = Math.floor(
      (performance.now() - levelStats.startTime) / 1000
    );
    if (ui.statTargets) ui.statTargets.textContent = levelStats.targetsDestroyed;
    if (ui.statDamage) ui.statDamage.textContent = `${levelStats.damageReceived} HP`;
    if (ui.statPickups) ui.statPickups.textContent = levelStats.pickupsCollected;
    if (ui.statTime) ui.statTime.textContent = `${elapsed}s`;
    if (ui.statScore) ui.statScore.textContent = score - levelStats.startingScore;
    if (ui.levelStats) ui.levelStats.hidden = false;
  }


  function calculateLevelRating() {
    const elapsed = Math.floor(
      (performance.now() - levelStats.startTime) / 1000
    );

    let stars = 1;

    if (
      levelStats.damageReceived <= 20 &&
      elapsed <= (level === 1 ? 75 : 85)
    ) {
      stars = 2;
    }

    if (
      levelStats.damageReceived === 0 &&
      elapsed <= (level === 1 ? 55 : 65)
    ) {
      stars = 3;
    }

    const key = `g0308Level${level}Stars`;
    const previousBest = Number(localStorage.getItem(key) || 0);

    if (stars > previousBest) {
      localStorage.setItem(key, String(stars));
    }

    return {
      stars,
      best: Math.max(stars, previousBest)
    };
  }

  function resetLevel(n) {
    level = n;
    timeLeft = levels[n].duration;
    combo = 0;
    comboWindow = 0;
    comboMilestones.clear();
    attackFlash = 0;

    player = {
      x: 125, y: 270, r: 16, speed: 245, dir: 1,
      attack: 0, invuln: 0, health: 100, maxHealth: 100,
      dashTime: 0, dashCooldown: 0, dashDx: 1, dashDy: 0,
      dashTrailTimer: 0, shieldTime: 0, shieldCooldown: 0,
      speedBoostTime: 0
    };

    targets = levels[n].targets.map((t, i) => ({
      ...t, id: i, maxHp: t.hp, flash: 0
    }));

    obstacles = levels[n].obstacles.map(o => ({ ...o }));
    hazards = levels[n].hazards.map(h => ({
      ...h, active: false, pulse: 0
    }));

    particles = [];
    healthPickups = [];
    powerUps = [];
    resetLevelStats();

    if (ui.objective) ui.objective.textContent = levels[n].objective;
    updateHud();
  }

  function startGame() {
    addStat('gamesPlayed');
    score = 0;
    resetLevel(1);
    state = "playing";
    keys.clear();

    if (ui.overlay) ui.overlay.classList.add("hidden");
    if (ui.pause) {
      ui.pause.textContent = "Ⅱ PAUSE";
      ui.pause.setAttribute("aria-pressed", "false");
      ui.pause.setAttribute("aria-label", "Pause game");
    }

    showToast("LEVEL 01 · TRAINING START");
    lastTime = performance.now();
  }

  function togglePause() {
    if (state === "playing") {
      state = "paused";
      keys.clear();
      document.querySelectorAll(".touch-key").forEach(btn => {
        btn.classList.remove("active", "pressed");
      });
      showOverlay(
        "GAME <span>PAUSED</span>",
        "Your game is paused. Resume when ready.",
        "RESUME GAME",
        "PAUSE MENU"
      );
      if (ui.pause) {
        ui.pause.textContent = "▶ RESUME";
        ui.pause.setAttribute("aria-pressed", "true");
        ui.pause.setAttribute("aria-label", "Resume game");
      }
    } else if (state === "paused") {
      state = "playing";
      keys.clear();
      if (ui.overlay) ui.overlay.classList.add("hidden");
      if (ui.pause) {
        ui.pause.textContent = "Ⅱ PAUSE";
        ui.pause.setAttribute("aria-pressed", "false");
        ui.pause.setAttribute("aria-label", "Pause game");
      }
      lastTime = performance.now();
    }
  }

  function showOverlay(title, message, buttonText, eyebrow = "G0308 · ACTION ARCADE") {
    if (ui.title) ui.title.innerHTML = title;
    if (ui.message) ui.message.textContent = message;
    if (ui.start) ui.start.textContent = buttonText;
    if (ui.eyebrow) ui.eyebrow.textContent = eyebrow;
    if (ui.overlay) ui.overlay.classList.remove("hidden");
  }

  function showToast(message) {
    if (!ui.toast) return;
    ui.toast.textContent = message;
    ui.toast.classList.add("show");
    toastTimer = 1.35;
  }

  function updateHud() {
    if (ui.level) ui.level.textContent = `${String(level).padStart(2, "0")} / 02`;
    if (ui.time) ui.time.textContent = Math.max(0, Math.ceil(timeLeft)).toString().padStart(2, "0");
    if (ui.score) ui.score.textContent = String(score).padStart(4, "0");
    if (ui.chain) ui.chain.textContent = `x${combo}`;

    if (ui.multiplier) ui.multiplier.textContent = `${getMultiplier().toFixed(1)}x`;

    const pct = Math.max(0, Math.min(100, comboWindow / 1.15 * 100));
    if (ui.comboFill) ui.comboFill.style.width = `${pct}%`;
    if (ui.comboLabel) ui.comboLabel.textContent = comboWindow > 0 ? "CHAIN!" : "READY";

    if (player && ui.dashStatus) {
      ui.dashStatus.textContent = player.dashCooldown <= 0
        ? "READY" : `${player.dashCooldown.toFixed(1)}s`;
    }
    if (ui.dashButton) ui.dashButton.disabled = !player || player.dashCooldown > 0;

    if (player && ui.shieldStatus) {
      ui.shieldStatus.textContent = player.shieldTime > 0
        ? `ACTIVE ${player.shieldTime.toFixed(1)}s`
        : player.shieldCooldown > 0
          ? `${player.shieldCooldown.toFixed(1)}s` : "READY";
    }
    if (ui.shieldButton) {
      ui.shieldButton.disabled = !player ||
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

    let dx = 0, dy = 0;
    if (keys.has("arrowleft") || keys.has("a")) dx--;
    if (keys.has("arrowright") || keys.has("d")) dx++;
    if (keys.has("arrowup") || keys.has("w")) dy--;
    if (keys.has("arrowdown") || keys.has("s")) dy++;
    if (dx === 0 && dy === 0) dx = player.dir;

    const length = Math.hypot(dx, dy) || 1;
    player.dashDx = dx / length;
    player.dashDy = dy / length;
    updateDailyChallenge('dash');
    player.dashTime = 0.16;
    player.dashCooldown = 1.2;
    player.dashTrailTimer = 0;

    unlockAchievement("dashExpert");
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

    unlockAchievement("shieldHero");
    burst(player.x, player.y, "#75f5e5", 22);
    showToast("🛡 POWER SHIELD ACTIVATED!");
    playTone(620, 0.16);
    updateHud();
  }

  function spawnHealthPickup(x, y) {
    healthPickups.push({ x, y, r: 12, life: 10, pulse: 0 });
    burst(x, y, "#65ff91", 16);
  }

  function collectHealthPickup(pickup) {
    const oldHealth = player.health;
    player.health = Math.min(player.maxHealth, player.health + 15);
    const restored = player.health - oldHealth;
    levelStats.pickupsCollected++;
    updateDailyChallenge('pickups');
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
      const distance = Math.hypot(player.x - pickup.x, player.y - pickup.y);
      if (distance < player.r + pickup.r + 5) {
        collectHealthPickup(pickup);
        pickup.life = 0;
      }
    });
    healthPickups = healthPickups.filter(p => p.life > 0);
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

  // POWER-UP COLLECTION SYSTEM
  function spawnPowerUp(x, y) {
    const type = Math.random() < 0.5 ? "speed" : "score";
    powerUps.push({
      x, y, type, r: 13, life: 12, pulse: 0
    });
    burst(x, y, type === "speed" ? "#62a9ff" : "#ffcf55", 12);
  }

  function collectPowerUp(item) {
    if (item.type === "speed") {
      player.speedBoostTime = 6;
      showToast("⚡ SPEED BOOST · 6 SECONDS!");
      burst(item.x, item.y, "#62a9ff", 22);
      playTone(820, 0.16);
    } else {
      score += 300;
      showToast("⭐ BONUS POWER-UP · +300 POINTS!");
      burst(item.x, item.y, "#ffcf55", 22);
      playTone(980, 0.18);
    }

    updateHud();
  }

  function updatePowerUps(dt) {
    powerUps.forEach(item => {
      item.life -= dt;
      item.pulse += dt * 5;

      if (
        Math.hypot(player.x - item.x, player.y - item.y) <
        player.r + item.r + 5
      ) {
        collectPowerUp(item);
        item.life = 0;
      }
    });

    powerUps = powerUps.filter(item => item.life > 0);
  }

  function drawPowerUps() {
    powerUps.forEach(item => {
      const pulse = Math.sin(item.pulse) * 3;
      const color = item.type === "speed" ? "#62a9ff" : "#ffcf55";
      const symbol = item.type === "speed" ? "⚡" : "★";

      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.shadowBlur = 20;
      ctx.shadowColor = color;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, item.r + pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = "#102337";
      ctx.font = "bold 16px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(symbol, 0, 1);
      ctx.restore();
    });
  }

  function awardComboMilestone() {
    const reward = comboRewards[combo];
    if (!reward || comboMilestones.has(combo)) return;
    comboMilestones.add(combo);
    score += reward;

    const colors = { 3: "#42e8d1", 5: "#ffb454", 8: "#c69cff" };
    const labels = { 3: "COMBO STARTER", 5: "COMBO MASTER", 8: "COMBO LEGEND" };
    burst(player.x, player.y, colors[combo], 28);
    showToast(`${labels[combo]} · +${reward} BONUS!`);
    playTone(850 + combo * 20, 0.2);
  }

  function doChain() {
    if (state !== "playing" || !player || player.attack > 0.05) return;

    player.attack = 0.28;
    attackFlash = 0.18;

    const candidates = targets.filter(t =>
      t.hp > 0 && Math.hypot(t.x - player.x, t.y - player.y) < 88
    );

    if (candidates.length) {
      const target = candidates.sort((a, b) =>
        Math.hypot(a.x - player.x, a.y - player.y) -
        Math.hypot(b.x - player.x, b.y - player.y)
      )[0];

      target.hp--;
      target.flash = 0.2;

      if (comboWindow > 0) combo++;
      else {
        combo = 1;
        comboMilestones.clear();
      }

      comboWindow = 1.15;
      updateMaxStat('highestCombo', combo);
      if (combo >= 5) updateDailyChallenge('combo', combo - 4);

      if (combo >= 5) unlockAchievement("comboMaster");

      const multiplier = getMultiplier();
      const gained = Math.round(100 * multiplier);
      score += gained;
      burst(target.x, target.y, "#42e8d1", 13);

      if (comboRewards[combo]) awardComboMilestone();
      else showToast(`CHAIN x${combo} · ${multiplier.toFixed(1)}x · +${gained}`);

      if (target.hp <= 0) {
        levelStats.targetsDestroyed++;

        const totalDestroyed =
          Number(localStorage.getItem("g0308TargetsDestroyed") || 0) + 1;
        localStorage.setItem("g0308TargetsDestroyed", String(totalDestroyed));
        addStat("targets");
        updateDailyChallenge("targets");

        if (totalDestroyed >= 4) unlockAchievement("targetHunter");

        const clearBonus = Math.round(150 * multiplier);
        score += clearBonus;
        burst(target.x, target.y, "#ffb454", 24);
        spawnHealthPickup(target.x, target.y);
        spawnPowerUp(target.x + 25, target.y + 25);
        showToast(`TARGET CLEARED +${clearBonus} · POWER-UP DROP`);
      }

      playTone(480 + combo * 65, 0.07);
    } else {
      combo = 0;
      comboWindow = 0;
      comboMilestones.clear();
      showToast("MOVE CLOSER TO A TARGET");
      playTone(170, 0.06);
    }

    updateHud();
    if (targets.every(t => t.hp <= 0)) completeLevel();
  }

  function drawLevelCelebration() {
    if (state !== "levelComplete" && state !== "won") return;

    ctx.save();
    const pulse = 1 + Math.sin(Date.now() / 150) * 0.06;
    ctx.textAlign = "center";
    ctx.font = `bold ${Math.round(30 * pulse)}px Arial`;
    ctx.fillStyle = "#ffd166";
    ctx.shadowColor = "#ffd166";
    ctx.shadowBlur = 22;
    ctx.fillText("LEVEL COMPLETE!", canvas.width / 2, canvas.height / 2 - 55);
    ctx.font = "bold 18px Arial";
    ctx.fillStyle = "#ffffff";
    ctx.shadowBlur = 10;
    ctx.fillText("GREAT FIGHT!", canvas.width / 2, canvas.height / 2 - 22);
    ctx.restore();
  }

  function completeLevel() {
    const levelScore = Math.max(0, score - levelStats.startingScore);
    saveLeaderboard(level, levelScore);

    const rating = calculateLevelRating();
    const starText = "★".repeat(rating.stars) +
      "☆".repeat(3 - rating.stars);

    showLevelStats();

    if (level === 1) {
      player.health = Math.min(player.maxHealth, player.health + 25);
      score += 500;
      state = "between";

      showOverlay(
        "LEVEL <span>01 CLEAR</span>",
        `Rating: ${starText} | Best: ${rating.best} stars. Health restored to ${player.health}. Level 2 adds moving targets and timed hazard zones.`,
        "CONTINUE →",
        "TRAINING COMPLETE"
      );

      updateHud();
    } else {
      unlockAchievement("champion");
      score += Math.ceil(timeLeft) * 10 + combo * 50;
      addStat('wins');
      updateMaxStat('bestFinalScore', score);
      state = "won";

      if (score > bestScore) {
        bestScore = score;
        localStorage.setItem("g0308Best", String(bestScore));
        if (ui.best) ui.best.textContent = bestScore;
      }

      showOverlay(
        "YOU ARE <span>CHAMPION</span>",
        `Both levels cleared! Rating: ${starText}. Best: ${rating.best} stars. Final score: ${score}.`,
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
        x, y,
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
      if (!AudioCtx) return;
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
    if (state !== "playing" || !player) return;

    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      updateHud();
      lose("Time ran out.");
      return;
    }

    comboWindow = Math.max(0, comboWindow - dt);
    if (comboWindow === 0 && combo > 0) {
      combo = 0;
      comboMilestones.clear();
    }

    player.attack = Math.max(0, player.attack - dt);
    player.invuln = Math.max(0, player.invuln - dt);
    player.dashTime = Math.max(0, player.dashTime - dt);
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    player.shieldTime = Math.max(0, player.shieldTime - dt);
    player.shieldCooldown = Math.max(0, player.shieldCooldown - dt);
    player.speedBoostTime = Math.max(0, player.speedBoostTime - dt);

    attackFlash = Math.max(0, attackFlash - dt);
    shake = Math.max(0, shake - dt * 20);

    toastTimer -= dt;
    if (toastTimer <= 0 && ui.toast) {
      ui.toast.classList.remove("show");
    }

    let dx = 0, dy = 0;
    if (keys.has("arrowleft") || keys.has("a")) dx--;
    if (keys.has("arrowright") || keys.has("d")) dx++;
    if (keys.has("arrowup") || keys.has("w")) dy--;
    if (keys.has("arrowdown") || keys.has("s")) dy++;

    if (player.dashTime > 0) {
      movePlayer(player.dashDx, player.dashDy, dt, 3.1);
      player.dashTrailTimer -= dt;
      if (player.dashTrailTimer <= 0) {
        burst(player.x, player.y, "#62a9ff", 3);
        player.dashTrailTimer = 0.045;
      }
    } else {
      movePlayer(dx, dy, dt, player.speedBoostTime > 0 ? 1.65 : 1);
    }

    const now = performance.now() / 1000;

    hazards.forEach(h => {
      h.active = Math.sin(now * 1.65 + h.phase) > 0.58;
      h.pulse = (Math.sin(now * 2 + h.phase) + 1) / 2;

      const touching =
        Math.hypot(player.x - h.x, player.y - h.y) <
        h.r + player.r - 5;

      if (h.active && touching && player.invuln <= 0 && player.shieldTime <= 0) {
        player.invuln = 0.7;
        player.health = Math.max(0, player.health - 20);
        levelStats.damageReceived += 20;

        combo = 0;
        comboWindow = 0;
        comboMilestones.clear();

        score = Math.max(0, score - 50);
        shake = 8;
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
    updatePowerUps(dt);

    targets.forEach(t => {
      if (t.move && t.hp > 0) {
        t.x = 700 + Math.sin(now * 1.15 + t.phase) * 55;
        t.y = (t.id === 0 ? 170 : 365) +
          Math.cos(now * 1.4 + t.phase) * 34;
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

    const x = 30, y = 65, width = 150, height = 10;
    const percent = Math.max(0, player.health / player.maxHealth);

    ctx.fillStyle = "#b7c9d8";
    ctx.font = "11px monospace";
    ctx.fillText(`HEALTH ${player.health}/${player.maxHealth}`, x, y - 9);

    ctx.fillStyle = "#26384a";
    roundedRect(x, y, width, height, 5);
    ctx.fill();

    if (percent > 0) {
      ctx.fillStyle = percent > 0.5 ? "#42e8d1" :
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
      ctx.save();
      ctx.globalAlpha = h.active ? 0.35 : 0.12;
      ctx.fillStyle = h.active ? "#ff668d" : "#ffb454";
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.strokeStyle = h.active ? "#ff668d" : "#ffb454";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (h.active) {
        ctx.fillStyle = "#fff";
        ctx.font = "bold 10px monospace";
        ctx.textAlign = "center";
        ctx.fillText("DANGER", h.x, h.y + 4);
      }
      ctx.restore();
    });
  }

  function drawTargets() {
    targets.forEach(t => {
      if (t.hp <= 0) return;
      ctx.save();

      const radius = t.r || 22;
      const barWidth = 48;
      const barHeight = 6;
      const healthPercent = Math.max(0, t.hp / t.maxHp);
      const barX = t.x - barWidth / 2;
      const barY = t.y - radius - 16;

      // Target health bar
      ctx.fillStyle = "#26384a";
      roundedRect(barX, barY, barWidth, barHeight, 4);
      ctx.fill();

      ctx.fillStyle = healthPercent > 0.5
        ? "#42e8d1"
        : healthPercent > 0.25
          ? "#ffb454"
          : "#ff668d";

      roundedRect(
        barX,
        barY,
        Math.max(0, barWidth * healthPercent),
        barHeight,
        4
      );
      ctx.fill();

      const color = t.flash > 0 ? "#ffffff" : "#ffb454";
      ctx.shadowBlur = 18;
      ctx.shadowColor = color;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(t.x, t.y, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = "#172438";
      ctx.beginPath();
      ctx.arc(t.x, t.y, radius * 0.62, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 13px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t.hp, t.x, t.y);

      ctx.restore();
    });
  }

  function drawPlayer() {
    if (!player) return;
    ctx.save();

    if (player.invuln > 0 && Math.floor(performance.now() / 80) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    if (player.shieldTime > 0) {
      ctx.strokeStyle = "#62a9ff";
      ctx.lineWidth = 3;
      ctx.shadowBlur = 15;
      ctx.shadowColor = "#62a9ff";
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.r + 11, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.shadowBlur = 18;
    ctx.shadowColor = "#42e8d1";
    ctx.fillStyle = "#42e8d1";
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#102337";
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.r * 0.48, 0, Math.PI * 2);
    ctx.fill();

    if (player.attack > 0) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(
        player.x, player.y,
        player.r + 17 + attackFlash * 10,
        0, Math.PI * 2
      );
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawComboStreak() {
    if (combo < 3) return;

    const pulse = 1 + Math.sin(Date.now() / 110) * 0.08;
    const message = combo >= 8 ? "SUPER STREAK!" :
                    combo >= 5 ? "GREAT STREAK!" :
                    "HIT STREAK!";

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${Math.round(25 * pulse)}px Arial`;
    ctx.fillStyle = combo >= 8 ? "#ffd166" :
                    combo >= 5 ? "#65e7ff" : "#53e0c7";
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 18;
    ctx.fillText(message, canvas.width / 2, 55);
    ctx.font = "bold 15px Arial";
    ctx.shadowBlur = 8;
    ctx.fillText(`${combo} COMBO`, canvas.width / 2, 82);
    ctx.restore();
  }

  function drawLowHealthWarning() {
    if (!player || player.hp > player.maxHp * 0.3) return;

    const pulse = 0.35 + (Math.sin(Date.now() / 180) + 1) * 0.18;

    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = "#ff355e";
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

    ctx.globalAlpha = 1;
    ctx.textAlign = "center";
    ctx.font = "bold 22px Arial";
    ctx.fillStyle = "#ff526f";
    ctx.shadowColor = "#ff1744";
    ctx.shadowBlur = 16;
    ctx.fillText("LOW HEALTH!", canvas.width / 2, 115);
    ctx.restore();
  }

  function drawParticles() {
    particles.forEach(p => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.save();

    if (shake > 0) {
      ctx.translate(
        (Math.random() - 0.5) * shake,
        (Math.random() - 0.5) * shake
      );
    }

    drawBackground();
    drawObstacles();
    drawHazards();
    drawHealthPickups();
    drawPowerUps();
    drawTargets();

    if (player) {
      drawPlayer();
      drawHealthBar();
    }

    drawParticles();
    drawLevelCelebration();
    drawLowHealthWarning();
    drawComboStreak();
    ctx.restore();
  }

  function frame(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 1000 || 0, 0.04);
    lastTime = timestamp;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }
    function handleKeyDown(e) {
    const key = e.key.toLowerCase();

    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      e.preventDefault();
    }

    keys.add(key);
    if (e.repeat) return;

    if (key === " ") doChain();
    if (key === "shift") doDash();
    if (key === "e") doShield();
    if (key === "p" || key === "escape") togglePause();

    if (
      key === "r" &&
      ["playing", "paused", "lost", "won"].includes(state)
    ) {
      startGame();
    }
  }

  function handleKeyUp(e) {
    keys.delete(e.key.toLowerCase());
  }

  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);

  window.addEventListener("blur", () => {
    keys.clear();
    document.querySelectorAll(".touch-key").forEach(btn => {
      btn.classList.remove("active", "pressed");
    });
  });

  document.querySelectorAll(".touch-key").forEach(button => {
    const key = (button.dataset.key || "").toLowerCase();

    button.addEventListener("pointerdown", e => {
      e.preventDefault();
      keys.add(key);
      button.classList.add("active");
    });

    const release = e => {
      e.preventDefault();
      keys.delete(key);
      button.classList.remove("active", "pressed");
    };

    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("pointerleave", release);
  });

  if (ui.chainButton) {
    ui.chainButton.addEventListener("pointerdown", e => {
      e.preventDefault();
      doChain();
    });
  }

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

  if (ui.start) {
    ui.start.addEventListener("click", () => {
      if (state === "paused") {
        togglePause();
        return;
      }

      if (state === "between") {
        resetLevel(2);
        state = "playing";

        if (ui.overlay) ui.overlay.classList.add("hidden");

        if (ui.pause) {
          ui.pause.textContent = "Ⅱ PAUSE";
          ui.pause.setAttribute("aria-pressed", "false");
          ui.pause.setAttribute("aria-label", "Pause game");
        }

        lastTime = performance.now();
        showToast("LEVEL 02 · MOVING TARGETS");
        return;
      }

      startGame();
    });
  }

  if (ui.pause) {
    ui.pause.addEventListener("click", togglePause);
  }

  if (ui.restart) {
    ui.restart.addEventListener("click", startGame);
  }

  if (ui.sound) {
    ui.sound.addEventListener("click", () => {
      soundOn = !soundOn;
      ui.sound.textContent = soundOn ? "SOUND ON" : "SOUND OFF";
    });
  }

  // INITIAL GAME SETUP
  renderAchievements();
  renderLeaderboard();
  renderStatistics();
  renderDailyChallenge();
  resetLevel(1);
  player = null;
  updateHud();

  lastTime = performance.now();
  requestAnimationFrame(frame);

})();