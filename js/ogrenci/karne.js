// Karnem: "Bugün" kartı (ne yapacağım), "Hedefim" merdiveni (hedefe ne kadar uzağım), kutucuklar, defter akışı, net grafiği + hedef, Neredeyim / Nereye gidiyorum / Ne olabilirim,
// en zayıf 3 kazanım, hata nedenleri, kazanım haritası (önce → son değişimiyle), "Geçen hafta" özeti. 11. sınıfta TYT ana + AYT "canlı tut";
// 12. sınıfta TYT ve alana göre AYT ayrı bölümler.
import { esc, f1, clamp, gunFarki, tarihten, haftaBasi, bugun, gunEkle, trTarih, dersAdi, NEDENLER, sirala, grupla, DENEME_TURLERI, gunAdi } from "../core/util.js";
import { kazanimBasarisi, kazanimDegisimi, degisimMetni, basariRengi, egilim, ESIK } from "../core/net.js";
import { bloklar, hedefDersler, blokNetleri, araHedef, blokDurumu, DURUM_AD, DURUM_RENK, yksyeKalanGun, disDenemeBlokNetleri, birlesikBlokNetleri, disTurAdi, ilkYuzde } from "../core/hedef.js";
import { cubuklar, bos } from "../core/ui.js";
import { rutinDurumu } from "./rutin.js";
import { etutPlani, gununEtudu } from "../core/etut.js";
import { denemeVerisi, kazanimSozlugu, kazanimAdi, turHedefi, turAdi, zayifKazanimlar, haftaGorevleri, sayac, akisCubugu, gorevSatiri, gorevBagla, gorevDurumu, gorevAdresi, haftaYapilanlar, gunNo, gorevGunleri, gunPlani, sinifDuzeyi, alanAdi, okunmamis, tekrarBekleyen, analizBekleyen, analizDk, haftaDenemesi, denemeYokMetni, HAFTALIK_DENEME, yerelGun } from "./ortak.js";

const secili = {}; // bölüm → seçili deneme türü (sayfa açık kaldıkça hatırlanır)
const kisaTarih = s => { const d = tarihten(s); return d.getDate() + "." + String(d.getMonth() + 1).padStart(2, "0"); };

// o: karnesi gösterilen öğrenci (öğrenci kendisi; hoca ekranı başka öğrenci verebilir)
export async function karneEkrani(el, params, ctx, o = ctx.ben) {
  const { api } = ctx, kendi = o.id === ctx.ben.id;
  const gecen = [gunEkle(haftaBasi(), -7), gunEkle(haftaBasi(), -1)];
  const [dv, defter, KZ, videolar, sinif, gunluk, okunmayan, yapilan, odevler, odevSatir, saat, gecenCalisma, disHam, rutin, takvim, etut] = await Promise.all([
    denemeVerisi(api, o.id), api.defter({ ogrenci_id: o.id }), kazanimSozlugu(api), api.videolar({}).catch(() => []),
    sinifDuzeyi(ctx, o), api.gunluk({ ogrenci_id: o.id, aralik: [haftaBasi(), bugun()] }).catch(() => []), kendi ? okunmamis(api) : 0,
    haftaYapilanlar(api, o.id),
    kendi ? api.odevler().catch(() => []) : [], kendi ? api.odevOgrencileri({ ogrenci_id: o.id }).catch(() => []) : [],
    kendi ? api.ayar("deneme_saati").catch(() => null) : null,
    kendi ? api.calisma({ ogrenci_id: o.id, aralik: gecen }).catch(() => []) : [],
    api.disDenemeler({ ogrenci_id: o.id }).catch(() => []),
    kendi ? rutinDurumu(api, o.id).catch(() => null) : null,
    kendi ? api.ayar("deneme_takvimi").catch(() => null) : null,
    kendi ? etutPlani(api) : null,
  ]);
  if (ctx.gecerli && !ctx.gecerli()) return;
  // Yayın denemeleri: eskiden yeniye
  const dis = [...(disHam || [])].filter(x => x && x.tarih).sort((a, b) => a.tarih < b.tarih ? -1 : a.tarih > b.tarih ? 1 : 0);
  const ciz = () => karneCiz(el, ctx, o, { dv, defter, KZ, videolar, sinif, gunluk, okunmayan, kendi, yapilan, odevler, odevSatir, saat, gecen, gecenCalisma, dis, rutin, takvim, etut });
  ciz();
}

