// Ortak arayüz parçaları. Ekranlar HTML'i şablon dizgesiyle kurar; kullanıcıdan gelen
// her metin esc() ile kaçırılır.
import { esc, f1 } from "./util.js";

export const $ = (s, kok = document) => kok.querySelector(s);
export const $$ = (s, kok = document) => [...kok.querySelectorAll(s)];

let toastZamani;
export function toast(metin, sure = 2600) {
  let t = $(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = metin; t.hidden = false;
  clearTimeout(toastZamani); toastZamani = setTimeout(() => { t.hidden = true; }, sure);
}

// Alttan açılan pencere. icerik: HTML dizgesi; kur(el, kapat) bağlamaları yapar; kapaninca() kapanınca çağrılır.
// Açılınca odak pencereye geçer, Esc kapatır, kapanınca odak açan düğmeye döner.
const ODAKLANIR = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
let pencereSayac = 0;
export function pencere(icerik, kur, kapaninca) {
  const onceki = document.activeElement;
  const perde = document.createElement("div");
  perde.className = "perde";
  const baslikId = "pb" + (++pencereSayac);
  perde.innerHTML = `<div class="pencere" role="dialog" aria-modal="true" tabindex="-1">${icerik}</div>`;
  const kutu = perde.firstElementChild;
  let acik = true;
  const tus = e => {
    if (e.key === "Escape" && perde === [...document.querySelectorAll(".perde")].pop()) { e.stopPropagation(); kapat(); }
    // Tab tuşu pencerenin dışına çıkmasın
    if (e.key === "Tab") {
      const el = [...kutu.querySelectorAll(ODAKLANIR)].filter(x => x.offsetParent !== null);
      if (!el.length) return;
      const ilk = el[0], son = el[el.length - 1];
      if (e.shiftKey && document.activeElement === ilk) { e.preventDefault(); son.focus(); }
      else if (!e.shiftKey && document.activeElement === son) { e.preventDefault(); ilk.focus(); }
    }
  };
  const kapat = () => {
    if (!acik) return; acik = false;
    perde.remove(); document.removeEventListener("keydown", tus);
    if (kapaninca) kapaninca();
    if (onceki && onceki.isConnected && typeof onceki.focus === "function") onceki.focus({ preventScroll: true });
  };
  perde.addEventListener("click", e => { if (e.target === perde) kapat(); });
  document.addEventListener("keydown", tus);
  document.body.appendChild(perde);
  if (kur) kur(kutu, kapat);
  const h = kutu.querySelector("h1, h2, h3");
  if (h) { h.id = h.id || baslikId; kutu.setAttribute("aria-labelledby", h.id); }
  // İlk alan bir giriş kutusuysa ona, değilse pencerenin kendisine odaklan
  const ilkGiris = kutu.querySelector("input:not([type=hidden]):not([disabled]), select, textarea");
  (ilkGiris && window.matchMedia("(pointer: fine)").matches ? ilkGiris : kutu).focus({ preventScroll: true });
  return kapat;
}

// Yazı boyutu: "normal" | "buyuk" | "cok". Bu cihazda saklanır; CSS: :root[data-yazi]
export function yaziBoyutu(yeni) {
  if (yeni) { try { localStorage.setItem("yazi", yeni); } catch {} }
  let v = "normal"; try { v = localStorage.getItem("yazi") || "normal"; } catch {}
  if (v === "normal") delete document.documentElement.dataset.yazi; else document.documentElement.dataset.yazi = v;
  return v;
}
yaziBoyutu();

export function onayla(soru, evet = "Evet", hayir = "Vazgeç") {
  return new Promise(res => {
    pencere(`<p>${esc(soru)}</p><div class="row-gap" style="justify-content:flex-end"><button class="btn ghost" data-h>${esc(hayir)}</button><button class="btn" data-e>${esc(evet)}</button></div>`,
      (el, kapat) => { el.querySelector("[data-h]").onclick = () => { kapat(); res(false); }; el.querySelector("[data-e]").onclick = () => { kapat(); res(true); }; });
  });
}

export const yukleniyor = (metin = "Yükleniyor…") => `<div class="yukleniyor">${esc(metin)}</div>`;
export const bos = metin => `<div class="empty">${esc(metin)}</div>`;
export const pill = (metin, renk = "a") => `<span class="pill ${renk}">${esc(metin)}</span>`;
export const kutucuk = (k, v, d = "", dSinif = "") => `<div class="tile"><span class="k">${esc(k)}</span><span class="v">${v}</span>${d ? `<span class="d ${dSinif}">${d}</span>` : ""}</div>`;

// Hata yakalayan ekran sarmalayıcısı
export async function guvenli(el, is) {
  try { await is(); }
  catch (e) { console.error(e); el.innerHTML = `<div class="panel"><h2>Bir sorun çıktı</h2><p class="muted">${esc(e.message || e)}</p><button class="btn" onclick="location.reload()">Yeniden dene</button></div>`; }
}

// Basit çizgi grafiği (SVG). seriler: [{ad, renk, degerler:[{x:etiket, y}]}], hedef: sayı (kesikli çizgi)
export function cizgiGrafik(seriler, { yuk = 180, hedef = null, enCok = null } = {}) {
  const W = 600, H = yuk, P = { l: 32, r: 12, t: 12, b: 26 };
  const etiketler = seriler[0] ? seriler[0].degerler.map(v => v.x) : [];
  const n = Math.max(1, etiketler.length - 1);
  const tum = seriler.flatMap(s => s.degerler.map(v => v.y)).filter(v => v != null);
  const ymax = enCok != null ? enCok : Math.max(10, hedef || 0, ...tum) * 1.1;
  const X = i => P.l + (W - P.l - P.r) * i / n, Y = v => P.t + (H - P.t - P.b) * (1 - v / ymax);
  let g = "";
  for (let k = 0; k <= 4; k++) { const v = ymax * k / 4; g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`; }
  if (hedef != null) g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(hedef)}" y2="${Y(hedef)}" stroke="var(--warm)" stroke-dasharray="6 5" stroke-width="1.5"/><text x="${W - P.r}" y="${Y(hedef) - 5}" text-anchor="end" style="fill:var(--warm)">hedef ${f1(hedef)}</text>`;
  const adim = Math.ceil(etiketler.length / 8);
  etiketler.forEach((e, i) => { if (i % adim === 0 || i === etiketler.length - 1) g += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${esc(e)}</text>`; });
  for (const s of seriler) {
    const pts = s.degerler.map((v, i) => v.y == null ? null : `${X(i)},${Y(v.y)}`).filter(Boolean);
    g += `<polyline fill="none" stroke="${s.renk}" stroke-width="2.5" stroke-linejoin="round" points="${pts.join(" ")}"/>`;
    s.degerler.forEach((v, i) => { if (v.y != null) g += `<circle cx="${X(i)}" cy="${Y(v.y)}" r="3.5" fill="${s.renk}"><title>${esc(s.ad)} · ${esc(v.x)}: ${f1(v.y)}</title></circle>`; });
  }
  const lej = seriler.length > 1 ? `<div class="legend">${seriler.map(s => `<span><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${s.renk}"></span> ${esc(s.ad)}</span>`).join("")}</div>` : "";
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(seriler.map(s => s.ad).join(", "))} grafiği">${g}</svg>${lej}`;
}

// Yatay çubuk: [{ad, deger (0..1), metin}]
export const cubuklar = satirlar => satirlar.map(s => `<div class="hbar"><span>${esc(s.ad)}</span><div class="track"><div class="fill" style="width:${Math.round(Math.max(0, Math.min(1, s.deger)) * 100)}%;background:${s.renk || "var(--accent)"}"></div></div><span class="num">${esc(s.metin)}</span></div>`).join("");
