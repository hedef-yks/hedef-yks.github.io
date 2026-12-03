// Ödevlerim: hocanın soru bankasından verdiği ödevler. Sorular tek tek çözülür (A–E + boş),
// işaretler bu telefonda saklanır (internet gitse de kaybolmaz); "Teslim et" ile bir kez gönderilir.
// Teslimden sonra doğru cevaplar, çözüm videosu ve bölüm netleri açılır; yanlış ve boşlar kendiliğinden deftere düşer.
import { esc, trTarih, dersAdi, SIKLAR, bugun } from "../core/util.js";
import { onayla, toast, bos, pill, kutucuk } from "../core/ui.js";
import { yonlen, adres } from "../core/router.js";
import { soruKirp, soruBuyutBagla } from "../lib/soruGorsel.js";
import { kazanimSozlugu, kazanimAdi, odevAnalizi, odevNeti, analizDk } from "./ortak.js";

const TASLAK = (oid, id) => `12h-odev-taslak|${oid}|${id}`;
function taslakOku(oid, id) { try { return JSON.parse(localStorage.getItem(TASLAK(oid, id))) || { c: {}, i: 0 }; } catch { return { c: {}, i: 0 }; } }
function taslakYaz(oid, id, t) { try { localStorage.setItem(TASLAK(oid, id), JSON.stringify(t)); } catch { /* yer yok */ } }
function taslakSil(oid, id) { try { localStorage.removeItem(TASLAK(oid, id)); } catch { /* yok */ } }
const SONUC_AD = { d: ["Doğru", "g"], y: ["Yanlış", "b"], b: ["Boş", "n"] };
const filtre = { yalnizYanlis: null };

// Deneme modu: süre, sunucunun tuttuğu ilk açılış (basla) + sure_dk; sayfa yenilense de doğru kalır.
const denemeSure = o => Math.max(1, Number(o.sure_dk) || 40);
const bitisZamani = (basla, dk) => Math.min(Date.parse(basla) + dk * 60000, Date.now() + dk * 60000);
const sureYaz = ms => {
  const t = Math.max(0, Math.ceil(ms / 1000)), s = Math.floor(t / 3600), d = Math.floor(t / 60) % 60, n = t % 60;
  return (s ? s + ":" + String(d).padStart(2, "0") : d) + ":" + String(n).padStart(2, "0");
};

// ---- Soru başına süre ----
// Yalnız sayfa görünürken sayılır; aynı soruya dönünce üstüne eklenir; tek oturuşta en çok 10 dk sayılır.
// Bu telefonda da saklanır (çökme/İnternet kesintisi), 60 sn'de bir ve teslimde sunucuya yazılır.
const SURE = (oid, id) => `12h-odev-sure|${oid}|${id}`;
function sureOku(oid, id) { try { return JSON.parse(localStorage.getItem(SURE(oid, id))) || {}; } catch { return {}; } }
function sureYazYerel(oid, id, s) { try { localStorage.setItem(SURE(oid, id), JSON.stringify(s)); } catch { /* yer yok */ } }
function sureSilYerel(oid, id) { try { localStorage.removeItem(SURE(oid, id)); } catch { /* yok */ } }
const PARCA_SINIR = 600, GONDER_ARALIK = 60000;
// Birden çok kaynağı birleştir: her soru için en büyük değer (sunucu birleştirerek yazar, toplamı gönderiyoruz)
const sureBirlestir = (...l) => { const r = {}; for (const s of l) for (const [k, v] of Object.entries(s || {})) { const n = Math.round(Number(v) || 0); if (n > 0 && n > (r[k] || 0)) r[k] = n; } return r; };
const bekle = ms => new Promise(r => setTimeout(r, ms));