function karneCiz(el, ctx, o, v) {
  const { dv, defter, KZ, videolar, sinif, gunluk, okunmayan, kendi, yapilan, dis } = v;
  const { sonuclar } = dv;
  const c = sayac(defter);
  const tyt = sonuclar.filter(s => s.deneme.tur.startsWith("tyt"));
  const aytTurleri = o.alan === "EA" ? ["ayt-ea", "ayt-tarama"] : ["ayt-say", "ayt-tarama"];
  const ayt = sonuclar.filter(s => s.deneme.tur.startsWith("ayt") && (sinif < 12 || aytTurleri.includes(s.deneme.tur)));
  const diger = sonuclar.filter(s => !s.deneme.tur.startsWith("tyt") && !s.deneme.tur.startsWith("ayt"));

  // Kutucuklar: en son deneme ve aynı türdeki bir öncekiyle fark
  const son = sonuclar[sonuclar.length - 1];
  let degisim = null;
  if (son) { const ayni = sonuclar.filter(s => s.deneme.tur === son.deneme.tur); if (ayni.length > 1) degisim = son.net - ayni[ayni.length - 2].net; }
  const dSinif = degisim == null ? "flat" : degisim > 0.5 ? "up" : degisim < -0.5 ? "down" : "flat";
  const bekleyen = c.yeniden + c.cozemedim + c.soruldu;

  const aytDis = o.alan === "EA" ? "ayt-ea" : "ayt-say";
  const bolumler = sinif >= 12
    ? [{ k: "tyt", ad: "TYT", liste: tyt, disTur: "tyt" }, { k: "ayt", ad: "AYT · " + alanAdi(o.alan), liste: ayt, disTur: aytDis }]
    : [{ k: "tyt", ad: "TYT", liste: tyt, disTur: "tyt" }];
  const siraTile = siralamaTile(dis, kendi);
  if (diger.length) bolumler.push({ k: "diger", ad: "Branş denemeleri", liste: diger });

  const zayif = haftaGorevleri(dv);
  // Kazanım değişimi: son 6 hafta ile öncesi
  const degisim6 = kazanimDegisimi(dv.denemeler, dv.cevaplar.filter(x => x.onayli), dv.ek, { gun: 42 });
  const ned = Object.fromEntries(Object.keys(NEDENLER).map(n => [n, 0]));
  for (const f of defter) if (f.neden && ned[f.neden] != null) ned[f.neden]++;
  const nmax = Math.max(1, ...Object.values(ned)), nToplam = Object.values(ned).reduce((a, b) => a + b, 0);

  el.innerHTML = `
    ${kendi ? bugunHtml(o, v, c, zayif, okunmayan) : ""}
    ${kendi ? haftaOzetiHtml(v, degisim6) : ""}
    ${hedefHtml(o, dv, dis)}
    <div class="panel">
      <div class="bar"><h2>${kendi ? "Son durumum" : esc(o.ad) + " · karne"}</h2>
        <span class="pill a">${esc(alanAdi(o.alan))} · ${sinif}. sınıf</span></div>
      <div class="tiles${siraTile ? " bes" : ""}">
        <div class="tile"><span class="k">Son deneme netim</span><span class="v">${son ? f1(son.net) : "–"}</span><span class="d flat">${son ? esc(turAdi(son.deneme.tur)) : "henüz deneme yok"}</span></div>
        <div class="tile"><span class="k">Değişim (aynı tür)</span><span class="v ${dSinif}">${degisim == null ? "–" : (degisim > 0 ? "+" : "") + f1(degisim)}</span><span class="d ${dSinif}">${degisim == null ? "karşılaştırma yok" : degisim > 0.5 ? "▲ yükseliş" : degisim < -0.5 ? "▼ düşüş" : "▬ sabit"}</span></div>
        <div class="tile"><span class="k">Çözülemeyen soru</span><span class="v">${bekleyen}</span><span class="d flat">defterde bekliyor</span></div>
        <div class="tile"><span class="k">Kalıcı öğrenilen</span><span class="v">${c.kalici}</span><span class="d up">✓✓ tekrarda çözüldü</span></div>
        ${siraTile}
      </div>
    </div>
    <div class="panel"><div class="bar"><h2>Soru defteri durumu</h2>${kendi ? `<a class="btn ghost sm" href="#/defter">Defterime git</a>` : ""}</div>${akisCubugu(c)}</div>
    ${bolumler.map(b => bolumHtml(b, o, dis.filter(x => x.tur === b.disTur), kendi)).join("")}
    ${sinif < 12 ? aytCanliHtml(ayt, gunluk, dis.filter(x => x.tur === aytDis)) : ""}
    <div class="grid2">
      <div class="panel"><h2>Bu hafta kapatılacak 3 kazanım</h2>
        ${zayif.length ? `<div class="tasks">${zayif.map(r => gorevSatiri({ k: KZ[r.id], r, oid: o.id, videolar, salt: !kendi, yapilan })).join("")}</div>`
          : bos("En az 3 sorusu çıkmış kazanım olunca burada en zayıf üçü görünecek.")}
      </div>
      <div class="panel"><h2>Yanlışlarımın nedenleri</h2>
        ${nToplam ? cubuklar(Object.entries(NEDENLER).map(([k, ad]) => ({ ad, deger: ned[k] / nmax, metin: String(ned[k]), renk: k === "bilgi" ? "var(--bad)" : k === "yorum" ? "var(--warm)" : "var(--accent)" })))
          + `<p class="small muted">Soru defterinde her soruya "Neden?" seçtikçe bu çubuklar dolar.</p>`
          : bos("Henüz neden seçilmemiş. Soru defterinde yanlışlarına neden seç.")}
      </div>
    </div>
    ${haritaHtml(dv, KZ, degisim6)}`;

  el.querySelectorAll("select[data-bolum]").forEach(s => s.onchange = () => { secili[s.dataset.bolum] = s.value; karneCiz(el, ctx, o, v); });
  gorevBagla(el, () => karneCiz(el, ctx, o, v));
}

// ---- Bugün: ne yapacağım? Her satır tek dokunuşla ilgili sayfayı açar ----
const ok = `<span class="muted" aria-hidden="true">›</span>`;
const bugunSatir = (href, ik, baslik, alt) => `<a class="bugun-satir" href="${esc(href)}"><span class="ik" aria-hidden="true">${ik}</span><span class="t"><b>${esc(baslik)}</b>${alt ? `<span class="small muted">${esc(alt)}</span>` : ""}</span>${ok}</a>`;
const denemeDk = x => Math.max(1, Number(x.sure_dk) || 40);

// Programdaki şu anki / sıradaki dilim (hafta içi: sabah → okul dönüşü → akşam etüdü)
function rutinSatiri(sinif, alan, saat, pazar, etut) {
  const i = gunNo(), planli = etut ? gununEtudu(etut, bugun(), i, alan) : null;
  const plan = gunPlani(i, { sinif, alan, saat, pazar, planli }), h = new Date().getHours();
  const j = i < 5 ? (h < 9 ? 0 : h < 17 ? 1 : 2) : (h < 14 ? 0 : 1);
  const [dilim, ne] = plan[Math.min(j, plan.length - 1)];
  return { dilim: dilim.replace(/ \d+ dk$/, ""), ne };
}

