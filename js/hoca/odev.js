// Soru bankası ve ödevler: ÖSYM çıkmış soruları süz, seç, ödev yap; ödev sonuçlarını öğrenci,
// soru ve kazanım bazında gör. Mesul (ctx.salt) yalnız görür: seçim ve ödev düğmeleri gizli.
import { esc, trTarih, dersAdi, sirala, bugun, gunEkle, DERSLER } from "../core/util.js";
import { basariRengi, kazanimBasarisi, ESIK } from "../core/net.js";
import { toast, pencere, onayla, bos, pill, yukleniyor, $, $$ } from "../core/ui.js";
import { yonlen, adres } from "../core/router.js";
import { soruKirp, soruBuyutBagla } from "../lib/soruGorsel.js";
import { sinifVerisi, sayfaBaslik, secenekler } from "./ortak.js";
import { konuGruplari, konuIlgili, konuAnahtari, buAy, AYT_DERS } from "./yol.js";

// hedefOdev: {id, ad, soru_idler} — bankadan seçilen sorular yeni ödev yerine bu ödeve eklenir
const S = { sinif: "911", kaynak: "", ders: "mat", konu: "", kaz: "", zorluk: "", verilmemis: false, baglam: false, adet: 20, secili: [], hedefOdev: null, oncekiSecili: null };
const SORU_ONBELLEK = new Map(); // "mat" → [soru] (TYT + AYT)
// Sınıf süzgeci: soru, kazanımının Maarif sınıfına göre. "911" = 12. sınıfa geçene kadar görülenler.
const SINIFLAR = [["911", "9–10–11. sınıf"], ["9", "9. sınıf"], ["10", "10. sınıf"], ["11", "11. sınıf"], ["12", "12. sınıf"], ["hepsi", "Hepsi (9–12)"]];
const sinifUyar = (k, f) => f === "hepsi" ? true : !!k && (f === "911" ? k.sinif >= 9 && k.sinif <= 11 : k.sinif === Number(f));
const KAYNAKLAR = [["", "Hepsi"], ["osym-cikmis", "ÖSYM çıkmış"], ["mebi-tarama", "MEB tarama testi"], ["yayinevi", "Yayınevi kitapları"]];
const KAYNAK_AD = { "osym-cikmis": "ÖSYM", "mebi-tarama": "MEB tarama", "yayinevi": "Yayınevi" };
let KAZ = null;
const kazAdi = k => k ? k.konu + (k.alt ? " · " + k.alt : "") : "";
const yuzde = (d, n) => n ? Math.round(d / n * 100) : null;
const DURUM = { acik: ["Açık", "g"], kapali: ["Kapalı", "a"] };
// Zorluk: 1 kolay · 2 orta · 3 zor · null girilmemiş (yapay zekâ tahmini; hoca değiştirebilir)
const ZORLUK = { 1: "Kolay", 2: "Orta", 3: "Zor" };
const ZORLUKLAR = [["", "Hepsi"], ["1", "Kolay"], ["2", "Orta"], ["3", "Zor"], ["yok", "Girilmemiş"]];
const zorlukUyar = (s, f) => !f || (f === "yok" ? !s.zorluk : String(s.zorluk || "") === f);
const denemeEtiketi = o => `Deneme · ${Number(o.sure_dk) || 40} dk`;
const konuAdi = (s, kaz) => (kaz[s.kazanim_id] ? kaz[s.kazanim_id].sinif + ". sınıf · " + kaz[s.kazanim_id].konu : s.konu) || "";
const karistir = l => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Bir dersin bütün soruları (önbellekli)
async function dersSorulari(api, ders) {
  if (!SORU_ONBELLEK.has(ders)) SORU_ONBELLEK.set(ders, await api.sorular({ ders }));
  return SORU_ONBELLEK.get(ders);
}

// Kartta zorluk: hoca için dokununca Kolay → Orta → Zor → Kolay döner
function zorlukDugme(s, salt = false) {
  const ad = ZORLUK[s.zorluk];
  if (salt) return ad ? `<span class="zor-pill z${s.zorluk}">${ad}</span>` : "";
  return `<button type="button" class="zor-pill z${s.zorluk || 0}" data-zor="${esc(s.id)}" title="Zorluğu değiştir: dokun">${ad || "Zorluk ?"}</button>`;
}
function zorlukGoster(b, z) { b.className = `zor-pill z${z || 0}`; b.textContent = ZORLUK[z] || "Zorluk ?"; }

async function kazanimHaritasi(api) {
  if (!KAZ) KAZ = Object.fromEntries((await api.kazanimlar({})).map(k => [k.id, k]));
  return KAZ;
}

// Bir sorunun kazanımını değiştir (yalnız hoca). Kaydedince bütün önbellek kopyaları güncellenir, sonra() çağrılır.
async function kazanimPenceresi(ctx, s, sonra) {
  const kaz = await kazanimHaritasi(ctx.api);
  let l = Object.values(kaz).filter(k => k.ders === s.ders);
  if (!l.length) l = Object.values(kaz);
  l = [...l].sort((a, b) => (a.sinif || 0) - (b.sinif || 0)); // dosya sırası (müfredat) sınıf içinde korunur
  const gruplar = new Map();
  for (const k of l) { const g = `${k.sinif}. sınıf · ${k.konu}`; if (!gruplar.has(g)) gruplar.set(g, []); gruplar.get(g).push(k); }
  const simdiki = s.kazanim_id || "";
  const bilinmeyen = simdiki && !l.some(k => k.id === simdiki);
  pencere(`<h2>Kazanımı değiştir</h2>
    <p class="small muted">${esc(dersAdi(s.ders))} · ${esc(s.konu || "Soru")}${s.yil ? " · " + esc(s.yil) : ""}</p>
    <label class="f">Kazanım<select id="kzsec">
      <option value="" ${simdiki ? "" : "selected"}>Kazanım yok</option>
      ${bilinmeyen ? `<option value="${esc(simdiki)}" selected>${esc(simdiki)} (listede yok)</option>` : ""}
      ${[...gruplar].map(([g, ks]) => `<optgroup label="${esc(g)}">${ks.map(k => `<option value="${esc(k.id)}" ${k.id === simdiki ? "selected" : ""}>${esc(`${k.sinif}. sınıf · ${k.konu} · ${k.alt || "genel"}`)}</option>`).join("")}</optgroup>`).join("")}
    </select></label>
    <div class="row-gap" style="justify-content:flex-end"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>Kaydet</button></div>`, (p, kapat) => {
    $("[data-v]", p).onclick = kapat;
    $("[data-y]", p).onclick = async e => {
      const yeni = $("#kzsec", p).value || null;
      if (yeni === (s.kazanim_id || null)) { kapat(); return; }
      e.target.disabled = true;
      try {
        await ctx.api.soruKazanimKaydet(s.id, yeni);
        s.kazanim_id = yeni;
        for (const liste of SORU_ONBELLEK.values()) for (const x of liste) if (x.id === s.id) x.kazanim_id = yeni;
        kapat(); toast("Kazanım kaydedildi."); if (sonra) sonra();
      } catch (err) { toast("Kazanım kaydedilemedi: " + err.message); e.target.disabled = false; }
    };
  });
}

// "Soru ekle" kipinden çık: önceki seçimi geri koy, ödeve dön
function hedeftenCik() {
  const h = S.hedefOdev;
  S.secili = S.oncekiSecili || []; S.oncekiSecili = null; S.hedefOdev = null;
  if (h) yonlen("odev-detay", { id: h.id });
}

// Seçili soruları hedef ödeve ekle (kimse teslim etmediyse)
async function hedefeEkle(ctx) {
  const { api } = ctx, h = S.hedefOdev;
  const [o, satir] = await Promise.all([api.odev(h.id), api.odevOgrencileri({ odev_id: h.id })]);
  if (!o) { toast("Ödev bulunamadı."); S.hedefOdev = null; S.secili = S.oncekiSecili || []; S.oncekiSecili = null; yonlen("odev", { sekme: "odevler" }); return; }
  if (satir.some(s => s.teslim)) { toast("Bu ödevi teslim eden öğrenci var; artık soru eklenemez."); hedeftenCik(); return; }
  const eski = o.soru_idler || [], yeni = S.secili.filter(id => !eski.includes(id));
  if (yeni.length) { await api.odevKaydet({ id: o.id, soru_idler: [...eski, ...yeni] }); toast(`${yeni.length} soru ödeve eklendi.`); }
  hedeftenCik();
}

// AYT fen dersleri Sayısal, AYT edebiyat/tarih/coğrafya Eşit Ağırlık öğrencilerine; gerisi herkese
function uygunAlan(sorular) {
  const ayt = sorular.filter(s => s.sinav === "AYT");
  if (!sorular.length || ayt.length < sorular.length) return null;
  if (ayt.every(s => ["fiz", "kim", "bio"].includes(s.ders))) return "SAY";
  if (ayt.every(s => ["edb", "tar", "cog"].includes(s.ders))) return "EA";
  return null;
}

// Bir ödevin teslim satırından soru sonucu: "d" | "y" | "b" | null (anahtarsız)
function soruSonucu(satir, id, anahtar) {
  const dogru = (satir.anahtar && satir.anahtar[id]) || anahtar[id] || null;
  if (!dogru) return null;
  const v = satir.cevaplar ? satir.cevaplar[id] : null;
  return !v ? "b" : v === dogru ? "d" : "y";
}

const sekmeler = (aktif, ctx) => `<div class="chips" role="tablist">
  <a class="chip" role="tab" href="${adres("odev", { sekme: "banka" })}" aria-pressed="${aktif === "banka"}">Soru bankası</a>
  <a class="chip" role="tab" href="${adres("odev", { sekme: "odevler" })}" aria-pressed="${aktif === "odevler"}">Ödevler</a></div>`;

export async function odevEkrani(el, params, ctx) {
  const sekme = params.sekme || (ctx.salt ? "odevler" : "banka");
  if (sekme === "odevler") return odevlerSekmesi(el, ctx);
  return bankaSekmesi(el, ctx);
}

