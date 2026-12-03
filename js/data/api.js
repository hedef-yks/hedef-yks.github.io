// API SÖZLEŞMESİ — ekranlar veriye yalnız buradan erişir (docs/SPEC.md 7. bölüm).
// Arka uç config.js'teki BACKEND ile seçilir; iki arka uç da aynı fonksiyonları dışa aktarır.
import { BACKEND } from "../config.js";

const B = BACKEND === "supabase" ? await import("./supabase.js") : await import("./yerel.js");

export const arkaUc = BACKEND;
const sar = ad => (...a) => {
  if (typeof B[ad] !== "function") throw new Error(`"${ad}" bu arka uçta henüz yok.`);
  return B[ad](...a);
};

// Oturum
export const giris = sar("giris");
export const cikis = sar("cikis");
export const ben = sar("ben");
// Kullanıcılar
export const kullanicilar = sar("kullanicilar");
export const kullaniciKaydet = sar("kullaniciKaydet");
export const hesapAc = sar("hesapAc");
export const sifreSifirla = sar("sifreSifirla");
// Kazanımlar
export const kazanimlar = sar("kazanimlar");
export const kazanim = sar("kazanim");
// Denemeler
export const denemeler = sar("denemeler");
export const deneme = sar("deneme");
export const denemeKaydet = sar("denemeKaydet");
export const denemeGorselYukle = sar("denemeGorselYukle");
export const denemeGorselleri = sar("denemeGorselleri"); // (deneme_id) → [{no, yol}]
export const denemeSil = sar("denemeSil");             // (deneme_id)  (yalnız hoca; cevaplar ve görseller de silinir)
export const denemeKapat = sar("denemeKapat");           // (deneme_id) → {onaylanan}; öğrenci cevaplarını onaylar
// Not: öğrenci, deneme "kapali" olana kadar cevap anahtarını göremez (sorular[].ans = null)
// ve gönderdiği cevap onaysız (onayli=false, net yok) kalır; hoca denemeyi kapatınca onaylanır.
export const cevaplar = sar("cevaplar");
export const cevapKaydet = sar("cevapKaydet");
// Soru defteri
export const defter = sar("defter");
export const defterEkle = sar("defterEkle");
export const defterGuncelle = sar("defterGuncelle");
export const defterSil = sar("defterSil");
export const gorselUrl = sar("gorselUrl");
// Soru bankası ve ödev
// Soru görseli bizde değil: sayfa_url resminde kutu {sol, ust, gen, yuk} (yüzde) dikdörtgeni (lib/soruGorsel.js).
export const sorular = sar("sorular");               // ({sinav?, ders?, konu?, kazanim_id?, idler?}) → [soru] (cevapsız)
export const soruAnahtari = sar("soruAnahtari");     // (idler) → {soru_id: "B"}  (yalnız hoca/mesul)
export const odevler = sar("odevler");               // () → [odev]  (öğrenci: yalnız kendine verilenler)
export const odev = sar("odev");                     // (id) → odev | null
export const odevKaydet = sar("odevKaydet");         // ({id?, ad, aciklama, soru_idler, son_tarih, durum, ogrenci_idler?}) → odev  (yalnız hoca)
export const odevSil = sar("odevSil");               // (id)  (yalnız hoca)
export const odevOgrenciCikar = sar("odevOgrenciCikar"); // (odev_id, ogrenci_id)  (yalnız hoca; teslim etmemişse)
export const soruKazanimKaydet = sar("soruKazanimKaydet"); // (soru_id, kazanim_id|null)  (yalnız hoca)
export const odevOgrencileri = sar("odevOgrencileri"); // ({odev_id?, ogrenci_id?}) → [{odev_id, ogrenci_id, cevaplar, anahtar, dogru, yanlis, bos, teslim}]
export const odevTeslim = sar("odevTeslim");         // (odev_id, cevaplar {soru_id: "A"|null}) → satır (anahtar dahil); bir kez
export const odevDeftereEkle = sar("odevDeftereEkle"); // (odev_id, soru_id) → defter kaydı (kaynak 'odev', soru_id)
export const odevSureKaydet = sar("odevSureKaydet"); // (odev_id, {soru_id: saniye})  (öğrenci, kendi satırı; birleştirerek yazar)
// odevOgrencileri satırlarında sureler: {soru_id: saniye} | null
// Dış (yayın / Türkiye geneli) denemeleri: cevap anahtarı yok; öğrenci ders ders D/Y ve yayının verdiği sıralamayı girer
export const disDenemeler = sar("disDenemeler");     // ({ogrenci_id?}) → [{id, ogrenci_id, tarih, yayin, tur 'tyt'|'ayt-say'|'ayt-ea', bloklar {blok: {d, y}}, toplam_net, puan, siralama, katilimci, not}]
export const disDenemeKaydet = sar("disDenemeKaydet"); // (kayıt) → kayıt  (öğrenci kendi adına; hoca da girebilir)
export const disDenemeSil = sar("disDenemeSil");     // (id)
export const odevBasla = sar("odevBasla");           // (odev_id) → basla (deneme türü ödevde süre ilk açılışta başlar; yalnız öğrenci)
export const soruZorlukKaydet = sar("soruZorlukKaydet"); // (soru_id, 1|2|3|null)  (yalnız hoca)
// Not: odev.tur = 'odev' | 'deneme', odev.sure_dk (deneme süresi); soru.zorluk 1 kolay · 2 orta · 3 zor
// odev.baslangic: bu tarihten önce öğrenci göremez/teslim edemez; odev.plan: {bolumler:[{ad, dersler, sinif, adet}], zorluk:{1,2,3 yüzde}, grup}
// Teslimde yanlış ve boşlar kendiliğinden deftere düşer (kaynak 'odev', soru_id).
// Çalışma kaydı (öğrencinin kendi girdiği D/Y/B) ve konu planı (yol haritası)
export const calisma = sar("calisma");               // ({ogrenci_id?, aralik?}) → [{id, ogrenci_id, tarih, ders, kazanim_id, konu, kaynak, dogru, yanlis, bos, sure_dk}]
export const calismaKaydet = sar("calismaKaydet");   // (kayıt) → kayıt  (öğrenci kendi adına)
export const calismaSil = sar("calismaSil");         // (id)
export const konuPlan = sar("konuPlan");             // () → [{ders, sinif, konu, ay "YYYY-MM-01"}]
export const konuPlanKaydet = sar("konuPlanKaydet"); // ([{ders, sinif, konu, ay|null}])  (yalnız hoca; ay null → plandan çıkar)
// Günlük takip ve defter kontrolü
export const gunluk = sar("gunluk");
export const gunlukKaydet = sar("gunlukKaydet");
export const defterKontrol = sar("defterKontrol");
export const defterKontrolKaydet = sar("defterKontrolKaydet");
// Okul (OBP)
export const okulNotlari = sar("okulNotlari");
export const okulNotuKaydet = sar("okulNotuKaydet");
export const okulNotuSil = sar("okulNotuSil");
export const yaziliTakvim = sar("yaziliTakvim");
export const yaziliKaydet = sar("yaziliKaydet");
export const yaziliSil = sar("yaziliSil");
// Söz, moral, bildirim, video, ayar
export const soz = sar("soz");
export const sozKaydet = sar("sozKaydet");
export const moral = sar("moral");
export const moralKaydet = sar("moralKaydet");
export const bildirimler = sar("bildirimler");
export const bildirimGonder = sar("bildirimGonder");
export const bildirimSil = sar("bildirimSil");         // (id)  (yalnız hoca; düzenleme: bildirimGonder({id, ...}))
export const bildirimOkundu = sar("bildirimOkundu");
export const videolar = sar("videolar");
export const videoKaydet = sar("videoKaydet");
export const videoSil = sar("videoSil");
export const ayar = sar("ayar");
export const ayarKaydet = sar("ayarKaydet");