function bugunHtml(o, v, c, zayif, okunmayan) {
  const { odevler, odevSatir, KZ, sinif, saat, yapilan } = v;
  const bg = bugun(), sm = Object.fromEntries(odevSatir.map(s => [s.odev_id, s]));
  const bekleyen = odevler.filter(x => sm[x.id] && !sm[x.id].teslim && x.durum === "acik")
    .sort((a, b) => (a.tur === "deneme" ? 0 : 1) - (b.tur === "deneme" ? 0 : 1) || (a.son_tarih || "9999").localeCompare(b.son_tarih || "9999"));
  const satirlar = [];
  // Haftalık deneme: açıksa "Başla"; değilse takvimde bu hafta (bugün … Pazar) varsa haber ver
  const acikDeneme = bekleyen.find(x => x.tur === "deneme");
  const pazar = haftaDenemesi(v.takvim, bg);
  if (acikDeneme) {
    const x = acikDeneme, s = sm[x.id], dk = denemeDk(x);
    const doldu = s.basla && Date.parse(s.basla) + dk * 60000 <= Date.now();
    const ne = doldu ? "Süre doldu → Teslim et" : s.basla ? "Devam et" : "Başla";
    const alt = [`${(x.soru_idler || []).length} soru`, `${dk} dk`, s.basla && !doldu ? "süre işliyor" : "", x.plan ? "" : x.ad].filter(Boolean).join(" · ");
    satirlar.push(bugunSatir("#/odev?id=" + encodeURIComponent(x.id), "⏱️", `Bugün: ${x.plan ? "Haftalık deneme" : "Deneme"} açık → ${ne}`, alt));
  } else if (pazar && !pazar.atlandi) {
    const teslimli = odevler.some(x => x.tur === "deneme" && sm[x.id] && sm[x.id].teslim && (x.baslangic === pazar.tarih || yerelGun(sm[x.id].teslim) >= pazar.tarih));
    if (!teslimli) satirlar.push(bugunSatir("#/odev", "⏱️", `${pazar.bugun ? "Bugün" : gunAdi(pazar.tarih)}: Haftalık deneme · ${HAFTALIK_DENEME.soru} soru · ${HAFTALIK_DENEME.dk} dk`,
      pazar.bugun ? "Hocan açınca Ödevlerim'de “Başla” çıkacak" : `${trTarih(pazar.tarih)}${saat ? " · saat " + saat : ""} · o gün Ödevlerim'de açılır`));
  } else if (pazar && pazar.atlandi) {
    satirlar.push(bugunSatir("#/program", "🌿", denemeYokMetni(pazar), "Haftalık tekrar ve soru defteriyle devam; dinlenmeyi de unutma"));
  }
  const odevL = bekleyen.filter(x => x !== acikDeneme);
  if (odevL.length) {
    const x = odevL[0], gec = x.son_tarih && x.son_tarih < bg;
    const yakin = odevL.map(y => y.son_tarih).filter(Boolean).sort()[0];
    const alt = [`${(x.soru_idler || []).length} soru`, x.son_tarih ? (gec ? "gecikti · " : "son gün ") + (x.son_tarih === bg ? "bugün" : trTarih(x.son_tarih)) : "",
      odevL.length > 1 ? `+${odevL.length - 1} ödev daha${yakin && yakin !== x.son_tarih ? " (en yakını " + trTarih(yakin) + ")" : ""}` : ""].filter(Boolean).join(" · ");
    satirlar.push(bugunSatir("#/odev?id=" + encodeURIComponent(x.id), x.tur === "deneme" ? "⏱️" : "📚", (x.tur === "deneme" ? `Deneme · ${denemeDk(x)} dk: ` : "Ödev: ") + x.ad, alt));
  }
  // Aralıklı tekrar: tekrar günü gelen "anladım" soruları
  const tk = tekrarBekleyen(v.defter);
  if (tk.length) satirlar.push(bugunSatir("#/defter?durum=tekrar", "🔁", `Bugün tekrar: ${tk.length} soru`, "Anladıklarını unutma · 3-10-30 gün tekrarı"));
  // Son kapanan deneme analiz bekliyorsa
  const an = analizBekleyen(v.dv, v.defter, odevler, odevSatir);
  if (an) satirlar.push(bugunSatir(an.href, "🔍", `${gunAdi(an.tarih)} denemeni analiz et · ${analizDk(an.eksik)} dk`, `${an.eksik} yanlış/boş soruya neden seç`));
  const dn = c.yeniden + c.cozemedim;
  if (dn) satirlar.push(bugunSatir("#/defter?durum=acik", "📒", `Defterinde ${dn} soru seni bekliyor`,
    [c.yeniden ? `${c.yeniden} yeniden çöz` : "", c.cozemedim ? `${c.cozemedim} çözemedim` : ""].filter(Boolean).join(" · ")));
  const r = rutinSatiri(sinif, o.alan, saat, pazar, v.etut);
  // Haftanın kazanım görevi: bugüne düşen, yoksa yapılmamış ilk görev
  const gg = gorevGunleri(sinif), bugunku = zayif[gg.indexOf(gunNo())];
  const yapilmadi = x => x && !gorevDurumu(o.id, x.id, yapilan, false);
  const gorev = yapilmadi(bugunku) ? bugunku : zayif.find(yapilmadi);
  const gorevHtml = !gorev ? "" : (() => {
    const k = KZ[gorev.id];
    return `<div class="bugun-satir"><span class="ik" aria-hidden="true">🎯</span><span class="t"><b>${esc(kazanimAdi(k))}</b>
      <span class="small muted">${gorev === bugunku ? "Bugün okul dönüşü" : "Bu haftanın görevi"} · ${esc(dersAdi(k ? k.ders : ""))} · 30 soru</span></span>
      <a class="btn sm" href="${esc(gorevAdresi(k, gorev.id))}">Yaptım → kaydet</a></div>`;
  })();
  const rutin = bugunSatir("#/program", "🗓️", `${r.dilim}: ${r.ne}`, "Programım");
  const rd = v.rutin, rutinBitti = !rd || !rd.kalemler || rd.kalemler.every(k => k.tamam);
  const icerik = satirlar.length || gorevHtml || !rutinBitti ? satirlar.join("") + rutin + gorevHtml
    : `<div class="bugun-satir tamam"><span class="ik" aria-hidden="true">✅</span><span class="t"><b>Bugünlük her şey tamam 👏</b><span class="small muted">Programın: ${esc(r.dilim)} · ${esc(r.ne)}</span></span></div>`;
  return `<div class="panel bugun-kart">
    <div class="bar"><h2>Merhaba ${esc(o.ad)}, bugün</h2><div class="row-gap">${okunmayan ? `<a class="pill b rozet" href="#/bildirim">🔔 ${okunmayan} yeni</a>` : ""}<span class="pill a yks-cip">YKS'ye ${yksyeKalanGun()} gün</span></div></div>
    ${rutinHtml(rd)}
    <div class="bugun-liste">${icerik}</div>
  </div>`;
}