// ======================= Soru bankası =======================
async function bankaSekmesi(el, ctx) {
  const { api } = ctx;
  const [kaz, odevler] = await Promise.all([kazanimHaritasi(api), api.odevler()]);
  if (!SORU_ONBELLEK.has(S.ders)) el.innerHTML = sayfaBaslik("Soru bankası") + yukleniyor("Sorular yükleniyor…");
  const dersin = await dersSorulari(api, S.ders);
  if (!ctx.gecerli()) return;
  const tum = dersin.filter(s => sinifUyar(kaz[s.kazanim_id], S.sinif) && (!S.kaynak || s.kaynak === S.kaynak));
  const konuOf = s => konuAdi(s, kaz);
  const verilen = {};
  for (const o of odevler) for (const id of o.soru_idler || []) verilen[id] = (verilen[id] || 0) + 1;
  const konular = sirala([...new Set(tum.map(konuOf).filter(Boolean))], k => k.replace(/^(\d)\./, "0$1."));
  if (S.konu && !konular.includes(S.konu)) S.konu = "";
  const konuluk = tum.filter(s => !S.konu || konuOf(s) === S.konu);
  const kazIdler = [...new Set(konuluk.map(s => s.kazanim_id || "__yok"))];
  if (S.kaz && !kazIdler.includes(S.kaz)) S.kaz = "";
  const liste = konuluk.filter(s => (!S.kaz || (s.kazanim_id || "__yok") === S.kaz) && zorlukUyar(s, S.zorluk) && (!S.baglam || s.baglam) && (!S.verilmemis || !verilen[s.id]));
  const gos = liste.slice(0, S.adet);
  const secSet = new Set(S.secili);
  const hedef = ctx.salt ? null : S.hedefOdev, hedefte = new Set(hedef ? hedef.soru_idler : []);
  const kart = s => {
    const k = kaz[s.kazanim_id];
    return `<div class="soru-kart${secSet.has(s.id) ? " secili" : ""}">
      <div class="bar"><label class="row-gap small">${ctx.salt ? "" : `<input type="checkbox" data-sec="${esc(s.id)}" ${secSet.has(s.id) ? "checked" : ""} ${hedefte.has(s.id) ? "disabled" : ""} aria-label="Soruyu seç">`}<b>${esc(s.konu || "Konu yok")}</b>${k ? `<span class="muted">${k.sinif}. sınıf</span>` : ""}<span class="muted">${esc(KAYNAK_AD[s.kaynak] || "")} ${esc(s.sinav)}</span>${s.yil ? `<span class="muted">${esc(s.yil)}</span>` : ""}${s.baglam ? `<span class="muted">Bağlam temelli</span>` : ""}</label>
        <span class="row-gap kart-sag">${zorlukDugme(s, ctx.salt)}${hedefte.has(s.id) ? pill("Bu ödevde", "g") : verilen[s.id] ? pill(verilen[s.id] + " ödevde", "n") : ""}</span></div>
      ${soruKirp(s, { alt: `${s.konu || "Soru"} ${s.sira || ""}` })}
      <span class="small muted">${k ? esc(k.sinif + ". sınıf · " + kazAdi(k)) : s.kazanim_id ? esc(s.kazanim_id) : "Kazanım girilmemiş"}${s.kitap ? " · " + esc(s.kitap) + (s.sira ? " #" + esc(s.sira) : "") : ""}${ctx.salt ? "" : ` <button type="button" class="kaz-link" data-kazd="${esc(s.id)}">Kazanımı değiştir</button>`}</span></div>`;
  };
  el.innerHTML = sayfaBaslik("Soru bankası", ctx.salt || hedef ? "" : `<button class="btn" id="denemeYap">Deneme oluştur</button>`) + `
    ${sekmeler("banka", ctx)}
    ${hedef ? `<div class="hedef-bant"><span>«<b>${esc(hedef.ad)}</b>» ödevine soru ekliyorsun. Soruları seç, sonra “Bitir”e bas.</span><span class="row-gap"><button class="btn sm" id="hedefBitir">Bitir</button><button class="btn ghost sm" id="hedefVazgec">Vazgeç</button></span></div>` : ""}
    <div class="panel">
      <div class="filters">
        <label class="f">Sınıf<select id="fsinif">${secenekler(SINIFLAR, S.sinif)}</select></label>
        <label class="f">Kaynak<select id="fkaynak">${secenekler(KAYNAKLAR, S.kaynak)}</select></label>
        <label class="f">Ders<select id="fders">${secenekler(Object.entries(DERSLER).map(([k, v]) => [k, v.ad]), S.ders)}</select></label>
        <label class="f">Konu<select id="fkonu"><option value="">Bütün konular (${konular.length})</option>${secenekler(konular.map(k => [k, k]), S.konu)}</select></label>
        <label class="f">Kazanım<select id="fkaz"><option value="">Bütün kazanımlar</option>${secenekler(sirala(kazIdler, id => id === "__yok" ? "zzz" : kazAdi(kaz[id]) || id).map(id => [id, id === "__yok" ? "Kazanımı girilmemiş" : kaz[id] ? kaz[id].sinif + ". sınıf · " + kazAdi(kaz[id]) : id]), S.kaz)}</select></label>
        <label class="f">Zorluk<select id="fzor">${secenekler(ZORLUKLAR, S.zorluk)}</select></label>
        <label class="row-gap small"><input type="checkbox" id="fbag" ${S.baglam ? "checked" : ""}> Yalnız bağlam temelli</label>
        <label class="row-gap small"><input type="checkbox" id="fver" ${S.verilmemis ? "checked" : ""}> Henüz ödev verilmemiş</label>
      </div>
      <div class="bar"><span class="small muted">${liste.length} soru${tum.length !== liste.length ? ` (bu sınıf ve derste ${tum.length})` : ""}. Görsele dokunursan büyür.</span>
        ${ctx.salt || !gos.length ? "" : `<button class="btn ghost sm" id="gorSec">Görünenleri seç</button>`}</div>
      ${gos.length ? `<div class="soru-liste">${gos.map(kart).join("")}</div>` : bos(tum.length ? "Bu süzgeçte soru yok." : "Bu ders ve sınıfta soru bankasında soru yok.")}
      ${liste.length > gos.length ? `<div class="bar"><span class="small muted">${liste.length} sorudan ${gos.length} tanesi gösteriliyor.</span><button class="btn ghost sm" id="daha">20 tane daha</button></div>` : ""}
      ${ctx.salt ? "" : `<div class="gonder-cubugu bar"><span id="secSay" class="small"></span><div class="row-gap"><button class="btn ghost sm" id="temizle">Seçimi temizle</button><button class="btn" id="odevYap">${hedef ? "Ödeve ekle" : "Ödev yap"}</button></div></div>`}
    </div>`;
  const tekrar = () => bankaSekmesi(el, ctx);
  const sifirla = () => { S.adet = 20; tekrar(); };
  $("#fsinif", el).onchange = e => { S.sinif = e.target.value; S.konu = ""; S.kaz = ""; sifirla(); };
  $("#fkaynak", el).onchange = e => { S.kaynak = e.target.value; S.konu = ""; S.kaz = ""; sifirla(); };
  $("#fders", el).onchange = e => { S.ders = e.target.value; S.konu = ""; S.kaz = ""; sifirla(); };
  $("#fkonu", el).onchange = e => { S.konu = e.target.value; S.kaz = ""; sifirla(); };
  $("#fkaz", el).onchange = e => { S.kaz = e.target.value; sifirla(); };
  $("#fver", el).onchange = e => { S.verilmemis = e.target.checked; sifirla(); };
  $("#fbag", el).onchange = e => { S.baglam = e.target.checked; sifirla(); };
  $("#fzor", el).onchange = e => { S.zorluk = e.target.value; sifirla(); };
  const dh = $("#daha", el); if (dh) dh.onclick = () => { S.adet += 20; tekrar(); };
  soruBuyutBagla(el, gos);
  if (ctx.salt) return;
  const dy = $("#denemeYap", el); if (dy) dy.onclick = () => denemePenceresi(ctx);
  $$("[data-kazd]", el).forEach(b => b.onclick = () => { const s = dersin.find(x => x.id === b.dataset.kazd); if (s) kazanimPenceresi(ctx, s, () => { if (ctx.gecerli()) tekrar(); }); });
  const ekleIs = e => { if (e) e.target.disabled = true; hedefeEkle(ctx).catch(err => { toast(err.message); if (e) e.target.disabled = false; }); };
  if (hedef) {
    $("#hedefBitir", el).onclick = e => S.secili.length ? ekleIs(e) : hedeftenCik();
    $("#hedefVazgec", el).onclick = hedeftenCik;
  }
  $$("[data-zor]", el).forEach(b => b.onclick = async () => {
    const id = b.dataset.zor, s = dersin.find(x => x.id === id); if (!s) return;
    const eski = s.zorluk || null, yeni = eski ? (eski % 3) + 1 : 1;
    const yaz = z => { for (const l of SORU_ONBELLEK.values()) for (const x of l) if (x.id === id) x.zorluk = z; zorlukGoster(b, z); };
    yaz(yeni);
    try { await api.soruZorlukKaydet(id, yeni); } catch (err) { yaz(eski); toast("Zorluk kaydedilemedi: " + err.message); }
  });
  const sayYaz = () => {
    $("#secSay", el).textContent = S.secili.length ? `${S.secili.length} soru seçildi` : "Soru seçilmedi";
    $("#odevYap", el).disabled = !S.secili.length; $("#temizle", el).disabled = !S.secili.length;
  };
  const secimDegis = (id, secili) => {
    const i = S.secili.indexOf(id);
    if (secili && i < 0) S.secili.push(id); else if (!secili && i >= 0) S.secili.splice(i, 1);
    const k = $(`[data-sec="${CSS.escape(id)}"]`, el); if (k) { k.checked = secili; k.closest(".soru-kart").classList.toggle("secili", secili); }
  };
  $$("[data-sec]", el).forEach(c => c.onchange = () => { secimDegis(c.dataset.sec, c.checked); sayYaz(); });
  const gs = $("#gorSec", el); if (gs) gs.onclick = () => { for (const s of gos) if (!hedefte.has(s.id)) secimDegis(s.id, true); sayYaz(); };
  $("#temizle", el).onclick = () => { for (const id of [...S.secili]) secimDegis(id, false); S.secili = []; sayYaz(); };
  $("#odevYap", el).onclick = e => hedef ? ekleIs(e) : odevPenceresi(ctx);
  sayYaz();
}

