/* 1. Duration and detail options */
$("dur").innerHTML =
  '<option value="m90" selected>90 min match</option>' +
  '<option value="m120">120 min match</option>';
$("view").innerHTML =
  '<option value="m15" selected>Every 15 minutes</option>' +
  '<option value="hourly">Hourly</option>';

/* 2. Everything back to default on open */
const FIELDS = "#form input,#form select," +
  "#pitchPanel input,#pitchPanel select";
function resetAll() {
  document.querySelectorAll(FIELDS).forEach(el => {
    el.setAttribute("autocomplete", "off");
    if (el.type === "file") return;
    if (el.type === "radio") el.checked = el.defaultChecked;
    else if (el.tagName === "SELECT") {
      const d = [...el.options].find(o => o.defaultSelected);
      if (d || el.options[0]) el.value = (d || el.options[0]).value;
    } else el.value = el.defaultValue;
  });
  chosen = null;
  usedPlace = null;
  venueTzV = "Australia/Sydney";
  timeTouched = dateTouched = false;
  prevMode = "venue";
  benchUI();
  applyDefaultNow();
}
addEventListener("pageshow", e => {
  if (e.persisted) location.reload();
  else setTimeout(resetAll);
});

/* 3. 15-minute view: fill gaps from hourly data */
const baseGet = getWeather;
getWeather = async (place, date, time, hours, view, demo) => {
  const get = v => baseGet(place, date, time, hours, v, demo);
  if (view !== "m15") return get(view);
  const h = await get("hourly");
  let res;
  try { res = await get("m15"); }
  catch (e) {
    h.wx.minutely_15 = h.wx.hourly;
    h.wx.minutely_15_units = h.wx.hourly_units;
    h.wx._source += " · only hourly data for this date";
    return h;
  }
  const m = res.wx.minutely_15, src = h.wx.hourly;
  const at = new Map(src.time.map((t, i) => [t.slice(0, 13), i]));
  Object.keys(src).forEach(k => {
    if (m[k]) return;
    m[k] = m.time.map(t => src[k][at.get(t.slice(0, 13))]);
    res.wx.minutely_15_units[k] = h.wx.hourly_units[k];
  });
  res.wx.hourly = src;
  res.wx.hourly_units = h.wx.hourly_units;
  return res;
};

/* 4. Plain-language titles */
function info(p) {
  const v = venueDT(p.timezone);
  let zone = "venue time";
  if (p.timezone && okTz(p.timezone)) {
    zone = new Intl.DateTimeFormat("en-AU",
      { timeZone: p.timezone, timeZoneName: "short" })
      .formatToParts(new Date(toUtc(v.date, v.time, p.timezone)))
      .find(x => x.type === "timeZoneName").value;
  }
  return {
    name: $("gname").value.trim() || p.name,
    where: lbl(p),
    when: dayLabel(v.date) + " · Kick-off " +
      t12s(v.time) + " " + zone,
    match: $("dur").value === "m120" ?
      "120 min match" : "90 min match"
  };
}
const baseRender = render;
render = (place, ...rest) => {
  baseRender(place, ...rest);
  const h = $("out").querySelector("h3");
  if (!h) return;
  const i = info(place);
  h.textContent = "Match weather: " + i.name;
  const p = document.createElement("p");
  p.className = "meta";
  p.textContent = i.where + " · " + i.when + " · " + i.match;
  h.after(p);
};
const baseDraw = drawDiagram;
drawDiagram = async o => {
  await baseDraw(o);
  const TH = 180, old = A.base, i = info(usedPlace);
  const b = document.createElement("canvas");
  b.width = old.width;
  b.height = old.height + TH;
  const x = b.getContext("2d");
  x.fillStyle = BG;
  x.fillRect(0, 0, b.width, b.height);
  x.drawImage(old, 0, TH);
  x.textAlign = "center";
  x.fillStyle = "#fff";
  const line = (text, font, y) => {
    x.font = font;
    x.fillText(text, b.width / 2, y, b.width - 80);
  };
  line("Wind on the pitch: " + i.name,
    "bold 52px system-ui", 62);
  line(i.where + " · " + i.when, "34px system-ui", 112);
  line(i.match + " · Arrows show where the wind is blowing" +
    " · Average " + o.fs + " " + o.u, "30px system-ui", 156);
  A.base = b;
  o.oy += TH;
  A.parts.forEach(p => p.y += TH);
  const c = $("dia");
  c.width = b.width;
  c.height = b.height;
  renderFrame(0);
};