// Günlük rutin: kalem başına "Paragraf 12/20" (dokununca Çalışmam'da o konu açılır), son 7 gün ve seri
function rutinHtml(rd) {
  if (!rd || !rd.kalemler || !rd.kalemler.length) return "";
  const kalem = k => {
    const q = new URLSearchParams({ konu: k.ad, ...(k.ders ? { ders: k.ders } : {}) });
    return `<a class="rutin-kalem${k.tamam ? " tamam" : ""}" href="#/calisma?${q}" aria-label="${esc(k.ad)}: bugün ${k.yapilan} / ${k.hedef} soru${k.tamam ? ", tamam" : ""}">${k.tamam ? `<span aria-hidden="true">✓</span> ` : ""}${esc(k.ad)} <b>${k.yapilan}/${k.hedef}</b></a>`;
  };
  const son7 = rd.son7 || [], gun = son7.filter(g => g.var).length;
  const noktalar = `<span class="rutin-noktalar" role="img" aria-label="Son 7 günün ${gun} gününde çalıştın">${son7.map((g, i) =>
    `<span class="rn${g.var ? " var" : ""}${i === son7.length - 1 ? " bugun" : ""}" title="${esc(gunAdi(g.tarih))} ${esc(trTarih(g.tarih))}: ${g.var ? "çalıştın" : "kayıt yok"}"></span>`).join("")}</span>`;
  let seri;
  if (rd.seri >= 2) seri = `<span class="rutin-seri">🔥 ${rd.seri} günlük seri</span>${rd.bugunVar ? "" : `<span class="small muted">Bugün de bir kayıt ekle, seri sürsün.</span>`}`;
  else if (rd.seri === 1) seri = `<span class="small muted">${rd.bugunVar ? "Yeni seri başladı 🌱 Yarın da gel." : "Dün çalıştın 🌱 Bugün de ekle, seri başlasın."}</span>`;
  else if (son7.some(g => g.var)) seri = `<span class="small muted">Seriye ara verdin, olur böyle. Bugün tek bir kayıtla yeniden başla 💪</span>`;
  else seri = `<span class="small muted">Bugün bir kayıtla serini başlat 🌱</span>`;
  return `<div class="rutin-kutu">
    <div class="rutin-kalemler"><span class="small muted rutin-bas">Günlük rutin</span>${rd.kalemler.map(kalem).join("")}</div>
    <div class="rutin-alt">${noktalar}${seri}</div>
  </div>`;
}

// ---- Hedefim: bölüm → ders ders hedef net → bu ayın ara hedefi → plandasın / gerideysin ----
const BULUNMA = { "tyt-tr": "TYT Türkçede", "tyt-sos": "TYT Sosyalde", "tyt-mat": "TYT Matematikte", "tyt-fen": "TYT Fende", "ayt-mat": "AYT Matematikte",
  "ayt-fiz": "AYT Fizikte", "ayt-kim": "AYT Kimyada", "ayt-bio": "AYT Biyolojide", "ayt-edb": "AYT Edebiyatta", "ayt-tar": "AYT Tarihte", "ayt-cog": "AYT Coğrafyada" };

