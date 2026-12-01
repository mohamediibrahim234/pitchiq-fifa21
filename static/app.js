import { createStadium } from "./scene.js";

const $ = (s) => document.querySelector(s);
const FEATURES = ["Attack", "Midfield", "Defence", "TransferBudget", "DomesticPrestige", "IntPrestige", "Players", "AllTeamAverageAge"];
const LABELS = {
  Attack: "Attack", Midfield: "Midfield", Defence: "Defence", TransferBudget: "Transfer budget",
  DomesticPrestige: "Domestic prestige", IntPrestige: "Int. prestige", Players: "Squad size", AllTeamAverageAge: "Average age",
};
const TIER_COLORS = { Bronze: 0xd97706, Silver: 0xe5e7eb, Gold: 0xfacc15, Elite: 0x22d3ee };

let stadium = null;
try {
  stadium = createStadium($("#bg"));
} catch (err) {
  console.warn("WebGL unavailable, running without the 3D background", err);
  document.body.classList.add("no-webgl");
}

let teams = [];
let teamName = "Your squad";
let timer = null;
let seq = 0;

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 3500);
}

// ---------------- sliders ----------------
const sliders = [...document.querySelectorAll(".slider")].map((el) => ({
  key: el.dataset.key,
  scale: Number(el.dataset.scale || 1),
  input: el.querySelector("input"),
  out: el.querySelector("output"),
}));

function fmt(key, v) {
  if (key === "TransferBudget") return v >= 1 ? `€${v.toFixed(v < 10 ? 1 : 0)}M` : v > 0 ? `€${Math.round(v * 1000)}K` : "€0";
  if (key === "AllTeamAverageAge") return `${Number(v).toFixed(1)} yrs`;
  return String(v);
}
function paintSlider(s) {
  const { min, max, value } = s.input;
  s.input.style.setProperty("--fill", `${((value - min) / (max - min)) * 100}%`);
  s.out.textContent = fmt(s.key, Number(value));
}
function readStats() {
  const o = {};
  sliders.forEach((s) => { o[s.key] = Number(s.input.value) * s.scale; });
  ["Attack", "Midfield", "Defence", "DomesticPrestige", "IntPrestige", "Players"].forEach((k) => (o[k] = Math.round(o[k])));
  return o;
}
function setStats(stats) {
  sliders.forEach((s) => {
    const v = stats[s.key] / s.scale;
    s.input.value = Math.min(Number(s.input.max), Math.max(Number(s.input.min), v));
    paintSlider(s);
  });
}
sliders.forEach((s) => s.input.addEventListener("input", () => {
  paintSlider(s);
  teamName = "Custom squad";
  schedule();
}));

// ---------------- team picker ----------------
function loadTeam(team) {
  if (!team) return;
  teamName = team.name;
  setStats(team);
  $("#teamSearch").value = team.name;
  schedule(0);
}
$("#teamSearch").addEventListener("change", (e) => {
  const v = e.target.value.trim().toLowerCase();
  const team = teams.find((t) => t.name.toLowerCase() === v) || teams.find((t) => t.name.toLowerCase().includes(v));
  if (team) loadTeam(team); else if (v) toast("No team matches that name");
});
$("#randomBtn").addEventListener("click", () => loadTeam(teams[(Math.random() * teams.length) | 0]));

// ---------------- prediction ----------------
function schedule(delay = 180) {
  clearTimeout(timer);
  timer = setTimeout(predict, delay);
}

async function predict() {
  const id = ++seq;
  try {
    const res = await fetch("/api/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(readStats()),
    });
    if (!res.ok) throw new Error((await res.json()).detail || res.statusText);
    const data = await res.json();
    if (id === seq) render(data);
  } catch (err) {
    toast(`Prediction failed: ${err.message}`);
  }
}

