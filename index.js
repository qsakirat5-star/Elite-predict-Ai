import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();
const app = express();
const PORT = process.env.PORT || 3001;
const KEY = process.env.API_SPORTS_KEY;
const allowed = (process.env.ALLOWED_ORIGIN || "").split(",").map(s => s.trim()).filter(Boolean);

app.use(cors({
  origin(origin, cb) {
    if (!origin || allowed.length === 0 || allowed.includes(origin)) return cb(null, true);
    return cb(new Error("Origin not allowed"));
  }
}));
app.use(express.json({ limit: "100kb" }));

const FOOTBALL = "https://v3.football.api-sports.io";
const BASKETBALL = "https://v1.basketball.api-sports.io";
const cache = new Map();

async function apiGet(base, endpoint, params = {}, cacheSeconds = 90) {
  if (!KEY) {
    const e = new Error("API_SPORTS_KEY is missing. Add it to your server .env file.");
    e.status = 503;
    throw e;
  }
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  const url = `${base}/${endpoint}${qs.size ? `?${qs}` : ""}`;
  const cached = cache.get(url);
  if (cached && cached.until > Date.now()) return cached.data;

  const response = await fetch(url, { headers: { "x-apisports-key": KEY } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || (data.errors && Object.keys(data.errors).length)) {
    const message = typeof data.errors === "object" ? JSON.stringify(data.errors) : `API request failed (${response.status})`;
    const e = new Error(message);
    e.status = response.status || 502;
    throw e;
  }
  cache.set(url, { data, until: Date.now() + cacheSeconds * 1000 });
  return data;
}

function footballProjection(item) {
  const p = item?.predictions || {};
  const winner = p.winner?.name || null;
  const advice = p.advice || "Insufficient provider advice";
  const underOver = p.under_over || null;
  const percent = (v) => {
    if (typeof v === "string" && v.includes("%")) return Number(v.replace("%", ""));
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const home = percent(p.percent?.home);
  const draw = percent(p.percent?.draw);
  const away = percent(p.percent?.away);
  const best = [{label:"Home",value:home},{label:"Draw",value:draw},{label:"Away",value:away}]
    .filter(x => x.value !== null).sort((a,b) => b.value-a.value)[0];
  return {
    source: "API-Sports predictions",
    winner,
    advice,
    underOver,
    probabilities: { home, draw, away },
    confidence: best?.value ?? null,
    label: best ? `${best.label} strongest outcome` : "Provider prediction"
  };
}

function basketballProjection(game) {
  // A deliberately conservative baseline, not a trained model.
  // Uses game totals from the fixture feed only when a result exists; upcoming fixtures remain unprojected.
  const h = Number(game?.scores?.home?.total);
  const a = Number(game?.scores?.away?.total);
  const finished = Number.isFinite(h) && Number.isFinite(a) && (h + a > 0);
  const total = finished ? h + a : null;
  return {
    source: finished ? "Observed game result" : "Awaiting team-stat model inputs",
    projectedTotal: total,
    recommendation: finished ? "Completed game — projection disabled" : "No unsupported over/under pick",
    confidence: null,
    note: "A reliable basketball total requires team pace, offensive/defensive ratings and recent-game samples. This starter does not fabricate those inputs."
  };
}

app.get("/api/health", (_req, res) => res.json({
  ok: true,
  provider: "API-Sports",
  configured: Boolean(KEY),
  sports: ["football", "basketball"]
}));

app.get("/api/football/fixtures", async (req, res, next) => {
  try {
    const date = req.query.date || new Date().toISOString().slice(0,10);
    const timezone = req.query.timezone || "Africa/Lagos";
    const data = await apiGet(FOOTBALL, "fixtures", { date, timezone }, 45);
    res.json({
      date,
      results: (data.response || []).map(f => ({
        id: f.fixture?.id,
        date: f.fixture?.date,
        timestamp: f.fixture?.timestamp,
        status: f.fixture?.status?.short,
        elapsed: f.fixture?.status?.elapsed,
        league: f.league?.name,
        country: f.league?.country,
        home: { id: f.teams?.home?.id, name: f.teams?.home?.name, logo: f.teams?.home?.logo },
        away: { id: f.teams?.away?.id, name: f.teams?.away?.name, logo: f.teams?.away?.logo },
        goals: { home: f.goals?.home, away: f.goals?.away },
        prediction: null
      })),
      errors: data.errors || [],
      quota: {
        remaining: null,
        note: "API-Sports quota headers are available on the server response; monitor your provider dashboard."
      }
    });
  } catch (e) { next(e); }
});

app.get("/api/football/prediction/:fixtureId", async (req, res, next) => {
  try {
    const id = Number(req.params.fixtureId);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Invalid fixture ID" });
    const data = await apiGet(FOOTBALL, "predictions", { fixture: id }, 3600);
    const item = data.response?.[0];
    if (!item) return res.status(404).json({ error: "No prediction returned for this fixture" });
    res.json(footballProjection(item));
  } catch (e) { next(e); }
});

app.get("/api/basketball/games", async (req, res, next) => {
  try {
    const date = req.query.date || new Date().toISOString().slice(0,10);
    const timezone = req.query.timezone || "Africa/Lagos";
    const data = await apiGet(BASKETBALL, "games", { date, timezone }, 60);
    res.json({
      date,
      results: (data.response || []).map(g => ({
        id: g.id,
        date: g.date,
        time: g.time,
        timestamp: g.timestamp,
        status: g.status?.short || g.status?.long || "NS",
        league: g.league?.name,
        country: g.country?.name,
        home: { id: g.teams?.home?.id, name: g.teams?.home?.name, logo: g.teams?.home?.logo },
        away: { id: g.teams?.away?.id, name: g.teams?.away?.name, logo: g.teams?.away?.logo },
        scores: g.scores,
        prediction: basketballProjection(g)
      })),
      errors: data.errors || []
    });
  } catch (e) { next(e); }
});

app.get("/api/football/leagues", async (_req, res, next) => {
  try {
    const data = await apiGet(FOOTBALL, "leagues", {}, 86400);
    res.json({ results: (data.response || []).slice(0, 100) });
  } catch (e) { next(e); }
});

app.use((err, _req, res, _next) => {
  console.error("[API]", err.message);
  res.status(err.status || 500).json({ error: err.message || "Unexpected server error" });
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(__dirname, "../dist");
app.use(express.static(dist));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(dist, "index.html"), err => err && next(err));
});

app.listen(PORT, () => console.log(`Elite Predict AI server running on http://localhost:${PORT}`));