function hedefHtml(o, dv, dis = []) {
  const km = kazanimBasarisi(dv.denemeler, dv.cevaplar.filter(c => c.onayli), dv.ek);
  const oturan = Object.values(km).filter(r => r.soru >= ESIK.enAzSoru && r.oran >= ESIK.iyi).length;
  const oturanCip = `<span class="pill g" title="En az ${ESIK.enAzSoru} sorusu çıkmış ve %${Math.round(ESIK.iyi * 100)} ve üstü doğru">Oturan kazanım: ${oturan}</span>`;
  const hedef = hedefDersler(o.hedef, o.alan);
  const bl = bloklar(o.alan).filter(b => hedef[b.k] != null);
  if (!bl.length) return `<div class="panel"><div class="bar"><h2>Hedefim</h2>${oturanCip}</div>
    <p>Hedefini hocan belirleyecek. O zamana kadar her deneme, nereden başladığını gösteriyor. 🌱</p></div>`;
  // Şimdi: son 60 günün sınıf denemeleri + yayın denemeleri (daha yeni / daha çok soru olan ağır basar)
  const simdi = birlesikBlokNetleri(blokNetleri(dv.denemeler, dv.cevaplar, { gun: 60 }), disDenemeBlokNetleri(dis, { gun: 60 }));
  // Başlangıç: öğrencinin ilk 60 günündeki denemeler (sınıf + yayın)
  const dm = Object.fromEntries(dv.denemeler.map(d => [d.id, d]));
  const tarihler = [...dv.cevaplar.filter(c => c.onayli !== false && dm[c.deneme_id] && dm[c.deneme_id].tarih).map(c => dm[c.deneme_id].tarih), ...dis.map(x => x.tarih)].sort();
  const sinir = tarihler.length ? gunEkle(tarihler[0], 60) : null;
  const bas = sinir ? birlesikBlokNetleri(blokNetleri(dv.denemeler.filter(d => d.tarih && d.tarih <= sinir), dv.cevaplar, { gun: 100000 }),
    disDenemeBlokNetleri(dis.filter(x => x.tarih <= sinir), { gun: 100000 })) : {};
  const satirlar = bl.map(b => {
    const t = hedef[b.k], n = simdi[b.k] ? simdi[b.k].net : null, b0 = bas[b.k] ? bas[b.k].net : null;
    const ara = araHedef(t, b0), durum = blokDurumu(n, ara);
    return { ...b, t, n, b0, ara, durum };
  });
  const geride = satirlar.filter(x => x.durum === "geride").sort((a, b) => (b.ara - b.n) - (a.ara - a.n));
  const olculen = satirlar.filter(x => x.durum !== "veri-yok");
  const ozet = geride.length
    ? `${geride.slice(0, 2).map(x => `${BULUNMA[x.k] || x.ad + "'de"} ${f1(x.ara - x.n)} net`).join(", ")} gerideysin — bu hafta önce ${geride.length > 1 ? "bunlar" : "bu"}.`
    : !olculen.length ? "Deneme çözdükçe her dersin burada ölçülecek."
    : olculen.length < satirlar.length ? "Ölçülen derslerde bu ay plandasın 👏" : "Bu ay plandasın 👏";
  const yuzde = (x, t) => Math.round(clamp(x / t, 0, 1) * 100);
  const satir = x => x.durum === "veri-yok" ? `<div class="hm-satir"><div class="hm-ust"><b>${esc(x.ad)}</b><span class="small muted hm-sag">hedef ${f1(x.t)} · <span class="pill n">${esc(DURUM_AD[x.durum])}</span></span></div></div>` : `<div class="hm-satir">
      <div class="hm-ust"><b>${esc(x.ad)}</b><span class="pill ${DURUM_RENK[x.durum]}">${esc(DURUM_AD[x.durum])}</span></div>
      <div class="hm-cubuk" role="img" aria-label="${esc(x.ad)}: şimdi ${f1(x.n)}, bu ay ${f1(x.ara)}, hedef ${f1(x.t)} net">${x.n != null ? `<span class="dolu ${DURUM_RENK[x.durum]}" style="width:${yuzde(x.n, x.t)}%"></span>` : ""}<i style="left:${yuzde(x.ara, x.t)}%" title="Bu ayın hedefi"></i></div>
      <div class="hm-sayi small"><span>Şimdi <b>${x.n == null ? "–" : f1(x.n)}</b>${x.n != null && x.b0 != null && x.n - x.b0 >= 0.5 ? ` <span class="up">▲ ${f1(x.n - x.b0)}</span>` : ""}</span><span>Bu ay <b>${f1(x.ara)}</b></span><span>Hedef <b>${f1(x.t)}</b></span></div>
    </div>`;
  const h = o.hedef || {};
  return `<div class="panel hedefim"><div class="bar"><h2>Hedefim${h.bolum ? ": " + esc(h.bolum) : ""}</h2>${oturanCip}</div>
    ${h.puan ? `<p class="small muted">Yaklaşık puan ${esc(h.puan)}</p>` : ""}
    <p class="hm-ozet${geride.length ? " geride" : ""}">${esc(ozet)}</p>
    <div class="hm-liste">${[...olculen, ...satirlar.filter(x => x.durum === "veri-yok")].map(satir).join("")}</div>
    <p class="small muted">Netler son 60 günün denemelerinden${dis.length ? " (yayın denemelerin dahil)" : ""}; ▲ ilk denemelerine göre artış. Dikey çizgi: bu ayın ara hedefi. Hedefler yaklaşıktır, puanlar her yıl değişir.</p></div>`;
}

// disL: bu bölümün yayın denemeleri (tam TYT ya da alanın AYT'si); yalnız aynı ölçekteki türün grafiğine eklenir
function bolumHtml(b, o, disL = [], kendi = false) {
  const turler = [...new Set(b.liste.map(s => s.deneme.tur))];
  if (disL.length && !turler.includes(b.disTur)) turler.push(b.disTur);
  if (!turler.length) return `<div class="panel"><h2>${esc(b.ad)} · Nereye gidiyorum?</h2>${bos(`Henüz ${b.ad} denemesi çözülmedi. İlk denemeden sonra grafik burada çıkar.`)}${kendi && b.disTur ? `<a class="btn ghost sm yd-ekle-bag" href="#/deneme?dis=ekle">+ Yayın denemesi ekle</a>` : ""}</div>`;
  // Varsayılan: en son çözülen deneme türü (yayın denemesi daha yeniyse onun türü)
  if (!turler.includes(secili[b.k])) {
    const sonIc = b.liste[b.liste.length - 1], sonDis = disL[disL.length - 1];
    secili[b.k] = sonIc && (!sonDis || sonIc.deneme.tarih >= sonDis.tarih) ? sonIc.deneme.tur : b.disTur;
  }
  const tur = secili[b.k], pts = b.liste.filter(s => s.deneme.tur === tur);
  const disPts = tur === b.disTur ? disL : [];
  const enCok = (DENEME_TURLERI[tur] && DENEME_TURLERI[tur].hedefSoru) || Math.max(...pts.map(p => (p.deneme.sorular || []).length), 10);
  const hedef = turHedefi(tur, o.hedef);
  const seriler = [];
  if (pts.length) seriler.push({ ad: disPts.length ? "Sınıf denemesi" : turAdi(tur) + " neti", renk: "var(--accent)",
    degerler: pts.map(p => ({ t: p.deneme.tarih, y: Math.round(p.net * 100) / 100, ipucu: `${p.deneme.ad || turAdi(tur)} · ${kisaTarih(p.deneme.tarih)}: ${f1(p.net)} net` })) });
  if (disPts.length) seriler.push({ ad: "Yayın " + disTurAdi(b.disTur), renk: "var(--good)", kare: true,
    degerler: disPts.map(x => ({ t: x.tarih, y: Math.round((Number(x.toplam_net) || 0) * 100) / 100,
      ipucu: `${x.yayin} · ${kisaTarih(x.tarih)}: ${f1(x.toplam_net)} net${x.siralama ? ` · Türkiye ${Number(x.siralama).toLocaleString("tr-TR")}. sıra` : ""}${x.siralama && x.katilimci ? ` (${ilkYuzde(x.siralama, x.katilimci)})` : ""}` })) });
  const grafik = netGrafigi(seriler, { hedef, enCok, yuk: 200 });
  // Tahmin: aynı ölçekteki sınıf ve yayın denemeleri birlikte (tarih sırasıyla)
  const hepsi = [...pts, ...disPts.map(x => ({ deneme: { tarih: x.tarih }, net: Number(x.toplam_net) || 0 }))].sort((a, c) => a.deneme.tarih < c.deneme.tarih ? -1 : a.deneme.tarih > c.deneme.tarih ? 1 : 0);
  return `<div class="panel">
    <div class="bar"><h2>${esc(b.ad)} · netlerim</h2>
      ${turler.length > 1 ? `<select data-bolum="${b.k}" aria-label="Deneme türü">${turler.map(t => `<option value="${t}" ${t === tur ? "selected" : ""}>${esc(turAdi(t))}</option>`).join("")}</select>` : `<span class="pill n">${esc(turAdi(tur))}</span>`}</div>
    ${grafik}
    ${hedef != null ? `<p class="small muted">Kesikli çizgi: hedefin (${o.hedef && o.hedef.bolum ? esc(o.hedef.bolum) + ", " : ""}${f1(hedef)} net bu deneme türünde).</p>` : ""}
    ${disPts.length ? `<p class="small muted">Yeşil kareler: yayın denemelerin. Üzerine gelince ya da dokununca sıralaman görünür.</p>` : kendi && tur === b.disTur ? `<p class="small muted">Dışarıda yayın denemesi çözdüysen <a href="#/deneme?dis=ekle">ekle</a>; grafikte burada görünür.</p>` : ""}
    ${tahminHtml(hepsi, hedef, enCok)}
  </div>`;
}

