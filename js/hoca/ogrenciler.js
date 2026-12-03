// Öğrenciler: hesap aç (veli onayı şart), şifre sıfırla, hedefleri düzenle, pasifleştir.
import { esc, sirala } from "../core/util.js";
import { toast, pencere, onayla, bos, pill, $, $$ } from "../core/ui.js";
import { adres } from "../core/router.js";
import { sinifVerisi, sayfaBaslik, alanAdi, secenekler } from "./ortak.js";
import { bloklar, HAZIR, hedefDersler } from "../core/hedef.js";

// Hedef bölümü: hazır hedef seçenekleri + ders bloğu başına net (alan değişince yeniden çizilir)
const yuvarla = v => Math.round(v * 100) / 100;
const hazirSecenekleri = (alan, hazirId) => {
  const hz = HAZIR.filter(x => x.alan === alan);
  return secenekler([["", "Özel (kendim yazarım)"], ...hz.map(x => [x.id, x.ad])], hz.some(x => x.id === hazirId) ? hazirId : "");
};
function hedefAlanlari(alan, netler) {
  const blok = bloklar(alan);
  const kutu = b => `<label class="f"><span>${esc(b.ad)} <span class="muted">/ ${b.soru}</span></span><input type="number" data-blok="${b.k}" min="0" max="${b.soru}" step="0.25" value="${esc(netler[b.k] ?? "")}"></label>`;
  return `<div class="hedef-bloklar"><b class="small">TYT netleri</b><div class="hedef-net">${blok.filter(b => b.sinav === "TYT").map(kutu).join("")}</div>
      <b class="small">AYT netleri</b><div class="hedef-net">${blok.filter(b => b.sinav === "AYT").map(kutu).join("")}</div>
      <span class="small" id="hedefToplam"></span></div>`;
}

const rastgeleSifre = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(100000 + (a[0] % 900000)); };
const asciiAd = s => String(s || "").trim().toLocaleLowerCase("tr").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/\s+/g, ".").replace(/[^a-z0-9._-]/g, "");

