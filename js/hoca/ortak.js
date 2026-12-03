// Hoca/mesul ekranlarının ortak yardımcıları: sınıf verisini toplama, öğrenci özeti, uyarılar.
import { esc, f1, bugun, gunEkle, gunFarki, tarihten, haftaBasi, trTarih, dersAdi, sirala, grupla, DENEME_TURLERI, OKUL_DERSLERI } from "../core/util.js";
import { egilim, dersOrtalamalari, yilOrtalamasi } from "../core/net.js";
import { bloklar, hedefDersler, blokNetleri, araHedef, blokDurumu } from "../core/hedef.js";
import { ekVeri } from "../core/analiz.js";
import { pill } from "../core/ui.js";

export const alanAdi = a => a === "EA" ? "Eşit Ağırlık" : a === "SAY" ? "Sayısal" : "–";
export const turAdi = t => (DENEME_TURLERI[t] && DENEME_TURLERI[t].ad) || t || "–";

// Bir ekranın ihtiyaç duyduğu sınıf verisini tek seferde getirir.
// istek: ["denemeler","cevaplar","defter","gunluk","okul","yazili","moral","kontrol"]
export async function sinifVerisi(api, istek = []) {
  const is = k => istek.includes(k);
  const [ogr, denemeler, cevaplar, defter, gunluk, okul, yazili, moral, ek, calisma, dis] = await Promise.all([
    api.kullanicilar({ rol: "ogrenci" }),
    is("denemeler") ? api.denemeler() : [],
    is("cevaplar") ? api.cevaplar({}) : [],
    is("defter") ? api.defter({}) : [],
    is("gunluk") ? api.gunluk({ aralik: [gunEkle(bugun(), -60), null] }) : [],
    is("okul") ? api.okulNotlari({}) : [],
    is("yazili") ? api.yaziliTakvim() : [],
    is("moral") ? api.moral({}) : [],
    is("ek") ? ekVeri(api).catch(() => []) : [],
    is("calisma") ? api.calisma({ aralik: [gunEkle(bugun(), -60), null] }).catch(() => []) : [],
    // Dış (yayın) denemeleri: "dis" istenince ya da denemelerle birlikte (dikkat listesi için)
    is("dis") || is("denemeler") ? (api.disDenemeler ? api.disDenemeler({}).catch(() => []) : []) : [],
  ]);
  const ogrenciler = sirala(ogr.filter(o => o.aktif !== false), o => (o.alan || "") + o.ad);
  return { ogrenciler, pasifler: ogr.filter(o => o.aktif === false), denemeler, cevaplar, defter, gunluk, okul, yazili, moral, ek, calisma, dis };
}

// ---- Dış (yayın / Türkiye geneli) denemeleri ----
export const DIS_TURLER = { tyt: "TYT", "ayt-say": "AYT Sayısal", "ayt-ea": "AYT EA" };
export const disTurAdi = t => DIS_TURLER[t] || t || "–";
// Türün blokları (BLOKLAR'dan): TYT → TYT blokları; AYT Sayısal/EA → o alanın AYT blokları
export const disBloklar = tur => tur === "tyt" ? bloklar("SAY").filter(b => b.sinav === "TYT")
  : bloklar(tur === "ayt-ea" ? "EA" : "SAY").filter(b => b.sinav === "AYT");
// Toplam net: kayıtta yoksa bloklardan (d − y/4)
export const disNet = x => x.toplam_net != null && x.toplam_net !== "" ? Number(x.toplam_net)
  : Object.values(x.bloklar || {}).reduce((t, b) => t + (Number(b.d) || 0) - (Number(b.y) || 0) / 4, 0);
// Yüzdelik dilim (ilk %x): sıralama / katılımcı
export const disYuzdelik = x => x.siralama && x.katilimci ? x.siralama / x.katilimci * 100 : null;
export const yuzdelikMetni = p => p == null ? "" : "ilk %" + (p < 1 ? (Math.round(p * 100) / 100).toLocaleString("tr-TR") : f1(p));
export const binlik = n => n == null || n === "" ? "–" : Number(n).toLocaleString("tr-TR");
// Öğrencinin kayıtları, her biri aynı türdeki bir öncekiyle: [{x, net, onceki, netFark, sirFark}] (yeni → eski)
export function disSeri(liste, ogrenci_id) {
  const l = sirala(liste.filter(x => !ogrenci_id || x.ogrenci_id === ogrenci_id), x => (x.tarih || "") + (x.olusturma || ""));
  const sonTur = {}, out = [];
  for (const x of l) {
    const onceki = sonTur[x.ogrenci_id + "|" + x.tur] || null, net = disNet(x);
    out.push({ x, net, onceki, netFark: onceki ? net - disNet(onceki) : null,
      sirFark: onceki && x.siralama && onceki.siralama ? x.siralama - onceki.siralama : null });
    sonTur[x.ogrenci_id + "|" + x.tur] = x;
  }
  return out.reverse();
}
// Sıralama değişimi oku: sıralama küçülürse iyi (▲)
export const siraOku = f => f == null || f === 0 ? "" : f < 0 ? `<span class="up" title="sıralama yükseldi">▲ ${binlik(-f)}</span>` : `<span class="down" title="sıralama düştü">▼ ${binlik(f)}</span>`;
export const netOku = f => f == null ? "" : f > 0.05 ? `<span class="up">▲ +${f1(f)}</span>` : f < -0.05 ? `<span class="down">▼ ${f1(f)}</span>` : `<span class="flat">▬</span>`;

