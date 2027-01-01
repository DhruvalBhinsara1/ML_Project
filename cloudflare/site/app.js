import { price, similar, tier } from "./models.js";
import { house, tree } from "./house.js";

const $ = (s) => document.querySelector(s);
const form = $("#home");
const GROUPS = [["Lower price", "#f26b4e", "Budget"], ["Middle price", "#f7b733", "Mid-Range"], ["Higher price", "#5aa9e6", "Premium"]];
const STEPS = [["floor", "Which floor is it on?", 3, 0, 30], ["floors", "How many floors in the building?", 10, 1, 30], ["schools", "How many schools nearby?", 5, 1, 10], ["hospitals", "How many hospitals nearby?", 3, 1, 10]];
const CITIES = ["Ahmedabad", "Amritsar", "Bangalore", "Bhopal", "Bhubaneswar", "Bilaspur", "Chennai", "Coimbatore", "Cuttack", "Dehradun", "Durgapur", "Dwarka", "Faridabad", "Gaya", "Gurgaon", "Guwahati", "Haridwar", "Hyderabad", "Indore", "Jaipur", "Jamshedpur", "Jodhpur", "Kochi", "Kolkata", "Lucknow", "Ludhiana", "Mangalore", "Mumbai", "Mysore", "Nagpur", "New Delhi", "Noida", "Patna", "Pune", "Raipur", "Ranchi", "Silchar", "Surat", "Trivandrum", "Vijayawada", "Vishakhapatnam", "Warangal"];
const calm = matchMedia("(prefers-reduced-motion: reduce)");

$("#city").innerHTML = CITIES.map((c) => `<option${c === "Pune" ? " selected" : ""}>${c}</option>`).join("");
const more = Object.fromEntries(STEPS.map(([key, , start]) => [key, start]));
$("#steps").innerHTML = STEPS.map(([key, text]) => `<div class="step" role="group" aria-label="${text}"><span>${text}</span><button type="button" data-step="${key}" data-by="-1" aria-label="One less">−</button><output id="n-${key}">${more[key]}</output><button type="button" data-step="${key}" data-by="1" aria-label="One more">+</button></div>`).join("");

function now() {
  const f = new FormData(form);
  return { bhk: +f.get("bhk"), size: +f.get("size"), age: +f.get("age"), city: f.get("city"), only: f.get("where") ? f.get("city") : "", ...more };
}
const money = (lakhs) => (lakhs >= 99.5 ? `₹${(lakhs / 100).toFixed(2)} crore` : `₹${Math.round(lakhs)} lakh`);
function spoken(lakhs) {
  const n = Math.round(lakhs), crore = Math.floor(n / 100), rest = n % 100;
  return [crore && `${crore} crore`, rest && `${rest} lakh`].filter(Boolean).join(" ") + " rupees";
}
// A badminton court is 13.4 m by 6.1 m, which is 880 square feet.
function courts(size) {
  const n = Math.round((size / 880) * 2) / 2;
  return n <= 0.5 ? "about half a badminton court" : n === 1 ? "about 1 badminton court" : `about ${Number.isInteger(n) ? n : n === 1.5 ? "1 and a half" : `${Math.floor(n)} and a half`} badminton courts`;
}

// The picture slides from the old home to the new one.
let shown = null, frame = 0, group = 1;
function draw(h) {
  const to = { bhk: h.bhk, size: h.size, age: h.age }, from = shown || to, t0 = performance.now();
  cancelAnimationFrame(frame);
  const paint = (k) => {
    shown = { bhk: to.bhk, size: from.size + (to.size - from.size) * k, age: from.age + (to.age - from.age) * k };
    $("#picture").innerHTML = `<circle cx="70" cy="66" r="34" fill="#ffd95a"/><g fill="#fff"><path d="M420 78a22 22 0 0 1 41-10a18 18 0 0 1 29 10z"/><path d="M196 52a16 16 0 0 1 30-8a14 14 0 0 1 23 8z"/></g><path d="M0 306Q150 262 330 300T660 282V372H0z" fill="#7cc576"/><rect y="329" width="660" height="43" fill="#23633b"/>${house({ ...shown, tier: group, sign: h.city })}`;
  };
  if (calm.matches || from === to) return paint(1);
  const go = (t) => {
    const k = Math.min(1, Math.max(0, (t - t0) / 260));
    paint(1 - (1 - k) ** 3);
    if (k < 1) frame = requestAnimationFrame(go);
  };
  frame = requestAnimationFrame(go);
}

