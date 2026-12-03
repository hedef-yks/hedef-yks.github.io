// Bugün: günlük takip girişi ve haftalık defter kontrolü.
import { esc, bugun, gunEkle, haftaBasi, trTarih, gunAdi, dersAdi, ETUT, tarihten } from "../core/util.js";
import { toast, bos, pill, $, $$ } from "../core/ui.js";
import { sinifVerisi, sayfaBaslik } from "./ortak.js";
import { kotaKalemleri, kalemeAitMi, seriHesapla } from "../ogrenci/rutin.js";

const D = { sekme: "gunluk", tarih: bugun(), hafta: haftaBasi(), taslak: {}, kirli: false };

const GUN_NOTU = {
  1: "Öğleden sonra: Pazar denemesinin analizi + defter kontrolü",
  2: "Akşam etüdü: okul dersi", 3: "Akşam etüdü: okul dersi", 4: "Akşam etüdü: okul dersi",
  5: "Akşam: 4 dersin haftalık soru çözümü",
  6: "Cumartesi: takviye dersleri, sonra ev izni",
  0: "Pazar: evde deneme, herkes aynı saatte",
};
const haftaSonu = t => [0, 6].includes(tarihten(t).getDay());
const etutDersi = (alan, t) => {
  const i = (tarihten(t).getDay() + 6) % 7; if (i > 4) return null;
  const d = (ETUT[alan] || ETUT.SAY)[i];
  return d === "soru" ? "4 dersin soru çözümü" : dersAdi(d);
};

export async function bugunEkrani(el, params, ctx) {
  const sekmeler = `<div class="chips" role="tablist">${[["gunluk", "Günlük takip"], ["kontrol", "Defter kontrolü"]].map(([k, a]) => `<button class="chip" role="tab" data-sekme="${k}" aria-pressed="${D.sekme === k}">${a}</button>`).join("")}</div>`;
  if (D.sekme === "gunluk") await gunlukCiz(el, ctx, sekmeler); else await kontrolCiz(el, ctx, sekmeler);
  $$("[data-sekme]", el).forEach(b => b.onclick = () => { if (D.kirli && !confirm("Kaydedilmemiş değişiklikler var. Yine de geçilsin mi?")) return; if (D.kirli) delete D.taslak[D.tarih]; D.kirli = false; D.sekme = b.dataset.sekme; bugunEkrani(el, params, ctx); });
}

// Günlük rutin için sınıfın verisi: tek seferde (öğrenci başına değil); kısa süre önbellekte
// tutulur ki işaretleme sonrası yeniden çizimler tekrar indirmesin.
let RUTIN = null;
async function rutinVerisi(api, t) {
  if (RUTIN && RUTIN.t === t && Date.now() - RUTIN.zaman < 120000) return RUTIN.veri;
  try {
    const [kalemler, calisma, odev, defter] = await Promise.all([
      kotaKalemleri(api), api.calisma({ aralik: [gunEkle(t, -60), t] }), api.odevOgrencileri({}).catch(() => []), api.defter({}).catch(() => []),
    ]);
    const veri = { kalemler, calisma, odev, defter };
    RUTIN = { t, zaman: Date.now(), veri };
    return veri;
  } catch { return null; }
}