/* 5. Shared grounds search */
const oldBox = $("gname"), box = oldBox.cloneNode();
oldBox.replaceWith(box);
function addItem(title, sub, pick) {
  const li = document.createElement("li");
  li.innerHTML = "<b></b><small></small>";
  li.firstChild.textContent = title;
  li.lastChild.textContent = sub;
  li.onmousedown = e => { e.preventDefault(); pick(); };
  $("gsug").appendChild(li);
}
async function listGrounds() {
  const q = box.value.trim().toLowerCase();
  $("gsug").innerHTML = "";
  (window.SHARED_GROUNDS || [])
    .filter(g => g.name.toLowerCase().includes(q))
    .forEach(g =>
      addItem(g.name, lbl(g.location),
        () => pickShared(g)));
  $("gsug").hidden = !$("gsug").children.length;
}
gAll().then(() => {
  const n = (window.SHARED_GROUNDS || []).length;
  gmsg(n + " saved ground" + (n === 1 ? "" : "s") +
    ". Click the box to pick one.");
});
async function pickShared(g) {
  $("gsug").hidden = true;
  box.value = g.name;
  try {
    const r = await fetch(g.image);
    if (!r.ok) throw new Error();
    await loadBitmap(await r.blob());
  } catch (e) {
    gmsg("Couldn't load " + g.image +
      ". Check the file name in your repo.", 1);
    return;
  }
  marks = g.marks.map(m =>
    ({ x: m[0] * pic.width, y: m[1] * pic.height }));
  drawPic();
  document.querySelector(
    "input[name=bench][value=" + g.bench + "]").checked = true;
  benchUI();
  $("side").value = g.side;
  $("la").value = g.labelA;
  $("lb").value = g.labelB;
  chosen = Object.assign({ id: "s-" + g.name }, g.location);
  chosen.label = lbl(chosen);
  usedPlace = chosen;
  lastList = [];
  $("loc").value = chosen.label;
  setPlace(chosen);
  gmsg("Loaded " + g.name + ". Press Process.");
}
box.addEventListener("focus", listGrounds);
box.addEventListener("input", listGrounds);
box.addEventListener("blur", () => $("gsug").hidden = true);
$("loc").addEventListener("input", () => box.value = "");

/* 6. Make an entry that works on all devices */
$("gsave").textContent = "Add to all devices";
const out = document.createElement("textarea");
out.rows = 10;
out.readOnly = true;
out.hidden = true;
out.style.width = "100%";
$("pstatus").before(out);
$("gsave").onclick = async () => {
  const name = box.value.trim();
  if (!name || !pic || marks.length < 2) {
    gmsg("Name the ground, add the photo and mark both goals.", 1);
    return;
  }
  const p = (await resolvePlace()).list[0];
  if (!p || p.demo) {
    gmsg("Pick a real location from the dropdown first.", 1);
    return;
  }
  const slug = name.toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const entry = {
    name,
    location: {
      name: p.name, admin1: p.admin1, country: p.country,
      timezone: p.timezone,
      latitude: p.latitude, longitude: p.longitude
    },
    image: "grounds/" + slug + ".png",
    marks: marks.map(m => [
      +(m.x / pic.width).toFixed(4),
      +(m.y / pic.height).toFixed(4)
    ]),
    bench: document.querySelector("input[name=bench]:checked").value,
    side: $("side").value,
    labelA: $("la").value,
    labelB: $("lb").value
  };
  const c = document.createElement("canvas");
  c.width = pic.width;
  c.height = pic.height;
  c.getContext("2d").drawImage(pic, 0, 0);
  c.toBlob(b => saveBlob(b, slug + ".png"));
  out.value = JSON.stringify(entry, null, 2) + ",";
  out.hidden = false;
  out.select();
  gmsg("Photo downloaded. Copy the text below into grounds.js.");
};

