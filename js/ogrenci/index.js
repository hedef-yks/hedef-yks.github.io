// Öğrenci ekranları [S4]. Router sözleşmesi: docs/EKRAN-REHBERI.md
// Veriye yalnız ctx.api üzerinden erişilir.
import { karneEkrani } from "./karne.js";
import { denemeEkrani } from "./deneme.js";
import { defterEkrani } from "./defter.js";
import { ekleEkrani } from "./ekle.js";
import { kitapcikEkrani } from "./kitapcik.js";
import { programEkrani } from "./program.js";
import { okulEkrani } from "./okul.js";
import { moralEkrani } from "./moral.js";
import { bildirimEkrani } from "./bildirim.js";
import { odevlerimEkrani } from "./odev.js";
import { calismaEkrani } from "./calisma.js";

// Hoca ekranı bir öğrencinin karnesini göstermek isterse: karneEkrani(el, {}, ctx, ogrenci)
export { karneEkrani };

// grup: menüdeki başlık · acik: menüde ve Rehber'de görünen açıklama · kisa: alt çubukta sığmayan adlar için
const G = { ana: "Ana sayfalar", gun: "Günlük çalışma", soru: "Sorularım", okul: "Okul ve iletişim" };

export function sayfalar(ctx) {
  return [
    { yol: "karne", ad: "Karnem", ik: "📊", ana: true, grup: G.ana, acik: "Bugün ne yapacağın, netlerin ve hedefin", ekran: karneEkrani },
    { yol: "deneme", ad: "Deneme", ik: "📝", ana: true, grup: G.ana, acik: "Açık denemenin cevaplarını gir, sonuçlarına bak", ekran: denemeEkrani },
    { yol: "odev", ad: "Ödevlerim", ik: "📚", ana: true, grup: G.ana, acik: "Hocanın verdiği ödevleri çöz", ekran: odevlerimEkrani },
    { yol: "defter", ad: "Soru defterim", kisa: "Defterim", ik: "📒", ana: true, grup: G.soru, acik: "Yanlışların ve çözemediğin sorular", ekran: defterEkrani },
    { yol: "ekle", ad: "Soru ekle", ik: "📷", grup: G.soru, acik: "Çözemediğin sorunun fotoğrafını deftere ekle", ekran: ekleEkrani },
    { yol: "kitapcik", ad: "Kitapçık", ik: "🖨️", grup: G.soru, acik: "Defterindeki sorulardan yazdırılabilir test yap", ekran: kitapcikEkrani },
    { yol: "calisma", ad: "Çalışmam", ik: "✏️", grup: G.gun, acik: "Günlük rutin ve son haftaların çalışması", ekran: calismaEkrani },
    { yol: "program", ad: "Programım", ik: "🗓️", grup: G.gun, acik: "Bu haftanın ders programı ve sana özel konular", ekran: programEkrani },
    { yol: "moral", ad: "Söz ve moral", ik: "💬", grup: G.gun, acik: "Haftalık sözün ve bugün nasıl hissettiğin", ekran: moralEkrani },
    { yol: "okul", ad: "Okulum / OBP", ik: "🏫", grup: G.okul, acik: "Yazılı tarihleri, notların ve OBP tahminin", ekran: okulEkrani },
    { yol: "bildirim", ad: "Bildirimler", ik: "🔔", grup: G.okul, acik: "Hocandan gelen duyurular", ekran: bildirimEkrani },
  ];
}