// Öğrencinin deneme türüne göre net serileri: {tur: [{deneme, net, tarih}]}
export function netSerileri(ogrenci_id, denemeler, cevaplar) {
  const dm = Object.fromEntries(denemeler.map(d => [d.id, d]));
  const l = cevaplar.filter(c => c.ogrenci_id === ogrenci_id && c.onayli !== false && dm[c.deneme_id])
    .map(c => ({ deneme: dm[c.deneme_id], net: c.toplam_net, tarih: dm[c.deneme_id].tarih }));
  const g = grupla(sirala(l, "tarih"), x => x.deneme.tur);
  return g;
}

export function egilimOku(seri) {
  const e = egilim(seri.slice(-5).map(x => x.net));
  if (!e) return "";
  return e.b > 0.3 ? `<span class="up" title="yükseliyor">▲</span>` : e.b < -0.3 ? `<span class="down" title="düşüyor">▼</span>` : `<span class="flat" title="sabit">▬</span>`;
}

export function defterSayac(kayitlar) {
  const c = { yeniden: 0, cozemedim: 0, soruldu: 0, anladim: 0, kalici: 0 };
  for (const f of kayitlar) if (c[f.durum] != null) c[f.durum]++;
  return c;
}

// "Bu haftanın denemesi": açık olan(lar), yoksa son 7 gündeki en yeni deneme
export function buHaftaninDenemeleri(denemeler) {
  const acik = denemeler.filter(d => d.durum === "acik");
  if (acik.length) return acik;
  const son = sirala(denemeler.filter(d => d.durum !== "taslak" && d.tarih >= gunEkle(bugun(), -7) && d.tarih <= bugun()), "tarih", true);
  return son.slice(0, 1);
}

// Öğrenci için uyarılar: [{metin, renk}]
export function uyarilar(o, V) {
  const u = [];
  const seriler = netSerileri(o.id, V.denemeler, V.cevaplar);
  for (const [tur, s] of Object.entries(seriler)) {
    const n = s.length;
    if (n >= 3 && s[n - 1].net < s[n - 2].net && s[n - 2].net < s[n - 3].net) { u.push({ metin: `${turAdi(tur)}: 2 denemedir düşüş`, renk: "b" }); }
  }
  const kendi = V.defter.filter(f => f.ogrenci_id === o.id);
  const c = defterSayac(kendi);
  if (c.cozemedim > 14) u.push({ metin: `${c.cozemedim} çözülemeyen soru`, renk: "m" });
  const eski = kendi.filter(f => f.durum === "yeniden" && f.olusturma.slice(0, 10) < gunEkle(bugun(), -7)).length;
  if (eski) u.push({ metin: `${eski} soruya bakılmamış`, renk: "m" });
  // Okul notu: bir dersin son notu öncekinden 10+ puan düşük ya da 50'nin altında
  const notlar = grupla(sirala(V.okul.filter(n => n.ogrenci_id === o.id && n.puan != null), "tarih"), n => n.ders);
  const dusen = [];
  for (const [ders, l] of Object.entries(notlar)) {
    const yaz = l.filter(n => n.tur === "yazili"), son = yaz[yaz.length - 1], onceki = yaz[yaz.length - 2];
    if (son && (son.puan < 50 || (onceki && onceki.puan - son.puan >= 10))) dusen.push(dersAdi(ders));
  }
  if (dusen.length) u.push({ metin: `Okul notu düşük: ${dusen.join(", ")}`, renk: "b" });
  const yak = yaklasanYazililar(o, V.yazili, 7);
  if (yak.length) u.push({ metin: `Yazılı: ${yak.map(y => dersAdi(y.ders) + " " + trTarih(y.tarih)).join(", ")}`, renk: "a" });
  return u;
}

export function yaklasanYazililar(o, yazili, gun = 7) {
  const dersler = OKUL_DERSLERI[o.alan] || [];
  return yazili.filter(y => (!y.sinif || !o.sinif || y.sinif === o.sinif) && dersler.includes(y.ders) && y.tarih >= bugun() && y.tarih <= gunEkle(bugun(), gun));
}