/* 7. Play the wind through every interval of the match */
let last = null, scenes = [], at = 0, stepMs = 2000, timer = 0;
const getAndKeep = getWeather;
getWeather = async (...a) => {
  const r = await getAndKeep(...a);
  last = { wx: r.wx, date: a[1], time: a[2] };
  return r;
};
function showScene(n) {
  at = n;
  A.base = scenes[n].base;
  A.o = scenes[n].o;
  renderFrame(0);
}
function play() {
  clearInterval(timer);
  timer = setInterval(() => {
    if (A.on) showScene((at + 1) % scenes.length);
  }, stepMs);
}
const drawOne = drawDiagram;
drawDiagram = async avg => {
  clearInterval(timer);
  const d = last.wx.minutely_15 || last.wx.hourly;
  const sm = +last.time.slice(0, 2) * 60 + +last.time.slice(3, 5);
  const t0 = Date.parse(last.date + "T00:00:00Z");
  const P = periods(sm), rows = [];
  d.time.forEach((t, i) => {
    const m = (Date.parse(t + ":00Z") - t0) / 60000;
    if (inWin(m, P)) rows.push({ i, m });
  });
  const unit = v => String(Math.round(v * UN[avg.u] * 10) / 10);
  const list = [];
  for (const [n, row] of rows.entries()) {
    const sp = d.wind_speed_10m[row.i];
    const from = d.wind_direction_10m[row.i];
    const o = {
      both: avg.both, u: avg.u, nang: avg.nang, sp,
      ws: (from + 180 + avg.nang + 720) % 360, fs: unit(sp)
    };
    await drawOne(o);
    const x = A.base.getContext("2d"), W = A.base.width;
    x.fillStyle = BG;
    x.fillRect(0, 126, W, 54);
    x.fillStyle = "#fff";
    x.textAlign = "center";
    x.font = "bold 32px system-ui";
    const half = perLabel(row.m, P);
    x.fillText(t12(d.time[row.i]) + (half ? " · " + half : "") +
      " · Wind " + o.fs + " " + o.u + " from " + cp16(from) +
      " (gusts " + unit(d.wind_gusts_10m[row.i]) + ")" +
      " · Arrows show where it blows", W / 2, 154, W - 80);
    const seg = (W - 80) / rows.length;
    rows.forEach((_, k) => {
      x.fillStyle = k <= n ? "#4cc27a" : "#3a4a40";
      x.fillRect(40 + k * seg, 166, seg - 6, 8);
    });
    list.push({ base: A.base, o });
  }
  stopAnim();
  scenes = list;
  A.parts = Array.from({ length: 26 }, () => {
    const p = {};
    spawn(scenes[0].o, p);
    p.age = Math.random() * p.life;
    return p;
  });
  showScene(0);
  A.on = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  A.last = 0;
  $("anim").textContent = A.on ? "Pause animation" : "Play animation";
  if (A.on) A.raf = requestAnimationFrame(tick);
  play();
};

/* 8. Video and GIF cover every interval */
const baseVideo = makeVideo;
makeVideo = async () => {
  stepMs = 8000 / scenes.length;
  showScene(0);
  play();
  await baseVideo();
  stepMs = 2000;
  play();
};
makeGif = async () => {
  const sc = 0.5, N = 10, L = 2.8;
  const w = Math.round(scenes[0].base.width * sc);
  const h = Math.round(scenes[0].base.height * sc);
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const x = cv.getContext("2d", { willReadFrequently: true });
  const pal = new Uint8Array(768);
  pal.set([26, 26, 26], 0);
  for (let i = 0; i < 216; i++) {
    pal[3 + i * 3] = (i / 36 | 0) * 51;
    pal[4 + i * 3] = ((i / 6 | 0) % 6) * 51;
    pal[5 + i * 3] = (i % 6) * 51;
  }
  const parts = Array.from({ length: 26 }, () => ({
    x: Math.random() * 1728, y: Math.random() * 962,
    ph: Math.random()
  }));
  const frames = [];
  for (const [s, { base, o }] of scenes.entries()) {
    pst("Creating GIF… " + (s + 1) + " of " + scenes.length);
    await new Promise(r => setTimeout(r));
    const a = o.ws * Math.PI / 180, v = pxs(o);
    const [len, t] = arrowSize(o.sp);
    for (let f = 0; f < N; f++) {
      x.drawImage(base, 0, 0, w, h);
      x.save();
      x.scale(sc, sc);
      x.beginPath();
      x.rect(96, 8 + o.oy, 1728, 962);
      x.clip();
      if (o.sp >= 1) parts.forEach(p => {
        const age = ((s * N + f) * 0.1 + p.ph * L) % L;
        x.globalAlpha = 0.9 * Math.sin(Math.PI * age / L);
        wArrow(x, 96 + p.x + Math.sin(a) * v * age,
          8 + o.oy + p.y - Math.cos(a) * v * age,
          o.ws, len, t, o.col);
      });
      x.restore();
      const d = x.getImageData(0, 0, w, h).data;
      const px = new Uint8Array(w * h);
      for (let i = 0, j = 0; i < px.length; i++, j += 4) {
        const r = d[j], g = d[j + 1], b = d[j + 2];
        const bg = Math.abs(r - 26) < 14 &&
          Math.abs(g - 26) < 14 && Math.abs(b - 26) < 14;
        px[i] = bg ? 0 : 1 + ((r + 25) / 51 | 0) * 36 +
          ((g + 25) / 51 | 0) * 6 + ((b + 25) / 51 | 0);
      }
      frames.push(px);
    }
  }
  saveBlob(new Blob([gifBytes(frames, w, h, 10, pal)],
    { type: "image/gif" }), fname("gif"));
  pst("GIF saved. It loops through the whole match.");
};