// deneme: null (seçili sorulardan ödev) ya da {sorular, ad, sure_dk, notlar} (Deneme oluştur'dan)
// on: önceden doldurulacak alanlar {ad, aciklama, son, notlar[], sorular[]} (ör. Cuma testi; sorular verilirse seçim yerine onlar)
async function odevPenceresi(ctx, deneme = null, on = {}) {
  const { api } = ctx;
  let V, sirali;
  if (deneme) { V = await sinifVerisi(api); sirali = deneme.sorular; }
  else if (on.sorular) { V = await sinifVerisi(api); sirali = on.sorular; }
  else {
    let secilen; [V, secilen] = await Promise.all([sinifVerisi(api), api.sorular({ idler: S.secili })]);
    const sm = Object.fromEntries(secilen.map(s => [s.id, s]));
    sirali = S.secili.map(id => sm[id]).filter(Boolean);
  }
  if (!sirali.length) { toast("Seçili soru bulunamadı."); return; }
  const alan = uygunAlan(sirali);
  const dersler = [...new Set(sirali.map(s => s.ders))], konular = [...new Set(sirali.map(s => s.konu).filter(Boolean))];
  const onerilen = on.ad ? on.ad : deneme ? deneme.ad : `${dersler.map(dersAdi).join(" + ")} · ${konular.length === 1 ? konular[0] : "karma"} · ${trTarih(bugun())}`;
  const zs = [1, 2, 3].map(z => [z, sirali.filter(s => s.zorluk === z).length]).filter(([, n]) => n);
  pencere(`<h2>${deneme ? "Denemeyi ver" : "Ödev yap"}</h2>
    ${deneme ? `<p class="small">${pill(denemeEtiketi(deneme), "a")} <b>${sirali.length} soru</b> <span class="muted">${dersler.map(d => `${dersAdi(d)} ${sirali.filter(s => s.ders === d).length}`).join(" · ")}${zs.length ? " — " + zs.map(([z, n]) => `${n} ${ZORLUK[z].toLocaleLowerCase("tr")}`).join(", ") : ""}</span></p>
      ${deneme.notlar.length ? `<div class="deneme-not small">${deneme.notlar.map(n => `<p>${esc(n)}</p>`).join("")}</div>` : ""}
      <p class="small muted">Öğrenci “Başla”ya basınca süre başlar; süre bitince otomatik teslim edilir.</p>`
    : `<p class="small muted">${sirali.length} soru, seçtiğin sırayla. ${alan ? `Bu sorular ${alan === "SAY" ? "Sayısal" : "Eşit Ağırlık"} öğrencilerine uygun; onlar işaretli.` : ""}</p>`}
    ${on.notlar && on.notlar.length ? `<div class="deneme-not small">${on.notlar.map(n => `<p>${esc(n)}</p>`).join("")}</div>` : ""}
    <label class="f">${deneme ? "Deneme adı" : "Ödev adı"}<input type="text" id="oad" maxlength="100" value="${esc(onerilen)}"></label>
    <label class="f">Açıklama (isteğe bağlı)<textarea id="oacik" maxlength="400" placeholder="Ör. Cuma etüdünde çöz, takıldığını deftere ekle.">${esc(on.aciklama || "")}</textarea></label>
    <label class="f">Son tarih (isteğe bağlı)<input type="date" id="oson" min="${bugun()}" value="${esc(on.son || "")}"></label>
    <div class="f small"><b>Öğrenciler</b><div class="ogr-sec">${V.ogrenciler.map(o => `<label class="row-gap"><input type="checkbox" data-ogr="${esc(o.id)}" ${!alan || o.alan === alan ? "checked" : ""}> ${esc(o.ad)} <span class="muted">(${esc(o.alan || "–")})</span></label>`).join("")}</div></div>
    <label class="row-gap small"><input type="checkbox" id="obildir" checked> Öğrencilere bildirim gönder</label>
    <div class="row-gap" style="justify-content:flex-end">${deneme ? `<button class="btn ghost" data-g>‹ Geri</button>` : ""}<button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>${deneme ? "Denemeyi ver" : "Ödevi ver"}</button></div>`, (p, kapat) => {
    $("[data-v]", p).onclick = kapat;
    const g = $("[data-g]", p); if (g) g.onclick = () => { kapat(); denemePenceresi(ctx); };
    $("[data-y]", p).onclick = async e => {
      const ad = $("#oad", p).value.trim();
      const ogrIdler = $$("[data-ogr]", p).filter(c => c.checked).map(c => c.dataset.ogr);
      if (!ad) { toast("Ödev adını yazın."); return; }
      if (!ogrIdler.length) { toast("En az bir öğrenci seçin."); return; }
      e.target.disabled = true;
      try {
        const kayit = { ad, aciklama: $("#oacik", p).value.trim() || null, son_tarih: $("#oson", p).value || null, durum: "acik", soru_idler: sirali.map(s => s.id), ogrenci_idler: ogrIdler };
        if (deneme) Object.assign(kayit, { tur: "deneme", sure_dk: deneme.sure_dk });
        const o = await api.odevKaydet(kayit);
        if ($("#obildir", p).checked) {
          const b = deneme
            ? { baslik: "Yeni deneme: " + o.ad, metin: `${sirali.length} soru, ${deneme.sure_dk} dakika${o.son_tarih ? `, son gün ${trTarih(o.son_tarih)}` : ""}. “Ödevlerim” sayfasından aç; “Başla”ya basınca süre başlar.` }
            : { baslik: "Yeni ödev: " + o.ad, metin: `${sirali.length} soruluk ödev verildi${o.son_tarih ? `, son gün ${trTarih(o.son_tarih)}` : ""}. “Ödevlerim” sayfasından çöz.` };
          try {
            if (ogrIdler.length === V.ogrenciler.length) await api.bildirimGonder({ ...b, alici_id: "*" });
            else for (const id of ogrIdler) await api.bildirimGonder({ ...b, alici_id: id });
          } catch (err) { toast("Ödev verildi ama bildirim gönderilemedi: " + err.message); }
        }
        if (!deneme && !on.sorular) S.secili = [];
        kapat(); toast(`${deneme ? "Deneme" : "Ödev"} ${ogrIdler.length} öğrenciye verildi.`);
        yonlen("odev-detay", { id: o.id });
      } catch (err) { toast(err.message); e.target.disabled = false; }
    };
  });
}

// ======================= Deneme oluştur =======================
// Ders ders kaç kolay / orta / zor soru istendiğini alır, bankadan rastgele seçer, sonra
// odevPenceresi ile (öğrenciler, son tarih) tur 'deneme' ve süreyle verir.
let DENEME = null; // son ayarlar: pencere kapanıp açılınca (ya da “Geri”) kalsın
const ZSIRA = { 1: [2, 0, 3], 2: [1, 3, 0], 3: [2, 0, 1] }; // bir zorlukta soru yetmezse bakılacak sıra (0 = girilmemiş)
const zad = z => z === 0 ? "zorluğu girilmemiş" : ZORLUK[z].toLocaleLowerCase("tr");

function denemeSec(D, havuz, verilen) {
  const sorular = [], notlar = []; let eskiSay = 0;
  for (const r of D.satirlar) {
    const n = { 1: r[1], 2: r[2], 3: r[3] };
    if (!(n[1] + n[2] + n[3])) continue;
    const h = havuz(r);
    if (!h.length) { notlar.push(`${dersAdi(r.ders)}: bu süzgeçte hiç soru yok; ${n[1] + n[2] + n[3]} soru eklenemedi.`); continue; }
    const kova = { 0: [], 1: [], 2: [], 3: [] };
    for (const s of karistir(h)) (kova[s.zorluk] || kova[0]).push(s);
    for (const z in kova) kova[z] = [...kova[z].filter(s => !verilen.has(s.id)), ...kova[z].filter(s => verilen.has(s.id))];
    const al = {};
    for (const z of [1, 2, 3]) al[z] = kova[z].splice(0, n[z]);
    for (const z of [1, 2, 3]) {
      const vardi = al[z].length; if (vardi === n[z]) continue;
      const ek = [];
      for (const y of ZSIRA[z]) { let k = 0; while (al[z].length < n[z] && kova[y].length) { al[z].push(kova[y].shift()); k++; } if (k) ek.push(`${k} ${zad(y)}`); }
      const kalan = n[z] - al[z].length;
      notlar.push(`${dersAdi(r.ders)}: ${n[z]} ${zad(z)} soru istendi, ${vardi} bulundu.${ek.length ? ` Yerine ${ek.join(", ")} soru kondu.` : ""}${kalan ? ` ${kalan} soru eksik kaldı.` : ""}`);
    }
    const dersin = [...al[1], ...al[2], ...al[3]];
    eskiSay += dersin.filter(s => verilen.has(s.id)).length;
    sorular.push(...dersin);
  }
  if (eskiSay) notlar.push(`${eskiSay} soru daha önce bir ödevde verilmişti (yeni soru yetmedi).`);
  return { sorular, notlar };
}

async function denemePenceresi(ctx) {
  const { api } = ctx;
  const [kaz, odevler] = await Promise.all([kazanimHaritasi(api), api.odevler()]);
  const verilen = new Set(odevler.flatMap(o => o.soru_idler || []));
  const D = DENEME || (DENEME = { ad: `Deneme · ${trTarih(bugun())}`, sure: 40, sinif: S.sinif, kaynak: S.kaynak, satirlar: [{ ders: S.ders, 1: 3, 2: 4, 3: 3, konu: "" }] });
  const havuz = (r, konusuz) => (SORU_ONBELLEK.get(r.ders) || []).filter(s => sinifUyar(kaz[s.kazanim_id], D.sinif) && (!D.kaynak || s.kaynak === D.kaynak) && (!D.baglam || s.baglam) && (konusuz || !r.konu || konuAdi(s, kaz) === r.konu));
  pencere(`<h2>Deneme oluştur</h2>
    <p class="small muted">Her ders için kaç kolay, orta, zor soru istediğini yaz. Sorular rastgele seçilir; daha önce ödevde verilmemiş sorular önce gelir.</p>
    <label class="f">Deneme adı<input type="text" id="dad" maxlength="100" value="${esc(D.ad)}"></label>
    <div class="filters">
      <label class="f">Süre (dakika)<input type="number" id="dsure" min="5" max="300" step="5" value="${D.sure}"></label>
      <label class="f">Sınıf<select id="dsinif">${secenekler(SINIFLAR, D.sinif)}</select></label>
      <label class="f">Kaynak<select id="dkaynak">${secenekler(KAYNAKLAR, D.kaynak)}</select></label>
      <label class="row-gap small"><input type="checkbox" id="dbag" ${D.baglam ? "checked" : ""}> Yalnız bağlam temelli</label>
    </div>
    <div id="dsatir" class="deneme-dersler"></div>
    <div class="row-gap"><select id="dyeni" aria-label="Eklenecek ders"></select><button class="btn ghost sm" id="dekle">+ Ders ekle</button></div>
    <p class="small" id="dtoplam"></p>
    <div class="row-gap" style="justify-content:flex-end"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>Soruları seç</button></div>`, (p, kapat) => {
    const toplam = () => D.satirlar.reduce((a, r) => a + r[1] + r[2] + r[3], 0);
    const toplamYaz = () => { $("#dtoplam", p).innerHTML = `Toplam <b>${toplam()}</b> soru · <b>${D.sure || "?"}</b> dakika`; };
    const ciz = async () => {
      const kutu = $("#dsatir", p);
      if (D.satirlar.some(r => !SORU_ONBELLEK.has(r.ders))) kutu.innerHTML = yukleniyor("Sorular yükleniyor…");
      try { await Promise.all(D.satirlar.map(r => dersSorulari(api, r.ders))); } catch (err) { kutu.innerHTML = bos(err.message); return; }
      kutu.innerHTML = D.satirlar.map((r, i) => {
        const tum = havuz(r, true);
        const konular = sirala([...new Set(tum.map(s => konuAdi(s, kaz)).filter(Boolean))], k => k.replace(/^(\d)\./, "0$1."));
        if (r.konu && !konular.includes(r.konu)) r.konu = "";
        const h = havuz(r), say = z => h.filter(s => (ZORLUK[s.zorluk] ? s.zorluk : 0) === z).length;
        return `<div class="deneme-ders" data-i="${i}">
          <div class="bar"><b>${esc(dersAdi(r.ders))}</b><button class="btn ghost sm" data-sil>Çıkar</button></div>
          <div class="deneme-sayilar">${[1, 2, 3].map(z => `<label class="f">${ZORLUK[z]}<input type="number" inputmode="numeric" min="0" max="60" data-z="${z}" value="${r[z]}"><span class="small muted">bankada ${say(z)}</span></label>`).join("")}</div>
          <label class="f">Konu (isteğe bağlı)<select data-konu><option value="">Bütün konular</option>${secenekler(konular.map(k => [k, k]), r.konu)}</select></label>
          ${!h.length ? `<span class="small down">Bu süzgeçte soru yok.</span>` : say(0) ? `<span class="small muted">Zorluğu girilmemiş ${say(0)} soru daha var; yetmezse onlardan da alınır.</span>` : ""}
        </div>`;
      }).join("") || bos("Ders ekleyin.");
      $$("[data-i]", kutu).forEach(d => {
        const r = D.satirlar[+d.dataset.i];
        $$("[data-z]", d).forEach(inp => inp.oninput = () => { r[inp.dataset.z] = Math.max(0, Math.min(60, parseInt(inp.value, 10) || 0)); toplamYaz(); });
        $("[data-konu]", d).onchange = e => { r.konu = e.target.value; ciz(); };
        $("[data-sil]", d).onclick = () => { D.satirlar.splice(+d.dataset.i, 1); ciz(); };
      });
      const kalan = Object.keys(DERSLER).filter(d => !D.satirlar.some(r => r.ders === d));
      $("#dyeni", p).innerHTML = secenekler(kalan.map(d => [d, dersAdi(d)]), kalan[0]);
      $("#dekle", p).disabled = !kalan.length;
      toplamYaz();
    };
    $("#dad", p).oninput = e => { D.ad = e.target.value; };
    $("#dsure", p).oninput = e => { D.sure = Math.max(0, parseInt(e.target.value, 10) || 0); toplamYaz(); };
    $("#dsinif", p).onchange = e => { D.sinif = e.target.value; ciz(); };
    $("#dkaynak", p).onchange = e => { D.kaynak = e.target.value; ciz(); };
    $("#dbag", p).onchange = e => { D.baglam = e.target.checked; ciz(); };
    $("#dekle", p).onclick = () => { const d = $("#dyeni", p).value; if (d) { D.satirlar.push({ ders: d, 1: 2, 2: 3, 3: 2, konu: "" }); ciz(); } };
    $("[data-v]", p).onclick = kapat;
    $("[data-y]", p).onclick = () => {
      if (!D.ad.trim()) { toast("Deneme adını yazın."); return; }
      if (D.sure < 5 || D.sure > 300) { toast("Süre 5 ile 300 dakika arasında olsun."); return; }
      if (!toplam()) { toast("En az bir soru isteyin."); return; }
      const { sorular, notlar } = denemeSec(D, havuz, verilen);
      if (!sorular.length) { toast("Bu süzgeçlerle hiç soru bulunamadı."); return; }
      kapat();
      odevPenceresi(ctx, { sorular, notlar, ad: D.ad.trim(), sure_dk: D.sure });
    };
    ciz();
  });
}