// ---- Hedef merdiveni (öğrenci başına) ----
// Şimdiki net: son 60 günün denemeleri. Başlangıç: öğrencinin ilk denemesinden sonraki 60 gün.
// Dönüş: {hedef, varMi, satirlar: [{k, ad, sinav, simdi, ara, hedef, durum}]}
export function hedefMerdiveni(o, V) {
  const hd = o.hedef || {};
  const hedefler = hedefDersler(hd, o.alan);
  const cev = V.cevaplar.filter(c => c.ogrenci_id === o.id && c.onayli !== false);
  const simdi = blokNetleri(V.denemeler, cev);
  const dm = Object.fromEntries(V.denemeler.map(d => [d.id, d]));
  const ilk = cev.map(c => dm[c.deneme_id] && dm[c.deneme_id].tarih).filter(Boolean).sort()[0];
  let bas = {};
  if (ilk) {
    const son = gunEkle(ilk, 60);
    bas = blokNetleri(V.denemeler.filter(d => d.tarih && d.tarih <= son), cev, { gun: 62, bugun: tarihten(son) });
  }
  const satirlar = bloklar(o.alan).map(b => {
    const h = hedefler[b.k] ?? null, s = simdi[b.k] ? simdi[b.k].net : null;
    const ara = h == null ? null : araHedef(h, bas[b.k] ? bas[b.k].net : null);
    return { k: b.k, ad: b.ad, sinav: b.sinav, simdi: s, ara, hedef: h, durum: h == null ? "veri-yok" : blokDurumu(s, ara) };
  });
  return { hedef: hd, varMi: Object.keys(hedefler).length > 0, satirlar };
}

// Deneme bu öğrencinin alanına mı? (AYT Sayısal yalnız SAY, AYT EA yalnız EA)
const denemeAlanina = (d, o) => d.tur === "ayt-say" ? o.alan === "SAY" : d.tur === "ayt-ea" ? o.alan === "EA" : true;