function animateNumber(el, to, decimals = 0) {
  const from = Number(el.dataset.v || 0);
  const start = performance.now();
  const dur = 550;
  el.dataset.v = to;
  const step = (now) => {
    const k = Math.min(1, (now - start) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = (from + (to - from) * e).toFixed(decimals);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

let lastTier = null;
function render(d) {
  const s = readStats();
  const card = $("#card");
  card.dataset.tier = d.tier;
  animateNumber($("#rating"), d.overall_rounded);
  $("#cardName").textContent = teamName;
  $("#cardTier").textContent = `${d.tier} tier`;
  $("#cATT").textContent = s.Attack;
  $("#cMID").textContent = s.Midfield;
  $("#cDEF").textContent = s.Defence;
  card.classList.add("pop");
  setTimeout(() => card.classList.remove("pop"), 250);

  $("#rank").textContent = `#${d.rank_estimate}`;
  $("#pct").textContent = `${Math.round(d.percentile)}%`;
  $("#raw").textContent = d.overall.toFixed(2);

  $("#similar").innerHTML = d.similar_teams.map((t) =>
    `<li data-name="${escapeHtml(t.name)}"><span class="ovr">${t.overall}</span><span class="nm">${escapeHtml(t.name)}</span><span class="lg">${escapeHtml(t.league)}</span></li>`
  ).join("");
  document.querySelectorAll("#similar li").forEach((li) =>
    li.addEventListener("click", () => loadTeam(teams.find((t) => t.name === li.dataset.name))));

  const maxAbs = Math.max(0.5, ...d.contributions.map((c) => Math.abs(c.value)));
  $("#contrib").innerHTML = d.contributions.map((c) => {
    const w = (Math.abs(c.value) / maxAbs) * 50;
    const left = c.value >= 0 ? 50 : 50 - w;
    return `<div class="bar"><span class="lbl">${LABELS[c.feature]}</span>
      <span class="track center"><span class="fill ${c.value < 0 ? "neg" : ""}" style="left:${left}%;width:${w}%"></span></span>
      <span class="val">${c.value > 0 ? "+" : ""}${c.value.toFixed(2)}</span></div>`;
  }).join("");

  if (stadium && d.tier !== lastTier) stadium.celebrate(TIER_COLORS[d.tier]);
  else if (stadium && d.overall_rounded >= 80) stadium.celebrate(TIER_COLORS[d.tier]);
  lastTier = d.tier;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---------------- static insights ----------------
function barList(el, rows, { min = 0, max, decimals = 2, highlight } = {}) {
  const top = max ?? Math.max(...rows.map((r) => r.value));
  el.innerHTML = rows.map((r) => {
    const w = Math.max(2, ((r.value - min) / (top - min)) * 100);
    return `<div class="bar"><span class="lbl" title="${escapeHtml(r.label)}">${escapeHtml(r.label)}</span>
      <span class="track"><span class="fill ${highlight === r.label ? "win" : ""}" style="width:${w}%"></span></span>
      <span class="val">${r.value.toFixed(decimals)}</span></div>`;
  }).join("");
}

async function boot() {
  try {
    const [meta, teamRows] = await Promise.all([
      fetch("/api/meta").then((r) => r.json()),
      fetch("/api/teams").then((r) => r.json()),
    ]);
    teams = teamRows;
    $("#teamList").innerHTML = teams.map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.league)} · ${t.overall}</option>`).join("");

    $("#pills").innerHTML = [
      `Model: ${meta.model}`,
      `Test R² ${meta.test_metrics.r2.toFixed(3)}`,
      `MAE ±${meta.test_metrics.mae.toFixed(2)} pts`,
      `${meta.n_teams} teams`,
    ].map((t) => `<span class="pill">${t}</span>`).join("");
    $("#modelName").textContent = meta.model;

    const lb = [...meta.model_comparison].sort((a, b) => b.cv_r2 - a.cv_r2);
    barList($("#leaderboard"), lb.map((m) => ({ label: m.model, value: m.cv_r2 })), { min: 0.9, max: 1, decimals: 4, highlight: meta.model });
    $("#metrics").innerHTML = [
      ["Test R²", meta.test_metrics.r2.toFixed(4)],
      ["MAE", meta.test_metrics.mae.toFixed(3)],
      ["RMSE", meta.test_metrics.rmse.toFixed(3)],
    ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("");
    barList($("#leagues"), meta.top_leagues.map((l) => ({ label: l.league, value: l.Overall })), { min: 60, max: 80, decimals: 1 });

    loadTeam(teams.find((t) => t.name === "Liverpool") || teams[0]);
  } catch (err) {
    toast("Could not reach the API");
    console.error(err);
  }
}

sliders.forEach(paintSlider);
boot();