// ======================= Zayıflığa göre ödev =======================
// Her öğrenciye kendi zayıf kazanımlarından (deneme + ödev + çalışma) ayrı bir ödev.
async function zayifOdevPenceresi(ctx, yenile) {
  const { api } = ctx;
  const V = await sinifVerisi(api);
  if (!V.ogrenciler.length) { toast("Öğrenci yok."); return; }
  pencere(`<h2>Zayıflığa göre ödev</h2>
    <p class="small muted">Her öğrenciye kendi zayıf kazanımlarından ayrı bir ödev hazırlanır (denemeler, ödevler ve çalışmalar birlikte; en az 3 soru görülmüş, %70'in altında olanlar, en zayıf 5 tanesi). O öğrenciye önceden verilmiş sorular seçilmez.</p>
    <div class="filters">
      <label class="f">Soru sayısı<select id="zadet">${secenekler([[10, "10 soru"], [15, "15 soru"], [20, "20 soru"]], 10)}</select></label>
      <label class="f">Sınıf<select id="zsinif">${secenekler(SINIFLAR, S.sinif)}</select></label>
      <label class="f">Son tarih (isteğe bağlı)<input type="date" id="zson" min="${bugun()}"></label>
    </div>
    <div class="f small"><b>Öğrenciler</b><div class="ogr-sec">${V.ogrenciler.map(o => `<label class="row-gap"><input type="checkbox" data-ogr="${esc(o.id)}" checked> ${esc(o.ad)}</label>`).join("")}</div></div>
    <div id="zsonuc"></div>
    <label class="row-gap small"><input type="checkbox" id="zbildir" checked> Öğrencilere bildirim gönder</label>
    <div class="row-gap" style="justify-content:flex-end"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>Hazırla</button></div>`, (p, kapat) => {
    let plan = null;
    const yBtn = $("[data-y]", p), sonuc = $("#zsonuc", p);
    const sifirla = () => { plan = null; sonuc.innerHTML = ""; yBtn.textContent = "Hazırla"; yBtn.disabled = false; };
    $$("select, [data-ogr]", p).forEach(x => x.addEventListener("change", sifirla));
    $("[data-v]", p).onclick = kapat;
    const hazirla = async () => {
      const adet = +$("#zadet", p).value, sinif = $("#zsinif", p).value;
      const secili = new Set($$("[data-ogr]", p).filter(c => c.checked).map(c => c.dataset.ogr));
      if (!secili.size) { toast("En az bir öğrenci seçin."); return; }
      yBtn.disabled = true; sonuc.innerHTML = yukleniyor("Öğrencilerin sonuçlarına bakılıyor…");
      const [W, kaz, odevler, satirlar] = await Promise.all([sinifVerisi(api, ["denemeler", "cevaplar", "ek"]), kazanimHaritasi(api), api.odevler(), api.odevOgrencileri({})]);
      const om = Object.fromEntries(odevler.map(o => [o.id, o]));
      const cevaplar = W.cevaplar.filter(c => c.onayli !== false);
      const ogrler = V.ogrenciler.filter(o => secili.has(o.id));
      // Önce herkesin zayıf kazanımları; sonra gereken derslerin soruları
      const ham = ogrler.map(o => {
        const kb = kazanimBasarisi(W.denemeler, cevaplar.filter(c => c.ogrenci_id === o.id), W.ek.filter(e => e.ogrenci_id === o.id));
        const veri = Object.values(kb).some(r => r.soru > 0);
        const zayif = sirala(Object.entries(kb).filter(([k, r]) => r.soru >= 3 && r.oran < 0.7 && kaz[k] && sinifUyar(kaz[k], sinif)), ([, r]) => r.oran);
        return { o, veri, zayif };
      });
      const dersler = [...new Set(ham.flatMap(h => h.zayif.map(([k]) => kaz[k].ders)).filter(d => DERSLER[d]))];
      try { await Promise.all(dersler.map(d => dersSorulari(api, d))); } catch (err) { sonuc.innerHTML = bos(err.message); yBtn.disabled = false; return; }
      const kazSorulari = {};
      for (const d of dersler) for (const s of SORU_ONBELLEK.get(d)) if (s.kazanim_id) (kazSorulari[s.kazanim_id] || (kazSorulari[s.kazanim_id] = [])).push(s);
      plan = ham.map(({ o, veri, zayif }) => {
        if (!veri) return { o, durum: "Henüz deneme, ödev ya da çalışma sonucu yok; atlandı." };
        if (!zayif.length) return { o, durum: "%70'in altında kazanımı yok (ya da yeterli veri yok); atlandı." };
        const onceki = new Set(satirlar.filter(s => s.ogrenci_id === o.id && om[s.odev_id]).flatMap(s => om[s.odev_id].soru_idler || []));
        const secilen = [];
        for (const [k, r] of zayif) {
          if (secilen.length >= 5) break;
          const sira = r.oran < 0.4 ? { 1: 0, 2: 1, 0: 2, 3: 3 } : { 2: 0, 3: 1, 0: 2, 1: 3 };
          const havuz = sirala(karistir((kazSorulari[k] || []).filter(s => !onceki.has(s.id))), s => sira[ZORLUK[s.zorluk] ? s.zorluk : 0]);
          if (havuz.length) secilen.push({ k, r, havuz });
        }
        const sorular = Object.fromEntries(secilen.map(x => [x.k, []]));
        let n = 0;
        while (n < adet && secilen.some(x => x.havuz.length)) for (const x of secilen) if (n < adet && x.havuz.length) { sorular[x.k].push(x.havuz.shift()); n++; }
        return { o, zayif: secilen.map(x => ({ k: x.k, r: x.r, n: sorular[x.k].length })), sorular: secilen.flatMap(x => sorular[x.k]),
          durum: secilen.length ? "" : "Zayıf kazanımları var ama bankada bu kazanımlardan yeni soru yok; atlandı." };
      });
      const verilecek = plan.filter(x => x.sorular && x.sorular.length);
      sonuc.innerHTML = `<div class="zayif-plan">${plan.map(x => `<div class="zayif-ogr">
        <div class="bar"><b>${esc(x.o.ad)}</b>${x.sorular && x.sorular.length ? pill(`${x.sorular.length} soru bulundu`, x.sorular.length < adet ? "m" : "g") : pill("Atlanacak", "n")}</div>
        ${x.durum ? `<span class="small muted">${esc(x.durum)}</span>` : `<ul class="small">${x.zayif.map(z => `<li>${esc(kazAdi(kaz[z.k]) || z.k)} <span class="muted">· ${esc(dersAdi(kaz[z.k].ders))} · %${Math.round(z.r.oran * 100)} · ${z.n} soru</span></li>`).join("")}</ul>
          ${x.sorular.length < adet ? `<span class="small muted">${adet} soru istendi; bankada bu kazanımlardan ${x.sorular.length} yeni soru var.</span>` : ""}`}
      </div>`).join("")}</div>`;
      yBtn.disabled = !verilecek.length;
      yBtn.textContent = verilecek.length ? `Ödevleri ver (${verilecek.length} öğrenci)` : "Verilecek ödev yok";
    };
    const ver = async () => {
      const verilecek = plan.filter(x => x.sorular && x.sorular.length);
      const son_tarih = $("#zson", p).value || null, bildir = $("#zbildir", p).checked;
      yBtn.disabled = true; let tamam = 0;
      try {
        for (const x of verilecek) {
          const aciklama = ("Zayıf kazanımların: " + x.zayif.map(z => `${kazAdi(KAZ[z.k]) || z.k} (%${Math.round(z.r.oran * 100)})`).join(", ")).slice(0, 400);
          const o = await api.odevKaydet({ ad: `Kişisel · ${x.o.ad} · zayıf konular · ${trTarih(bugun())}`.slice(0, 100), aciklama, son_tarih, durum: "acik", soru_idler: x.sorular.map(s => s.id), ogrenci_idler: [x.o.id] });
          tamam++;
          if (bildir) await api.bildirimGonder({ alici_id: x.o.id, baslik: "Sana özel ödev", metin: `Zayıf konularından ${x.sorular.length} soruluk ödev${o.son_tarih ? `, son gün ${trTarih(o.son_tarih)}` : ""}. “Ödevlerim” sayfasından çöz.` }).catch(() => {});
        }
        kapat(); toast(`${tamam} öğrenciye kişisel ödev verildi.`); if (yenile) yenile();
      } catch (err) { toast((tamam ? `${tamam} ödev verildi, sonra hata: ` : "") + err.message, 4000); if (tamam) { kapat(); if (yenile) yenile(); } else yBtn.disabled = false; }
    };
    yBtn.onclick = () => (plan ? ver() : hazirla()).catch(err => { toast(err.message); yBtn.disabled = false; });
  });
}

// ======================= Karma tekrar ödevi =======================
// Her öğrenciye derslerin karıştığı bir tekrar ödevi: (a) son 60 günde yanlış yaptığı kazanımlar
// (deneme + ödev), (b) en zayıf kazanımları (en az 3 soru, %70 altı), (c) yol haritasında ayı geçmiş
// konular. O öğrenciye önceden verilmiş sorular seçilmez. Zorluk karışımı: %30 kolay, %50 orta, %20 zor.
const KAYNAK_PAY = [["a", 0.4], ["b", 0.35], ["c", 0.25]];
const KAYNAK_ETIKET = { a: "Son yanlışlar", b: "Zayıf kazanımlar", c: "Geçmiş konular" };
const ZOR_PAY = { 1: 0.3, 2: 0.5, 3: 0.2 };
const DERS_SIRA = Object.keys(DERSLER);
const karmaSure = n => Math.max(5, Math.round(n * 1.3));

// Kazanımları derslere göre sırayla dizer (mat, tr, fiz, mat, tr, …): ödevde dersler karışsın
function derseGoreKaristir(l, ders) {
  const g = new Map();
  for (const x of l) { const d = ders(x); if (!g.has(d)) g.set(d, []); g.get(d).push(x); }
  const kuyruklar = karistir([...g.values()]), out = [];
  while (kuyruklar.some(q => q.length)) for (const q of kuyruklar) if (q.length) out.push(q.shift());
  return out;
}