// Net grafiği (SVG): x ekseni tarih (serilerin tarihleri birleşik), her noktanın kendi ipucu metni var.
// seriler: [{ad, renk, kare?, degerler: [{t: "YYYY-MM-DD", y, ipucu}]}]
function netGrafigi(seriler, { yuk = 200, hedef = null, enCok = null } = {}) {
  const W = 600, H = yuk, P = { l: 32, r: 12, t: 12, b: 26 };
  const tarihler = [...new Set(seriler.flatMap(s => s.degerler.map(v => v.t)))].sort();
  const ix = Object.fromEntries(tarihler.map((t, i) => [t, i]));
  const n = Math.max(1, tarihler.length - 1);
  const tum = seriler.flatMap(s => s.degerler.map(v => v.y)).filter(v => v != null);
  const ymax = enCok != null ? Math.max(enCok, ...tum) : Math.max(10, hedef || 0, ...tum) * 1.1;
  const X = t => P.l + (W - P.l - P.r) * ix[t] / n, Y = v => P.t + (H - P.t - P.b) * (1 - v / ymax);
  let g = "";
  for (let k = 0; k <= 4; k++) { const v = ymax * k / 4; g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`; }
  if (hedef != null) g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(hedef)}" y2="${Y(hedef)}" stroke="var(--warm)" stroke-dasharray="6 5" stroke-width="1.5"/><text x="${W - P.r}" y="${Y(hedef) - 5}" text-anchor="end" style="fill:var(--warm)">hedef ${f1(hedef)}</text>`;
  const adim = Math.ceil(tarihler.length / 8);
  tarihler.forEach((t, i) => { if (i % adim === 0 || i === tarihler.length - 1) g += `<text x="${X(t)}" y="${H - 8}" text-anchor="middle">${esc(kisaTarih(t))}</text>`; });
  for (const s of seriler) {
    const d = [...s.degerler].filter(v => v.y != null).sort((a, b) => ix[a.t] - ix[b.t]);
    if (d.length > 1) g += `<polyline fill="none" stroke="${s.renk}" stroke-width="2.5" stroke-linejoin="round" points="${d.map(v => `${X(v.t)},${Y(v.y)}`).join(" ")}"/>`;
    for (const v of d) {
      const ipucu = `<title>${esc(v.ipucu || `${s.ad} · ${kisaTarih(v.t)}: ${f1(v.y)}`)}</title>`;
      g += s.kare ? `<rect x="${X(v.t) - 5}" y="${Y(v.y) - 5}" width="10" height="10" rx="2" fill="${s.renk}" tabindex="0">${ipucu}</rect>`
        : `<circle cx="${X(v.t)}" cy="${Y(v.y)}" r="4" fill="${s.renk}" tabindex="0">${ipucu}</circle>`;
    }
  }
  const lej = seriler.length > 1 ? `<div class="legend">${seriler.map(s => `<span><span style="display:inline-block;width:10px;height:10px;border-radius:${s.kare ? "2px" : "50%"};background:${s.renk}"></span> ${esc(s.ad)}</span>`).join("")}</div>` : "";
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(seriler.map(s => s.ad).join(", "))} grafiği">${g}</svg>${lej}`;
}

// "Türkiye sıralaman" kutucuğu: son sıralama, yüzdelik, aynı türdeki bir öncekine göre değişim (küçük sayı daha iyi)
function siralamaTile(dis, kendi) {
  const l = dis.filter(x => Number(x.siralama) > 0);
  const son = l[l.length - 1];
  if (!son) return kendi ? `<div class="tile sira-tile"><span class="k">Türkiye sıralaman</span><span class="v">–</span><a class="d" href="#/deneme?dis=ekle">Yayın denemesi ekle ›</a></div>` : "";
  const ayni = l.filter(x => x.tur === son.tur), onceki = ayni.length > 1 ? ayni[ayni.length - 2] : null;
  const fark = onceki ? Number(onceki.siralama) - Number(son.siralama) : null;
  const yz = ilkYuzde(son.siralama, son.katilimci), sayi = x => Number(x).toLocaleString("tr-TR");
  const deg = fark == null ? `<span class="d flat">${esc(disTurAdi(son.tur))} · ${esc(son.yayin)}</span>`
    : fark > 0 ? `<span class="d up">▲ ${sayi(fark)} sıra yükseldin</span>` : fark < 0 ? `<span class="d down">▼ ${sayi(-fark)} sıra</span>` : `<span class="d flat">▬ aynı sıra</span>`;
  return `<div class="tile sira-tile" title="${esc(son.yayin)} · ${esc(trTarih(son.tarih))} · ${esc(disTurAdi(son.tur))}${onceki ? ` · önceki ${sayi(onceki.siralama)}` : ""}"><span class="k">Türkiye sıralaman · ${esc(disTurAdi(son.tur))}</span><span class="v">${sayi(son.siralama)}</span>${yz ? `<span class="d flat">${esc(yz)}</span>` : ""}${deg}</div>`;
}

