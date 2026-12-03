// Hoca ve eğitim mesulü ekranları [S5]. Mesul (ctx.salt) yalnız okuma ekranlarını görür.
import { sinifEkrani, ogrenciEkrani } from "./sinif.js";
import { bugunEkrani } from "./bugun.js";
import { denemelerEkrani, yukleEkrani, optikEkrani } from "./denemeler.js";
import { zayifEkrani } from "./zayif.js";
import { okulEkrani } from "./okul.js";
import { ogrencilerEkrani } from "./ogrenciler.js";
import { bildirimEkrani, videolarEkrani, ayarlarEkrani } from "./diger.js";
import { raporEkrani } from "./rapor.js";
import { odevEkrani, odevDetayEkrani } from "./odev.js";
import { yolEkrani } from "./yol.js";
import { haftalikEkrani } from "./haftalik.js";
import { takvimEkrani } from "./takvim.js";
import { etutEkrani } from "./etut.js";

// grup: menüdeki başlık · acik: menüde ve Rehber'de görünen tek satırlık açıklama · kisa: alt çubukta sığmayan adlar için
const G = { gun: "Her gün", deneme: "Deneme ve soru", plan: "Plan ve okul", iletisim: "Veli ve öğrenciye", yonetim: "Yönetim" };

export function sayfalar(ctx) {
  if (ctx.salt) {
    return [
      { yol: "sinif", ad: "Sınıf", ik: "👥", ana: true, grup: G.gun, acik: "Sınıfın özeti ve bu hafta dikkat isteyen öğrenciler", ekran: sinifEkrani },
      { yol: "haftalik", ad: "Haftalık", ik: "📅", grup: G.gun, acik: "Her öğrencinin haftalık değerlendirmesi", ekran: haftalikEkrani },
      { yol: "etut", ad: "Etüt planı", ik: "🧭", grup: G.gun, acik: "Akşam etüdünde hangi gün hangi konu", ekran: etutEkrani },
      { yol: "zayif", ad: "Kazanımlar", ik: "🎯", ana: true, grup: G.deneme, acik: "Denemelere göre sınıfın en zayıf kazanımları", ekran: zayifEkrani },
      { yol: "odev", ad: "Ödevler", ik: "📚", grup: G.deneme, acik: "Verilen ödevler ve sonuçları", ekran: odevEkrani },
      { yol: "takvim", ad: "Deneme takvimi", ik: "🗓️", grup: G.deneme, acik: "Pazar denemelerinin yıl boyu planı", ekran: takvimEkrani },
      { yol: "yol", ad: "Yol haritası", ik: "🗺️", grup: G.plan, acik: "Konuların hangi ay işleneceği ve ilerleme", ekran: yolEkrani },
      { yol: "okul", ad: "Okul / OBP", ik: "🏫", ana: true, grup: G.plan, acik: "Yazılı takvimi, okul notları ve OBP riski", ekran: okulEkrani },
      { yol: "rapor", ad: "Veli raporu", ik: "📄", ana: true, grup: G.iletisim, acik: "Aylık tek sayfa veli raporu (PDF)", ekran: raporEkrani },
      { yol: "ogrenci", ad: "Öğrenci", ik: "👤", gizli: true, ust: "sinif", ekran: ogrenciEkrani },
      { yol: "odev-detay", ad: "Ödev", ik: "📚", gizli: true, ust: "odev", ekran: odevDetayEkrani },
    ];
  }
  return [
    { yol: "sinif", ad: "Sınıf", ik: "👥", ana: true, grup: G.gun, acik: "Sınıfın özeti ve bu hafta dikkat isteyen öğrenciler", ekran: sinifEkrani },
    { yol: "bugun", ad: "Bugün", ik: "✅", ana: true, grup: G.gun, acik: "Günlük yoklama (sabah, öğle, etüt) ve defter kontrolü", ekran: bugunEkrani },
    { yol: "haftalik", ad: "Haftalık", ik: "📅", grup: G.gun, acik: "Her öğrencinin haftalık değerlendirmesi ve hoca notu", ekran: haftalikEkrani },
    { yol: "etut", ad: "Etüt planı", ik: "🧭", grup: G.gun, acik: "Akşam etüdünde hangi gün hangi konu; Cuma testleri", ekran: etutEkrani },
    { yol: "denemeler", ad: "Denemeler", ik: "📝", ana: true, grup: G.deneme, acik: "Deneme yükle, optik oku, sonuçlara bak", ekran: denemelerEkrani },
    { yol: "takvim", ad: "Deneme takvimi", ik: "🗓️", grup: G.deneme, acik: "Pazar denemelerini yıl boyu otomatik planla", ekran: takvimEkrani },
    { yol: "odev", ad: "Soru bankası ve ödev", kisa: "Ödev", ik: "📚", grup: G.deneme, acik: "Yayınevi sorularından ödev ya da deneme hazırla", ekran: odevEkrani },
    { yol: "zayif", ad: "Kazanımlar", ik: "🎯", ana: true, grup: G.deneme, acik: "Denemelere göre sınıfın en zayıf kazanımları", ekran: zayifEkrani },
    { yol: "yol", ad: "Yol haritası", ik: "🗺️", grup: G.plan, acik: "Konuların hangi ay işleneceği ve ilerleme", ekran: yolEkrani },
    { yol: "okul", ad: "Okul / OBP", ik: "🏫", grup: G.plan, acik: "Yazılı takvimi, okul notları ve OBP riski", ekran: okulEkrani },
    { yol: "bildirim", ad: "Bildirim gönder", ik: "🔔", grup: G.iletisim, acik: "Bütün sınıfa ya da bir öğrenciye duyuru", ekran: bildirimEkrani },
    { yol: "videolar", ad: "Videolar", ik: "▶️", grup: G.iletisim, acik: "Kazanımlara konu anlatım videosu bağla", ekran: videolarEkrani },
    { yol: "rapor", ad: "Veli raporu", ik: "📄", grup: G.iletisim, acik: "Aylık tek sayfa veli raporu (PDF)", ekran: raporEkrani },
    { yol: "ogrenciler", ad: "Öğrenciler", ik: "🧑‍🎓", grup: G.yonetim, acik: "Hesap aç, şifre sıfırla, hedefleri düzenle", ekran: ogrencilerEkrani },
    { yol: "ayarlar", ad: "Ayarlar", ik: "⚙️", grup: G.yonetim, acik: "Sınıf düzeyi, deneme saati, günlük rutin", ekran: ayarlarEkrani },
    { yol: "ogrenci", ad: "Öğrenci", ik: "👤", gizli: true, ust: "sinif", ekran: ogrenciEkrani },
    { yol: "deneme-yukle", ad: "Deneme yükle", ik: "📤", gizli: true, ust: "denemeler", ekran: yukleEkrani },
    { yol: "optik", ad: "Optik oku", ik: "📷", gizli: true, ust: "denemeler", ekran: optikEkrani },
    { yol: "odev-detay", ad: "Ödev", ik: "📚", gizli: true, ust: "odev", ekran: odevDetayEkrani },
  ];
}