// Bir öğrenci için soru seçimi. kaynaklar: {a: [kazanim_id], b: [...], c: [...]} (öncelik sırasıyla)
function karmaSec(adet, kaynaklar, kazSorulari, onceki, uygun) {
  const alinan = new Set(), secilen = [], zSay = { 1: 0, 2: 0, 3: 0 };
  const kazSay = {}; // kazanım başına alınan soru
  const kazDers = {};
  const soruAl = k => {
    const h = (kazSorulari[k] || []).filter(s => !onceki.has(s.id) && !alinan.has(s.id) && uygun(s));
    if (!h.length) return null;
    // En çok eksiği olan zorluk; yoksa zorluğu girilmemiş; yoksa herhangi biri
    const n = secilen.length + 1;
    const sira = [1, 2, 3].sort((x, y) => (zSay[x] - ZOR_PAY[x] * n) - (zSay[y] - ZOR_PAY[y] * n));
    let s = null;
    for (const z of sira) { s = h.find(q => q.zorluk === z); if (s) break; }
    if (!s) s = h.find(q => !ZORLUK[q.zorluk]) || h[0];
    alinan.add(s.id); if (ZORLUK[s.zorluk]) zSay[s.zorluk]++;
    return s;
  };
  // Kota: kaynak payı; bir kaynakta soru kalmazsa kalanı diğerlerine geçer
  const kota = {}; let dag = 0;
  for (const [k, p] of KAYNAK_PAY) { kota[k] = Math.round(adet * p); dag += kota[k]; }
  kota.a += adet - dag;
  const kaynakSay = { a: 0, b: 0, c: 0 };
  const tur = (k, enCok) => {
    // Kazanım başına en çok `enCok` soru, dersleri karıştırarak tur tur
    const l = kaynaklar[k].filter(id => (kazSay[id] || 0) < enCok);
    let eklendi = 0;
    for (const id of l) {
      if (kaynakSay[k] >= kota[k] || secilen.length >= adet) break;
      const s = soruAl(id); if (!s) continue;
      secilen.push({ s, kaynak: k, kaz: id }); kazSay[id] = (kazSay[id] || 0) + 1; kazDers[id] = s.ders; kaynakSay[k]++; eklendi++;
    }
    return eklendi;
  };
  for (let enCok = 1; enCok <= 3; enCok++) for (const [k] of KAYNAK_PAY) { while (kaynakSay[k] < kota[k] && tur(k, enCok)) { /* tur tur doldur */ } }
  // Hâlâ eksikse kotalar kalkar (bir kaynak yetmediyse ötekilerden)
  if (secilen.length < adet) for (const [k] of KAYNAK_PAY) { kota[k] = adet; for (let enCok = 1; enCok <= 4 && secilen.length < adet; enCok++) while (secilen.length < adet && tur(k, enCok)) { /* doldur */ } }
  return secilen;
}

async function karmaOdevPenceresi(ctx, yenile) {
  const { api } = ctx;
  const V = await sinifVerisi(api);
  if (!V.ogrenciler.length) { toast("Öğrenci yok."); return; }
  pencere(`<h2>Karma tekrar ödevi</h2>
    <p class="small muted">Her öğrenciye kendi sonuçlarından ayrı bir tekrar ödevi hazırlanır; dersler karışık gelir. Sorular üç yerden seçilir: son 60 günde yanlış yaptığı kazanımlar, en zayıf kazanımları (%70 altı) ve yol haritasında ayı geçmiş konular. O öğrenciye önceden verilmiş sorular seçilmez. Zorluk: yaklaşık %30 kolay, %50 orta, %20 zor.</p>
    <div class="filters">
      <label class="f">Soru sayısı<select id="kadet">${secenekler([[20, "20 soru"], [30, "30 soru"], [40, "40 soru"]], 20)}</select></label>
      <label class="f">Sınıf<select id="ksinif">${secenekler(SINIFLAR, S.sinif)}</select></label>
      <label class="f">Son tarih (isteğe bağlı)<input type="date" id="kson" min="${bugun()}"></label>
    </div>
    <label class="row-gap small"><input type="checkbox" id="kdeneme"> Süreli deneme olarak ver <span class="muted" id="ksure"></span></label>
    <div class="f small"><b>Öğrenciler</b><div class="ogr-sec">${V.ogrenciler.map(o => `<label class="row-gap"><input type="checkbox" data-ogr="${esc(o.id)}" checked> ${esc(o.ad)}</label>`).join("")}</div></div>
    <div id="ksonuc"></div>
    <label class="row-gap small"><input type="checkbox" id="kbildir" checked> Öğrencilere bildirim gönder</label>
    <div class="row-gap" style="justify-content:flex-end"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>Hazırla</button></div>`, (p, kapat) => {
    let plan = null;
    const yBtn = $("[data-y]", p), sonuc = $("#ksonuc", p);
    const sureYaz = () => { $("#ksure", p).textContent = `(${karmaSure(+$("#kadet", p).value)} dakika)`; };
    const sifirla = () => { plan = null; sonuc.innerHTML = ""; yBtn.textContent = "Hazırla"; yBtn.disabled = false; sureYaz(); };
    $$("#kadet, #ksinif, [data-ogr]", p).forEach(x => x.addEventListener("change", sifirla));
    $("#kdeneme", p).onchange = sureYaz;
    sureYaz();
    $("[data-v]", p).onclick = kapat;
    const hazirla = async () => {
      const adet = +$("#kadet", p).value, sinif = $("#ksinif", p).value;
      const secili = new Set($$("[data-ogr]", p).filter(c => c.checked).map(c => c.dataset.ogr));
      if (!secili.size) { toast("En az bir öğrenci seçin."); return; }
      yBtn.disabled = true; sonuc.innerHTML = yukleniyor("Öğrencilerin sonuçlarına bakılıyor…");
      const [W, kaz, odevler, satirlar, plan0] = await Promise.all([sinifVerisi(api, ["denemeler", "cevaplar", "ek"]), kazanimHaritasi(api), api.odevler(), api.odevOgrencileri({}), api.konuPlan().catch(() => [])]);
      const om = Object.fromEntries(odevler.map(o => [o.id, o]));
      const sinir = gunEkle(bugun(), -60);
      const cevaplar = W.cevaplar.filter(c => c.onayli !== false);
      const dm = Object.fromEntries(W.denemeler.map(d => [d.id, d]));
      const kazUygun = k => kaz[k] && DERSLER[kaz[k].ders] && sinifUyar(kaz[k], sinif);
      // Yol haritası: ayı geçmiş konuların kazanımları
      const ay = buAy(), gMap = Object.fromEntries(konuGruplari(Object.values(kaz)).map(g => [g.a, g]));
      const gecmisGruplar = plan0.filter(x => x.ay && x.ay < ay).map(x => gMap[konuAnahtari(x.ders, Number(x.sinif), x.konu)]).filter(Boolean);
      const ogrler = V.ogrenciler.filter(o => secili.has(o.id));
      const ham = ogrler.map(o => {
        const cev = cevaplar.filter(c => c.ogrenci_id === o.id), ek = W.ek.filter(e => e.ogrenci_id === o.id);
        // (a) son 60 günde yanlış: deneme cevapları + ödev teslimleri
        const yanlis = {};
        for (const c of cev) {
          const d = dm[c.deneme_id]; if (!d || (d.tarih || "") < sinir) continue;
          for (const s of d.sorular || []) {
            const v = c.cevaplar ? c.cevaplar[String(s.no)] : null;
            if (s.kazanim_id && s.ans && v && v !== s.ans) yanlis[s.kazanim_id] = (yanlis[s.kazanim_id] || 0) + 1;
          }
        }
        for (const e of ek) if (e.kaynak === "odev" && e.yanlis && (e.tarih || "") >= sinir) yanlis[e.kazanim_id] = (yanlis[e.kazanim_id] || 0) + e.yanlis;
        const kb = kazanimBasarisi(W.denemeler, cev, ek);
        const a = sirala(Object.keys(yanlis).filter(kazUygun), k => yanlis[k], true);
        // (b) en zayıf kazanımlar
        const b = sirala(Object.entries(kb).filter(([k, r]) => r.soru >= ESIK.enAzSoru && r.oran < ESIK.iyi && kazUygun(k)), ([, r]) => r.oran).map(([k]) => k);
        // (c) ayı geçmiş konular (bu alandaki öğrenci için; iyi bildiği kazanımlar hariç)
        const iyi = k => kb[k] && kb[k].soru >= ESIK.enAzSoru && kb[k].oran >= ESIK.iyi;
        const c = karistir([...new Set(gecmisGruplar.filter(g => konuIlgili(g, o.alan)).flatMap(g => g.ids))].filter(k => kazUygun(k) && !iyi(k)));
        return { o, a, b, c, veri: Object.values(kb).some(r => r.soru > 0) };
      });
      const dersler = [...new Set(ham.flatMap(h => [...h.a, ...h.b, ...h.c].map(k => kaz[k].ders)))];
      try { await Promise.all(dersler.map(d => dersSorulari(api, d))); } catch (err) { sonuc.innerHTML = bos(err.message); yBtn.disabled = false; return; }
      const kazSorulari = {};
      for (const d of dersler) for (const s of SORU_ONBELLEK.get(d)) if (s.kazanim_id) (kazSorulari[s.kazanim_id] || (kazSorulari[s.kazanim_id] = [])).push(s);
      for (const k in kazSorulari) kazSorulari[k] = karistir(kazSorulari[k]);
      plan = ham.map(({ o, a, b, c, veri }) => {
        if (!a.length && !b.length && !c.length) return { o, durum: veri ? "Yanlışı, zayıf kazanımı ya da ayı geçmiş konusu yok; atlandı." : "Henüz sonuç yok ve yol haritasında ayı geçmiş konu yok; atlandı." };
        const onceki = new Set(satirlar.filter(s => s.ogrenci_id === o.id && om[s.odev_id]).flatMap(s => om[s.odev_id].soru_idler || []));
        // AYT sorusu yalnız öğrencinin alanındaki derslerden
        const uygun = s => s.sinav !== "AYT" || (AYT_DERS[o.alan] || AYT_DERS.SAY).includes(s.ders);
        // Kaynaklar çakışmasın: a önce, sonra b, sonra c; her biri dersleri karıştırarak
        const goruldu = new Set();
        const tekil = l => l.filter(k => !goruldu.has(k) && goruldu.add(k));
        const kaynaklar = { a: derseGoreKaristir(tekil(a), k => kaz[k].ders), b: derseGoreKaristir(tekil(b), k => kaz[k].ders), c: derseGoreKaristir(tekil(c), k => kaz[k].ders) };
        const sec = karmaSec(adet, kaynaklar, kazSorulari, onceki, uygun);
        if (!sec.length) return { o, durum: "Bu kazanımlardan bankada yeni soru yok; atlandı." };
        return { o, sec };
      });
      const verilecek = plan.filter(x => x.sec && x.sec.length);
      const ozetSatir = x => {
        const say = f => { const m = {}; for (const r of x.sec) { const k = f(r); m[k] = (m[k] || 0) + 1; } return m; };
        const kay = say(r => r.kaynak), drs = say(r => r.s.ders), zr = say(r => ZORLUK[r.s.zorluk] ? r.s.zorluk : 0);
        const kazl = [...new Set(x.sec.map(r => r.kaz))];
        return `<span class="small">${KAYNAK_PAY.filter(([k]) => kay[k]).map(([k]) => `${KAYNAK_ETIKET[k]} <b>${kay[k]}</b>`).join(" · ")}</span>
          <span class="small muted">${sirala(Object.entries(drs), ([d]) => DERS_SIRA.indexOf(d)).map(([d, n]) => `${esc(dersAdi(d))} ${n}`).join(" · ")}</span>
          <span class="small muted">${[1, 2, 3, 0].filter(z => zr[z]).map(z => `${zr[z]} ${z ? ZORLUK[z].toLocaleLowerCase("tr") : "zorluğu girilmemiş"}`).join(", ")}</span>
          <details class="small"><summary>${kazl.length} kazanım</summary><ul>${kazl.map(k => `<li>${esc(kazAdi(kaz[k]) || k)} <span class="muted">· ${esc(dersAdi(kaz[k].ders))}</span></li>`).join("")}</ul></details>
          ${x.sec.length < adet ? `<span class="small muted">${adet} soru istendi; uygun ${x.sec.length} yeni soru bulundu.</span>` : ""}`;
      };
      sonuc.innerHTML = `<div class="zayif-plan">${plan.map(x => `<div class="zayif-ogr">
        <div class="bar"><b>${esc(x.o.ad)}</b>${x.sec ? pill(`${x.sec.length} soru`, x.sec.length < adet ? "m" : "g") : pill("Atlanacak", "n")}</div>
        ${x.durum ? `<span class="small muted">${esc(x.durum)}</span>` : ozetSatir(x)}</div>`).join("")}</div>`;
      yBtn.disabled = !verilecek.length;
      yBtn.textContent = verilecek.length ? `Ödevleri ver (${verilecek.length} öğrenci)` : "Verilecek ödev yok";
    };
    const ver = async () => {
      const verilecek = plan.filter(x => x.sec && x.sec.length);
      const son_tarih = $("#kson", p).value || null, bildir = $("#kbildir", p).checked, deneme = $("#kdeneme", p).checked;
      yBtn.disabled = true; let tamam = 0;
      try {
        for (const x of verilecek) {
          const sorular = deneme ? sirala(x.sec.map(r => r.s), s => DERS_SIRA.indexOf(s.ders)) : karistir(x.sec.map(r => r.s));
          const kay = {}; for (const r of x.sec) kay[r.kaynak] = (kay[r.kaynak] || 0) + 1;
          const aciklama = `Karma tekrar: ${KAYNAK_PAY.filter(([k]) => kay[k]).map(([k]) => `${KAYNAK_ETIKET[k].toLocaleLowerCase("tr")} ${kay[k]}`).join(", ")}. Dersler karışık; takıldığını deftere ekle.`;
          const kayit = { ad: `Karma tekrar · ${x.o.ad} · ${trTarih(bugun())}`.slice(0, 100), aciklama, son_tarih, durum: "acik", soru_idler: sorular.map(s => s.id), ogrenci_idler: [x.o.id] };
          if (deneme) Object.assign(kayit, { tur: "deneme", sure_dk: karmaSure(sorular.length) });
          const o = await api.odevKaydet(kayit);
          tamam++;
          if (bildir) await api.bildirimGonder({ alici_id: x.o.id, baslik: deneme ? "Sana özel deneme" : "Sana özel tekrar ödevi", metin: `${sorular.length} soruluk karma tekrar${deneme ? `, ${kayit.sure_dk} dakika` : ""}${o.son_tarih ? `, son gün ${trTarih(o.son_tarih)}` : ""}. “Ödevlerim” sayfasından aç.` }).catch(() => {});
        }
        kapat(); toast(`${tamam} öğrenciye karma tekrar ${deneme ? "denemesi" : "ödevi"} verildi.`); if (yenile) yenile();
      } catch (err) { toast((tamam ? `${tamam} ödev verildi, sonra hata: ` : "") + err.message, 4000); if (tamam) { kapat(); if (yenile) yenile(); } else yBtn.disabled = false; }
    };
    yBtn.onclick = () => (plan ? ver() : hazirla()).catch(err => { toast(err.message); yBtn.disabled = false; });
  });
}

