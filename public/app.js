const state = {
  levels: [],
  levelIndex: 0,
  program: [],
  robot: null,
  running: false,
  score: 0,
  best: Number(localStorage.getItem("robolab-best") || 0),
  xp: Number(localStorage.getItem("robolab-xp") || 0)
};

const $ = (s) => document.querySelector(s);

const tips = [
  "Antes de ejecutar, piensa en la secuencia completa. Un buen algoritmo evita movimientos innecesarios.",
  "Los sensores permiten que un robot perciba su entorno. Escanear no mueve al robot: le da información.",
  "Optimizar significa conseguir el mismo resultado con menos recursos. En robótica, cada instrucción puede costar tiempo o energía."
];

async function boot() {
  state.levels = await fetch("/api/levels").then(r => r.json());
  renderLevels();
  loadLevel(0);
  loadLeaderboard();
  updateProfile();
}

function current() { return state.levels[state.levelIndex]; }

function renderLevels() {
  $("#levelList").innerHTML = state.levels.map((l, i) => `
    <div class="level ${i === state.levelIndex ? "active" : ""}" data-level="${i}">
      <small>MISIÓN ${String(i+1).padStart(2,"0")} · ${l.difficulty.toUpperCase()}</small>
      <h4>${l.title}</h4><p>${l.concept}</p>
    </div>`).join("");
  document.querySelectorAll(".level").forEach(el => {
    el.onclick = () => {
      if (state.running) return;
      loadLevel(Number(el.dataset.level));
    };
  });
}

function loadLevel(index) {
  state.levelIndex = index;
  state.program = [];
  const l = current();
  state.robot = { ...l.start, dir: "up", batteries: 0 };
  $("#missionCount").textContent = `${index + 1}/${state.levels.length}`;
  $("#levelTitle").textContent = l.title;
  $("#levelDifficulty").textContent = l.difficulty.toUpperCase();
  $("#conceptTitle").textContent = l.concept;
  $("#conceptText").textContent = conceptText(l.id);
  $("#objective").textContent = l.description;
  $("#tip").textContent = tips[index] || tips[0];
  $("#bestScore").textContent = state.best;
  renderLevels();
  renderProgram();
  renderBoard();
  updateMetrics();
}

function conceptText(id) {
  return id === 1 ? "Una secuencia de instrucciones define el comportamiento del robot."
    : id === 2 ? "Los sensores permiten obtener datos del entorno antes de tomar decisiones."
    : "Los bucles y la optimización permiten resolver problemas con menos instrucciones.";
}

function renderBoard() {
  const l = current();
  const board = $("#board");
  board.style.gridTemplateColumns = `repeat(${l.grid}, var(--cell))`;
  board.innerHTML = "";
  for (let y = 0; y < l.grid; y++) {
    for (let x = 0; x < l.grid; x++) {
      const c = document.createElement("div");
      c.className = "cell";
      const obstacle = l.obstacles.some(o => o.x === x && o.y === y);
      const battery = l.batteries.some(b => b.x === x && b.y === y);
      if (obstacle) { c.classList.add("obstacle"); c.textContent = "▦"; }
      if (battery && !(state.robot.x === x && state.robot.y === y)) { c.classList.add("battery"); c.textContent = "◆"; }
      if (l.goal.x === x && l.goal.y === y) { c.classList.add("goal"); if (!battery) c.textContent = "◎"; }
      if (state.robot.x === x && state.robot.y === y) {
        const r = document.createElement("div");
        r.className = `robot ${state.robot.dir}`;
        c.innerHTML = "";
        c.appendChild(r);
      }
      board.appendChild(c);
    }
  }
}

function renderProgram() {
  const p = $("#program");
  p.innerHTML = state.program.length
    ? state.program.map((cmd, i) => `<button class="cmd-chip" data-index="${i}">${label(cmd)} ×</button>`).join("")
    : `<span class="empty">Añade instrucciones para construir tu algoritmo...</span>`;
  p.querySelectorAll(".cmd-chip").forEach(b => b.onclick = () => {
    if (!state.running) { state.program.splice(Number(b.dataset.index), 1); renderProgram(); updateMetrics(); }
  });
  $("#instructionCount").textContent = state.program.length;
}

function label(cmd) {
  return { up:"↑ ADELANTE", left:"↺ IZQ.", right:"↻ DER.", scan:"⌁ ESCANEAR" }[cmd];
}

document.querySelectorAll("[data-cmd]").forEach(btn => {
  btn.addEventListener("click", () => {
    if (state.running || state.program.length >= 40) return;
    state.program.push(btn.dataset.cmd);
    renderProgram(); updateMetrics();
  });
});

$("#clearBtn").onclick = () => { if (!state.running) { state.program = []; renderProgram(); updateMetrics(); } };
$("#resetBtn").onclick = () => { if (!state.running) loadLevel(state.levelIndex); };
$("#runBtn").onclick = runProgram;