/* 9. Rain chart scaled to the interval length */
const baseChart = chartSvg;
chartSvg = (...a) => {
  const [, defs, , h, , idx, mins] = a;
  if (defs[0][0] !== "precipitation") return baseChart(...a);
  const gaps = mins.slice(1).map((m, j) => m - mins[j]);
  const step = gaps.length ? Math.min(...gaps) : 60;
  const per = step === 60 ? "hour" : step + " min";
  const k = step / 60;
  const mm = v => String(Math.round(v * 10) / 10);
  const [light, mod, heavy] = [2.5 * k, 7.6 * k, 50 * k];
  const word = v => v <= 0 ? "No rain" : v < light ? "Light rain" :
    v < mod ? "Moderate rain" : v < heavy ? "Heavy rain" :
    "Bucketing down";
  R.precipitation = v => [word(v), v <= 0 ? "g" :
    v < light ? "b" : v < mod ? "y" : "r"];
  const vals = idx.map(i => h.precipitation[i] || 0);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const total = vals.reduce((s, v) => s + v, 0);
  const top = Math.max(10 * k, hi * 1.15);
  const W = 420, H = 240, L = 36, T = 16, B = 26, PW = W - L - 8;
  const Y = v => T + (H - T - B) * (1 - v / top);
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '">';
  [[0, light, "Light", "74,163,255"],
   [light, mod, "Moderate", "242,194,48"],
   [mod, heavy, "Heavy", "255,92,80"],
   [heavy, top, "Bucketing down", "190,70,220"]
  ].forEach(([from, to, name, c]) => {
    if (from >= top) return;
    const end = Math.min(to, top), y = Y(end), ht = Y(from) - y;
    s += '<rect x="' + L + '" y="' + y + '" width="' + PW +
      '" height="' + ht + '" fill="rgba(' + c + ',.14)"/>';
    s += '<text x="' + (L - 4) + '" y="' + (Y(from) + 3) +
      '" text-anchor="end">' + mm(from) + '</text>';
  });
  const slot = PW / vals.length, every = Math.ceil(vals.length / 6);
  vals.forEach((v, j) => {
    const x = L + slot * (j + 0.5), bw = Math.min(34, slot * 0.6);
    if (v > 0) s += '<rect x="' + (x - bw / 2) + '" y="' + Y(v) +
      '" width="' + bw + '" height="' + Math.max(2, Y(0) - Y(v)) +
      '" rx="2" fill="#4aa3ff"/>';
    if (v > 0 && vals.length <= 12) s += '<text x="' + x + '" y="' +
      (Y(v) - 4) + '" text-anchor="middle" style="font-weight:700">' +
      mm(v) + '</text>';
    if (j % every === 0) s += '<text x="' + x + '" y="' + (H - 8) +
      '" text-anchor="middle">' + mshort(mins[j]) + '</text>';
  });
  if (!hi) s += '<text x="' + (L + PW / 2) + '" y="' + (H / 2) +
    '" text-anchor="middle" style="font-size:18px;font-weight:700">' +
    'N/A: no rain expected</text>';
  return '<div class="chart"><h4>Rain: ' + word(hi) +
    ' (mm every ' + per + ')</h4><div class="lg">Range ' + mm(lo) +
    ' to ' + mm(hi) + ' mm · Match total ' + mm(total) +
    ' mm</div><div class="lg">' + [
      ["74,163,255", "Light under " + mm(light)],
      ["242,194,48", "Moderate " + mm(light) + "–" + mm(mod)],
      ["255,92,80", "Heavy " + mm(mod) + "–" + mm(heavy)],
      ["190,70,220", "Bucketing down " + mm(heavy) + "+"]
    ].map(([c, t]) => '<span><i style="background:rgb(' + c +
      ')"></i>' + t + ' mm</span>').join("") +
    '</div>' + s + '</svg></div>';
};