// ======================= Ödevler (liste + sınıf özeti) =======================
async function odevlerSekmesi(el, ctx) {
  const { api } = ctx;
  const [V, odevler, satirlar, kaz] = await Promise.all([sinifVerisi(api), api.odevler(), api.odevOgrencileri({}), kazanimHaritasi(api)]);
  if (!ctx.gecerli()) return;
  const ad = Object.fromEntries(V.ogrenciler.map(o => [o.id, o.ad]));
  const om = Object.fromEntries(odevler.map(o => [o.id, o]));
  const teslimli = satirlar.filter(s => s.teslim && om[s.odev_id]);
  // Kazanım bazında (bütün teslimler) — soru kazanımları için soruları getir
  const idler = [...new Set(teslimli.flatMap(s => Object.keys(s.anahtar || {})))];
  const sm = Object.fromEntries((idler.length ? await api.sorular({ idler }) : []).map(s => [s.id, s]));
  if (!ctx.gecerli()) return;
  const kazR = {};
  for (const s of teslimli) for (const id of Object.keys(s.anahtar || {})) {
    const r = soruSonucu(s, id, {}); const k = sm[id] && sm[id].kazanim_id; if (!r || !k) continue;
    const x = kazR[k] || (kazR[k] = { soru: 0, dogru: 0 }); x.soru++; if (r === "d") x.dogru++;
  }
  for (const k in kazR) kazR[k].oran = kazR[k].dogru / kazR[k].soru;
  const zayif = sirala(Object.entries(kazR).filter(([, r]) => r.soru >= 3), ([, r]) => r.oran).slice(0, 10);

  const satir = o => {
    const l = satirlar.filter(s => s.odev_id === o.id), t = l.filter(s => s.teslim);
    const d = t.reduce((a, s) => a + (s.dogru || 0), 0), n = t.reduce((a, s) => a + (s.dogru || 0) + (s.yanlis || 0) + (s.bos || 0), 0);
    const [da, dr] = DURUM[o.durum] || [o.durum, "n"];
    const gec = o.son_tarih && o.son_tarih < bugun() && o.durum === "acik";
    return `<a class="task odev-satir" href="${adres("odev-detay", { id: o.id })}"><div class="t"><b>${esc(o.ad)}</b>
      <span class="small muted">${(o.soru_idler || []).length} soru · ${trTarih(o.olusturma)}${o.son_tarih ? ` · son gün ${trTarih(o.son_tarih)}` : ""}</span>
      <span class="small">${o.tur === "deneme" ? pill(denemeEtiketi(o), "a") + " " : ""}${pill(da, dr)} ${pill(`${t.length}/${l.length} teslim`, t.length === l.length && l.length ? "g" : gec ? "b" : "m")}${n ? ` · ortalama <b>%${yuzde(d, n)}</b> doğru` : ""}</span></div><span class="muted" aria-hidden="true">›</span></a>`;
  };
  const ozet = V.ogrenciler.map(ogr => {
    const l = satirlar.filter(s => s.ogrenci_id === ogr.id && om[s.odev_id]), t = l.filter(s => s.teslim);
    const d = t.reduce((a, s) => a + (s.dogru || 0), 0), n = t.reduce((a, s) => a + (s.dogru || 0) + (s.yanlis || 0) + (s.bos || 0), 0);
    const geciken = l.filter(s => !s.teslim && om[s.odev_id].son_tarih && om[s.odev_id].son_tarih < bugun()).length;
    const p = yuzde(d, n);
    return `<tr><td><b>${esc(ogr.ad)}</b></td><td class="num">${t.length}/${l.length}</td><td class="num">${p == null ? "–" : `<span class="kz ${basariRengi({ soru: n, oran: d / n })}">%${p}</span>`}</td><td class="num">${geciken ? pill(geciken + " gecikti", "b") : "–"}</td></tr>`;
  }).join("");

  el.innerHTML = sayfaBaslik("Ödevler", ctx.salt ? "" : `<div class="row-gap"><button class="btn ghost" id="zayifOdev">Zayıflığa göre ödev</button><button class="btn ghost" id="karmaOdev">Karma tekrar ödevi</button><a class="btn" href="${adres("odev", { sekme: "banka" })}">+ Soru seç, ödev yap</a></div>`) + `
    ${sekmeler("odevler", ctx)}
    <div class="panel"><h2>Verilen ödevler</h2>
      ${odevler.length ? `<div class="tasks">${odevler.map(satir).join("")}</div>` : bos("Henüz ödev yok. Soru bankasından soru seçip ödev yapın.")}</div>
    <div class="panel"><h2>Öğrenciye göre</h2>
      ${V.ogrenciler.length ? `<div class="scroll"><table><thead><tr><th>Öğrenci</th><th class="num">Teslim</th><th class="num">Doğru</th><th class="num">Geciken</th></tr></thead><tbody>${ozet}</tbody></table></div>` : bos("Öğrenci yok.")}</div>
    <div class="panel"><h2>Ödevlerde zayıf kazanımlar</h2>
      <p class="small muted">Bütün teslim edilmiş ödevler; en az 3 cevap gelmiş kazanımlar, en zayıf olan başta.</p>
      ${zayif.length ? `<div class="tasks">${zayif.map(([id, r]) => `<div class="task"><div class="t"><b class="small">${esc(kazAdi(kaz[id]) || id)}</b><span class="small muted">${esc(kaz[id] ? dersAdi(kaz[id].ders) : "")} · ${r.soru} cevaptan ${r.dogru} doğru</span></div><span class="kz ${basariRengi(r)}">%${Math.round(r.oran * 100)}</span></div>`).join("")}</div>` : bos("Kazanım analizi için teslim edilmiş ödev gerekir.")}</div>`;
  const zb = $("#zayifOdev", el); if (zb) zb.onclick = () => zayifOdevPenceresi(ctx, () => { if (ctx.gecerli()) odevlerSekmesi(el, ctx); });
  const kb = $("#karmaOdev", el); if (kb) kb.onclick = () => karmaOdevPenceresi(ctx, () => { if (ctx.gecerli()) odevlerSekmesi(el, ctx); });
}

