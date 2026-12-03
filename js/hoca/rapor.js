// Veli raporu: öğrenci + ay → A4 sayfa (canvas) → PDF. Hocanın notu ayarlarda saklanır (mesul de görür).
import { esc, f1, bugun, trTarih, dersAdi, sirala, grupla, AYLAR, tarihten } from "../core/util.js";
import { dersOrtalamalari, yilOrtalamasi, obp } from "../core/net.js";
import { toast, bos, $ } from "../core/ui.js";
import { pdfYap, indir, onizlemeler } from "../lib/kitapcik.js";
import { sinifVerisi, sayfaBaslik, ogrenciSecenekleri, secenekler, netSerileri, defterSayac, turAdi, alanAdi } from "./ortak.js";

const S = { ogr: "", ay: bugun().slice(0, 7) };
const W = 1240, H = 1754, M = 80;
const YAZI = "Inter, 'Segoe UI', Arial, sans-serif";
const RENKLER = ["#1d5c8c", "#b45f17", "#1f7a4a", "#7a3e9d"];
const notAnahtari = (o, ay) => `veli_notu_${o}_${ay}`;

function aylar() {
  const l = [], d = tarihten(bugun()); d.setDate(1);
  for (let i = 0; i < 8; i++) { l.push([d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"), AYLAR[d.getMonth()] + " " + d.getFullYear()]); d.setMonth(d.getMonth() - 1); }
  return l;
}

export async function raporEkrani(el, params, ctx) {
  const { api, salt } = ctx;
  const V = await sinifVerisi(api, ["denemeler", "cevaplar", "defter", "okul", "gunluk"]);
  if (!ctx.gecerli()) return;
  if (!S.ogr || !V.ogrenciler.some(o => o.id === S.ogr)) S.ogr = params.ogr || (V.ogrenciler[0] && V.ogrenciler[0].id) || "";
  const o = V.ogrenciler.find(x => x.id === S.ogr);
  const hocaNotu = o ? (await api.ayar(notAnahtari(o.id, S.ay))) || "" : "";
  const kontrol = await api.defterKontrol({});
  if (!ctx.gecerli()) return;
  el.innerHTML = sayfaBaslik("Veli raporu") + `
    <div class="panel">
      <div class="filters">
        <label class="f">Öğrenci<select id="ogr">${ogrenciSecenekleri(V.ogrenciler, S.ogr)}</select></label>
        <label class="f">Ay<select id="ay">${secenekler(aylar(), S.ay)}</select></label>
      </div>
      ${salt ? (hocaNotu ? `<p class="small"><b>Hocanın notu:</b> ${esc(hocaNotu)}</p>` : "") : `<label class="f">Hocanın notu (rapora yazılır)<textarea id="not" maxlength="700" placeholder="Ör. Bu ay paragraf netinde belirgin artış var. Matematikte problemler üzerine çalışmalı.">${esc(hocaNotu)}</textarea></label>`}
      <div class="row-gap">${salt ? "" : `<button class="btn ghost" id="notKaydet">Notu kaydet</button>`}<button class="btn" id="pdf" ${o ? "" : "disabled"}>PDF indir</button></div>
      <p class="small muted">Rapor tek A4 sayfadır; WhatsApp ile veliye gönderebilirsiniz.</p>
    </div>
    <div class="panel"><h2>Önizleme</h2><div id="onizleme" class="rapor-onizleme">${o ? "" : bos("Öğrenci yok.")}</div></div>`;
  const tekrar = () => raporEkrani(el, params, ctx);
  $("#ogr", el).onchange = e => { S.ogr = e.target.value; tekrar(); };
  $("#ay", el).onchange = e => { S.ay = e.target.value; tekrar(); };
  if (!o) return;
  let sayfa = await raporCiz(o, S.ay, V, kontrol, hocaNotu);
  const goster = () => { $("#onizleme", el).innerHTML = `<img src="${onizlemeler([sayfa], 620)[0]}" alt="${esc(o.ad)} ${esc(S.ay)} veli raporu önizlemesi">`; };
  goster();
  const ns = $("#notKaydet", el);
  if (ns) ns.onclick = async () => {
    try { await api.ayarKaydet(notAnahtari(o.id, S.ay), $("#not", el).value.trim()); sayfa = await raporCiz(o, S.ay, V, kontrol, $("#not", el).value.trim()); goster(); toast("Not kaydedildi."); }
    catch (err) { toast(err.message); }
  };
  $("#pdf", el).onclick = async e => {
    e.target.disabled = true;
    try {
      const not = salt ? hocaNotu : $("#not", el).value.trim();
      if (!salt && not !== hocaNotu) await api.ayarKaydet(notAnahtari(o.id, S.ay), not);
      sayfa = await raporCiz(o, S.ay, V, kontrol, not); goster();
      await indir(pdfYap([sayfa]), `veli-raporu-${o.kullanici_adi || o.ad}-${S.ay}.pdf`);
    } catch (err) { toast(err.message); }
    e.target.disabled = false;
  };
}

// ---------- Çizim ----------
function satirlaraBol(c, metin, gen) {
  const sat = [];
  for (const par of String(metin || "").split(/\n/)) {
    let s = "";
    for (const k of par.split(/\s+/)) { const t = s ? s + " " + k : k; if (c.measureText(t).width > gen && s) { sat.push(s); s = k; } else s = t; }
    sat.push(s);
  }
  return sat;
}

export async function raporCiz(o, ay, V, kontrol, hocaNotu) {
  try { await document.fonts.load(`600 30px Inter`); } catch { /* yazı tipi yoksa Arial */ }
  const [yil, aySayi] = ay.split("-").map(Number), ayAdi = AYLAR[aySayi - 1] + " " + yil;
  const ayIci = t => t && t.slice(0, 7) === ay;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
  // Başlık
  c.fillStyle = "#12355b"; c.fillRect(0, 0, W, 150);
  c.fillStyle = "#fff"; c.textBaseline = "alphabetic";
  c.font = `600 40px ${YAZI}`; c.fillText("Hedef Sınıfı · Aylık veli raporu", M, 70);
  c.font = `28px ${YAZI}`; c.fillText(`${o.ad} · ${alanAdi(o.alan)} · ${o.sinif || 11}. sınıf`, M, 118);
  c.textAlign = "right"; c.font = `600 30px ${YAZI}`; c.fillText(ayAdi, W - M, 70); c.textAlign = "left";
  let y = 200;
  const baslik = t => { c.fillStyle = "#12355b"; c.font = `600 30px ${YAZI}`; c.fillText(t, M, y); c.fillStyle = "#dbe1ea"; c.fillRect(M, y + 12, W - 2 * M, 2); y += 52; };
  const yazi = (t, x = M, renk = "#222", font = `24px ${YAZI}`) => { c.fillStyle = renk; c.font = font; c.fillText(t, x, y); };

  // 1) Netler grafiği (son 3 ay, seçili ay vurgulu)
  baslik("Deneme netleri");
  const seriler = netSerileri(o.id, V.denemeler, V.cevaplar);
  const bas = (() => { const d = new Date(yil, aySayi - 3, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); })();
  const turler = Object.keys(seriler).filter(t => seriler[t].some(x => x.tarih.slice(0, 7) >= bas && x.tarih.slice(0, 7) <= ay)).slice(0, 4);
  const gx = M, gy = y, gw = W - 2 * M, gh = 360;
  if (turler.length) {
    const noktalar = turler.flatMap(t => seriler[t].filter(x => x.tarih.slice(0, 7) >= bas && x.tarih.slice(0, 7) <= ay));
    const tarihler = [...new Set(noktalar.map(x => x.tarih))].sort();
    const ymax = Math.max(10, ...noktalar.map(x => x.net)) * 1.15;
    const X = t => gx + 50 + (gw - 70) * (tarihler.length > 1 ? tarihler.indexOf(t) / (tarihler.length - 1) : 0.5), Y = v => gy + gh - 40 - (gh - 60) * Math.max(0, v) / ymax;
    c.strokeStyle = "#e3e7ee"; c.lineWidth = 1; c.font = `18px ${YAZI}`; c.fillStyle = "#777";
    for (let k = 0; k <= 4; k++) { const v = ymax * k / 4; c.beginPath(); c.moveTo(gx + 50, Y(v)); c.lineTo(gx + gw - 20, Y(v)); c.stroke(); c.textAlign = "right"; c.fillText(String(Math.round(v)), gx + 40, Y(v) + 6); }
    c.textAlign = "center";
    const adim = Math.ceil(tarihler.length / 8);
    tarihler.forEach((t, i) => { if (i % adim === 0 || i === tarihler.length - 1) { c.fillStyle = ayIci(t) ? "#12355b" : "#888"; c.fillText(trTarih(t), X(t), gy + gh - 8); } });
    c.textAlign = "left";
    turler.forEach((t, i) => {
      const l = seriler[t].filter(x => x.tarih.slice(0, 7) >= bas && x.tarih.slice(0, 7) <= ay);
      c.strokeStyle = RENKLER[i]; c.lineWidth = 4; c.beginPath(); l.forEach((p, j) => { j ? c.lineTo(X(p.tarih), Y(p.net)) : c.moveTo(X(p.tarih), Y(p.net)); }); c.stroke();
      l.forEach(p => { c.fillStyle = ayIci(p.tarih) ? RENKLER[i] : "#fff"; c.strokeStyle = RENKLER[i]; c.lineWidth = 3; c.beginPath(); c.arc(X(p.tarih), Y(p.net), 8, 0, 7); c.fill(); c.stroke(); });
      c.fillStyle = RENKLER[i]; c.fillRect(gx + 60 + i * 270, gy - 6, 22, 22); c.fillStyle = "#333"; c.font = `20px ${YAZI}`; c.fillText(turAdi(t), gx + 90 + i * 270, gy + 12);
    });
    y = gy + gh + 30;
    // Bu ayın deneme tablosu
    const buAy = sirala(turler.flatMap(t => seriler[t]).filter(x => ayIci(x.tarih)), "tarih");
    if (buAy.length) {
      for (const x of buAy.slice(0, 6)) { yazi(`${trTarih(x.tarih)} · ${x.deneme.ad}`, M, "#222", `22px ${YAZI}`); c.textAlign = "right"; yazi(`${f1(x.net)} net`, W - M, "#12355b", `600 22px ${YAZI}`); c.textAlign = "left"; y += 34; }
    } else { yazi("Bu ay girilmiş deneme yok.", M, "#777"); y += 34; }
  } else { yazi("Bu dönemde deneme sonucu yok.", M, "#777"); y += 40; }
  y += 30;

  // 2) Soru defteri
  baslik("Soru defteri ilerlemesi");
  const defter = V.defter.filter(f => f.ogrenci_id === o.id);
  const c2 = defterSayac(defter);
  const yeni = defter.filter(f => ayIci(f.olusturma)).length, anladi = defter.filter(f => ayIci(f.anladim_tarih)).length;
  const kutular = [["Yeniden çöz", c2.yeniden, "#1d5c8c"], ["Çözemedim", c2.cozemedim, "#b3362b"], ["Soruldu", c2.soruldu, "#9a6a00"], ["Anladım", c2.anladim, "#1f7a4a"], ["Kalıcı", c2.kalici, "#1f7a4a"]];
  const kw = (W - 2 * M - 4 * 16) / 5;
  kutular.forEach(([a, n, r], i) => { const x = M + i * (kw + 16); c.fillStyle = "#f4f6f9"; c.fillRect(x, y - 30, kw, 100); c.fillStyle = r; c.font = `800 40px ${YAZI}`; c.textAlign = "center"; c.fillText(String(n), x + kw / 2, y + 20); c.font = `20px ${YAZI}`; c.fillText(a, x + kw / 2, y + 55); c.textAlign = "left"; });
  y += 110;
  yazi(`Bu ay deftere ${yeni} soru eklendi, ${anladi} soru “anladım” oldu.`); y += 60;

  // 3) Okul notları
  baslik("Okul notları");
  const notlar = V.okul.filter(n => n.ogrenci_id === o.id);
  const ort = dersOrtalamalari(notlar), yo = yilOrtalamasi(ort);
  const buAyNot = sirala(notlar.filter(n => ayIci(n.tarih)), "tarih");
  const dersler = Object.keys(ort);
  if (dersler.length) {
    const sw = (W - 2 * M) / 4;
    dersler.slice(0, 8).forEach((d, i) => { const x = M + (i % 4) * sw, yy = y + Math.floor(i / 4) * 40; const v = Object.values(ort[d]); const a = v.reduce((p, q) => p + q, 0) / v.length; c.fillStyle = "#555"; c.font = `22px ${YAZI}`; c.fillText(dersAdi(d), x, yy); c.fillStyle = a < 50 ? "#b3362b" : "#12355b"; c.font = `600 22px ${YAZI}`; c.fillText(f1(a), x + 150, yy); });
    y += Math.ceil(Math.min(8, dersler.length) / 4) * 40 + 6;
    yazi(`Yıl ortalaması ${f1(yo)} · OBP tahmini ${f1(obp(yo))} / 500`, M, "#12355b", `600 22px ${YAZI}`); y += 36;
    if (buAyNot.length) {
      c.font = `20px ${YAZI}`;
      for (const s of satirlaraBol(c, "Bu ay: " + buAyNot.slice(0, 10).map(n => `${dersAdi(n.ders)} ${n.tur === "yazili" ? "yazılı" : n.tur} ${n.puan}`).join(" · "), W - 2 * M).slice(0, 3)) { yazi(s, M, "#333", `20px ${YAZI}`); y += 30; }
    }
  } else { yazi("Okul notu girilmemiş.", M, "#777"); y += 34; }
  y += 30;

  // 4) Devam
  baslik("Devam ve çalışma");
  const gun = V.gunluk.filter(g => g.ogrenci_id === o.id && ayIci(g.tarih));
  if (gun.length) {
    const oran = k => Math.round(gun.filter(g => g[k]).length / gun.length * 100);
    const top = gun.reduce((a, g) => a + (Number(g.soru_sayisi) || 0), 0);
    [["Sabah çalışması", oran("sabah")], ["Öğle çalışması", oran("ogle")], ["Akşam etüdü", oran("etut")], ["AYT sorusu", oran("ayt_soru")]].forEach(([a, p], i) => {
      const x = M + (i % 2) * ((W - 2 * M) / 2), yy = y + Math.floor(i / 2) * 44;
      c.fillStyle = "#555"; c.font = `22px ${YAZI}`; c.fillText(a, x, yy);
      c.fillStyle = "#eceff3"; c.fillRect(x + 210, yy - 18, 220, 20); c.fillStyle = p >= 80 ? "#1f7a4a" : p >= 50 ? "#9a6a00" : "#b3362b"; c.fillRect(x + 210, yy - 18, 220 * p / 100, 20);
      c.fillStyle = "#222"; c.fillText("%" + p, x + 442, yy);
    });
    y += 96;
    const kk = kontrol.filter(k => k.ogrenci_id === o.id && ayIci(k.hafta));
    yazi(`${gun.length} günlük kayıt · toplam ${top} soru (günde ort. ${Math.round(top / gun.length)})${kk.length ? ` · defter kontrolü: ${kk.filter(k => k.yd === "tam").length}/${kk.length} hafta tam` : ""}`); y += 50;
  } else { yazi("Bu ay günlük takip kaydı yok.", M, "#777"); y += 50; }

  // 5) Hocanın notu
  baslik("Hocanın notu");
  c.font = `24px ${YAZI}`; c.fillStyle = "#222";
  const sat = satirlaraBol(c, hocaNotu || "—", W - 2 * M);
  for (const s of sat) { if (y > H - 110) break; c.fillText(s, M, y); y += 34; }

  c.fillStyle = "#888"; c.font = `18px ${YAZI}`; c.textAlign = "center";
  c.fillText(`Hedef Sınıfı · ${trTarih(bugun(), true)} tarihinde hazırlandı · Bu rapor yalnız veli içindir.`, W / 2, H - 50);
  c.textAlign = "left";
  return cv;
}
