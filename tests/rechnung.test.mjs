// Prüft die Rechenkerne der App gegen Werte aus HLFS und LFS BW.
// Die Funktionen werden direkt aus index.html gelesen, Test und App rechnen also immer gleich.
// Start: node tests/rechnung.test.mjs
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

// Quelltext einer Funktion bzw. Konstante bis zur passenden schließenden Klammer
function grab(head) {
  const i = html.indexOf(head);
  if (i < 0) throw new Error("nicht gefunden: " + head);
  if (head.startsWith("const ")) return html.slice(i, html.indexOf(";\n", i) + 1);
  let d = 0, j = html.indexOf("{", i);
  for (; j < html.length; j++) { if (html[j] === "{") d++; else if (html[j] === "}" && --d === 0) break; }
  return html.slice(i, j + 1);
}
const src = ["const PR_TAB=", "function pR(", "function planCore(", "function plan(", "function weCap(", "const isHydrant=", "function pvTypes("].map(grab).join("\n");
// rowVeh liest in der App den Fuhrpark; im Test steht das Fahrzeug direkt in r.snap
const { pR, plan, pvTypes } = new Function(`const rowVeh=r=>r.snap;\n${src}\nreturn {pR,plan,pvTypes};`)();

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);
const flat = (len, step = 10, h = () => 0) => Array.from({ length: len / step + 1 }, (_, i) => ({ d: i * step, h: h(i * step) }));
const LW = { q: 800, lines: 1, open: false, pa: 8, pe: 1.5, pstr: 5, addPe: false, hoseLen: 20, zus: 0, em: "v" };

test("Reibungsverluste je 100 m B-Schlauch (Tabelle HLFS/LFS BW)", () => {
  near(pR(200), 0.1); near(pR(400), 0.3); near(pR(600), 0.6); near(pR(800), 1.0); near(pR(1000), 1.4); near(pR(1200), 2.0);
  near(pR(900), 1.2);           // Zwischenwert der Tabelle
  near(pR(1100), 1.7);          // interpoliert zwischen 1.000 und 1.200
});

test("Ebene Strecke: Verstärker alle 32 B-Längen (6,5 bar / 1 bar je 100 m)", () => {
  const r = plan(flat(2000), LW);
  near(r.r, 1.0);
  r.pumps.slice(0, -1).forEach(pp => { assert.equal(pp.bl, 32); assert.ok(pp.arrive >= 1.5 - 1e-9, "Eingangsdruck mind. 1,5 bar"); });
  assert.ok(r.pumps.at(-1).endP >= 5 - 1e-9, "Strahlrohrdruck am Verteiler");
  assert.equal(r.pumps.length, 4);
});

test("Steigung kostet 1 bar je 10 m: mehr Pumpen als in der Ebene", () => {
  const up = plan(flat(2000, 10, d => d * 0.05), LW);   // 100 m Steigung auf 2 km
  assert.ok(up.pumps.length > plan(flat(2000), LW).pumps.length);
  near(up.pges, 100 / 10 + 1.0 * 2000 / 100 + 5);       // p_geo + p_R + p_Str = 35 bar
});

test("Doppelleitung halbiert den Förderstrom je Leitung", () => {
  const r = plan(flat(2000), { ...LW, q: 1600, lines: 2 });
  assert.equal(r.qL, 800); near(r.r, 1.0);
});

test("Brandstellenpumpe am Objekt zählt als zusätzliche Pumpe", () => {
  const r = plan(flat(2000), { ...LW, em: "bsp" });
  assert.equal(r.bsp, "end"); assert.equal(r.nTot, r.pumps.length + 1);
  assert.ok(r.pumps.at(-1).endP >= 1.5 - 1e-9, "an der BSP mind. Eingangsdruck");
});

test("Pendelverkehr: LFS-BW-Beispiel 33 min Umlauf / 2,5 min Abgabe → 14 Fahrzeuge", () => {
  // 2.500 l bei 1.000 l/min: 2,5 min füllen und 2,5 min abgeben, 8 min Rüstzeit, 2 × 10 min Fahrt (5 km bei 30 km/h)
  const veh = [{ id: "x", c: 1, t: 0, snap: { name: "TLF", vol: 2500, vmax: 80 } }];
  const [t] = pvTypes(5000, 5000, { veh, v: 30, fill: 1000, q: 1000, rust: 8, we: { t: "offen" } });
  near(t.U, 33); near(t.tAb, 2.5);
  assert.equal(Math.ceil(t.need - 1e-9), 14);
});

test("Pendelverkehr: Hydrant begrenzt den Füllstrom (Unterflur DN 100 → 1.000 l/min)", () => {
  const veh = [{ id: "x", c: 1, t: 0, snap: { name: "TLF", vol: 3000, vmax: 80 } }];
  const [t] = pvTypes(1000, 1000, { veh, v: 30, fill: 2000, q: 500, rust: 8, we: { t: "uf", dn: 100 }, fs: 1 });
  assert.equal(t.fill, 1000);
});