async function runProgram() {
  if (state.running || !state.program.length) return;
  state.running = true;
  $("#robotStatus").textContent = "EJECUTANDO ALGORITMO...";
  let valid = true;
  for (const cmd of state.program) {
    await wait(250);
    if (!execute(cmd)) { valid = false; break; }
    renderBoard(); updateMetrics();
  }
  await wait(350);
  state.running = false;
  if (valid && state.robot.x === current().goal.x && state.robot.y === current().goal.y) completeMission();
  else if (valid) {
    $("#robotStatus").textContent = "PROGRAMA TERMINADO · OBJETIVO NO ALCANZADO";
    flash("El algoritmo terminó, pero el robot aún no está en la estación.");
  } else {
    $("#robotStatus").textContent = "COLISIÓN DETECTADA · DEPURA EL PROGRAMA";
  }
}

function execute(cmd) {
  if (cmd === "scan") {
    const blocked = lookAhead();
    $("#robotStatus").textContent = blocked ? "SENSOR: OBSTÁCULO DETECTADO" : "SENSOR: RUTA DESPEJADA";
    return true;
  }
  if (cmd === "left" || cmd === "right") {
    const dirs = ["up","right","down","left"];
    let i = dirs.indexOf(state.robot.dir);
    i += cmd === "right" ? 1 : -1;
    state.robot.dir = dirs[(i + 4) % 4];
    return true;
  }
  const vectors = {up:{x:0,y:-1},right:{x:1,y:0},down:{x:0,y:1},left:{x:-1,y:0}};
  const v = vectors[state.robot.dir];
  const nx = state.robot.x + v.x, ny = state.robot.y + v.y;
  if (blocked(nx, ny)) {
    state.robot.energy = Math.max(0, (state.robot.energy || 100) - 8);
    $("#energy").textContent = `${state.robot.energy}%`;
    return false;
  }
  state.robot.x = nx; state.robot.y = ny;
  const bi = current().batteries.findIndex(b => b.x === nx && b.y === ny);
  if (bi >= 0) { current().batteries[bi].collected = true; state.robot.batteries++; }
  return true;
}

function blocked(x,y) {
  const l = current();
  return x < 0 || y < 0 || x >= l.grid || y >= l.grid ||
    l.obstacles.some(o => o.x === x && o.y === y);
}
function lookAhead() {
  const d = {up:{x:0,y:-1},right:{x:1,y:0},down:{x:0,y:1},left:{x:-1,y:0}}[state.robot.dir];
  return blocked(state.robot.x+d.x,state.robot.y+d.y);
}
function wait(ms) { return new Promise(r => setTimeout(r,ms)); }
function flash(msg) { $("#robotStatus").textContent = msg.toUpperCase(); }

function completeMission() {
  const l = current();
  const efficiency = Math.max(0, l.par - state.program.length);
  const score = 500 + efficiency * 75 + state.robot.batteries * 100;
  state.score = score;
  state.xp += Math.round(score / 10);
  state.best = Math.max(state.best, score);
  localStorage.setItem("robolab-best", state.best);
  localStorage.setItem("robolab-xp", state.xp);
  $("#score").textContent = score;
  $("#modalScore").textContent = score;
  $("#modalMoves").textContent = state.program.length;
  $("#modalTitle").textContent = `Misión ${l.id} superada`;
  $("#modalText").textContent = `Has aplicado ${l.concept.toLowerCase()}. La eficiencia de tu algoritmo fue de ${Math.max(0, Math.round((l.par / Math.max(l.par,state.program.length))*100))}%.`;
  $("#nextBtn").style.display = state.levelIndex < state.levels.length - 1 ? "block" : "none";
  $("#modal").classList.remove("hidden");
  $("#robotStatus").textContent = "MISIÓN COMPLETADA · SISTEMA ESTABLE";
  updateProfile();
}

$("#saveBtn").onclick = async () => {
  const name = $("#playerName").value.trim() || "Piloto";
  await fetch("/api/score", {
    method:"POST", headers:{"Content-Type":"application/json"},
    body: JSON.stringify({ name, level: current().id, score: state.score })
  });
  $("#saveBtn").textContent = "✓ RESULTADO GUARDADO";
  $("#saveBtn").disabled = true;
  loadLeaderboard();
};

$("#nextBtn").onclick = () => {
  $("#modal").classList.add("hidden");
  loadLevel(state.levelIndex + 1);
};

function updateMetrics() {
  $("#instructionCount").textContent = state.program.length;
  $("#energy").textContent = `${state.robot?.energy ?? 100}%`;
}
function updateProfile() {
  const rank = state.xp >= 300 ? "INGENIERO" : state.xp >= 120 ? "OPERADOR" : "NOVATO";
  $("#reputation").textContent = rank;
  $("#xpText").textContent = `${state.xp} XP`;
  $("#xpBar").style.width = `${Math.min(100,(state.xp % 300)/3)}%`;
  $("#bestScore").textContent = state.best;
}
async function loadLeaderboard() {
  const data = await fetch("/api/leaderboard").then(r => r.json());
  $("#leaderboardList").innerHTML = data.length
    ? data.slice(0,5).map((r,i)=>`<div class="lb-row"><span>${i+1}. ${escapeHtml(r.name)}</span><b>${r.score}</b></div>`).join("")
    : `<span class="muted">Todavía no hay pilotos registrados.</span>`;
}
function escapeHtml(s) { return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c])); }

boot().catch(err => {
  console.error(err);
  $("#robotStatus").textContent = "ERROR DE CONEXIÓN CON EL LABORATORIO";
});