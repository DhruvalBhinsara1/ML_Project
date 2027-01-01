// Compares the browser version with the R models. Run: npm run check (from cloudflare/)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const here = import.meta.dirname, file = join(mkdtempSync(join(tmpdir(), "check-")), "r.json");
execFileSync("Rscript", ["cloudflare/check.R", file], { cwd: join(here, ".."), stdio: "inherit" });
const r = JSON.parse(readFileSync(file));
globalThis.fetch = async (url) => new Response(readFileSync(join(here, "dist", url)));
const { price, tier, similar } = await import("./site/models.js");
const TIERS = ["Budget", "Mid-Range", "Premium"];

let ties = 0;
for (const [i, q] of r.q.entries()) {
  const home = { size: q.Size_in_SqFt, bhk: q.BHK, age: q.Age_of_Property, city: q.City };
  const p = await price(home), t = await tier(home);
  assert.ok(Math.abs(p - q.price) < 0.0101, `price ${p} but R says ${q.price}`);
  assert.equal(TIERS[t.oneTree], q.dt);
  assert.deepEqual(t.votes, r.votes[i]);
  if (t.votes.filter((v) => v === Math.max(...t.votes)).length > 1) ties++; // R tosses a coin here
  else assert.equal(TIERS[t.winner], q.rf);
}
for (const [i, m] of r.m.entries()) {
  const out = await similar({ bhk: m.BHK, size: m.Size_in_SqFt, year: m.Year_Built, floor: m.Floor_No, floors: m.Total_Floors, age: m.Age_of_Property, schools: m.Nearby_Schools, hospitals: m.Nearby_Hospitals, only: m.city });
  const all = out.votes.reduce((a, b) => a + b);
  assert.deepEqual(out.votes.map((v) => Number(((v / all) * 100).toFixed(1))), r.prob[i], `neighbour votes, home ${i}`);
  assert.equal(TIERS[out.votes.indexOf(Math.max(...out.votes))], m.class);
  if (r.near[i]) assert.deepEqual(out.homes.map((h) => ({ city: h.city, locality: h.locality, size: h.size, price: h.price, amenities: h.amenities, furnished: h.furnished, transport: h.transport, type: h.type, tier: TIERS[h.tier], score: h.score })), r.near[i]);
}
const cities = Object.keys(JSON.parse(readFileSync(join(here, "dist/models/small.json"))).price.city).sort();
assert.deepEqual(JSON.parse(readFileSync(join(here, "site/app.js"), "utf8").match(/CITIES = (\[.*?\]);/)[1]).sort(), cities, "the page lists the same cities as the model");
console.log(`Same answers as R: ${r.q.length} prices and tiers (${ties} tied votes), ${r.m.length} neighbour votes, ${r.near.length} lists of similar homes`);
