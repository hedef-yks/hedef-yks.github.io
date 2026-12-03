// Basit hash yönlendirici. Rol modülleri sayfaları kaydeder:
//   sayfalar = [{yol: "karne", ad: "Karnem", ik: "📊", ana: true, ekran: async (el, params, ctx) => {}}]
// "ana: true" olanlar alt çubukta görünür (en çok 4), hepsi "Daha" penceresinde ve geniş ekranda soldaki menüde.
// İsteğe bağlı: grup (menü başlığı), acik (tek satır açıklama), kisa (alt çubuk adı), gizli, ust.
import { esc } from "./util.js";
import { guvenli, yukleniyor, pencere, yaziBoyutu } from "./ui.js";

let SAYFALAR = [], CTX = null, varsayilan = null;

export function kur(sayfalar, ctx) {
  // Her rolde "Rehber": bütün sayfaların gruplu listesi ve yazı boyutu ayarı
  SAYFALAR = [...sayfalar, { yol: "rehber", ad: "Rehber", ik: "❓", gizli: true, ekran: rehberEkrani }];
  CTX = ctx; varsayilan = sayfalar[0].yol;
  cizNav();
  window.onhashchange = () => git(true);
  git(false);
}

export const adres = (yol, params = {}) => "#/" + yol + (Object.keys(params).length ? "?" + new URLSearchParams(params) : "");
export const yonlen = (yol, params) => { location.hash = adres(yol, params); };
export const yenile = () => git();