// Neredeyim / Nereye gidiyorum / Ne olabilirim (x ekseni hafta: denemeler arası gerçek süre)
function tahminHtml(pts, hedef, enCok) {
  const son = pts[pts.length - 1];
  const ilk = pts[0].deneme.tarih;
  const xy = pts.map(p => ({ x: gunFarki(ilk, p.deneme.tarih) / 7, y: p.net })).slice(-8);
  const son3 = pts.slice(-3), ort3 = son3.reduce((a, p) => a + p.net, 0) / son3.length;
  const nerede = `<div class="callout"><span class="small muted">Neredeyim?</span><span>Son denemede <b class="big">${f1(son.net)}</b> net</span>
    <span class="small">Son ${son3.length} denemenin ortalaması ${f1(ort3)} net${hedef != null ? ` · hedefe ${son.net >= hedef ? "ulaştın 🎉" : f1(hedef - son.net) + " net kaldı"}` : ""}</span></div>`;
  const e = xy.length >= 2 ? egilim(xy) : null;
  if (!e || xy.length < 3) return `<div class="tahmin">${nerede}<div class="callout"><span class="small muted">Nereye gidiyorum?</span><span>Gidişatı görmek için bu türde en az 3 deneme gerekir.</span></div></div>`;
  const sonX = xy[xy.length - 1].x;
  const sd = Math.sqrt(xy.reduce((a, p) => a + (p.y - (e.a + e.b * p.x)) ** 2, 0) / Math.max(1, xy.length - 2));
  const orta = clamp(e.a + e.b * (sonX + 10), 0, enCok), alt = clamp(orta - sd, 0, enCok), ust = clamp(orta + sd, 0, enCok);
  const kac = hedef != null && e.b > 0.05 && son.net < hedef ? Math.ceil((hedef - son.net) / e.b) : null;
  const yon = e.b > 0.1 ? "yükseliyor ▲" : e.b < -0.1 ? "düşüyor ▼" : "yerinde sayıyor ▬";
  return `<div class="tahmin">${nerede}
    <div class="callout"><span class="small muted">Nereye gidiyorum?</span><span>Netin <b>${yon}</b>: haftada ortalama <b>${e.b >= 0 ? "+" : ""}${f1(e.b)}</b> net.</span>
      <span class="small">${hedef == null ? "" : son.net >= hedef ? "Hedefi geçtin. Şimdi kalıcı hâle getirme zamanı." : kac ? `Bu hızla hedefe yaklaşık <b>${kac} haftada</b> ulaşırsın.` : "Şu an hedefe doğru yükselmiyorsun. Aşağıdaki zayıf kazanımlardan başla."}</span></div>
    <div class="callout"><span class="small muted">Ne olabilirim? · 10 hafta sonra</span><span>Bu hızla: <b class="big">${f1(alt)} – ${f1(ust)}</b> net</span>
      <span class="small muted">Tahmin son denemelerin eğilimine bakar; kesin sonuç değil, yön göstergesidir.</span></div>
  </div>`;
}

function aytCanliHtml(ayt, gunluk, aytDis = []) {
  const aytGun = gunluk.filter(g => g.ayt_soru).length, isGunu = Math.min(5, Math.max(1, ((tarihten(bugun()).getDay() + 6) % 7) + 1));
  const son = ayt[ayt.length - 1], sonDis = aytDis[aytDis.length - 1];
  return `<div class="panel ayt-canli"><div class="bar"><h2>AYT'yi canlı tut</h2><span class="pill m">11. sınıf</span></div>
    <p class="small">Şimdilik ana hedef TYT. Okul derslerin AYT konularıyla aynı; akşam etüdünde okul dersine ek birkaç AYT sorusu çözerek bu bilgiyi taze tut.</p>
    <div class="kv"><span>Bu hafta AYT sorusu çözdüğün gün</span><span>${aytGun} / ${isGunu}</span>
      <span>Son AYT denemesi</span><span>${son ? esc(son.deneme.ad) + " · " + f1(son.net) + " net" : "henüz yok"}</span>
      ${sonDis ? `<span>Son yayın AYT denemesi</span><span>${esc(sonDis.yayin)} · ${f1(sonDis.toplam_net)} net${sonDis.siralama ? " · " + Number(sonDis.siralama).toLocaleString("tr-TR") + ". sıra" : ""}</span>` : ""}</div>
  </div>`;
}

