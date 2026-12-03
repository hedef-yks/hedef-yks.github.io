// Günlük rutin: her gün çözülmesi gereken sabit kalemler (ör. 20 paragraf, 20 problem) ve
// öğrencinin kendi çalışma serisi. Hoca kalemleri ayardan değiştirebilir: ayar "rutin_kota".
// Sayım "Çalışmam" kayıtlarından yapılır: konu metni kalemin adını içeren bugünkü kayıtlar.
import { bugun, gunEkle, isoTarih } from "../core/util.js";
const yerelGun = ts => isoTarih(new Date(ts)); // zaman damgasını Türkiye saatine göre güne çevir (UTC değil)

export const VARSAYILAN_KOTA = [
  { id: "paragraf", ad: "Paragraf", ders: "tr", hedef: 20 },
  { id: "problem", ad: "Problem", ders: "mat", hedef: 20 },
];

const kucuk = s => String(s || "").toLocaleLowerCase("tr");

export async function kotaKalemleri(api) {
  try {
    const a = await api.ayar("rutin_kota");
    if (Array.isArray(a) && a.length) return a.filter(k => k && k.ad && k.hedef > 0);
  } catch { /* ayar yoksa varsayılan */ }
  return VARSAYILAN_KOTA;
}

// Bir çalışma kaydı hangi kaleme sayılır? (konu metninde kalemin adı geçiyorsa; ders de tutmalı)
export function kalemeAitMi(kalem, c) {
  if (kalem.ders && c.ders && kalem.ders !== c.ders && !(kalem.ders === "mat" && c.ders === "geo")) return false;
  return kucuk(c.konu).includes(kucuk(kalem.ad));
}

// Seri: bugünden (bugün henüz bir şey yoksa dünden) geriye, her gün en az bir etkinlik
// (çalışma kaydı, ödev teslimi ya da defter hareketi) olan ardışık gün sayısı.
export function seriHesapla({ calismalar = [], odevSatirlari = [], defter = [] }, bugunT = bugun()) {
  const gunler = new Set();
  for (const c of calismalar) if (c.tarih) gunler.add(c.tarih);
  for (const s of odevSatirlari) if (s.teslim) gunler.add(yerelGun(s.teslim));
  for (const f of defter) if (f.guncelleme && f.guncelleme !== f.olusturma) gunler.add(yerelGun(f.guncelleme));
  let g = gunler.has(bugunT) ? bugunT : gunEkle(bugunT, -1), n = 0;
  while (gunler.has(g)) { n++; g = gunEkle(g, -1); }
  return { seri: n, bugunVar: gunler.has(bugunT), gunler };
}

// Öğrencinin bugünkü rutin durumu.
// Dönüş: {kalemler: [{id, ad, ders, hedef, yapilan, tamam}], seri, bugunVar, son7: [{tarih, var}]}
export async function rutinDurumu(api, ogrenci_id) {
  const bas = gunEkle(bugun(), -60);
  const [kalemler, calismalar, odevSatirlari, defter] = await Promise.all([
    kotaKalemleri(api),
    api.calisma({ ogrenci_id, aralik: [bas, null] }).catch(() => []),
    api.odevOgrencileri({ ogrenci_id }).catch(() => []),
    api.defter({ ogrenci_id }).catch(() => []),
  ]);
  const bugunkuler = calismalar.filter(c => c.tarih === bugun());
  const k = kalemler.map(x => {
    const yapilan = bugunkuler.filter(c => kalemeAitMi(x, c)).reduce((t, c) => t + (c.dogru || 0) + (c.yanlis || 0) + (c.bos || 0), 0);
    return { ...x, yapilan, tamam: yapilan >= x.hedef };
  });
  const s = seriHesapla({ calismalar, odevSatirlari, defter });
  const son7 = [];
  for (let i = 6; i >= 0; i--) { const t = gunEkle(bugun(), -i); son7.push({ tarih: t, var: s.gunler.has(t) }); }
  return { kalemler: k, seri: s.seri, bugunVar: s.bugunVar, son7 };
}
