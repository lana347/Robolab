const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const levels = [
  {
    id: 1,
    title: "Primer movimiento",
    concept: "Algoritmos secuenciales",
    difficulty: "Fácil",
    description: "Programa al robot para llegar al núcleo de energía.",
    grid: 7,
    start: { x: 0, y: 5 },
    goal: { x: 6, y: 1 },
    batteries: [{ x: 3, y: 3 }],
    obstacles: [{ x: 2, y: 5 }, { x: 2, y: 4 }, { x: 4, y: 2 }],
    par: 11
  },
  {
    id: 2,
    title: "Zona de sensores",
    concept: "Sensores y obstáculos",
    difficulty: "Medio",
    description: "Recoge la batería y llega a la estación evitando las paredes.",
    grid: 8,
    start: { x: 1, y: 6 },
    goal: { x: 6, y: 1 },
    batteries: [{ x: 3, y: 4 }, { x: 5, y: 2 }],
    obstacles: [
      { x: 2, y: 6 }, { x: 2, y: 5 }, { x: 4, y: 5 },
      { x: 4, y: 4 }, { x: 4, y: 3 }, { x: 6, y: 3 },
      { x: 5, y: 1 }
    ],
    par: 18
  },
  {
    id: 3,
    title: "Misión autónoma",
    concept: "Bucles y optimización",
    difficulty: "Difícil",
    description: "Usa el menor número de instrucciones para completar la misión.",
    grid: 9,
    start: { x: 1, y: 7 },
    goal: { x: 7, y: 1 },
    batteries: [{ x: 3, y: 6 }, { x: 6, y: 4 }, { x: 3, y: 2 }],
    obstacles: [
      { x: 2, y: 7 }, { x: 2, y: 6 }, { x: 2, y: 5 },
      { x: 4, y: 5 }, { x: 5, y: 5 }, { x: 6, y: 5 },
      { x: 6, y: 3 }, { x: 5, y: 2 }, { x: 4, y: 2 },
      { x: 4, y: 1 }
    ],
    par: 25
  }
];

let leaderboard = [];

app.get("/api/levels", (_req, res) => {
  res.json(levels);
});

app.get("/api/leaderboard", (_req, res) => {
  res.json(leaderboard.slice(0, 10));
});

app.post("/api/score", (req, res) => {
  const { name, level, score } = req.body;
  if (!name || !Number.isInteger(level) || !Number.isFinite(score)) {
    return res.status(400).json({ error: "Datos inválidos." });
  }
  leaderboard.push({
    name: String(name).slice(0, 20),
    level,
    score: Math.max(0, Math.round(score)),
    createdAt: new Date().toISOString()
  });
  leaderboard.sort((a, b) => b.score - a.score);
  leaderboard = leaderboard.slice(0, 50);
  res.status(201).json({ ok: true });
});

app.get("/{*splat}", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`RoboLab activo en http://localhost:${PORT}`);
});