function mevcut() {
  const h = location.hash.replace(/^#\/?/, "");
  const [yol, q] = h.split("?");
  return { yol: yol || varsayilan, params: Object.fromEntries(new URLSearchParams(q || "")) };
}

const gorunur = () => SAYFALAR.filter(s => !s.gizli);
// Sayfaları gruplarına ayırır (sıra korunur): [{grup, sayfalar:[...]}]
function gruplar() {
  const g = [];
  for (const s of gorunur()) {
    const ad = s.grup || "Sayfalar";
    let k = g.find(x => x.grup === ad); if (!k) g.push(k = { grup: ad, sayfalar: [] });
    k.sayfalar.push(s);
  }
  return g;
}
const navLink = (s, sinif = "", ad = s.ad) => `<a class="${sinif}" href="${adres(s.yol)}" data-yol="${s.yol}"${s.acik ? ` title="${esc(s.acik)}"` : ""}><span class="ik" aria-hidden="true">${s.ik}</span><span class="ad">${esc(ad)}</span></a>`;

function cizNav() {
  const nav = document.getElementById("altnav");
  const ana = SAYFALAR.filter(s => s.ana).slice(0, 4), diger = gorunur().filter(s => !ana.includes(s));
  // Telefon: alt çubukta ana sayfalar + "Daha" (bütün sayfalar, açıklamalı pencerede)
  nav.innerHTML = ana.map(s => navLink(s, "alt-ana", s.kisa || s.ad)).join("")
    + (diger.length ? `<button type="button" id="dahaBtn" class="alt-ana" aria-haspopup="dialog"><span class="ik" aria-hidden="true">☰</span><span class="ad">Daha</span></button>` : "")
    // Bilgisayar düzeni (CSS: body.genis): soldaki menüde bütün sayfalar gruplu
    + gruplar().map(g => `<span class="yan-ayrac" aria-hidden="true">${esc(g.grup)}</span>` + g.sayfalar.map(s => navLink(s, "yan-ek")).join("")).join("")
    + `<span class="yan-ayrac" aria-hidden="true">Yardım</span>` + navLink(SAYFALAR.find(s => s.yol === "rehber"), "yan-ek");
  const db = document.getElementById("dahaBtn");
  if (db) db.onclick = () => {
    db.setAttribute("aria-expanded", "true");
    pencere(`<div class="bar"><h2>Bütün sayfalar</h2><button class="btn ghost sm" data-k>Kapat</button></div>${sayfaListesi()}
      <a class="btn ghost" href="${adres("rehber")}">❓ Rehber ve yazı boyutu</a>`, (p, kapat) => {
      p.classList.add("menu-pencere");
      p.querySelector("[data-k]").onclick = kapat;
      p.addEventListener("click", e => { if (e.target.closest("a")) kapat(); });
    }, () => db.setAttribute("aria-expanded", "false"));
  };
}

// Gruplu, açıklamalı sayfa listesi ("Daha" penceresi ve Rehber sayfası)
function sayfaListesi() {
  const { yol } = mevcut();
  return gruplar().map(g => `<section class="sayfa-grup"><h3>${esc(g.grup)}</h3><div class="sayfa-liste">`
    + g.sayfalar.map(s => `<a href="${adres(s.yol)}"${s.yol === yol ? ' aria-current="page"' : ""}><span class="ik" aria-hidden="true">${s.ik}</span><span><b>${esc(s.ad)}</b>${s.acik ? `<small>${esc(s.acik)}</small>` : ""}</span></a>`).join("")
    + `</div></section>`).join("");
}

function rehberEkrani(el) {
  const ogr = CTX.ben.rol === "ogrenci";
  el.innerHTML = `<div class="sayfa-baslik"><h1>Rehber</h1></div>
    <div class="panel"><h2>Nereden başlamalı?</h2>
      <p>${ogr
        ? "Her gün önce <b>Karnem</b> sayfasına bak: o gün yapman gerekenler en üstte yazar. Pazar denemesinin cevaplarını <b>Deneme</b> sayfasından gönderirsin. Yanlışların kendiliğinden <b>Soru defterim</b>e düşer."
        : CTX.salt
        ? "<b>Sınıf</b> sayfası sınıfın özetini ve dikkat isteyen öğrencileri gösterir. Bir öğrencinin kartına dokunursanız ayrıntısı açılır. Bu hesap yalnız okur; bir şey değiştiremez."
        : "Güne <b>Sınıf</b> sayfasıyla başlayın: dikkat isteyen öğrenciler en üstte. Yoklama <b>Bugün</b>'de, deneme işleri <b>Denemeler</b>'de, ödev hazırlamak <b>Soru bankası ve ödev</b>'de."}</p>
      <p class="muted small">Telefonda alttaki çubukta en çok kullanılan sayfalar var; ötekiler <b>☰ Daha</b> düğmesinde.${ogr ? " Bir sorun olursa hocana söyle." : ""}</p>
    </div>
    <div class="panel"><h2>Yazı boyutu</h2>
      <p class="muted small">Yazılar küçük geliyorsa büyütün. Bu ayar yalnız bu cihazda geçerlidir.</p>
      <div class="row-gap" role="group" aria-label="Yazı boyutu">
        ${[["normal", "Normal"], ["buyuk", "Büyük"], ["cok", "Çok büyük"]].map(([k, a]) => `<button type="button" class="chip" data-yazi="${k}" aria-pressed="${yaziBoyutu() === k}">${a}</button>`).join("")}
      </div>
    </div>
    <div class="panel"><h2>Bütün sayfalar</h2>${sayfaListesi()}</div>`;
  el.querySelectorAll("[data-yazi]").forEach(b => b.onclick = () => {
    yaziBoyutu(b.dataset.yazi);
    el.querySelectorAll("[data-yazi]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  });
}

let sira = 0;
async function git(kullanici) {
  const { yol, params } = mevcut();
  const s = SAYFALAR.find(x => x.yol === yol) || SAYFALAR[0];
  const el = document.getElementById("view");
  if (!el) return; // kabuk yok (ör. çıkış yapılıyor)
  // Gizli sayfa (ör. öğrenci detayı) "ust" ile bağlı olduğu menü sayfasını vurgular
  const vurgu = s.ust ? (SAYFALAR.find(x => x.yol === s.ust) || s) : s;
  document.querySelectorAll("nav.alt a[data-yol]").forEach(a => a.setAttribute("aria-current", a.dataset.yol === vurgu.yol ? "page" : "false"));
  const db = document.getElementById("dahaBtn");
  if (db) db.classList.toggle("secili", !vurgu.ana && vurgu.yol !== "rehber");
  document.querySelector('.top a[href="#/rehber"]')?.setAttribute("aria-current", vurgu.yol === "rehber" ? "page" : "false");
  const benim = ++sira;
  el.innerHTML = yukleniyor();
  document.title = s.ad + " · Hedef Sınıfı";
  window.scrollTo(0, 0);
  // Ekran doğrudan #view içine çizer. Uzun bekleyen bir ekran, kullanıcı başka sayfaya
  // geçtiyse ctx.gecerli() false döner; çizmeden önce bunu kontrol etmesi önerilir.
  const ctx = Object.assign({}, CTX, { gecerli: () => benim === sira });
  await guvenli(el, () => s.ekran(el, params, ctx));
  // Sayfa değişince klavye ve ekran okuyucu yeni sayfanın başlığından devam etsin
  if (kullanici && benim === sira && !document.querySelector(".perde")) el.focus({ preventScroll: true });
}