function sureOlcer(ctx, el, o, ilk) {
  const oid = ctx.ben.id, sn = sureBirlestir(ilk, sureOku(oid, o.id));
  let soru = null, bas = 0, eklenen = 0, kirli = false, sonGonder = Date.now(), durdu = false;
  const isle = () => {
    if (!soru || !bas) return;
    const p = Math.min(PARCA_SINIR, (Date.now() - bas) / 1000), ek = p - eklenen;
    if (ek > 0) { sn[soru] = (sn[soru] || 0) + ek; eklenen = p; kirli = true; }
  };
  const bitir = () => { isle(); bas = 0; eklenen = 0; };
  const baslat = () => { eklenen = 0; bas = !durdu && soru && document.visibilityState === "visible" ? Date.now() : 0; };
  const tam = () => sureBirlestir(sn);
  const yerelYaz = () => { isle(); sureYazYerel(oid, o.id, tam()); };
  const gonder = () => {
    yerelYaz(); kirli = false; sonGonder = Date.now();
    try { return Promise.resolve(ctx.api.odevSureKaydet(o.id, tam())).catch(() => { kirli = true; }); } catch { kirli = true; return Promise.resolve(); }
  };
  const gorunurluk = () => {
    if (document.visibilityState === "visible") baslat();
    else { bitir(); yerelYaz(); if (kirli) gonder(); }
  };
  const ayrilma = () => yerelYaz();
  const tik = () => {
    if (!el.isConnected || !ctx.gecerli()) { durdur(); return; }
    yerelYaz();
    if (kirli && Date.now() - sonGonder >= GONDER_ARALIK) gonder();
  };
  const zaman = setInterval(tik, 15000);
  document.addEventListener("visibilitychange", gorunurluk);
  window.addEventListener("pagehide", ayrilma);
  function durdur() {
    if (durdu) return Promise.resolve();
    bitir(); durdu = true; clearInterval(zaman);
    document.removeEventListener("visibilitychange", gorunurluk);
    window.removeEventListener("pagehide", ayrilma);
    return kirli ? gonder() : Promise.resolve();
  }
  return {
    soruAc(id) { if (durdu || (id === soru && bas)) return; bitir(); soru = id; baslat(); },
    gonder, durdur,
  };
}

