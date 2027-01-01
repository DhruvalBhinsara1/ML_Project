// The trained R models, answering in the browser. check.mjs proves they agree with R.
const cache = {};
function once(name, load) {
  return (cache[name] ??= load().catch((e) => {
    delete cache[name]; // so "Try again" really tries again
    throw e;
  }));
}
async function get(name) {
  // A stuck download gives up after 45 seconds, so the page can offer "Try again".
  // ponytail: one limit for the whole file; time the gaps instead if very slow phones hit it.
  const r = await fetch(`/models/${name}`, { signal: AbortSignal.timeout(45000) });
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r;
}
const json = (name) => once(name, async () => (await get(name)).json());
const round = (x, places) => Number(x.toFixed(places));

// Linear regression. Returns lakhs.
export async function price({ size, bhk, age, city }) {
  const m = (await json("small.json")).price;
  return round(Math.max(5, m.base + m.size * size + m.bhk * bhk + m.age * age + m.city[city]), 2);
}

// The single decision tree only asks about size. In the forest, 100 trees vote.
export async function tier({ size, bhk, age, city }) {
  const [m, forest] = await Promise.all([json("small.json"), json("forest.json")]);
  const x = [size, bhk, age, m.cityScore[city]], votes = [0, 0, 0];
  for (const t of forest.trees) {
    let n = 0;
    while (t.v[n] > 0) n = t.l[n] + (x[t.v[n] - 1] <= t.s[n] ? 0 : 1);
    votes[-t.v[n] - 1]++;
  }
  return { votes, winner: votes.indexOf(Math.max(...votes)), oneTree: m.tree.cuts.filter((c) => size >= c).length };
}

const homes = () => once("homes", async () => {
  const [names, file] = await Promise.all([json("homes.json"), get("homes.bin.gz")]);
  const bytes = await new Response(file.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const n = names.count, h = { names, n };
  let at = 0;
  for (const c of ["size", "cents", "locality", "amenities"]) { h[c] = new Uint16Array(bytes, at, n); at += 2 * n; }
  for (const c of ["bhk", "floor", "floors", "age", "schools", "hospitals", "tier", "city", "type", "furnished", "transport"]) { h[c] = new Uint8Array(bytes, at, n); at += n; }
  return h;
});

// Nearest neighbours: the 11 closest homes vote, and the six closest (in one city, or anywhere) are shown.
export async function similar({ size, bhk, age, year = 2025 - age, floor, floors, schools, hospitals, only }) {
  const [{ knn: { mean, sd, k } }, h] = await Promise.all([json("small.json"), homes()]);
  const want = [bhk, size, year, floor, floors, age, schools, hospitals].map((v, i) => (v - mean[i]) / sd[i]);
  const d = new Float64Array(h.n);
  for (let i = 0; i < h.n; i++) {
    // Every home in the data was built in 2025 minus its age.
    const a = (h.bhk[i] - mean[0]) / sd[0] - want[0], b = (h.size[i] - mean[1]) / sd[1] - want[1], c = (2025 - h.age[i] - mean[2]) / sd[2] - want[2], e = (h.floor[i] - mean[3]) / sd[3] - want[3];
    const f = (h.floors[i] - mean[4]) / sd[4] - want[4], g = (h.age[i] - mean[5]) / sd[5] - want[5], s = (h.schools[i] - mean[6]) / sd[6] - want[6], t = (h.hospitals[i] - mean[7]) / sd[7] - want[7];
    d[i] = a * a + b * b + c * c + e * e + f * f + g * g + s * s + t * t;
  }
  const nearest = (count, city) => {
    const best = [];
    for (let i = 0; i < h.n; i++) {
      if ((city >= 0 && h.city[i] !== city) || (best.length === count && d[i] >= d[best[count - 1]])) continue;
      let p = best.length;
      while (p && d[best[p - 1]] > d[i]) p--;
      best.splice(p, 0, i);
      if (best.length > count) best.pop();
    }
    return best;
  };
  // Homes within 0.01% of the last voter's distance vote too, as in R.
  const limit = d[nearest(k, -1)[k - 1]] * (1 + 1e-4), votes = [0, 0, 0];
  for (let i = 0; i < h.n; i++) if (d[i] <= limit) votes[h.tier[i]]++;
  const { names } = h;
  return {
    votes,
    homes: nearest(6, names.city.indexOf(only)).map((i) => ({
      city: names.city[h.city[i]], locality: names.locality[h.locality[i]], type: names.type[h.type[i]], bhk: h.bhk[i], size: h.size[i], age: h.age[i], price: h.cents[i] / 100, tier: h.tier[i],
      furnished: names.furnished[h.furnished[i]], transport: names.transport[h.transport[i]], amenities: names.amenities[h.amenities[i]], score: round(Math.max(10, Math.min(99.9, 100 - Math.sqrt(d[i]) * 16)), 1),
    })),
  };
}
