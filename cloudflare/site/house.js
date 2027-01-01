// Draws a home from its numbers: one window per bedroom, wider when bigger, and the
// tree beside it grows with the home's age. The same drawing is used for every home.
const mix = (a, b, t) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("")}`;
const WALLS = ["#f26b4e", "#f7b733", "#5aa9e6"]; // lower, middle and higher price

export function house({ bhk, size, age, tier = 1, sign = "" }, { ground = 330 } = {}) {
  const old = Math.min(1, age / 35), beds = Math.round(bhk), two = beds > 2;
  const w = 150 + 230 * Math.sqrt(Math.max(0, size - 500) / 4500), row = 92, h = two ? row * 2 : row + 12, x = 330 - w / 2, y = ground - h;
  const wall = mix(WALLS[tier], "#b9ab9c", old * 0.55), roof = mix("#2b3a67", "#6b6570", old * 0.6), dark = "#1d2b4f";
  const up = two ? (beds > 3 ? beds - 2 : 2) : 0, down = beds - up;
  const out = [];

  // The tree: a sapling next to a new home, a giant next to an old one.
  const th = 46 + 190 * old, tx = x + w + 62, r = 20 + 32 * old;
  out.push(`<path d="M${tx - 3 - 6 * old} ${ground}L${tx - 2} ${ground - th}h4L${tx + 3 + 6 * old} ${ground}z" fill="#7a4b2a"/>`);
  for (const [dx, dy, k] of [[-0.75, 0.25, 0.75], [0.75, 0.3, 0.72], [0, -0.35, 1]]) out.push(`<circle cx="${tx + dx * r}" cy="${ground - th + dy * r}" r="${r * k}" fill="${k === 1 ? "#3f9b57" : "#358a4b"}"/>`);

  out.push(`<rect x="${x + w * 0.72}" y="${y - 62}" width="24" height="52" fill="${mix("#c8553d", "#8d7f76", old * 0.6)}"/>`);
  out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${wall}"/>`);
  out.push(`<path d="M${x - 20} ${y + 2}L${x + w * 0.16} ${y - 62}H${x + w * 0.84}L${x + w + 20} ${y + 2}z" fill="${roof}"/>`);

  const openings = (count, top, door) => {
    const slots = count + (door ? 1 : 0), slot = w / slots, at = door ? Math.floor(slots / 2) : -1, s = Math.min(46, slot * 0.58);
    for (let i = 0; i < slots; i++) {
      const cx = x + slot * (i + 0.5);
      if (i === at) {
        const dw = Math.min(40, slot * 0.6);
        out.push(`<path d="M${cx - dw / 2} ${ground}v-60a${dw / 2} ${dw / 2} 0 0 1 ${dw} 0v60z" fill="${mix("#2f7f6d", "#6f6a5e", old * 0.5)}"/><circle cx="${cx + dw * 0.26}" cy="${ground - 32}" r="3" fill="#ffd95a"/>`);
      } else {
        out.push(`<rect x="${cx - s / 2}" y="${top + 24}" width="${s}" height="${s}" rx="4" fill="#fff"/><rect x="${cx - s / 2 + 4}" y="${top + 28}" width="${s - 8}" height="${s - 8}" rx="2" fill="#ffe28a"/><path d="M${cx} ${top + 28}v${s - 8}M${cx - s / 2 + 4} ${top + 24 + s / 2}h${s - 8}" stroke="#fff" stroke-width="3"/>`);
      }
    }
  };
  if (two) openings(up, y, false);
  openings(down, ground - row, true);

  // Cracks, one more for every ten years.
  const cracks = [[0.06, 0.2], [0.955, 0.62], [0.5, 0.42]];
  for (let i = 0; i < Math.min(two ? 3 : 2, Math.floor(age / 10)); i++) out.push(`<path d="M${x + w * cracks[i][0]} ${y + h * cracks[i][1]}l6 9l-7 8l8 10" fill="none" stroke="${dark}" stroke-opacity=".55" stroke-width="2.5" stroke-linejoin="round"/>`);

  if (sign) out.push(`<rect x="57" y="${ground - 72}" width="7" height="74" fill="#7a4b2a"/><rect x="2" y="${ground - 104}" width="118" height="38" rx="6" fill="#fff"/><text x="61" y="${ground - 79}" text-anchor="middle" font-size="${sign.length > 11 ? 15 : 19}" font-weight="700" fill="${dark}">${sign}</text>`);
  return out.join("");
}

export const tree = (fill) => `<svg viewBox="0 0 20 26" aria-hidden="true"><path d="M9 14h2v11H9z" fill="#7a4b2a"/><path d="M10 1l8 15H2z" fill="${fill}"/></svg>`;