// ======================= Süre analizi (ödev / deneme ayrıntısı) =======================
// satir.sureler: {soru_id: saniye} — öğrenci uygulamada çözerken her soruda geçen süre.
// ÖSYM temposu: TYT ≈ 1,35 dk/soru (165 dk / 120), AYT ≈ 1,1 dk/soru.
const OSYM_SN = { TYT: 81, AYT: 66 };
const sureMetni = sn => { sn = Math.round(sn); if (sn < 60) return sn + " sn"; if (sn >= 3600) { const sa = Math.floor(sn / 3600), d = Math.round(sn % 3600 / 60); return d ? `${sa} sa ${d} dk` : `${sa} sa`; } const d = Math.floor(sn / 60), k = sn % 60; return k ? `${d} dk ${k} sn` : `${d} dk`; };
const tempoMetni = (sn, hedef) => {
  if (!hedef) return "";
  const f = sn / hedef - 1;
  return Math.abs(f) < 0.1 ? `<span class="flat">ÖSYM temposunda</span>` : f > 0 ? `<span class="down">%${Math.round(f * 100)} yavaş</span>` : `<span class="up">%${Math.round(-f * 100)} hızlı</span>`;
};
function sureAnalizi(idler, satirlar, sm, soruR, kaz, ad) {
  const ids = new Set(idler);
  const sureli = satirlar.map(s => {
    const l = Object.entries(s.sureler || {}).filter(([id, sn]) => ids.has(id) && Number(sn) > 0);
    return { s, l, top: l.reduce((t, [, sn]) => t + Number(sn), 0) };
  }).filter(x => x.l.length);
  if (!sureli.length) return { html: "", soruOrt: {} };
  const tempo = id => OSYM_SN[sm[id] && sm[id].sinav] || OSYM_SN.TYT;
  // Soru başına sınıf ortalaması
  const soruOrt = {};
  for (const id of idler) {
    const v = sureli.map(x => Number((x.s.sureler || {})[id]) || 0).filter(sn => sn > 0);
    if (v.length) soruOrt[id] = { ort: v.reduce((a, b) => a + b, 0) / v.length, n: v.length };
  }
  const ogr = sirala(sureli, x => -x.top / x.l.length).map(x => {
    const ort = x.top / x.l.length, hedef = x.l.reduce((t, [id]) => t + tempo(id), 0) / x.l.length;
    return `<tr><td><b>${esc(ad[x.s.ogrenci_id] || "Öğrenci")}</b>${x.l.length < idler.length ? `<span class="small muted dis-yuzde">${x.l.length}/${idler.length} soruda süre var</span>` : ""}</td>
      <td class="num">${sureMetni(x.top)}</td><td class="num">${sureMetni(ort)}</td><td class="num small">${tempoMetni(ort, hedef)}</td></tr>`;
  }).join("");
  const tumSn = sureli.reduce((t, x) => t + x.top, 0), tumN = sureli.reduce((t, x) => t + x.l.length, 0);
  const sinifOrt = tumSn / tumN;
  const sinifHedef = sureli.reduce((t, x) => t + x.l.reduce((a, [id]) => a + tempo(id), 0), 0) / tumN;
  const rm = Object.fromEntries(soruR.map(r => [r.id, r]));
  const yavas = sirala(Object.entries(soruOrt), ([, r]) => -r.ort).slice(0, 5).map(([id, r]) => {
    const q = rm[id], s = sm[id], n = q ? q.d + q.y + q.b : 0;
    return `<tr><td><b>${q ? q.no : "?"}.</b> ${esc(s && kaz[s.kazanim_id] ? kazAdi(kaz[s.kazanim_id]) : (s && s.konu) || "Kazanım yok")}${s && ZORLUK[s.zorluk] ? ` <span class="small muted">· ${ZORLUK[s.zorluk]}</span>` : ""}</td>
      <td class="num">${sureMetni(r.ort)}</td><td class="num">${n ? `<span class="kz ${basariRengi({ soru: n, oran: q.d / n })}">%${Math.round(q.d / n * 100)}</span>` : "–"}</td></tr>`;
  }).join("");
  const sinavlar = [...new Set(idler.map(id => sm[id] && sm[id].sinav).filter(Boolean))];
  const html = `<div class="panel"><div class="bar"><h2>Süre analizi</h2><span class="small muted">${sureli.length} öğrencinin süresi var</span></div>
    <p class="sure-tempo">Sınıf ortalaması soru başına <b>${sureMetni(sinifOrt)}</b> · ÖSYM temposu ${sureMetni(sinifHedef)} → ${tempoMetni(sinifOrt, sinifHedef)}</p>
    <p class="small muted">ÖSYM temposu soru başına: ${[!sinavlar.length || sinavlar.includes("TYT") ? "TYT ≈ 1,35 dk" : "", sinavlar.includes("AYT") ? "AYT ≈ 1,1 dk" : ""].filter(Boolean).join(", ")}. Süre, öğrenci uygulamada çözerken ölçülür.</p>
    <div class="scroll"><table><thead><tr><th>Öğrenci</th><th class="num">Toplam</th><th class="num">Soru başına</th><th class="num">Tempo</th></tr></thead><tbody>${ogr}</tbody></table></div>
    <h3>En uzun süren sorular</h3>
    <div class="scroll"><table><thead><tr><th>Soru · kazanım</th><th class="num">Ort. süre</th><th class="num">Doğru</th></tr></thead><tbody>${yavas}</tbody></table></div>
    <p class="small muted">Uzun süren ve az doğru yapılan soru, konunun yeniden anlatılması gerektiğini gösterebilir.</p></div>`;
  return { html, soruOrt };
}