async function gunlukCiz(el, ctx, sekmeler) {
  const { api } = ctx;
  const [V, kayitlar, R] = await Promise.all([sinifVerisi(api), api.gunluk({ tarih: D.tarih }), rutinVerisi(api, D.tarih)]);
  if (!ctx.gecerli()) return;
  const t = D.tarih, hs = haftaSonu(t), gun = tarihten(t).getDay();
  // Öğrencinin o günkü rutin ilerlemesi ve serisi (öğrencinin "Çalışmam" kayıtlarından)
  const rutinHtml = o => {
    if (!R || !R.kalemler.length) return "";
    const cal = R.calisma.filter(c => c.ogrenci_id === o.id), gunku = cal.filter(c => c.tarih === t);
    const seri = seriHesapla({ calismalar: cal, odevSatirlari: R.odev.filter(s => s.ogrenci_id === o.id), defter: R.defter.filter(f => f.ogrenci_id === o.id) }, t);
    const parca = R.kalemler.map(k => {
      const n = gunku.filter(c => kalemeAitMi(k, c)).reduce((s, c) => s + (Number(c.dogru) || 0) + (Number(c.yanlis) || 0) + (Number(c.bos) || 0), 0);
      return `<span class="kota-ogr-k${n >= k.hedef ? " tamam" : n ? "" : " yok"}">${esc(k.ad)} ${n}/${k.hedef}${n >= k.hedef ? " ✓" : ""}</span>`;
    });
    return `<div class="kota-ogr small">${parca.join("")}<span class="kota-ogr-seri${seri.seri ? "" : " yok"}" title="Üst üste çalıştığı gün">🔥 ${seri.seri}</span></div>`;
  };
  if (!D.taslak[t]) {
    D.taslak[t] = {};
    for (const o of V.ogrenciler) {
      const k = kayitlar.find(g => g.ogrenci_id === o.id);
      D.taslak[t][o.id] = k ? { ...k } : { ogrenci_id: o.id, tarih: t, sabah: false, ogle: false, etut: false, soru_sayisi: null, ayt_soru: false, not: "", _yeni: true };
    }
  }
  const tas = D.taslak[t];
  const tog = (o, k, ad) => `<button class="chip" data-o="${o.id}" data-k="${k}" aria-pressed="${!!tas[o.id][k]}">${tas[o.id][k] ? "✓ " : ""}${esc(ad)}</button>`;
  const satirlar = V.ogrenciler.map(o => {
    const r = tas[o.id] || (tas[o.id] = { ogrenci_id: o.id, tarih: t, sabah: false, ogle: false, etut: false, soru_sayisi: null, ayt_soru: false, not: "", _yeni: true });
    const et = etutDersi(o.alan, t);
    return `<div class="task" style="display:grid;gap:8px">
      <div class="bar"><b>${esc(o.ad)} ${pill(o.alan || "–", "a")}</b>${r._yeni ? pill("girilmedi", "n") : pill("kayıtlı", "g")}</div>
      ${rutinHtml(o)}
      <div class="chips">${hs ? "" : tog(o, "sabah", "Sabah 45 dk") + tog(o, "ogle", "Öğle 45 dk") + tog(o, "etut", "Etüt" + (et ? " · " + et : ""))}${tog(o, "ayt_soru", "AYT sorusu")}</div>
      <div class="row-gap"><label class="f" style="grid-auto-flow:column;align-items:center;gap:6px">Soru sayısı <input type="number" min="0" max="500" inputmode="numeric" data-o="${o.id}" data-f="soru_sayisi" value="${r.soru_sayisi ?? ""}" style="width:80px"></label>
        <input type="text" data-o="${o.id}" data-f="not" value="${esc(r.not || "")}" placeholder="Not (takıldığı yer, izin…)" aria-label="${esc(o.ad)} not" maxlength="200" style="flex:1 1 160px"></div></div>`;
  }).join("");
  el.innerHTML = sayfaBaslik("Bugün") + sekmeler + `
    <div class="panel">
      <div class="bar"><div class="row-gap"><button class="btn ghost sm" id="onceki" aria-label="Önceki gün">‹</button><input type="date" id="tarih" value="${t}" aria-label="Tarih"><button class="btn ghost sm" id="sonraki" aria-label="Sonraki gün">›</button></div>
        <h2>${gunAdi(t)} · ${trTarih(t)}</h2></div>
      <div class="note">${esc(GUN_NOTU[gun])}</div>
      <div class="row-gap"><button class="btn ghost sm" id="hepsi">${hs ? "Herkese AYT sorusu ✓" : "Herkes geldi (sabah, öğle, etüt ✓)"}</button><span class="small muted" id="durum"></span></div>
      ${V.ogrenciler.length ? `<div class="tasks">${satirlar}</div>` : bos("Öğrenci yok.")}
      <p class="small muted">Boş bırakılan soru sayısı "girilmedi" sayılır. Değişiklikler "Günü kaydet"e basınca kaydedilir.</p>
      <div><button class="btn" id="kaydet">Günü kaydet</button></div>
    </div>`;
  const durum = () => { const d = $("#durum", el); if (d) { d.textContent = D.kirli ? "Kaydedilmedi" : ""; d.style.color = "var(--warm)"; } };
  const tekrar = () => bugunEkrani(el, {}, ctx);
  const gec = yeni => { if (D.kirli && !confirm("Kaydedilmemiş değişiklikler var. Yine de geçilsin mi?")) return; if (D.kirli) delete D.taslak[D.tarih]; D.kirli = false; D.tarih = yeni; tekrar(); };
  $("#onceki", el).onclick = () => gec(gunEkle(t, -1));
  $("#sonraki", el).onclick = () => gec(gunEkle(t, 1));
  $("#tarih", el).onchange = e => { if (e.target.value) gec(e.target.value); };
  $$("button[data-k]", el).forEach(b => b.onclick = () => { const r = tas[b.dataset.o]; r[b.dataset.k] = !r[b.dataset.k]; b.setAttribute("aria-pressed", String(r[b.dataset.k])); b.textContent = (r[b.dataset.k] ? "✓ " : "") + b.textContent.replace(/^✓ /, ""); D.kirli = true; durum(); });
  $$("input[data-o]", el).forEach(i => i.oninput = () => { const r = tas[i.dataset.o]; if (i.dataset.f === "not") r.not = i.value.slice(0, 200); else r.soru_sayisi = i.value === "" ? null : Math.max(0, Math.round(Number(i.value))); D.kirli = true; durum(); });
  $("#hepsi", el).onclick = () => { for (const o of V.ogrenciler) { const r = tas[o.id]; if (hs) r.ayt_soru = true; else { r.sabah = r.ogle = r.etut = true; } } D.kirli = true; tekrar().then(durum); };
  $("#kaydet", el).onclick = async e => {
    e.target.disabled = true;
    try {
      for (const o of V.ogrenciler) { const { _yeni, ...g } = tas[o.id]; await api.gunlukKaydet(g); }
      D.kirli = false; delete D.taslak[t]; toast("Gün kaydedildi."); tekrar();
    } catch (err) { toast(err.message); e.target.disabled = false; }
  };
}