// ---- "Bu hafta dikkat" ----
// V: sinifVerisi(["denemeler","cevaplar","defter","okul","yazili","gunluk","moral","calisma"])
// E: {odevler, odevSatir (odevOgrencileri), yolGeride: {ogrenci_id: konu sayısı}}
// Dönüş: [{o, nedenler: [{metin, renk, puan}], puan, dikkat}] (önce en çok dikkat isteyen)
// dikkat: puan ≥ 2 (bir ciddi ya da birkaç küçük neden); küçük nedenler (puan < 1) tek başına yetmez.
export function dikkatListesi(V, E = {}) {
  const bg = bugun(), om = Object.fromEntries((E.odevler || []).map(x => [x.id, x]));
  const girdi = new Set(V.cevaplar.map(c => c.ogrenci_id + "|" + c.deneme_id));
  const acik = V.denemeler.filter(d => d.durum === "acik");
  const kapali = sirala(V.denemeler.filter(d => d.durum === "kapali" && d.tarih && d.tarih <= bg && d.tarih >= gunEkle(bg, -21)), "tarih", true);
  const sonuc = V.ogrenciler.map(o => {
    const n = [], ekle = (metin, renk, puan) => n.push({ metin, renk, puan });
    // Mevcut uyarılar (yaklaşan yazılı hatırlatma olduğu için sayılmaz)
    for (const x of uyarilar(o, V)) if (x.renk !== "a") ekle(x.metin, x.renk, x.renk === "b" ? 2 : 0.25); // defter uyarıları tek başına listeye sokmaz
    // Hedef temposu
    const hm = hedefMerdiveni(o, V);
    const geride = hm.satirlar.filter(s => s.durum === "geride");
    if (geride.length) ekle("Hedefin gerisinde: " + geride.map(s => s.ad).join(", "), "b", geride.length >= 2 ? 3 : 2);
    // Etkinlik: günlük soru, çalışma kaydı, ödev teslimi
    const tarihler = [
      ...V.gunluk.filter(g => g.ogrenci_id === o.id && Number(g.soru_sayisi) > 0).map(g => g.tarih),
      ...(V.calisma || []).filter(c => c.ogrenci_id === o.id).map(c => c.tarih),
      ...(E.odevSatir || []).filter(s => s.ogrenci_id === o.id && s.teslim).map(s => String(s.teslim).slice(0, 10)),
    ].filter(Boolean).sort();
    const sonEtk = tarihler[tarihler.length - 1];
    if (!sonEtk || sonEtk < gunEkle(bg, -3)) ekle(sonEtk ? `${gunFarki(sonEtk, bg)} gündür çalışma kaydı yok` : "Çalışma kaydı yok", "m", 2);
    // Geciken ödev
    const gec = (E.odevSatir || []).filter(s => s.ogrenci_id === o.id && !s.teslim && om[s.odev_id] && om[s.odev_id].son_tarih && om[s.odev_id].son_tarih < bg && om[s.odev_id].son_tarih >= gunEkle(bg, -30));
    if (gec.length) ekle(gec.length === 1 ? `Ödev gecikti: ${om[gec[0].odev_id].ad}` : `${gec.length} ödev gecikti`, "b", gec.length >= 2 ? 3 : 2);
    // Açık deneme girilmedi / son denemeye girmedi
    const acikEksik = acik.filter(d => d.tarih && d.tarih < bg && denemeAlanina(d, o) && !girdi.has(o.id + "|" + d.id)); // günü geçmiş açık deneme
    if (acikEksik.length) ekle("Açık deneme girilmedi: " + acikEksik.map(d => d.ad).join(", "), "m", 1);
    const sonD = kapali.find(d => denemeAlanina(d, o));
    if (sonD && !girdi.has(o.id + "|" + sonD.id)) ekle(`Son denemeye girmedi: ${sonD.ad}`, "b", 2);
    // Yol haritası
    const yg = (E.yolGeride || {})[o.id] || 0;
    if (yg) ekle(`Yol haritası: ${yg} konu geride`, yg >= 3 ? "b" : "m", yg >= 3 ? 2 : 1);
    // OBP hedefi
    const hd = o.hedef || {};
    if (hd.obp != null && hd.obp !== "") {
      const yil = yilOrtalamasi(dersOrtalamalari(V.okul.filter(x => x.ogrenci_id === o.id)));
      if (yil != null && yil < Number(hd.obp) - 2) ekle(`Okul ort. ${f1(yil)} (hedef ${f1(Number(hd.obp))})`, Number(hd.obp) - yil >= 8 ? "b" : "m", Number(hd.obp) - yil >= 8 ? 2 : 1);
    }
    // Yayın denemesi: son kayıtta sıralama, aynı türdeki bir öncekinden %20'den çok geriledi (son 30 gün)
    // İki kayıtta da katılımcı varsa yüzdelik dilim karşılaştırılır (katılımcı sayısı değişebilir).
    const disSon = (V.dis || []).length ? disSeri(V.dis, o.id)[0] : null;
    if (disSon && disSon.onceki && disSon.x.tarih >= gunEkle(bg, -30)) {
      const a = disSon.onceki, b = disSon.x, pa = disYuzdelik(a), pb = disYuzdelik(b);
      const [eski, yeni] = pa != null && pb != null ? [pa, pb] : [a.siralama, b.siralama];
      if (eski && yeni && (yeni - eski) / eski > 0.2) ekle(`Yayın denemesi: sıralama ${binlik(a.siralama)} → ${binlik(b.siralama)}`, "m", 1);
    }
    // Moral
    const mor = V.moral.filter(m => m.ogrenci_id === o.id && m.tarih >= gunEkle(bg, -6) && Number(m.puan) <= 2);
    if (mor.length) ekle(`Moral düşük (${Math.min(...mor.map(m => Number(m.puan)))}/5)`, "b", 2);
    const puan = n.reduce((t, x) => t + x.puan, 0);
    return { o, nedenler: n.sort((a, b) => b.puan - a.puan), puan, dikkat: puan >= 2 };
  });
  return sonuc.sort((a, b) => b.puan - a.puan || b.nedenler.length - a.nedenler.length || a.o.ad.localeCompare(b.o.ad, "tr"));
}

export const uyariPilleri = u =>u.length ? u.map(x => pill(x.metin, x.renk)).join(" ") : pill("Yolunda", "g");

// Akış çubuğu (soru defteri durumları)
export function akis(c) {
  const k = (renk, sayi, ad) => `<div style="background:var(--${renk}-soft);color:var(--${renk})"><b>${sayi}</b>${ad}</div>`;
  return `<div class="flow">${k("accent", c.yeniden, "Yeniden çöz")}${k("bad", c.cozemedim, "Çözemedim")}${k("mid", c.soruldu, "Soruldu")}${k("good", c.anladim, "Anladım ✓")}${k("good", c.kalici, "Kalıcı ✓✓")}</div>`;
}

export const secenekler = (liste, secili) => liste.map(([v, a]) => `<option value="${esc(v)}" ${String(v) === String(secili) ? "selected" : ""}>${esc(a)}</option>`).join("");
export const ogrenciSecenekleri = (ogrenciler, secili, bosMetin) => (bosMetin != null ? `<option value="">${esc(bosMetin)}</option>` : "") + secenekler(ogrenciler.map(o => [o.id, `${o.ad} (${o.alan || "–"})`]), secili);

export const sayfaBaslik = (baslik, sag = "") => `<div class="sayfa-baslik"><h1>${esc(baslik)}</h1>${sag}</div>`;
export { f1, haftaBasi };