// ======================= Ödev ayrıntısı =======================
export async function odevDetayEkrani(el, params, ctx) {
  const { api } = ctx;
  const o = await api.odev(params.id);
  if (!ctx.gecerli()) return;
  const geri = `<a class="btn ghost sm" href="${adres("odev", { sekme: "odevler" })}">‹ Ödevler</a>`;
  if (!o) { el.innerHTML = `<div class="sayfa-baslik">${geri}</div><div class="panel">${bos("Ödev bulunamadı.")}</div>`; return; }
  const idler = o.soru_idler || [];
  const [V, satirlar, sorular, anahtar, kaz] = await Promise.all([sinifVerisi(api), api.odevOgrencileri({ odev_id: o.id }), api.sorular({ idler }), api.soruAnahtari(idler), kazanimHaritasi(api)]);
  if (!ctx.gecerli()) return;
  const sm = Object.fromEntries(sorular.map(s => [s.id, s]));
  const ad = Object.fromEntries(V.ogrenciler.map(x => [x.id, x.ad]));
  const teslimli = satirlar.filter(s => s.teslim);
  const gec = o.son_tarih && o.son_tarih < bugun();
  const [da, dr] = DURUM[o.durum] || [o.durum, "n"];
  const deneme = o.tur === "deneme", sure = Number(o.sure_dk) || 40;
  // Teslim eden (ya da denemeye başlayan) varsa sorular değişmez: sonuçlar bozulmasın
  const kilit = teslimli.length ? "teslim" : deneme && satirlar.some(s => s.basla) ? "basla" : null;
  const duzen = !ctx.salt;

  // Öğrenci tablosu
  const ogrSatir = sirala(satirlar, s => (s.teslim ? 0 : 1) + (ad[s.ogrenci_id] || "")).map(s => {
    const n = (s.dogru || 0) + (s.yanlis || 0) + (s.bos || 0), p = yuzde(s.dogru || 0, n);
    const dur = s.teslim ? pill("Teslim · " + trTarih(s.teslim), "g")
      : deneme && s.basla ? (Date.parse(s.basla) + sure * 60000 < Date.now() ? pill("Süre doldu, teslim etmedi", "b") : pill("Çözüyor", "a"))
      : pill(gec ? "Gecikti" : "Bekliyor", gec ? "b" : "m");
    return `<tr><td><b>${esc(ad[s.ogrenci_id] || "Öğrenci")}</b></td><td>${dur}</td>
      <td class="num">${s.teslim ? s.dogru : "–"}</td><td class="num">${s.teslim ? s.yanlis : "–"}</td><td class="num">${s.teslim ? s.bos : "–"}</td><td class="num">${p == null ? "–" : `<span class="kz ${basariRengi({ soru: n, oran: p / 100 })}">%${p}</span>`}</td>${duzen ? `<td class="num">${s.teslim ? "" : `<button class="btn ghost sm" data-ogrcik="${esc(s.ogrenci_id)}">Çıkar</button>`}</td>` : ""}</tr>`;
  }).join("");

  // Soru ve kazanım bazında
  const soruR = idler.map((id, i) => {
    const r = { id, no: i + 1, s: sm[id], d: 0, y: 0, b: 0, yanlislar: [] };
    for (const t of teslimli) {
      const x = soruSonucu(t, id, anahtar);
      if (x === "d") r.d++; else if (x === "y") { r.y++; r.yanlislar.push(`${ad[t.ogrenci_id] || "?"}: ${t.cevaplar[id]}`); } else if (x === "b") { r.b++; r.yanlislar.push(`${ad[t.ogrenci_id] || "?"}: boş`); }
    }
    return r;
  });
  const kazR = {};
  for (const r of soruR) {
    const k = (r.s && r.s.kazanim_id) || "__yok";
    const x = kazR[k] || (kazR[k] = { soru: 0, dogru: 0, sorular: 0 }); x.sorular++; x.soru += r.d + r.y + r.b; x.dogru += r.d;
  }
  for (const k in kazR) kazR[k].oran = kazR[k].soru ? kazR[k].dogru / kazR[k].soru : null;
  const kazSatir = sirala(Object.entries(kazR), ([, r]) => r.oran == null ? 2 : r.oran).map(([id, r]) => `<tr><td>${id === "__yok" ? `<span class="muted">Kazanımı girilmemiş</span>` : esc(kazAdi(kaz[id]) || id)}</td><td class="num">${r.sorular}</td><td class="num">${r.oran == null ? "–" : `<span class="kz ${basariRengi(r)}" title="${r.soru} cevaptan ${r.dogru} doğru">%${Math.round(r.oran * 100)}</span>`}</td></tr>`).join("");
  const sa = sureAnalizi(idler, satirlar, sm, soruR, kaz, ad);
  const soruKart = r => {
    const s = r.s, dogru = anahtar[r.id], i = r.no - 1;
    const arac = !duzen ? "" : `<div class="soru-arac"><span class="small muted no">${r.no}. soru</span>${kilit ? "" : `<button class="btn ghost sm" data-yukari="${i}" ${i === 0 ? "disabled" : ""} aria-label="Yukarı taşı" title="Yukarı taşı">↑</button><button class="btn ghost sm" data-asagi="${i}" ${i === idler.length - 1 ? "disabled" : ""} aria-label="Aşağı taşı" title="Aşağı taşı">↓</button><button class="btn ghost sm" data-socik="${i}" title="Bu soruyu ödevden çıkar">✕ Çıkar</button>`}${s ? `<button type="button" class="kaz-link" data-kazd="${esc(r.id)}">Kazanımı değiştir</button>` : ""}</div>`;
    return `<div class="odev-soru">${arac}<details class="sonuc"><summary><span class="ad"><b>${r.no}. ${esc(s ? s.konu || "Soru" : "Soru bulunamadı")}</b><span class="small muted">${s && kaz[s.kazanim_id] ? esc(kazAdi(kaz[s.kazanim_id])) : "Kazanım yok"}${s && ZORLUK[s.zorluk] ? " · " + ZORLUK[s.zorluk] : ""} · doğru cevap: ${esc(dogru || "–")}${sa.soruOrt[r.id] ? ` · ort. ${sureMetni(sa.soruOrt[r.id].ort)}` : ""}</span></span>
      <span class="small num">${teslimli.length ? `<span class="up">${r.d}✓</span> <span class="down">${r.y}✗</span> <span class="muted">${r.b} boş</span>` : ""}</span></summary>
      ${s ? soruKirp(s, { alt: `Soru ${r.no}` }) : ""}
      ${r.yanlislar.length ? `<p class="small"><b>Yanlış / boş:</b> ${r.yanlislar.map(esc).join(" · ")}</p>` : teslimli.length ? `<p class="small up">Herkes doğru yaptı.</p>` : ""}
      ${s && s.video ? `<a class="small vlink" href="${esc(s.video)}" target="_blank" rel="noopener noreferrer">▶ Çözüm videosu</a>` : ""}</details></div>`;
  };
  const eksikOgr = V.ogrenciler.filter(x => !satirlar.some(s => s.ogrenci_id === x.id));

  el.innerHTML = `<div class="sayfa-baslik"><div class="row-gap">${geri}<h1>${esc(o.ad)}</h1></div></div>
    <div class="panel">
      <div class="row-gap small">${deneme ? pill(denemeEtiketi(o), "a") : ""} ${pill(da, dr)} ${pill(`${teslimli.length}/${satirlar.length} teslim`, teslimli.length === satirlar.length && satirlar.length ? "g" : "m")} <span class="muted">${idler.length} soru · ${deneme ? `${sure} dakika · ` : ""}${trTarih(o.olusturma, true)}${o.son_tarih ? ` · son gün ${trTarih(o.son_tarih)}` : ""}</span></div>
      ${o.aciklama ? `<p class="small">${esc(o.aciklama)}</p>` : ""}
      ${ctx.salt ? "" : `<div class="row-gap odev-dugmeler"><button class="btn sm" id="duzenle">Düzenle</button>${o.durum === "acik" ? `<button class="btn ghost sm" id="kapat">Ödevi kapat</button>` : `<button class="btn ghost sm" id="ac">Yeniden aç</button>`}${eksikOgr.length ? `<button class="btn ghost sm" id="ekle">Öğrenci ekle</button>` : ""}<button class="btn ghost sm" id="sil">Sil</button></div>`}
    </div>
    <div class="panel"><h2>Öğrenciler</h2>
      ${satirlar.length ? `<div class="scroll"><table><thead><tr><th>Öğrenci</th><th>Durum</th><th class="num">D</th><th class="num">Y</th><th class="num">B</th><th class="num">%</th>${duzen ? `<th class="num" aria-label="İşlem"></th>` : ""}</tr></thead><tbody>${ogrSatir}</tbody></table></div>` : bos("Bu ödev kimseye verilmemiş.")}
      ${duzen && satirlar.some(s => s.teslim) && satirlar.some(s => !s.teslim) ? `<p class="small muted">Teslim etmiş öğrenci çıkarılamaz.</p>` : ""}</div>
    <div class="panel"><h2>Kazanımlar</h2>
      ${teslimli.length ? `<div class="scroll"><table><thead><tr><th>Kazanım</th><th class="num">Soru</th><th class="num">Doğru</th></tr></thead><tbody>${kazSatir}</tbody></table></div>` : bos("Teslim gelince kazanım analizi burada görünür.")}</div>
    ${sa.html}
    <div class="panel"><div class="bar"><h2>Sorular</h2>${duzen && !kilit ? `<button class="btn ghost sm" id="soruEkle">+ Soru ekle</button>` : ""}</div>
      ${duzen && kilit ? `<p class="small muted">${kilit === "teslim" ? "Bu ödevi teslim eden öğrenci var" : "Denemeye başlayan öğrenci var"}; sonuçlar bozulmasın diye sorular artık eklenemez, çıkarılamaz, sırası değişmez.</p>` : ""}
      <div class="sonuclar">${soruR.map(soruKart).join("")}</div></div>`;
  soruBuyutBagla(el, sorular);
  if (ctx.salt) return;
  const tekrar = () => odevDetayEkrani(el, params, ctx);
  const kp = $("#kapat", el); if (kp) kp.onclick = async () => {
    if (!await onayla("Ödev kapatılsın mı? Teslim etmeyen öğrenciler artık teslim edemez.", "Kapat")) return;
    try { await api.odevKaydet({ id: o.id, durum: "kapali" }); toast("Ödev kapatıldı."); tekrar(); } catch (err) { toast(err.message); }
  };
  const ac = $("#ac", el); if (ac) ac.onclick = async () => {
    try { await api.odevKaydet({ id: o.id, durum: "acik" }); toast("Ödev yeniden açıldı."); tekrar(); } catch (err) { toast(err.message); }
  };
  $("#duzenle", el).onclick = () => pencere(`<h2>${deneme ? "Denemeyi" : "Ödevi"} düzenle</h2>
    <label class="f">Ad<input type="text" id="dzad" maxlength="100" value="${esc(o.ad)}"></label>
    <label class="f">Açıklama (isteğe bağlı)<textarea id="dzacik" maxlength="400">${esc(o.aciklama || "")}</textarea></label>
    <div class="filters">
      <label class="f">Son tarih (isteğe bağlı)<input type="date" id="dzson" value="${esc(o.son_tarih || "")}"></label>
      <label class="f">Durum<select id="dzdurum">${secenekler([["acik", "Açık (teslim alınır)"], ["kapali", "Kapalı (teslim alınmaz)"]], o.durum)}</select></label>
      ${deneme ? `<label class="f">Süre (dakika)<input type="number" id="dzsure" min="5" max="300" step="5" value="${sure}"></label>` : ""}
    </div>
    ${deneme && satirlar.some(s => s.basla) ? `<p class="small muted">Süre değişikliği, çözmeye başlamış öğrencilerin kalan süresini de değiştirir.</p>` : ""}
    <div class="row-gap" style="justify-content:flex-end"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>Kaydet</button></div>`, (p, kapat) => {
    $("[data-v]", p).onclick = kapat;
    $("[data-y]", p).onclick = async e => {
      const yeni = { ad: $("#dzad", p).value.trim(), aciklama: $("#dzacik", p).value.trim() || null, son_tarih: $("#dzson", p).value || null, durum: $("#dzdurum", p).value };
      if (!yeni.ad) { toast("Adı yazın."); return; }
      if (deneme) {
        yeni.sure_dk = parseInt($("#dzsure", p).value, 10) || 0;
        if (yeni.sure_dk < 5 || yeni.sure_dk > 300) { toast("Süre 5 ile 300 dakika arasında olsun."); return; }
      }
      const eski = { ad: o.ad, aciklama: o.aciklama || null, son_tarih: o.son_tarih || null, durum: o.durum, sure_dk: sure };
      const degisen = Object.fromEntries(Object.entries(yeni).filter(([k, v]) => v !== eski[k]));
      if (!Object.keys(degisen).length) { kapat(); return; }
      e.target.disabled = true;
      try { await api.odevKaydet({ id: o.id, ...degisen }); kapat(); toast("Kaydedildi."); tekrar(); } catch (err) { toast(err.message); e.target.disabled = false; }
    };
  });
  // Sorular: sıra, çıkar, ekle (kimse teslim etmediyse), kazanım (her zaman)
  const sorulariKaydet = async (yeni, mesaj) => {
    try {
      const st = await api.odevOgrencileri({ odev_id: o.id });
      if (st.some(s => s.teslim || (deneme && s.basla))) { toast("Bu arada teslim eden oldu; sorular artık değiştirilemez."); tekrar(); return; }
      await api.odevKaydet({ id: o.id, soru_idler: yeni }); if (mesaj) toast(mesaj); tekrar();
    } catch (err) { toast(err.message); }
  };
  const tasi = (i, j) => { const l = [...idler]; [l[i], l[j]] = [l[j], l[i]]; sorulariKaydet(l); };
  $$("[data-yukari]", el).forEach(b => b.onclick = () => { b.disabled = true; tasi(+b.dataset.yukari, +b.dataset.yukari - 1); });
  $$("[data-asagi]", el).forEach(b => b.onclick = () => { b.disabled = true; tasi(+b.dataset.asagi, +b.dataset.asagi + 1); });
  $$("[data-socik]", el).forEach(b => b.onclick = async () => {
    const i = +b.dataset.socik;
    if (idler.length < 2) { toast("Ödevde en az bir soru kalmalı. Ödevi kaldırmak için “Sil”e bas."); return; }
    if (!await onayla(`${i + 1}. soru bu ödevden çıkarılsın mı? (Soru bankada kalır.)`, "Çıkar")) return;
    sorulariKaydet(idler.filter((_, k) => k !== i), "Soru çıkarıldı.");
  });
  const se = $("#soruEkle", el); if (se) se.onclick = () => {
    if (!S.hedefOdev) S.oncekiSecili = S.secili;
    S.secili = []; S.hedefOdev = { id: o.id, ad: o.ad, soru_idler: [...idler] };
    const ders = sorular[0] && sorular[0].ders;
    if (ders && DERSLER[ders] && ders !== S.ders) { S.ders = ders; S.konu = ""; S.kaz = ""; }
    S.adet = 20;
    yonlen("odev", { sekme: "banka" });
  };
  $$("[data-kazd]", el).forEach(b => b.onclick = () => { const s = sm[b.dataset.kazd]; if (s) kazanimPenceresi(ctx, s, () => { if (ctx.gecerli()) tekrar(); }); });
  // Öğrenci çıkar (teslim etmemişse)
  $$("[data-ogrcik]", el).forEach(b => b.onclick = async () => {
    const id = b.dataset.ogrcik, s = satirlar.find(x => x.ogrenci_id === id);
    const basladi = deneme && s && s.basla;
    if (!await onayla(`${ad[id] || "Öğrenci"} bu ${deneme ? "denemeden" : "ödevden"} çıkarılsın mı?${basladi ? " Çözmeye başlamıştı; cevapları silinir." : ""} İstersen sonra “Öğrenci ekle” ile geri ekleyebilirsin.`, "Çıkar")) return;
    try { await api.odevOgrenciCikar(o.id, id); toast("Öğrenci çıkarıldı."); tekrar(); } catch (err) { toast(err.message); }
  });
  $("#sil", el).onclick = async () => {
    if (!await onayla(`“${o.ad}” silinsin mi? ${teslimli.length ? `${teslimli.length} öğrencinin teslim ettiği sonuçlar da silinir.` : "Öğrencilerin bu ödevdeki kayıtları da silinir."} Geri alınamaz. (Deftere eklenen sorular kalır.)`, "Sil")) return;
    try { await api.odevSil(o.id); toast("Ödev silindi."); yonlen("odev", { sekme: "odevler" }); } catch (err) { toast(err.message); }
  };
  const ek = $("#ekle", el); if (ek) ek.onclick = () => pencere(`<h2>Öğrenci ekle</h2>
    <div class="ogr-sec">${eksikOgr.map(x => `<label class="row-gap"><input type="checkbox" data-ogr="${esc(x.id)}" checked> ${esc(x.ad)} <span class="muted">(${esc(x.alan || "–")})</span></label>`).join("")}</div>
    <div class="row-gap" style="justify-content:flex-end"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>Ekle</button></div>`, (p, kapat) => {
    $("[data-v]", p).onclick = kapat;
    $("[data-y]", p).onclick = async () => {
      const l = $$("[data-ogr]", p).filter(c => c.checked).map(c => c.dataset.ogr);
      if (!l.length) { kapat(); return; }
      try { await api.odevKaydet({ id: o.id, ogrenci_idler: l }); kapat(); toast(`${l.length} öğrenci eklendi.`); tekrar(); } catch (err) { toast(err.message); }
    };
  });
}

// ======================= Cuma testi (etüt planı) =======================
// Haftanın 4 dersinin kazanımlarından karışık test: ders başına en çok CUMA_ADET soru, kazanımlara
// sırayla dağıtılır; daha önce verilmiş sorular seçilmez. Sonra her zamanki "Ödev yap" penceresi açılır.
const CUMA_ADET = 8;
export async function cumaTestiPenceresi(ctx, plan, no) {
  const { api } = ctx;
  const h = plan.haftalar[no]; if (!h) return;
  const dersler = ["mat", "fiz", "kim", "bio"].filter(d => h[d] && h[d].kaz && h[d].kaz.length);
  toast("Sorular seçiliyor…");
  const [odevler, ...gruplar] = await Promise.all([api.odevler().catch(() => []),
    ...dersler.map(d => Promise.all(h[d].kaz.map(k => api.sorular({ kazanim_id: k }).catch(() => []))))]);
  const verilen = new Set(odevler.flatMap(o => o.soru_idler || []));
  const secilen = [], notlar = [];
  dersler.forEach((d, i) => {
    const havuzlar = gruplar[i].map(l => karistir(l.filter(s => !verilen.has(s.id))));
    const dersSec = [];
    // kazanımlara sırayla birer soru
    for (let tur = 0; dersSec.length < CUMA_ADET && havuzlar.some(x => x.length); tur++)
      for (const x of havuzlar) { if (dersSec.length >= CUMA_ADET) break; const s = x.shift(); if (s) dersSec.push(s); }
    secilen.push(...dersSec);
    const eksik = h[d].kaz.filter((k, j) => !gruplar[i][j].length);
    if (!dersSec.length) notlar.push(`${dersAdi(d)}: bu haftanın konularında bankada hiç soru yok. Bu dersin sorularını kâğıttan verin.`);
    else if (dersSec.length < CUMA_ADET) notlar.push(`${dersAdi(d)}: bankada yalnız ${dersSec.length} uygun soru var (${CUMA_ADET} istenmişti). Eksiği kâğıttan ekleyin.`);
    else if (eksik.length) notlar.push(`${dersAdi(d)}: ${eksik.length} kazanımın bankada hiç sorusu yok; o konudan kâğıttan soru ekleyin.`);
  });
  if (!secilen.length) { toast("Bu haftanın konularında bankada soru bulunamadı."); return; }
  const cuma = gunEkle(plan.baslangic, no * 7 + 4);
  await odevPenceresi(ctx, null, {
    ad: `Cuma testi · ${no + 1}. hafta (${plan.ad})`,
    aciklama: "Cuma etüdünde çöz. Yanlış ve boşların soru defterine düşer; sonra kendi eksik kazanımını çalış.",
    son: cuma >= bugun() ? cuma : "", notlar, sorular: secilen,
  });
}