const KONTROL = [{ k: "yd", ad: "Yanlış defteri", detay: "Pazar denemesinin yanlışları deftere yazıldı mı" }, { k: "ak", ad: "AYT konu defteri", detay: "Haftanın okul konuları özetlendi mi" }];
const DEGER = { tam: ["Tam", "g"], eksik: ["Eksik", "m"], yok: ["Yok", "b"] };

async function kontrolCiz(el, ctx, sekmeler) {
  const { api } = ctx;
  const [V, kayit] = await Promise.all([sinifVerisi(api), api.defterKontrol({ hafta: D.hafta })]);
  if (!ctx.gecerli()) return;
  const w = D.hafta;
  const satir = o => {
    const r = kayit.find(k => k.ogrenci_id === o.id) || {};
    return `<div class="task" style="display:grid;gap:8px"><b>${esc(o.ad)} ${pill(o.alan || "–", "a")}</b>
      ${KONTROL.map(it => `<div class="bar"><span class="small">${it.ad}</span><div class="chips" role="group" aria-label="${esc(o.ad)} ${it.ad}">${Object.entries(DEGER).map(([v, [a]]) => `<button class="chip" data-o="${o.id}" data-i="${it.k}" data-v="${v}" aria-pressed="${r[it.k] === v}">${a}</button>`).join("")}</div></div>`).join("")}</div>`;
  };
  const say = (k, v) => kayit.filter(x => x[k] === v).length;
  el.innerHTML = sayfaBaslik("Bugün") + sekmeler + `
    <div class="panel">
      <div class="bar"><div class="row-gap"><button class="btn ghost sm" id="onceki" aria-label="Önceki hafta">‹</button><h2>${trTarih(gunEkle(w, -1))} denemesinin haftası</h2><button class="btn ghost sm" id="sonraki" aria-label="Sonraki hafta">›</button></div>
        <span class="small muted">Kontrol: ${trTarih(w, true)} Pazartesi</span></div>
      <p class="small muted">Pazartesi yanlış defterine ve AYT konu defterine bakıp işaretleyin. Her dokunuş hemen kaydedilir.</p>
      <div class="row-gap small">${KONTROL.map(it => `<span>${it.ad}: ${pill(say(it.k, "tam") + " tam", "g")} ${pill(say(it.k, "eksik") + " eksik", "m")} ${pill(say(it.k, "yok") + " yok", "b")}</span>`).join("")}</div>
      ${V.ogrenciler.length ? `<div class="tasks">${V.ogrenciler.map(satir).join("")}</div>` : bos("Öğrenci yok.")}
    </div>`;
  const tekrar = () => bugunEkrani(el, {}, ctx);
  $("#onceki", el).onclick = () => { D.hafta = gunEkle(w, -7); tekrar(); };
  $("#sonraki", el).onclick = () => { D.hafta = gunEkle(w, 7); tekrar(); };
  $$("button[data-v]", el).forEach(b => b.onclick = async () => {
    const o = b.dataset.o, i = b.dataset.i, v = b.dataset.v;
    const r = Object.assign({ ogrenci_id: o, hafta: w, yd: null, ak: null }, kayit.find(k => k.ogrenci_id === o) || {});
    r[i] = r[i] === v ? null : v;
    try { await api.defterKontrolKaydet({ ogrenci_id: o, hafta: w, yd: r.yd, ak: r.ak }); toast("Kaydedildi"); tekrar(); }
    catch (err) { toast(err.message); }
  });
}