function trouble(box, retry) {
  box.innerHTML = `<p class="trouble">This part didn't load. Check your internet, then try again. <button type="button">Try again</button></p>`;
  box.querySelector("button").onclick = retry;
}

let turn = 0;
async function update() {
  const h = now(), mine = ++turn;
  $("#size-note").textContent = `${h.size.toLocaleString("en-IN")} square feet, ${courts(h.size)}`;
  $("#age-note").textContent = `${h.age} years old`;
  $("#size").setAttribute("aria-valuetext", $("#size-note").textContent);
  $("#age").setAttribute("aria-valuetext", $("#age-note").textContent);
  $("#here").textContent = h.city;
  for (const el of document.querySelectorAll("input[type=range]")) el.style.setProperty("--fill", `${((el.value - el.min) / (el.max - el.min)) * 100}%`);
  draw(h);
  $("#picture").setAttribute("aria-label", `A drawing of a home in ${h.city} with ${h.bhk} bedroom${h.bhk > 1 ? "s" : ""}, ${h.age} years old`);

  price(h).then((lakhs) => {
    if (mine !== turn) return;
    $("#price").textContent = money(lakhs);
    $("#digits").textContent = `₹${(Math.round(lakhs) * 100000).toLocaleString("en-IN")}`;
    $("#say").hidden = !("speechSynthesis" in window);
    $("#say").dataset.text = `This home would cost about ${spoken(lakhs)}.`;
  }).catch(() => {
    if (mine !== turn) return;
    $("#price").textContent = "No price yet";
    $("#say").hidden = true;
    $("#digits").innerHTML = `The price didn't load. <button type="button" class="again">Try again</button>`;
    $("#digits button").onclick = update;
  });

  tier(h).then(({ votes, winner, oneTree }) => {
    if (mine !== turn) return;
    $("#groves").innerHTML = GROUPS.map(([name, colour], i) => `<div class="grove${i === winner ? " wins" : ""}"><p class="who"><b>${name}</b><span>${votes[i]} tree${votes[i] === 1 ? "" : "s"}</span></p><div class="wood">${tree(colour).repeat(votes[i])}</div></div>`).join("");
    $("#verdict").textContent = `${votes[winner]} out of 100 trees say this is a ${GROUPS[winner][0].toLowerCase()}.`;
    $("#one-tree").textContent = GROUPS[oneTree][2];
    if (group !== winner) { group = winner; draw(h); }
  }).catch(() => { if (mine === turn) { $("#verdict").textContent = ""; trouble($("#groves"), update); } });

  clearTimeout(update.wait);
  update.wait = setTimeout(() => similar(h).then(({ homes, votes }) => {
    if (mine !== turn) return;
    $("#alike").innerHTML = homes.map((n) => `<article><svg viewBox="90 30 580 310" aria-hidden="true"><path d="M90 329h580v11H90z" fill="#23633b"/>${house(n)}</svg><h3>${money(n.price)}</h3><p>${n.bhk} bedroom${n.bhk > 1 ? "s" : ""}, ${n.size.toLocaleString("en-IN")} sq.ft</p><p>${n.age} years old, in ${n.city}</p></article>`).join("");
    $("#neighbours").textContent = GROUPS[votes.indexOf(Math.max(...votes))][2];
  }).catch(() => mine === turn && trouble($("#alike"), update)), 140);
}

document.addEventListener("input", (e) => {
  if (e.target.form === form) update();
  if (e.target.matches("#groups, #linkage")) $("#family").src = `/dendrograms/${$("#linkage").value}-${$("#groups").value}.png`;
});
form.addEventListener("submit", (e) => e.preventDefault());
$("#steps").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const [key, , , min, max] = STEPS.find(([k]) => k === b.dataset.step), want = more[key] + Number(b.dataset.by);
  more[key] = Math.min(max, Math.max(min, want));
  if (key === "floors") more.floor = Math.min(more.floor, more.floors); // no flats above the roof
  if (key === "floor") more.floors = Math.max(more.floors, more.floor);
  for (const [k] of STEPS) $(`#n-${k}`).textContent = more[k];
  update();
});
if ("speechSynthesis" in window) {
  $("#say").onclick = () => {
    speechSynthesis.cancel();
    speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance($("#say").dataset.text), { lang: "en-IN", rate: 0.9 }));
  };
}
$("#groves").innerHTML = `<p class="trouble">Asking the trees…</p>`;
$("#alike").innerHTML = `<p class="trouble">Looking through 200,000 homes…</p>`;
update();