const sureMetni = s => {
  s = Math.round(s || 0);
  if (s < 60) return s + " sn";
  const sa = Math.floor(s / 3600), dk = Math.floor(s / 60) % 60, n = s % 60;
  return sa ? `${sa} sa ${dk} dk` : n ? `${dk} dk ${n} sn` : `${dk} dk`;
};
const dk2 = x => (Math.round(x * 100) / 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
// ÖSYM temposu (dk/soru): TYT 165 dk / 120 soru, AYT 180 dk / 160 soru
const OSYM_TEMPO = { TYT: 165 / 120, AYT: 180 / 160 };

export async function odevlerimEkrani(el, params, ctx) {
  if (params.id) return odevAc(el, params, ctx);
  const { api, ben } = ctx;
  const [odevler, satirlar] = await Promise.all([api.odevler(), api.odevOgrencileri({ ogrenci_id: ben.id })]);
  if (!ctx.gecerli()) return;
  const sm = Object.fromEntries(satirlar.map(s => [s.odev_id, s]));
  const benim = odevler.filter(o => sm[o.id]);
  const bekleyen = benim.filter(o => !sm[o.id].teslim && o.durum === "acik");
  const biten = benim.filter(o => sm[o.id].teslim);
  const kacan = benim.filter(o => !sm[o.id].teslim && o.durum !== "acik");
  const satir = o => {
    const s = sm[o.id], n = (o.soru_idler || []).length;
    let alt;
    if (s.teslim) {
      const oz = bolumOzeti(o, s);
      alt = `${o.tur === "deneme" ? `<b>${f2(odevNeti(s))} net</b> ` : ""}${pill(`${s.dogru} doğru · ${s.yanlis} yanlış · ${s.bos} boş`, s.yanlis + s.bos ? "a" : "g")}${oz ? `<span class="odev-bolum-ozet small muted">${oz}</span>` : ""}`;
    }
    else if (o.durum !== "acik") alt = pill("Kapandı, teslim edilmedi", "n");
    else {
      const t = taslakOku(ben.id, o.id), dolu = o.soru_idler.filter(id => t.c[id] !== undefined).length;
      const gec = o.son_tarih && o.son_tarih < bugun();
      const dn = o.tur === "deneme" && s.basla ? (Date.parse(s.basla) + denemeSure(o) * 60000 > Date.now() ? pill("Başladın, süre işliyor", "a") : pill("Süre doldu, aç ve teslim et", "b")) : "";
      alt = `${dn}${o.son_tarih ? pill((gec ? "Gecikti · " : "Son gün ") + trTarih(o.son_tarih), gec ? "b" : "m") : ""} ${dolu ? `<span class="muted">${dolu}/${n} işaretli</span>` : ""}`;
    }
    return `<a class="task odev-satir" href="${adres("odev", { id: o.id })}"><div class="t"><b>${esc(o.ad)}</b>
      <span class="small muted">${o.tur === "deneme" ? `<b class="deneme-etiket">Deneme · ${denemeSure(o)} dk</b> · ` : ""}${n} soru · ${trTarih(o.olusturma)}</span><span class="small">${alt}</span></div><span class="muted" aria-hidden="true">›</span></a>`;
  };
  el.innerHTML = `<div class="panel"><div class="bar"><h2>Ödevlerim</h2><span class="small muted">${bekleyen.length} bekliyor</span></div>
      ${bekleyen.length ? `<div class="tasks">${bekleyen.map(satir).join("")}</div>` : bos("Bekleyen ödevin yok. Hocan ödev verince burada görünür.")}</div>
    ${biten.length ? `<div class="panel"><h2>Teslim ettiklerim</h2><div class="tasks">${biten.map(satir).join("")}</div></div>` : ""}
    ${kacan.length ? `<div class="panel"><h2>Kapanan ödevler</h2><div class="tasks">${kacan.map(satir).join("")}</div></div>` : ""}`;
}

async function odevAc(el, params, ctx) {
  const { api, ben } = ctx;
  const [o, satirlar] = await Promise.all([api.odev(params.id), api.odevOgrencileri({ ogrenci_id: ben.id })]);
  if (!ctx.gecerli()) return;
  const geri = `<a class="btn ghost sm" href="${adres("odev")}">‹ Ödevlerim</a>`;
  const satir = o && satirlar.find(s => s.odev_id === o.id);
  if (!o || !satir) { el.innerHTML = `<div class="sayfa-baslik">${geri}</div><div class="panel">${bos("Ödev bulunamadı.")}</div>`; return; }
  const [sorular, KZ] = await Promise.all([api.sorular({ idler: o.soru_idler }), kazanimSozlugu(api)]);
  if (!ctx.gecerli()) return;
  const sm = Object.fromEntries(sorular.map(s => [s.id, s]));
  const liste = o.soru_idler.map(id => sm[id] || { id, konu: "Soru bulunamadı", secenek: 5 });
  if (satir.teslim) return sonucCiz(el, ctx, o, satir, liste, KZ, geri);
  if (o.durum !== "acik") { el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${geri}<h1>${esc(o.ad)}</h1></div></div><div class="panel">${bos("Bu ödev kapandı; artık teslim alınmıyor.")}</div>`; return; }
  if (o.tur === "deneme") return denemeAc(el, ctx, o, satir, liste, KZ, geri);
  cozCiz(el, ctx, o, liste, KZ, geri, null, satir);
}

// ---------------- Deneme: başlangıç ekranı ----------------
function denemeAc(el, ctx, o, satir, liste, KZ, geri) {
  const dk = denemeSure(o);
  if (satir.basla) return cozCiz(el, ctx, o, liste, KZ, geri, bitisZamani(satir.basla, dk), satir);
  el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${geri}<h1>${esc(o.ad)}</h1></div></div>
    <div class="panel deneme-basla">
      <span class="deneme-etiket">Deneme</span>
      <p class="buyuk"><b>${dk} dakika</b>, <b>${liste.length} soru</b></p>
      ${o.aciklama ? `<p class="small">${esc(o.aciklama)}</p>` : ""}
      <ul class="small">
        <li>“Başla”ya basınca süre başlar; çıksan da durmaz.</li>
        <li>Süre bitince işaretlerin otomatik teslim edilir.</li>
        <li>Son 5 dakikada uyarılırsın.</li>
      </ul>
      <button class="btn" id="basla">Başla</button>
    </div>`;
  el.querySelector("#basla").onclick = async e => {
    const b = e.target; b.disabled = true; b.textContent = "Başlıyor…";
    try {
      const r = await ctx.api.odevBasla(o.id);
      if (!ctx.gecerli()) return;
      const basla = typeof r === "string" ? r : (r && r.basla) || new Date().toISOString();
      cozCiz(el, ctx, o, liste, KZ, geri, bitisZamani(basla, dk), satir);
    } catch (err) { toast(navigator.onLine ? err.message : "İnternet yok. Bağlanınca yeniden dene.", 4000); b.disabled = false; b.textContent = "Başla"; }
  };
}

// ---------------- Çözme: bir seferde bir soru ----------------
// bitis: deneme modunda bitiş zamanı (ms); null ise süresiz normal ödev
function cozCiz(el, ctx, o, liste, KZ, geri, bitis = null, satir = null) {
  const oid = ctx.ben.id, t = taslakOku(oid, o.id), n = liste.length;
  t.i = Math.max(0, Math.min(n - 1, t.i || 0));
  let bitti = false, gonderiliyor = false, uyarildi = false, zamanlayici = null;
  const olcer = sureOlcer(ctx, el, o, satir && satir.sureler);
  const sayacHtml = () => { const k = bitis - Date.now(); return `<div class="deneme-sayac${k <= 300000 ? " az" : ""}" id="sayac" role="timer" aria-label="Kalan süre"><span>Kalan süre</span><b>${sureYaz(k)}</b></div>`; };
  const say = () => { const isaretli = liste.filter(s => t.c[s.id]).length, bosS = liste.filter(s => t.c[s.id] === "").length; return { isaretli, bosS, dokunulmadi: n - isaretli - bosS }; };
  const ciz = () => {
    const s = liste[t.i], v = t.c[s.id], k = KZ[s.kazanim_id], c = say();
    if (!bitti) olcer.soruAc(s.id);
    const siklar = SIKLAR.slice(0, Math.max(2, Math.min(5, s.secenek || 5)));
    el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${geri}<h1>${esc(o.ad)}</h1></div></div>
      ${bitis ? sayacHtml() : ""}
      <div class="panel odev-coz">
        ${o.aciklama ? `<p class="small">${esc(o.aciklama)}</p>` : ""}
        <div class="bar"><b>Soru ${t.i + 1} / ${n}</b><span class="small muted">${esc(dersAdi(s.ders))}${s.konu ? " · " + esc(s.konu) : ""}${s.yil ? " · " + esc(s.yil) : ""}</span></div>
        <div class="odev-ilerleme" role="group" aria-label="Sorular">${liste.map((x, i) => `<button class="nokta${t.c[x.id] ? " dolu" : t.c[x.id] === "" ? " bosb" : ""}" data-git="${i}" aria-current="${i === t.i}" aria-label="Soru ${i + 1}">${i + 1}</button>`).join("")}</div>
        ${soruKirp(s, { alt: `Soru ${t.i + 1}` })}
        <span class="small muted">${k ? esc(kazanimAdi(k)) : ""}${o.son_tarih ? `${k ? " · " : ""}Son gün ${trTarih(o.son_tarih)}` : ""}</span>
        <div class="opts odev-siklar" role="group" aria-label="Cevap">${siklar.map(x => `<button class="opt" data-o="${x}" aria-pressed="${v === x}">${x}</button>`).join("")}<button class="opt blank" data-o="" aria-pressed="${v === ""}">Boş</button></div>
        <div class="bar"><button class="btn ghost" id="onceki" ${t.i === 0 ? "disabled" : ""}>‹ Önceki</button><button class="btn ${t.i === n - 1 ? "ghost" : ""}" id="sonraki" ${t.i === n - 1 ? "disabled" : ""}>Sonraki ›</button></div>
        <p class="small muted">İşaretlerin bu telefonda saklanır; internet olmasa da kaybolmaz.${bitis ? " Süre bitince otomatik teslim edilir." : ""} Teslim edince doğru cevaplar açılır, sonra değiştiremezsin.</p>
      </div>
      <div class="gonder-cubugu bar"><span class="small muted">${c.isaretli} işaretli · ${c.bosS} boş · ${c.dokunulmadi} dokunulmadı</span><button class="btn" id="teslim">Teslim et</button></div>`;
    soruBuyutBagla(el, [s]);
    el.querySelectorAll(".odev-siklar .opt").forEach(b => b.onclick = () => {
      if (bitti) { toast("Süre doldu; işaret değiştirilemez."); return; }
      const x = b.dataset.o;
      if (t.c[s.id] === x) delete t.c[s.id]; else t.c[s.id] = x;
      taslakYaz(oid, o.id, t);
      ciz();
    });
    el.querySelectorAll("[data-git]").forEach(b => b.onclick = () => { t.i = +b.dataset.git; taslakYaz(oid, o.id, t); ciz(); });
    el.querySelector("#onceki").onclick = () => { t.i--; taslakYaz(oid, o.id, t); ciz(); };
    el.querySelector("#sonraki").onclick = () => { t.i++; taslakYaz(oid, o.id, t); ciz(); };
    el.querySelector("#teslim").onclick = () => teslim(false);
  };
  // oto: süre doldu, sormadan teslim et
  const teslim = async (oto) => {
    if (gonderiliyor) return;
    const c = say(), bosToplam = c.bosS + c.dokunulmadi;
    if (!oto && !await onayla(`${c.isaretli} soru işaretli${bosToplam ? `, ${bosToplam} soru boş sayılacak` : ""}. Teslim ettikten sonra değiştiremezsin. Teslim edilsin mi?`, "Evet, teslim et", "Vazgeç")) return;
    if (gonderiliyor) return;
    gonderiliyor = true;
    if (oto) { document.querySelectorAll(".perde").forEach(x => x.remove()); toast("Süre doldu. Deneme teslim ediliyor…", 4000); }
    const b = el.querySelector("#teslim"); if (b) { b.disabled = true; b.textContent = "Gönderiliyor…"; }
    // Süreler teslimle birlikte gönderilir; hata ya da gecikme teslimi asla bekletmez/bozmaz
    const sureSozu = olcer.gonder();
    try {
      const cevaplar = Object.fromEntries(liste.map(s => [s.id, t.c[s.id] || null]));
      await ctx.api.odevTeslim(o.id, cevaplar);
      taslakSil(oid, o.id);
      clearInterval(zamanlayici);
      await Promise.race([Promise.all([sureSozu, olcer.durdur()]), bekle(2500)]).catch(() => {});
      toast(oto ? "Süre doldu; denemen teslim edildi." : bitis ? "Denemen teslim edildi." : "Ödevin teslim edildi.", 3500);
      filtre.yalnizYanlis = null;
      if (location.hash === adres("odev", { id: o.id })) odevlerimEkrani(el, { id: o.id }, ctx); else if (ctx.gecerli()) yonlen("odev", { id: o.id });
    } catch (e) {
      gonderiliyor = false;
      toast(navigator.onLine ? (oto ? "Süre doldu ama teslim edilemedi: " : "") + e.message : "İnternet yok. İşaretlerin bu telefonda duruyor; bağlantı gelince yeniden teslim et.", 5000);
      const b2 = el.querySelector("#teslim"); if (b2) { b2.disabled = false; b2.textContent = "Teslim et"; }
    }
  };
  ciz();
  if (bitis) {
    const tik = () => {
      if (!ctx.gecerli() || !el.isConnected) { clearInterval(zamanlayici); return; }
      const k = bitis - Date.now(), s = el.querySelector("#sayac");
      if (s) { s.querySelector("b").textContent = sureYaz(k); s.classList.toggle("az", k <= 300000); }
      if (k <= 0) { clearInterval(zamanlayici); if (!bitti) { bitti = true; olcer.durdur(); teslim(true); } return; }
      if (k <= 300000 && !uyarildi) { uyarildi = true; toast(`Son ${Math.ceil(k / 60000)} dakika! İşaretlerini kontrol et.`, 4000); }
    };
    zamanlayici = setInterval(tik, 1000);
    tik();
  }
}

// ---------------- Sonuç ----------------
async function sonucCiz(el, ctx, o, satir, liste, KZ, geri) {
  // Teslimde yanlış ve boşlar deftere kendiliğinden düşer; burada yalnız durumu gösteriyoruz
  const defter = await ctx.api.defter({ ogrenci_id: ctx.ben.id }).catch(() => []);
  if (!ctx.gecerli()) return;
  const defterde = new Set(defter.map(f => f.soru_id).filter(Boolean));
  const sonuc = s => { const d = satir.anahtar && satir.anahtar[s.id], v = satir.cevaplar[s.id]; return !d ? null : !v ? "b" : v === d ? "d" : "y"; };
  const yanlisVar = liste.some(s => ["y", "b"].includes(sonuc(s)));
  if (filtre.yalnizYanlis === null) filtre.yalnizYanlis = yanlisVar;
  const sureHtml = sureBolumu(ctx, o, satir, liste, sonuc);
  const bolumHtml = bolumTablosu(o, satir, liste, KZ, sureBirlestir(satir.sureler, sureOku(ctx.ben.id, o.id)));
  const ciz = () => {
    const gos = liste.map((s, i) => ({ s, i, r: sonuc(s) })).filter(x => !filtre.yalnizYanlis || x.r === "y" || x.r === "b");
    const n = (satir.dogru || 0) + (satir.yanlis || 0) + (satir.bos || 0);
    const yb = liste.filter(s => ["y", "b"].includes(sonuc(s)));
    const eksik = yb.filter(s => !defterde.has(s.id)).length;
    let alt;
    if (o.tur === "deneme") {
      const A = odevAnalizi(defter, o, satir);
      alt = `<span class="small">${yb.length ? `${yb.length - eksik} yanlış/boş sorun soru defterine düştü ✓` : "Yanlışın ya da boşun yok. Tebrikler! 🎉"}</span>
        ${A.liste.length ? `<div class="row-gap">${A.tamam ? `<a class="btn ghost sm" href="#/deneme?odev=${encodeURIComponent(o.id)}">Analizi gör</a>` : `<a class="btn sm" href="#/deneme?odev=${encodeURIComponent(o.id)}">Analiz et · ${analizDk(A.eksik)} dk</a>`}<a class="btn ghost sm" href="#/defter">Soru defterim</a></div>` : ""}`;
    } else alt = `<span class="small">${yb.length ? `Yanlış ve boşların soru defterine düştü ✓ Önce kendin yeniden çöz, çözemezsen hocana sor.` : "Yanlışın ya da boşun yok. Tebrikler! 🎉"}</span>`;
    el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${geri}<h1>${esc(o.ad)}</h1></div></div>
      <div class="result"><span class="small">Teslim: ${trTarih(satir.teslim)}</span><span class="big">${o.tur === "deneme" ? f2(odevNeti(satir)) + " net" : n ? "%" + Math.round(satir.dogru / n * 100) : "–"}</span>
        <div class="tiles">${kutucuk("Doğru", satir.dogru)}${kutucuk("Yanlış", satir.yanlis)}${kutucuk("Boş", satir.bos)}</div>
        ${alt}</div>
      ${bolumHtml}
      ${sureHtml}
      <div class="panel"><div class="bar"><h2>Sorular</h2><div class="chips"><button class="chip" data-f="1" aria-pressed="${filtre.yalnizYanlis}">Yanlış ve boşlar</button><button class="chip" data-f="0" aria-pressed="${!filtre.yalnizYanlis}">Hepsi</button></div></div>
        ${gos.length ? `<div class="sqlist">${gos.map(({ s, i, r }) => {
          const [ra, rr] = SONUC_AD[r] || ["Sayılmadı", "n"], v = satir.cevaplar[s.id], d = satir.anahtar && satir.anahtar[s.id], k = KZ[s.kazanim_id];
          return `<div class="sq ${r === "d" ? "anladim" : r === "y" ? "cozemedim" : "yeniden"}">
            <div class="h"><b class="small">Soru ${i + 1}${s.konu ? " · " + esc(s.konu) : ""}</b>${pill(ra, rr)}</div>
            ${soruKirp(s, { alt: `Soru ${i + 1}` })}
            <div class="row-gap small"><span>Senin cevabın: <b>${v ? esc(v) : "boş"}</b></span><span>Doğru cevap: <b>${esc(d || "–")}</b></span>${k ? `<span class="pill n">${esc(kazanimAdi(k))}</span>` : ""}</div>
            <div class="bar">${s.video ? `<a class="small vlink" href="${esc(s.video)}" target="_blank" rel="noopener noreferrer">▶ Çözüm videosu</a>` : `<span></span>`}
              ${r === "y" || r === "b" ? (defterde.has(s.id) ? `<a class="btn ghost sm defterde" href="#/defter">Defterde ✓</a>` : `<button class="btn sm ghost" data-defter="${esc(s.id)}" title="Bu soru defterine düşmemiş">Deftere ekle</button>`) : ""}</div></div>`;
        }).join("")}</div>` : bos("Yanlışın ya da boşun yok. Tebrikler!")}
      </div>`;
    soruBuyutBagla(el, liste);
    el.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { filtre.yalnizYanlis = b.dataset.f === "1"; ciz(); });
    el.querySelectorAll("[data-defter]").forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { await ctx.api.odevDeftereEkle(o.id, b.dataset.defter); defterde.add(b.dataset.defter); toast("Soru defterine eklendi."); ciz(); }
      catch (e) { toast(e.message); b.disabled = false; }
    });
  };
  ciz();
}

