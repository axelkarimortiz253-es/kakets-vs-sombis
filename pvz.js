(() => {
  "use strict";

  const ROWS = 5;
  const COLS = 9;
  const LEVELS = [
    { title: "El primer brote", sun: 150, waves: [3], interval: 4.1, hp: 90, speed: 0.075 },
    { title: "Visita inesperada", sun: 175, waves: [3, 3], interval: 3.8, hp: 100, speed: 0.082 },
    { title: "Niebla en el jardín", sun: 190, waves: [4, 4], interval: 3.5, hp: 112, speed: 0.088 },
    { title: "La horda verde", sun: 210, waves: [4, 5, 4], interval: 3.2, hp: 125, speed: 0.094 },
    { title: "La última defensa", sun: 235, waves: [5, 5, 5], interval: 2.9, hp: 140, speed: 0.1 }
  ];

  const PLANTS = {
    sunflower: { name: "Girasol", emoji: "🌻", cost: 50, health: 100, kind: "sun", interval: 8 },
    peashooter: { name: "Lanzaguisantes", emoji: "🌱", cost: 100, health: 100, kind: "shoot", interval: 1.35, damage: 35, speed: 4.2 },
    wallnut: { name: "Nuez", emoji: "🥜", cost: 75, health: 370, kind: "wall" },
    ice: { name: "Hielo", emoji: "🧊", cost: 125, health: 90, kind: "shoot", interval: 1.6, damage: 19, speed: 4, slow: 4 },
    clover: { name: "Trébol soplador", emoji: "🍀", cost: 125, health: 100, kind: "gust", interval: 5, range: 3.5, description: "Empuja y ralentiza a los zombis de su fila." },
    acorn: { name: "Bomba de bellota", emoji: "🌰", cost: 150, health: 90, kind: "bomb", interval: 4.5, range: 1.8, damage: 85, description: "Explota y daña a los zombis cercanos." }
  };
  const PLANT_ORDER = ["sunflower", "peashooter", "wallnut", "ice", "clover", "acorn"];
  const BONUS_SEEDS = ["clover", "acorn"];
  const board = document.querySelector("#board");
  const projectileLayer = document.createElement("div");
  const zombieLayer = document.createElement("div");
  const mowerLayer = document.createElement("div");
  const seedPacketNodes = new Map();
  const sunNodes = new Map();
  projectileLayer.className = "projectile-layer";
  projectileLayer.setAttribute("aria-hidden", "true");
  zombieLayer.className = "zombie-layer";
  zombieLayer.setAttribute("aria-hidden", "true");
  mowerLayer.className = "mower-layer";
  mowerLayer.setAttribute("aria-hidden", "true");
  const seedBank = document.querySelector("#seed-bank");
  const levelTrack = document.querySelector("#level-track");
  const overlay = document.querySelector("#game-overlay");
  const overlayTitle = document.querySelector("#overlay-title");
  const overlayMessage = document.querySelector("#overlay-message");
  const overlayIcon = document.querySelector("#overlay-icon");
  const overlayButton = document.querySelector("#overlay-button");
  const sunCount = document.querySelector("#sun-count");
  const nutrientCount = document.querySelector("#nutrient-count");
  const levelTitle = document.querySelector("#level-title");
  const waveLabel = document.querySelector("#wave-label");
  const gameClock = document.querySelector("#game-clock");
  const levelProgress = document.querySelector("#level-progress");
  const hint = document.querySelector("#garden-hint");
  const pauseButton = document.querySelector("#pause-button");
  const speedButton = document.querySelector("#speed-button");
  const feedButton = document.querySelector("#feed-button");
  const mainMenu = document.querySelector("#main-menu");
  const gameContent = document.querySelector("#game-content");
  const startGameButton = document.querySelector("#start-game-button");
  const closeGameButton = document.querySelector("#close-game-button");
  const closeGameMessage = document.querySelector("#close-game-message");

  const state = {
    level: 0,
    unlocked: 0,
    sun: LEVELS[0].sun,
    nutrients: 1,
    plants: [],
    zombies: [],
    mowers: [],
    peas: [],
    suns: [],
    seedPackets: [],
    seedPacks: { clover: 0, acorn: 0 },
    selectedPlant: null,
    feeding: false,
    paused: false,
    speed: 1,
    status: "menu",
    wave: 0,
    spawnedInWave: 0,
    spawnedTotal: 0,
    defeated: 0,
    nextSpawn: 2,
    waveBreak: 0,
    nextSkySun: 5,
    elapsed: 0,
    lastFrame: 0,
    lastRender: 0,
    nextId: 1
  };

  const totalZombies = (level) => LEVELS[level].waves.reduce((sum, count) => sum + count, 0);

  function initializeBoard() {
    let cells = "";
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        cells += `<button class="cell" type="button" role="gridcell" data-row="${row}" data-col="${col}" aria-label="Fila ${row + 1}, columna ${col + 1}"></button>`;
      }
    }
    board.innerHTML = cells;
    board.append(projectileLayer, zombieLayer, mowerLayer);
  }

  function startLevel(index) {
    state.level = index;
    state.sun = LEVELS[index].sun;
    state.plants = Array(ROWS * COLS).fill(null);
    state.zombies = [];
    state.mowers = Array.from({ length: ROWS }, () => ({ x: 0.45, active: false, used: false }));
    state.peas = [];
    state.suns = [];
    state.seedPackets = [];
    state.selectedPlant = null;
    state.feeding = false;
    state.paused = false;
    state.status = "playing";
    state.wave = 0;
    state.spawnedInWave = 0;
    state.spawnedTotal = 0;
    state.defeated = 0;
    state.nextSpawn = 2;
    state.waveBreak = 0;
    state.nextSkySun = 5;
    state.elapsed = 0;
    state.lastFrame = performance.now();
    overlay.classList.add("hidden");
    render();
  }

  function transitionToLevel(index) {
    if (state.status === "transition") return;
    state.status = "transition";
    state.paused = false;
    render();
    window.setTimeout(() => startLevel(index), 420);
  }

  function plantAt(row, col) {
    return state.plants[row * COLS + col];
  }

  function setPlantAt(row, col, plant) {
    state.plants[row * COLS + col] = plant;
  }

  function makeSun(x, y, amount) {
    state.suns.push({
      id: state.nextId++,
      x,
      y,
      amount,
      life: 9
    });
  }

  function plantSeed(row, col) {
    if (state.status !== "playing" || state.paused) return;
    const index = row * COLS + col;
    const existing = state.plants[index];

    if (state.feeding) {
      if (!existing) {
        hint.textContent = "Primero coloca una planta para poder nutrirla.";
        return;
      }
      if (state.nutrients < 1) {
        hint.textContent = "No tienes nutrientes. Derrota zombis para conseguir más.";
        return;
      }
      state.nutrients -= 1;
      existing.boost = 10;
      state.feeding = false;
      hint.textContent = `${PLANTS[existing.type].name} potenciada durante 10 segundos.`;
      render();
      return;
    }

    if (existing) {
      state.selectedPlant = null;
      hint.textContent = "Esa casilla ya tiene una planta. Elige otra casilla.";
      render();
      return;
    }
    if (!state.selectedPlant) {
      hint.textContent = "Elige una planta de la barra para colocarla.";
      return;
    }
    const seed = PLANTS[state.selectedPlant];
    const hasBonusSeed = state.seedPacks[state.selectedPlant] > 0;
    if (!hasBonusSeed && state.sun < seed.cost) {
      hint.textContent = `Necesitas ${seed.cost - state.sun} soles más para plantar ${seed.name}.`;
      render();
      return;
    }

    if (hasBonusSeed) state.seedPacks[state.selectedPlant] -= 1;
    else state.sun -= seed.cost;
    setPlantAt(row, col, {
      id: state.nextId++,
      type: state.selectedPlant,
      health: seed.health,
      maxHealth: seed.health,
      actionTimer: seed.interval || 0,
      biteTimer: 0,
      boost: 0
    });
    state.selectedPlant = null;
    hint.textContent = `${seed.name} lista. ¡Sigue defendiendo el jardín!`;
    render();
  }

  function spawnZombie() {
    const level = LEVELS[state.level];
    const row = Math.floor(Math.random() * ROWS);
    const armored = state.level >= 2 && Math.random() < 0.2;
    state.zombies.push({
      id: state.nextId++,
      row,
      x: COLS + 0.1,
      health: level.hp * (armored ? 1.65 : 1),
      maxHealth: level.hp * (armored ? 1.65 : 1),
      speed: level.speed * (armored ? 0.75 : 1),
      biteTimer: 0,
      slow: 0,
      hit: 0,
      armored
    });
    state.spawnedInWave += 1;
    state.spawnedTotal += 1;
  }

  function updatePlants(dt) {
    state.plants.forEach((plant, index) => {
      if (!plant) return;
      const row = Math.floor(index / COLS);
      const col = index % COLS;
      const seed = PLANTS[plant.type];
      plant.boost = Math.max(0, plant.boost - dt);

      if (seed.kind === "sun") {
        plant.actionTimer -= dt;
        if (plant.actionTimer <= 0) {
          makeSun(((col + 0.5) / COLS) * 100, ((row + 0.5) / ROWS) * 100, 25);
          plant.actionTimer = seed.interval / (plant.boost > 0 ? 2 : 1);
        }
      } else if (seed.kind === "shoot") {
        plant.actionTimer -= dt;
        const target = state.zombies.some((zombie) => zombie.row === row && zombie.x > col + 0.15);
        if (target && plant.actionTimer <= 0) {
          state.peas.push({
            id: state.nextId++,
            row,
            x: col + 0.68,
            previousX: col + 0.68,
            damage: seed.damage * (plant.boost > 0 ? 1.5 : 1),
            speed: seed.speed,
            slow: seed.slow || 0
          });
          plant.actionTimer = seed.interval / (plant.boost > 0 ? 2 : 1);
        }
      } else if (seed.kind === "gust" || seed.kind === "bomb") {
        plant.actionTimer -= dt;
        const targets = state.zombies.filter((zombie) =>
          zombie.row === row &&
          zombie.x > col &&
          zombie.x <= col + seed.range
        );
        if (targets.length && plant.actionTimer <= 0) {
          if (seed.kind === "gust") {
            targets.forEach((zombie) => {
              zombie.x = Math.min(COLS + 0.1, zombie.x + 1.1);
              zombie.slow = Math.max(zombie.slow, 2);
            });
          } else {
            targets.forEach((zombie) => {
              zombie.health -= seed.damage * (plant.boost > 0 ? 1.5 : 1);
              zombie.hit = 0.2;
              if (zombie.health <= 0) defeatZombie(zombie);
            });
          }
          plant.actionTimer = seed.interval / (plant.boost > 0 ? 2 : 1);
        }
      } else if (plant.boost > 0) {
        plant.health = Math.min(plant.maxHealth, plant.health + dt * 12);
      }
    });
  }

  function defeatZombie(zombie) {
    if (!state.zombies.some((current) => current.id === zombie.id)) return;
    state.zombies = state.zombies.filter((current) => current.id !== zombie.id);
    state.defeated += 1;
    if (state.defeated % 3 === 0) {
      state.nutrients += 1;
      hint.textContent = "¡Bien hecho! Has ganado un nutriente por derrotar zombis.";
    }
    if (state.defeated === totalZombies(state.level)) {
      const type = BONUS_SEEDS[Math.floor(Math.random() * BONUS_SEEDS.length)];
      state.seedPackets.push({ id: state.nextId++, type, x: Math.max(4, Math.min(96, (zombie.x / COLS) * 100)), y: ((zombie.row + 0.5) / ROWS) * 100 });
      hint.textContent = `¡El último zombi dejó semillas de ${PLANTS[type].name}! Recógelas.`;
    }
  }

  function updateMowers(dt) {
    state.mowers.forEach((mower, row) => {
      if (!mower.used && state.zombies.some((zombie) => zombie.row === row && zombie.x <= mower.x + 0.4)) {
        mower.active = true;
        mower.used = true;
      }
      if (!mower.active) return;
      const previousX = mower.x;
      mower.x += 5.5 * dt;
      state.zombies
        .filter((zombie) => zombie.row === row && zombie.x >= previousX - 0.65 && zombie.x <= mower.x + 0.65)
        .slice()
        .forEach(defeatZombie);
      if (mower.x > COLS + 0.7) mower.active = false;
    });
  }

  function updateZombies(dt) {
    for (let index = state.zombies.length - 1; index >= 0; index -= 1) {
      const zombie = state.zombies[index];
      zombie.hit = Math.max(0, zombie.hit - dt);
      zombie.slow = Math.max(0, zombie.slow - dt);
      const targetCol = Math.floor(zombie.x - 0.12);
      const target = targetCol >= 0 ? plantAt(zombie.row, targetCol) : null;

      if (target && zombie.x - targetCol < 0.47) {
        zombie.biteTimer -= dt;
        if (zombie.biteTimer <= 0) {
          target.health -= 18;
          zombie.biteTimer = 0.8;
          if (target.health <= 0) setPlantAt(zombie.row, targetCol, null);
        }
      } else {
        zombie.x -= zombie.speed * (zombie.slow > 0 ? 0.48 : 1) * dt;
      }

      if (zombie.x < -0.02) {
        if (!state.mowers[zombie.row].used) {
          state.mowers[zombie.row].active = true;
          state.mowers[zombie.row].used = true;
          continue;
        }
        state.status = "lost";
        state.paused = false;
        return;
      }
    }
  }

  function updatePeas(dt) {
    for (let index = state.peas.length - 1; index >= 0; index -= 1) {
      const pea = state.peas[index];
      pea.previousX = pea.x;
      pea.x += pea.speed * dt;
      const target = state.zombies.find((zombie) =>
        zombie.row === pea.row &&
        pea.previousX <= zombie.x + 0.22 &&
        pea.x >= zombie.x - 0.22
      );
      if (target) {
        target.health -= pea.damage;
        target.hit = 0.2;
        if (pea.slow) target.slow = Math.max(target.slow, pea.slow);
        state.peas.splice(index, 1);
        if (target.health <= 0) {
          defeatZombie(target);
        }
      } else if (pea.x > COLS + 0.3) {
        state.peas.splice(index, 1);
      }
    }
  }

  function updateSpawning(dt) {
    const level = LEVELS[state.level];
    if (state.waveBreak > 0) {
      state.waveBreak -= dt;
      if (state.waveBreak <= 0) {
        state.wave += 1;
        state.spawnedInWave = 0;
        state.nextSpawn = 0.8;
      }
      return;
    }

    if (state.wave >= level.waves.length) return;
    const waveCount = level.waves[state.wave];
    if (state.spawnedInWave >= waveCount) {
      if (state.wave < level.waves.length - 1) state.waveBreak = 2.5;
      else state.wave = level.waves.length;
      return;
    }

    state.nextSpawn -= dt;
    if (state.nextSpawn <= 0) {
      spawnZombie();
      state.nextSpawn = level.interval * (0.82 + Math.random() * 0.36);
    }
  }

  function updateSuns(dt) {
    state.nextSkySun -= dt;
    if (state.nextSkySun <= 0) {
      const col = 0.5 + Math.random() * (COLS - 1);
      const row = 0.5 + Math.random() * (ROWS - 1);
      makeSun((col / COLS) * 100, (row / ROWS) * 100, 25);
      state.nextSkySun = 9 + Math.random() * 4;
    }
    state.suns = state.suns.filter((sun) => {
      sun.life -= dt;
      return sun.life > 0;
    });
  }

  function update(dt) {
    if (state.status !== "playing" || state.paused) return;
    const elapsed = dt * state.speed;
    state.elapsed += elapsed;
    updateSpawning(elapsed);
    updatePlants(elapsed);
    updatePeas(elapsed);
    updateMowers(elapsed);
    updateZombies(elapsed);
    updateSuns(elapsed);

    if (state.status !== "playing") return;
    if (state.wave >= LEVELS[state.level].waves.length && state.zombies.length === 0 && state.seedPackets.length === 0) {
      state.status = "won";
      state.unlocked = Math.max(state.unlocked, Math.min(state.level + 1, LEVELS.length - 1));
    }
  }

  function renderBoard() {
    board.querySelectorAll(".cell").forEach((cell) => {
      const row = Number(cell.dataset.row);
      const col = Number(cell.dataset.col);
      const plant = plantAt(row, col);
      const currentId = cell.dataset.plantId;
      cell.setAttribute("aria-label", `Fila ${row + 1}, columna ${col + 1}${plant ? `: ${PLANTS[plant.type].name}` : ""}`);
      cell.classList.toggle("plant-cell", Boolean(plant));

      if (!plant) {
        if (currentId) {
          cell.replaceChildren();
          delete cell.dataset.plantId;
        }
        return;
      }

      const seed = PLANTS[plant.type];
      if (currentId !== String(plant.id)) {
        cell.dataset.plantId = plant.id;
        cell.innerHTML = `<span class="plant">${seed.emoji}<span class="plant-health"><span></span></span></span>`;
      }
      const plantElement = cell.querySelector(".plant");
      plantElement.classList.toggle("boosted", plant.boost > 0);
      plantElement.title = `${seed.name}${plant.boost > 0 ? " · potenciada" : ""}`;
      plantElement.querySelector(".plant-health span").style.width = `${Math.max(0, (plant.health / plant.maxHealth) * 100)}%`;
    });

    zombieLayer.innerHTML = state.zombies.map((zombie) => {
      const left = (zombie.x / COLS) * 100;
      const top = ((zombie.row + 0.5) / ROWS) * 100;
      const health = Math.max(0, (zombie.health / zombie.maxHealth) * 100);
      return `<span class="zombie${zombie.hit > 0 ? " hit" : ""}" style="left:${left}%;top:${top}%" title="${zombie.armored ? "Zombi resistente" : "Zombi"}"><span class="zombie-health"><span style="width:${health}%"></span></span>${zombie.armored ? "🧟‍♀️" : "🧟"}</span>`;
    }).join("");
    projectileLayer.innerHTML = state.peas.map((pea) =>
      `<span class="pea" style="left:${(pea.x / COLS) * 100}%;top:${((pea.row + 0.5) / ROWS) * 100}%"></span>`
    ).join("");
    mowerLayer.innerHTML = state.mowers.map((mower, row) =>
      mower.used && !mower.active ? "" : `<span class="mower${mower.active ? " active" : ""}" style="left:${(mower.x / COLS) * 100}%;top:${((row + 0.5) / ROWS) * 100}%" title="${mower.used ? "Podadora utilizada" : "Podadora lista"}">🚜</span>`
    ).join("");
    const activePacketIds = new Set();
    state.seedPackets.forEach((packet) => {
      activePacketIds.add(packet.id);
      let button = seedPacketNodes.get(packet.id);
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.className = "seed-packet";
        button.dataset.seedPacketId = packet.id;
        board.append(button);
        seedPacketNodes.set(packet.id, button);
      }
      button.textContent = PLANTS[packet.type].emoji;
      button.style.left = `${packet.x}%`;
      button.style.top = `${packet.y}%`;
      button.setAttribute("aria-label", `Recoger semillas de ${PLANTS[packet.type].name}`);
    });
    seedPacketNodes.forEach((button, id) => {
      if (!activePacketIds.has(id)) {
        button.remove();
        seedPacketNodes.delete(id);
      }
    });
    const activeSunIds = new Set();
    state.suns.forEach((sun) => {
      activeSunIds.add(sun.id);
      let button = sunNodes.get(sun.id);
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.className = "sun-token";
        button.dataset.sunId = sun.id;
        button.textContent = "☀️";
        board.append(button);
        sunNodes.set(sun.id, button);
      }
      button.style.left = `${sun.x}%`;
      button.style.top = `${sun.y}%`;
      button.setAttribute("aria-label", `Recoger ${sun.amount} soles`);
    });
    sunNodes.forEach((button, id) => {
      if (!activeSunIds.has(id)) {
        button.remove();
        sunNodes.delete(id);
      }
    });
  }

  function renderSeeds() {
    if (seedBank.children.length === 0) {
      seedBank.innerHTML = PLANT_ORDER.map((type) => {
        const plant = PLANTS[type];
        return `<button type="button" class="seed-card" data-plant="${type}" title="${plant.description || plant.name}"><span class="seed-emoji">${plant.emoji}</span><span><span class="seed-name">${plant.name}</span><span class="seed-cost" data-cost-for="${type}">☀ ${plant.cost}</span></span></button>`;
      }).join("");
    }
    seedBank.querySelectorAll("[data-plant]").forEach((button) => {
      const type = button.dataset.plant;
      button.classList.toggle("selected", state.selectedPlant === type);
      button.setAttribute("aria-pressed", String(state.selectedPlant === type));
      const bonusCount = state.seedPacks[type] || 0;
      button.querySelector("[data-cost-for]").textContent = bonusCount ? `🎁 ${bonusCount} gratis · ☀ ${PLANTS[type].cost}` : `☀ ${PLANTS[type].cost}`;
      button.disabled = (state.sun < PLANTS[type].cost && bonusCount === 0) || state.status !== "playing" || state.paused || state.feeding;
    });
  }

  function renderLevels() {
    if (levelTrack.children.length === 0) {
      levelTrack.innerHTML = LEVELS.map((level, index) =>
        `<button type="button" class="level-chip" data-level="${index}"><span class="level-lock">${index > 0 ? "🔒 " : ""}</span><span>${index + 1}. ${level.title}</span></button>`
      ).join("");
    }
    levelTrack.querySelectorAll("[data-level]").forEach((button) => {
      const index = Number(button.dataset.level);
      button.classList.toggle("active", index === state.level);
      button.disabled = index > state.unlocked || state.status === "transition";
      button.querySelector(".level-lock").textContent = index > state.unlocked ? "🔒 " : "";
      button.setAttribute("aria-label", `Nivel ${index + 1}${index > state.unlocked ? ", bloqueado" : ""}`);
    });
  }

  function renderOverlay() {
    overlayButton.disabled = state.status === "transition";
    if (state.status === "transition") {
      overlayIcon.textContent = "🌿";
      overlayTitle.textContent = "Preparando el jardín";
      overlayMessage.textContent = "Un nuevo nivel está por comenzar…";
      overlayButton.textContent = "Cargando";
      overlayButton.dataset.action = "transition";
      overlay.classList.remove("hidden");
      overlay.classList.add("level-transition");
    } else if (state.status === "lost") {
      overlay.classList.remove("level-transition");
      overlayIcon.textContent = "🧟";
      overlayTitle.textContent = "¡El jardín necesita refuerzos!";
      overlayMessage.textContent = "Un zombi llegó al final del jardín. Reorganiza tus plantas e inténtalo otra vez.";
      overlayButton.textContent = "Reintentar nivel";
      overlayButton.dataset.action = "retry";
      overlay.classList.remove("hidden");
    } else if (state.status === "won") {
      overlay.classList.remove("level-transition");
      overlayIcon.textContent = "🏆";
      overlayTitle.textContent = state.level === LEVELS.length - 1 ? "¡Jardín a salvo!" : "¡Nivel superado!";
      overlayMessage.textContent = state.level === LEVELS.length - 1
        ? "Has defendido el jardín en los cinco niveles. ¡Eres un gran jardinero!"
        : "Los zombis se han retirado. Tu siguiente nivel ya está desbloqueado.";
      overlayButton.textContent = state.level === LEVELS.length - 1 ? "Jugar de nuevo" : "Siguiente nivel";
      overlayButton.dataset.action = state.level === LEVELS.length - 1 ? "restart" : "next";
      overlay.classList.remove("hidden");
    } else if (state.paused) {
      overlay.classList.remove("level-transition");
      overlayIcon.textContent = "⏸️";
      overlayTitle.textContent = "Juego en pausa";
      overlayMessage.textContent = "Tómate un respiro. Tu jardín espera.";
      overlayButton.textContent = "Continuar";
      overlayButton.dataset.action = "resume";
      overlay.classList.remove("hidden");
    } else {
      overlay.classList.remove("level-transition");
      overlay.classList.add("hidden");
    }
  }

  function render() {
    sunCount.textContent = state.sun;
    nutrientCount.textContent = state.nutrients;
    levelTitle.textContent = `Nivel ${state.level + 1} · ${LEVELS[state.level].title}`;
    const level = LEVELS[state.level];
    const total = totalZombies(state.level);
    const displayedWave = Math.min(state.wave + 1, level.waves.length);
    waveLabel.textContent = `Oleada ${displayedWave} de ${level.waves.length} · ${state.defeated}/${total} zombis`;
    gameClock.textContent = `${String(Math.floor(state.elapsed / 60)).padStart(2, "0")}:${String(Math.floor(state.elapsed % 60)).padStart(2, "0")}`;
    levelProgress.style.width = `${Math.min(100, (state.spawnedTotal / total) * 100)}%`;
    speedButton.querySelector("span").textContent = `${state.speed}×`;
    speedButton.setAttribute("aria-label", state.speed === 1 ? "Acelerar tiempo hasta seis veces" : "Volver a velocidad normal");
    pauseButton.textContent = state.paused ? "▶ Continuar" : "⏸ Pausar";
    feedButton.classList.toggle("active", state.feeding);
    feedButton.setAttribute("aria-pressed", String(state.feeding));
    hint.textContent = state.feeding
      ? "Modo nutrir activo: toca una planta para potenciarla."
      : hint.textContent;
    renderSeeds();
    renderLevels();
    renderBoard();
    renderOverlay();
  }

  function togglePause() {
    if (state.status !== "playing") return;
    state.paused = !state.paused;
    state.lastFrame = performance.now();
    render();
  }

  seedBank.addEventListener("click", (event) => {
    const button = event.target.closest("[data-plant]");
    if (!button || button.disabled || state.status !== "playing") return;
    state.selectedPlant = state.selectedPlant === button.dataset.plant ? null : button.dataset.plant;
    state.feeding = false;
    hint.textContent = state.selectedPlant
      ? `Toca una casilla vacía para colocar ${PLANTS[state.selectedPlant].name}.`
      : "Elige una planta y toca una casilla para colocarla.";
    render();
  });

  board.addEventListener("click", (event) => {
    if (state.status !== "playing" || state.paused) return;
    const sunButton = event.target.closest("[data-sun-id]");
    if (sunButton) {
      const index = state.suns.findIndex((sun) => sun.id === Number(sunButton.dataset.sunId));
      if (index >= 0) {
        state.sun += state.suns[index].amount;
        state.suns.splice(index, 1);
        render();
      }
      return;
    }
    const cell = event.target.closest("[data-row]");
    if (!cell) return;
    plantSeed(Number(cell.dataset.row), Number(cell.dataset.col));
  });

  levelTrack.addEventListener("click", (event) => {
    const button = event.target.closest("[data-level]");
    if (!button || button.disabled || state.status === "transition") return;
    transitionToLevel(Number(button.dataset.level));
  });

  pauseButton.addEventListener("click", togglePause);
  startGameButton.addEventListener("click", () => {
    mainMenu.hidden = true;
    gameContent.hidden = false;
    startLevel(0);
  });
  closeGameButton.addEventListener("click", () => {
    window.close();
    window.setTimeout(() => {
      if (!window.closed) closeGameMessage.textContent = "El navegador no permitió cerrar la ventana. Puedes cerrar esta pestaña.";
    }, 100);
  });
  overlayButton.addEventListener("click", () => {
    const action = overlayButton.dataset.action;
    if (action === "resume") togglePause();
    else if (action === "retry") startLevel(state.level);
    else if (action === "next") transitionToLevel(Math.min(state.level + 1, LEVELS.length - 1));
    else if (action === "restart") {
      state.unlocked = 0;
      state.nutrients = 1;
      state.seedPacks = { clover: 0, acorn: 0 };
      transitionToLevel(0);
    }
  });

  speedButton.addEventListener("click", () => {
    state.speed = state.speed === 1 ? 6 : 1;
    render();
  });

  board.addEventListener("click", (event) => {
    const packetButton = event.target.closest("[data-seed-packet-id]");
    if (!packetButton || state.status !== "playing" || state.paused) return;
    const packetIndex = state.seedPackets.findIndex((packet) => packet.id === Number(packetButton.dataset.seedPacketId));
    if (packetIndex < 0) return;
    const [packet] = state.seedPackets.splice(packetIndex, 1);
    state.seedPacks[packet.type] += 1;
    hint.textContent = `¡Semillas de ${PLANTS[packet.type].name} guardadas! Tienes una plantación gratis.`;
    render();
  });

  feedButton.addEventListener("click", () => {
    if (state.status !== "playing" || state.paused) return;
    if (state.nutrients < 1) {
      hint.textContent = "No tienes nutrientes. Derrota zombis para conseguir más.";
      return;
    }
    state.feeding = !state.feeding;
    state.selectedPlant = null;
    hint.textContent = state.feeding
      ? "Modo nutrir activo: toca una planta para potenciarla."
      : "Elige una planta y toca una casilla para colocarla.";
    render();
  });

  document.addEventListener("keydown", (event) => {
    if (state.status === "menu") return;
    if (event.code === "Space" && !event.repeat) {
      event.preventDefault();
      togglePause();
    } else if (event.key === "1" && !event.repeat) {
      state.speed = state.speed === 1 ? 6 : 1;
      render();
    } else if (event.key.toLowerCase() === "n" && !event.repeat) {
      feedButton.click();
    }
  });

  function frame(now) {
    const dt = Math.min((now - state.lastFrame) / 1000, 0.1);
    state.lastFrame = now;
    update(dt);
    if (now - state.lastRender >= 120) {
      state.lastRender = now;
      render();
    }
    requestAnimationFrame(frame);
  }

  initializeBoard();
  render();
  requestAnimationFrame(frame);
})();