// ---- Geçen hafta: Pazartesi–Pazar özeti. Pzt–Çar açık ve öne çıkar; sonra küçük ve kapalı ----
function haftaOzetiHtml(v, degisim6) {
  const { dv, defter, KZ, odevSatir, gecen, gecenCalisma } = v;
  const [bas, son] = gecen, icinde = t => !!t && String(t).slice(0, 10) >= bas && String(t).slice(0, 10) <= son;
  const sat = [];
  // Denemeler: aynı türdeki bir önceki denemeyle karşılaştır; tür rekoru
  const hafta = dv.sonuclar.filter(s => icinde(s.deneme.tarih));
  for (const s of hafta) {
    const ayni = dv.sonuclar.filter(x => x.deneme.tur === s.deneme.tur), i = ayni.indexOf(s), onceki = i > 0 ? ayni[i - 1] : null;
    const fark = onceki ? s.net - onceki.net : null;
    const rekor = ayni.length > 1 && ayni.every(x => x === s || x.net < s.net);
    const fs = fark == null ? "" : fark > 0.05 ? `<span class="up">▲ +${f1(fark)}</span>` : fark < -0.05 ? `<span class="down">▼ ${f1(fark)}</span>` : `<span class="muted">= aynı</span>`;
    sat.push(`<li>📝 <b>${esc(turAdi(s.deneme.tur))}: ${f1(s.net)} net</b> ${fs}${onceki ? ` <span class="small muted">(önceki ${f1(onceki.net)})</span>` : ""}${rekor ? ` <span class="pill g">🏆 Bu türde en iyi netin!</span>` : ""}</li>`);
  }
  if (hafta.some(s => { const ayni = dv.sonuclar.filter(x => x.deneme.tur === s.deneme.tur), i = ayni.indexOf(s); return i > 0 && s.net < ayni[i - 1].net - 0.5; }))
    sat.push(`<li class="small muted">Düşüş de olur; denemeyi analiz ettiysen neden düştüğünü biliyorsun, gerisi tekrar.</li>`);
  // Çözülen soru: çalışma kaydı + teslim edilen ödevler
  const cal = gecenCalisma.reduce((a, x) => a + (x.dogru || 0) + (x.yanlis || 0) + (x.bos || 0), 0);
  const odv = odevSatir.filter(x => x.teslim && icinde(x.teslim)).reduce((a, x) => a + (x.dogru || 0) + (x.yanlis || 0) + (x.bos || 0), 0);
  if (cal + odv) sat.push(`<li>✏️ <b>${cal + odv} soru çözdün</b> <span class="small muted">(${[cal ? cal + " çalışma" : "", odv ? odv + " ödev" : ""].filter(Boolean).join(" + ")})</span></li>`);
  // Defter: anladım / kalıcı olanlar
  const anl = defter.filter(x => (x.durum === "anladim" || x.durum === "kalici") && icinde(x.anladim_tarih)).length;
  const kal = defter.filter(x => x.durum === "kalici" && icinde(x.guncelleme)).length;
  if (anl || kal) sat.push(`<li>📒 <b>${[anl ? anl + " soru anladım" : "", kal ? kal + " soru kalıcı ✓✓" : ""].filter(Boolean).join(", ")}</b> oldu</li>`);
  // Gelişen kazanımlar (son 6 hafta öncesine göre)
  const gel = Object.entries(degisim6).filter(([, r]) => r.fark != null && r.fark > 0.1).sort((a, b) => b[1].fark - a[1].fark).slice(0, 3);
  if (gel.length) sat.push(`<li>📈 <b>Gelişen kazanımlar</b><ul class="hf-kz">${gel.map(([id, r]) => `<li>${esc(kazanimAdi(KZ[id]))} <span class="up">${esc(degisimMetni(r))}</span></li>`).join("")}</ul></li>`);
  const acik = gunNo() <= 2;
  const bos_ = `<p class="small muted">Geçen hafta kayıtlı deneme, çalışma ya da defter ilerlemesi yok. Bu hafta küçük bir adımla başla: bir deneme analizi ya da 20 soru 💪</p>`;
  const ozet = !sat.length ? "kayıt yok" : [hafta.length ? hafta.length + " deneme" : "", cal + odv ? cal + odv + " soru" : "", gel.length ? gel.length + " kazanım ▲" : ""].filter(Boolean).join(" · ") || "özet";
  return `<details class="panel hafta-ozet${acik ? " one" : ""}"${acik ? " open" : ""}>
    <summary><h2>Geçen hafta</h2><span class="small muted">${trTarih(bas)} – ${trTarih(son)} · ${esc(ozet)}</span></summary>
    ${sat.length ? `<ul class="hf-liste">${sat.join("")}</ul>` : bos_}
  </details>`;
}

function haritaHtml(dv, KZ, degisim6 = {}) {
  const km = kazanimBasarisi(dv.denemeler, dv.cevaplar.filter(c => c.onayli), dv.ek);
  const ids = Object.keys(km);
  const y = x => Math.round(x * 100);
  const lejant = `<div class="legend"><span class="kz g">Oturdu %${y(ESIK.iyi)}+</span><span class="kz m">Yarım %${y(ESIK.zayif)}–${y(ESIK.iyi)}</span><span class="kz b">Eksik %${y(ESIK.zayif)} altı</span><span class="kz n">Henüz az soru</span></div>`;
  if (!ids.length) return `<div class="panel"><div class="bar"><h2>Kazanım haritam</h2>${lejant}</div>${bos("Deneme çözdükçe kazanımların burada renklenecek.")}</div>`;
  const dersler = grupla(ids, id => (KZ[id] && KZ[id].ders) || "diger");
  return `<div class="panel"><div class="bar"><h2>Kazanım haritam</h2>${lejant}</div>
    <div class="kmap">${Object.entries(dersler).map(([d, l]) => `<h3>${esc(dersAdi(d))}</h3><div class="row">${sirala(l, id => KZ[id] ? KZ[id].sira : 999).map(id => {
      const r = km[id], dm = degisimMetni(degisim6[id]), yon = !dm ? "" : degisim6[id].fark > 0.05 ? "up" : degisim6[id].fark < -0.05 ? "down" : "flat";
      return `<span class="kz ${basariRengi(r)}" title="${r.soru} sorudan ${r.dogru} doğru (%${Math.round((r.oran || 0) * 100)})${dm ? " · 6 hafta önce → şimdi: " + esc(dm) : ""}">${esc(kazanimAdi(KZ[id]))}${dm ? ` · <span class="kz-deg ${yon}">${esc(dm)}</span>` : r.soru ? " · %" + Math.round(r.oran * 100) : ""}</span>`;
    }).join("")}</div>`).join("")}</div>
    <p class="small muted">"%33 → %70 ▲": 6 haftadan önceki başarın → son 6 haftadaki başarın (iki dönemde de en az ${ESIK.enAzSoru} soru varsa).</p></div>`;
}