// ---- Bölüm sonuçları ----
// plan.bolumler varsa onlar (soru_idler yoksa sırayla adet kadar); yoksa ders + kazanım sınıfına göre gruplar.
// liste (soru kayıtları) yoksa yalnız plan kullanılır. → [{ad, ids}]
function bolumAyir(o, liste, KZ = {}) {
  const tum = o.soru_idler || [];
  const pb = o.plan && Array.isArray(o.plan.bolumler) ? o.plan.bolumler : [];
  if (pb.length) {
    const var_ = new Set(tum), kullan = new Set();
    let i = 0;
    const r = pb.map((b, j) => {
      const adet = Math.max(0, Number(b.adet) || 0);
      const ids = (Array.isArray(b.soru_idler) && b.soru_idler.length ? b.soru_idler : tum.slice(i, i + adet)).filter(id => var_.has(id) && !kullan.has(id));
      i += adet || ids.length;
      ids.forEach(id => kullan.add(id));
      const ad = b.ad || [(b.dersler || []).map(dersAdi).join(" + "), b.sinif ? b.sinif + ". sınıf" : ""].filter(Boolean).join(" · ") || `Bölüm ${j + 1}`;
      return { ad, ids };
    });
    const kalan = tum.filter(id => !kullan.has(id));
    if (kalan.length) r.push({ ad: "Diğer", ids: kalan });
    return r.filter(b => b.ids.length);
  }
  if (!liste) return [];
  const g = new Map();
  for (const s of liste) {
    const k = KZ[s.kazanim_id], sin = k && k.sinif;
    const key = (s.ders || "") + "|" + (sin || s.sinav || "");
    if (!g.has(key)) g.set(key, { ad: dersAdi(s.ders) + (sin ? ` · ${sin}. sınıf` : s.sinav ? " · " + s.sinav : ""), ids: [] });
    g.get(key).ids.push(s.id);
  }
  return g.size > 1 ? [...g.values()] : [];
}
const f2 = x => (Math.round(x * 100) / 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
function bolumSay(b, satir, sureler = {}) {
  const r = { ad: b.ad, d: 0, y: 0, b: 0, sn: 0, n: b.ids.length };
  const a = satir.anahtar || {}, c = satir.cevaplar || {};
  for (const id of b.ids) {
    r.sn += sureler[id] || 0;
    if (!a[id]) continue; else if (!c[id]) r.b++; else if (c[id] === a[id]) r.d++; else r.y++;
  }
  r.net = r.d - r.y / 4;
  return r;
}
// Liste satırı için kısa özet: "TYT Matematik 15,5 · Fizik 6,25"
function bolumOzeti(o, satir) {
  if (!satir.anahtar) return "";
  const l = bolumAyir(o, null).map(b => bolumSay(b, satir));
  return l.length > 1 ? l.map(r => `${esc(r.ad)} <b>${f2(r.net)}</b>`).join(" · ") : "";
}
function bolumTablosu(o, satir, liste, KZ, sureler) {
  const l = bolumAyir(o, liste, KZ).map(b => bolumSay(b, satir, sureler));
  if (l.length < 2) return "";
  const sureVar = l.some(r => r.sn > 0);
  const t = l.reduce((a, r) => ({ d: a.d + r.d, y: a.y + r.y, b: a.b + r.b, sn: a.sn + r.sn }), { d: 0, y: 0, b: 0, sn: 0 });
  return `<div class="panel odev-bolum"><div class="bar"><h2>Bölümler</h2><span class="small muted">Net = D − Y/4</span></div>
    <div class="scroll"><table><thead><tr><th>Bölüm</th><th class="num">D</th><th class="num">Y</th><th class="num">B</th><th class="num">Net</th>${sureVar ? `<th class="num">Süre</th>` : ""}</tr></thead><tbody>
    ${l.map(r => `<tr><td>${esc(r.ad)} <span class="muted small">${r.n}</span></td><td class="num">${r.d}</td><td class="num">${r.y}</td><td class="num">${r.b}</td><td class="num"><b>${f2(r.net)}</b></td>${sureVar ? `<td class="num">${r.sn ? sureMetni(r.sn) : "–"}</td>` : ""}</tr>`).join("")}
    <tr class="toplam"><td><b>Toplam</b></td><td class="num">${t.d}</td><td class="num">${t.y}</td><td class="num">${t.b}</td><td class="num"><b>${f2(t.d - t.y / 4)}</b></td>${sureVar ? `<td class="num">${sureMetni(t.sn)}</td>` : ""}</tr></tbody></table></div></div>`;
}

// Teslimden sonra: süre özeti (toplam, ortalama, en uzun 3 soru, ÖSYM temposu)
function sureBolumu(ctx, o, satir, liste, sonuc) {
  const oid = ctx.ben.id, yerel = sureOku(oid, o.id);
  const sureler = sureBirlestir(satir.sureler, yerel);
  // Telefonda kalan ama sunucuya ulaşmamış süre varsa sessizce yeniden dene
  const eksik = Object.keys(yerel).some(k => (yerel[k] || 0) > ((satir.sureler || {})[k] || 0));
  if (Object.keys(yerel).length) {
    if (!eksik) sureSilYerel(oid, o.id);
    else if (ctx.ben.rol === "ogrenci") Promise.resolve().then(() => ctx.api.odevSureKaydet(o.id, sureler)).then(() => sureSilYerel(oid, o.id)).catch(() => {});
  }
  const toplam = liste.reduce((t, s) => t + (sureler[s.id] || 0), 0);
  if (!toplam) return "";
  const n = liste.length, ort = toplam / n / 60;
  const tyt = liste.filter(s => String(s.sinav || "TYT").toUpperCase() !== "AYT").length;
  const ref = liste.reduce((t, s) => t + (String(s.sinav || "TYT").toUpperCase() === "AYT" ? OSYM_TEMPO.AYT : OSYM_TEMPO.TYT), 0) / n;
  const refAd = tyt === n ? "TYT (165 dk / 120 soru)" : tyt === 0 ? "AYT (180 dk / 160 soru)" : "TYT ve AYT karışık";
  const oran = ort / ref;
  const tempo = oran <= 1 ? ["ÖSYM temposundasın. Böyle devam! 👏", "g"]
    : oran <= 1.25 ? ["Tempoya yakınsın; biraz hızlanman yeter.", "m"]
    : ["Tempo yavaş. Takıldığın soruyu işaretleyip geç, sona bırak.", "b"];
  const enUzun = liste.map((s, i) => ({ s, i, sn: sureler[s.id] || 0, r: sonuc(s) })).filter(x => x.sn > 0).sort((a, b) => b.sn - a.sn).slice(0, 3);
  return `<div class="panel odev-sure"><div class="bar"><h2>Süren</h2><span class="small muted">Sayfa açıkken geçen süre</span></div>
    <div class="tiles">${kutucuk("Toplam", sureMetni(toplam), "", "flat")}${kutucuk("Soru başına", dk2(ort) + " dk", "ortalama", "flat")}</div>
    <div class="callout small odev-tempo ${tempo[1]}"><span>ÖSYM temposu, ${refAd}: ≈ <b>${dk2(ref)} dk/soru</b>, senin ortalaman <b>${dk2(ort)} dk/soru</b>. ${tempo[0]}</span></div>
    ${enUzun.length ? `<b class="small">En uzun süren sorular</b><div class="odev-yavas">${enUzun.map(x => { const [ra, rr] = SONUC_AD[x.r] || ["Sayılmadı", "n"];
      return `<div class="bar"><span class="small">Soru ${x.i + 1}${x.s.konu ? ` <span class="muted">· ${esc(x.s.konu)}</span>` : ""}</span><span class="row-gap"><b class="small">${sureMetni(x.sn)}</b>${pill(ra, rr)}</span></div>`; }).join("")}</div>` : ""}
  </div>`;
}