export async function ogrencilerEkrani(el, params, ctx) {
  const { api } = ctx;
  const [V, duzey] = await Promise.all([sinifVerisi(api), api.ayar("sinif_duzeyi")]);
  if (!ctx.gecerli()) return;
  const tekrar = () => ogrencilerEkrani(el, params, ctx);
  const tum = [...V.ogrenciler, ...sirala(V.pasifler, "ad")];
  const satir = o => {
    const h = o.hedef || {};
    return `<div class="task${o.aktif === false ? " eski" : ""}"><div class="t"><b>${esc(o.ad)} ${pill(o.alan || "–", "a")} ${o.aktif === false ? pill("Pasif", "b") : ""}</b>
      <span class="small muted">Kullanıcı adı: <b>${esc(o.kullanici_adi)}</b> · ${esc(o.sinif || "–")}. sınıf${o.veli_onay ? "" : " · veli onayı yok"}</span>
      <span class="small">Hedef: TYT ${esc(h.tyt_net ?? "–")} · AYT ${esc(h.ayt_net ?? "–")} · ${esc(h.bolum || "bölüm yok")} · OBP ${esc(h.obp ?? "–")}</span></div>
      <div class="row-gap"><button class="btn ghost sm" data-duz="${o.id}">Düzenle</button><button class="btn ghost sm" data-sif="${o.id}">Şifre sıfırla</button>
        <button class="btn ghost sm" data-pas="${o.id}">${o.aktif === false ? "Etkinleştir" : "Pasifleştir"}</button>${o.aktif === false ? "" : `<a class="btn ghost sm" href="${adres("ogrenci", { id: o.id })}">Karne</a>`}</div></div>`;
  };
  el.innerHTML = sayfaBaslik("Öğrenciler", `<span class="small muted">${V.ogrenciler.length} etkin${V.pasifler.length ? ", " + V.pasifler.length + " pasif" : ""}</span>`) + `
    <div class="panel"><h2>Yeni hesap aç</h2>
      <form id="hesapForm" class="grid2" autocomplete="off">
        <label class="f">Ad soyad<input type="text" name="ad" required maxlength="60" placeholder="Ör. Ali Yılmaz"></label>
        <label class="f">Kullanıcı adı<input type="text" name="ka" required maxlength="30" autocapitalize="none" spellcheck="false" placeholder="ali.yilmaz"></label>
        <label class="f">Şifre (6 rakam)<span class="row-gap"><input type="text" name="sifre" inputmode="numeric" pattern="\\d{6}" maxlength="6" required value="${rastgeleSifre()}" style="width:110px"><button type="button" class="btn ghost sm" id="yeniSifre">Yeni üret</button></span></label>
        <label class="f">Alan<select name="alan">${secenekler([["SAY", "Sayısal"], ["EA", "Eşit Ağırlık"]])}</select></label>
        <label class="f">Sınıf<select name="sinif">${secenekler([[11, "11. sınıf"], [12, "12. sınıf"]], duzey || 11)}</select></label>
        <label class="row-gap small veli"><input type="checkbox" name="veli"> <span><b>Veli onay formu imzalandı.</b> İmzalı form olmadan hesap açılmaz (KVKK).</span></label>
        <div><button class="btn" type="submit" id="acBtn" disabled>Hesabı aç</button></div>
      </form></div>
    <div class="panel"><h2>Hesaplar</h2>${tum.length ? `<div class="tasks">${tum.map(satir).join("")}</div>` : bos("Henüz öğrenci yok.")}</div>`;

  const f = $("#hesapForm", el);
  let kaElle = false;
  f.ad.oninput = () => { if (!kaElle) f.ka.value = asciiAd(f.ad.value); };
  f.ka.oninput = () => { kaElle = true; };
  f.veli.onchange = () => { $("#acBtn", el).disabled = !f.veli.checked; };
  $("#yeniSifre", el).onclick = () => { f.sifre.value = rastgeleSifre(); };
  f.onsubmit = async e => {
    e.preventDefault();
    if (!f.veli.checked) { toast("Önce veli onay formunun imzalandığını işaretleyin."); return; }
    const k = { ad: f.ad.value.trim(), kullanici_adi: f.ka.value.trim(), sifre: f.sifre.value.trim(), rol: "ogrenci", alan: f.alan.value, sinif: Number(f.sinif.value), veli_onay: true };
    if (!k.ad) { toast("Ad yazın."); return; }
    $("#acBtn", el).disabled = true;
    try {
      const yeni = await api.hesapAc(k);
      pencere(`<h2>Hesap açıldı</h2><p>Bu giriş bilgilerini öğrenciye (<b>${esc(yeni.ad)}</b>) verin:</p>
        <div class="kv" style="font-size:16px"><span>Kullanıcı adı</span><span>${esc(yeni.kullanici_adi)}</span><span>Şifre</span><span>${esc(k.sifre)}</span></div>
        <p class="small muted">Şifre bir daha gösterilmez. Unutursa buradan sıfırlayabilirsiniz.</p><div><button class="btn" data-t>Tamam</button></div>`, (p, kapat) => { $("[data-t]", p).onclick = kapat; });
      tekrar();
    } catch (err) { toast(err.message); $("#acBtn", el).disabled = false; }
  };

  const bul = id => tum.find(o => o.id === id);
  $$("[data-sif]", el).forEach(b => b.onclick = () => {
    const o = bul(b.dataset.sif), yeni = rastgeleSifre();
    pencere(`<h2>${esc(o.ad)} · şifre sıfırla</h2>
      <label class="f">Yeni şifre (6 rakam)<input type="text" id="ys" inputmode="numeric" maxlength="6" value="${yeni}"></label>
      <div class="row-gap" style="justify-content:flex-end"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-k>Şifreyi değiştir</button></div>`, (p, kapat) => {
      $("[data-v]", p).onclick = kapat;
      $("[data-k]", p).onclick = async () => {
        const s = $("#ys", p).value.trim();
        try { await api.sifreSifirla(o.id, s); kapat(); toast(`${o.ad} için yeni şifre: ${s}`, 6000); } catch (err) { toast(err.message); }
      };
    });
  });
  $$("[data-pas]", el).forEach(b => b.onclick = async () => {
    const o = bul(b.dataset.pas), pasif = o.aktif !== false;
    if (!await onayla(pasif ? `${o.ad} pasifleştirilsin mi? Giriş yapamaz; verileri silinmez.` : `${o.ad} yeniden etkinleştirilsin mi?`, pasif ? "Pasifleştir" : "Etkinleştir")) return;
    try { await api.kullaniciKaydet({ id: o.id, aktif: !pasif }); toast(pasif ? "Pasifleştirildi." : "Etkinleştirildi."); tekrar(); } catch (err) { toast(err.message); }
  });
  $$("[data-duz]", el).forEach(b => b.onclick = () => {
    const o = bul(b.dataset.duz), h = o.hedef || {};
    pencere(`<h2>${esc(o.ad)} · düzenle</h2>
      <form id="duzForm" class="grid2">
        <label class="f">Ad soyad<input type="text" name="ad" value="${esc(o.ad)}" required maxlength="60"></label>
        <label class="f">Alan<select name="alan">${secenekler([["SAY", "Sayısal"], ["EA", "Eşit Ağırlık"]], o.alan)}</select></label>
        <label class="f">Sınıf<select name="sinif">${secenekler([[11, "11. sınıf"], [12, "12. sınıf"]], o.sinif || 11)}</select></label>
        <label class="row-gap small"><input type="checkbox" name="veli" ${o.veli_onay ? "checked" : ""}> Veli onay formu imzalandı</label>
        <h3 class="hedef-baslik">Hedef</h3>
        <label class="f">Hazır hedef<select name="hazir"></select></label>
        <label class="f">Hedef bölüm<input type="text" name="bolum" value="${esc(h.bolum || "")}" maxlength="80" placeholder="Ör. Tıp"></label>
        <label class="f">Hedef puan (isteğe bağlı)<input type="number" name="puan" min="0" max="560" step="1" value="${esc(h.puan ?? "")}"></label>
        <label class="f">Hedef okul ortalaması (100'lük)<input type="number" name="obp" min="0" max="100" step="0.5" value="${esc(h.obp ?? "")}"></label>
        <div id="hedefAlan" class="hedef-alan"></div>
        <p class="small muted hedef-not">Puan–net ilişkisi her yıl değişir; bu sayılar yaklaşık, gerekirse düzeltin.</p>
      </form>
      <div class="row-gap" style="justify-content:flex-end"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-k>Kaydet</button></div>`, (p, kapat) => {
      $("[data-v]", p).onclick = kapat;
      const f0 = $("#duzForm", p), ha = $("#hedefAlan", p);
      let netler = { ...hedefDersler(h, o.alan) }, hazir = h.hazir || "";
      const oku = () => { for (const i of $$("[data-blok]", ha)) netler[i.dataset.blok] = i.value === "" ? null : Number(i.value); };
      const toplam = () => {
        const t = { TYT: 0, AYT: 0 };
        for (const b of bloklar(f0.alan.value)) if (netler[b.k] != null) t[b.sinav] += netler[b.k];
        $("#hedefToplam", ha).textContent = `Toplam: TYT ${yuvarla(t.TYT)} · AYT ${yuvarla(t.AYT)} net`;
      };
      const ciz = () => {
        ha.innerHTML = hedefAlanlari(f0.alan.value, netler);
        f0.hazir.innerHTML = hazirSecenekleri(f0.alan.value, hazir);
        f0.hazir.onchange = e => {
          const onceki = HAZIR.find(x => x.id === hazir), yeni = HAZIR.find(x => x.id === e.target.value);
          hazir = e.target.value;
          if (yeni) {
            netler = { ...yeni.dersler };
            if (!f0.bolum.value.trim() || (onceki && f0.bolum.value.trim() === onceki.ad)) f0.bolum.value = yeni.ad;
            f0.puan.value = yeni.puan ?? ""; f0.obp.value = yeni.obp ?? "";
          }
          ciz();
        };
        $$("[data-blok]", ha).forEach(i => i.oninput = () => { oku(); toplam(); });
        toplam();
      };
      f0.alan.onchange = () => { oku(); if (!HAZIR.some(x => x.id === hazir && x.alan === f0.alan.value)) hazir = ""; ciz(); };
      ciz();
      $("[data-k]", p).onclick = async () => {
        const f2 = $("#duzForm", p), sayi = v => v === "" || v == null ? null : Number(v);
        if (!f2.ad.value.trim()) { toast("Ad boş olamaz."); return; }
        oku();
        const dersler = {}, t = { TYT: 0, AYT: 0 }, girildi = { TYT: false, AYT: false };
        for (const b of bloklar(f2.alan.value)) {
          const v = netler[b.k];
          if (v == null || isNaN(v)) continue;
          dersler[b.k] = Math.max(0, Math.min(b.soru, v)); t[b.sinav] += dersler[b.k]; girildi[b.sinav] = true;
        }
        const hedef = { hazir: hazir || null, bolum: f2.bolum.value.trim(), puan: sayi(f2.puan.value), obp: sayi(f2.obp.value), dersler,
          tyt_net: girildi.TYT ? yuvarla(t.TYT) : null, ayt_net: girildi.AYT ? yuvarla(t.AYT) : null };
        try {
          await api.kullaniciKaydet({ id: o.id, ad: f2.ad.value.trim(), alan: f2.alan.value, sinif: Number(f2.sinif.value), veli_onay: f2.veli.checked,
            hedef });
          kapat(); toast("Kaydedildi."); tekrar();
        } catch (err) { toast(err.message); }
      };
    });
  });
}
