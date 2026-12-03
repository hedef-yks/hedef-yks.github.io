// 12-Hazırlık — Supabase arka ucu
// docs/SPEC.md bölüm 7'deki API'nin tamamı; yerel.js ile aynı ad ve dönüş biçimleri.
// Hatalar Türkçe mesajlı Error olarak fırlatılır.
//
// İç farklar (dışarıdan görünmez):
//  - Cevap anahtarı ayrı `deneme_anahtar` tablosunda; okurken `sorular[].ans`'a birleşir.
//    Öğrenci, deneme `kapali` olana kadar anahtarı göremez (ans = null gelir).
//  - Görsel `yol`u kova adıyla başlar: 'foto/<ogrenci_id>/<id>.jpg', 'deneme/<deneme_id>/<no>.jpg'.

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

const ALAN_ADI = 'hedefsinifi.invalid';
const SAYFA = 1000; // PostgREST tek seferde en fazla 1000 satır döner

let _istemci = null;
function db() {
  if (!_istemci) {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      throw new Error('Supabase ayarları eksik (config.js: SUPABASE_URL, SUPABASE_ANON_KEY).');
    }
    _istemci = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: '12h-oturum' },
    });
  }
  return _istemci;
}

// Test sayfası ve hata ayıklama için ham istemci
export function istemci() {
  return db();
}

// ---------------------------------------------------------------------------
// Yardımcılar
// ---------------------------------------------------------------------------

function hata(e, varsayilan = 'İşlem yapılamadı') {
  if (!e) return new Error(varsayilan);
  const m = String(e.message || e.error_description || e);
  const kod = e.code || '';
  if (/Invalid login credentials/i.test(m)) return new Error('Kullanıcı adı veya şifre hatalı.');
  if (kod === '42501' || /row-level security|permission denied/i.test(m)) {
    return new Error('Bu işlem için yetkiniz yok.');
  }
  if (kod === '23505') return new Error('Bu kayıt zaten var.');
  if (kod === '23503') return new Error('Bağlı kayıt bulunamadı.');
  if (kod === '23514') return new Error('Geçersiz değer: ' + m);
  if (/Failed to fetch|NetworkError|network/i.test(m)) return new Error('Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.');
  if (/JWT|session/i.test(m)) return new Error('Oturum süresi doldu, yeniden giriş yapın.');
  return new Error(`${varsayilan}: ${m}`);
}

// { data, error } → data; error varsa fırlat
function sonuc({ data, error }, varsayilan) {
  if (error) throw hata(error, varsayilan);
  return data;
}

// 1000 satırı aşabilecek sorgular için sayfalı okuma. sorgu: () => builder
async function hepsi(sorgu, varsayilan) {
  const tum = [];
  for (let bas = 0; ; bas += SAYFA) {
    const parca = sonuc(await sorgu().range(bas, bas + SAYFA - 1), varsayilan) || [];
    tum.push(...parca);
    if (parca.length < SAYFA) return tum;
  }
}

// Yalnız tablonun bilinen kolonlarını gönder (arayüz alanları PostgREST'i bozmasın)
const KOLON = {
  kullanici: ['ad', 'alan', 'sinif', 'hedef', 'aktif', 'rol'],
  kazanim: ['id', 'sinav', 'ders', 'sinif', 'konu', 'alt', 'sira', 'alan', 'kod', 'metin', 'surec', 'yks', 'notu'],
  deneme: ['id', 'ad', 'yayin', 'tur', 'tarih', 'sinif', 'yontem', 'durum', 'sorular'],
  deneme_cevap: ['deneme_id', 'ogrenci_id', 'cevaplar', 'kaynak', 'onayli', 'net', 'toplam_net'],
  defter: ['id', 'ogrenci_id', 'kaynak', 'deneme_id', 'no', 'ders', 'kazanim_id', 'durum', 'neden',
    'dogru', 'gorsel_yol', 'not', 'soruldu_tarih', 'anladim_tarih', 'soru_id', 'tekrar_tarih', 'tekrar_adim'],
  odev: ['id', 'ad', 'aciklama', 'soru_idler', 'son_tarih', 'durum', 'tur', 'sure_dk', 'baslangic', 'plan'],
  calisma: ['id', 'ogrenci_id', 'tarih', 'ders', 'kazanim_id', 'konu', 'kaynak', 'dogru', 'yanlis', 'bos', 'sure_dk'],
  konu_plan: ['ders', 'sinif', 'konu', 'ay'],
  dis_deneme: ['id', 'ogrenci_id', 'tarih', 'yayin', 'tur', 'bloklar', 'toplam_net', 'puan', 'siralama', 'katilimci', 'not'],
  gunluk: ['ogrenci_id', 'tarih', 'sabah', 'ogle', 'etut', 'soru_sayisi', 'ayt_soru', 'not'],
  defter_kontrol: ['ogrenci_id', 'hafta', 'yd', 'ak'],
  okul_not: ['id', 'ogrenci_id', 'ders', 'donem', 'tur', 'sira', 'puan', 'tarih'],
  yazili_takvim: ['id', 'sinif', 'ders', 'tarih', 'konu'],
  soz: ['ogrenci_id', 'hafta', 'hedef_metin', 'tutuldu'],
  moral: ['ogrenci_id', 'tarih', 'puan', 'not'],
  bildirim: ['id', 'alici_id', 'baslik', 'metin', 'tarih'],
  video: ['id', 'ders', 'kazanim_id', 'baslik', 'url', 'kanal'],
};

function sec(tablo, nesne) {
  const cikti = {};
  for (const k of KOLON[tablo]) {
    if (nesne[k] !== undefined) cikti[k] = nesne[k] === '' && k !== 'not' ? null : nesne[k];
  }
  return cikti;
}

// aralik: [bas, bit] | {bas, bit} | {baslangic, bitis}
function aralikAc(a) {
  if (!a) return [null, null];
  if (Array.isArray(a)) return [a[0] ?? null, a[1] ?? null];
  return [a.bas ?? a.baslangic ?? null, a.bit ?? a.bitis ?? null];
}

async function benimId() {
  const { data } = await db().auth.getSession();
  const id = data?.session?.user?.id;
  if (!id) throw new Error('Giriş yapılmamış.');
  return id;
}

// Kayıt yoksa ekle, varsa güncelle; id'siz kayıtlar düz eklenir
async function kaydet(tablo, satir, cakisma = 'id') {
  const anahtarlar = cakisma.split(',');
  const tamAnahtar = anahtarlar.every((k) => satir[k] !== undefined && satir[k] !== null);
  const sorgu = tamAnahtar
    ? db().from(tablo).upsert(satir, { onConflict: cakisma })
    : db().from(tablo).insert(satir);
  return sonuc(await sorgu.select().single(), 'Kaydedilemedi');
}

async function sil(tablo, id) {
  sonuc(await db().from(tablo).delete().eq('id', id), 'Silinemedi');
}

// ---------------------------------------------------------------------------
// Oturum
// ---------------------------------------------------------------------------

export async function giris(kullanici_adi, sifre) {
  const ad = String(kullanici_adi || '').trim().toLowerCase();
  if (!ad || !sifre) throw new Error('Kullanıcı adı ve şifre gerekli.');
  _imzaOnbellek.clear(); // önceki oturumun imzalı görsel bağlantıları yeni kullanıcıya geçmesin
  const { data, error } = await db().auth.signInWithPassword({ email: `${ad}@${ALAN_ADI}`, password: sifre });
  if (error) throw hata(error, 'Giriş yapılamadı');
  const k = sonuc(
    await db().from('kullanici').select('*').eq('id', data.user.id).maybeSingle(),
    'Kullanıcı okunamadı');
  if (!k || !k.aktif) {
    await db().auth.signOut();
    throw new Error('Hesabınız etkin değil. Hocanıza başvurun.');
  }
  return k;
}

export async function cikis() {
  const { error } = await db().auth.signOut();
  if (error) throw hata(error, 'Çıkış yapılamadı');
  _imzaOnbellek.clear();
}

export async function ben() {
  const { data } = await db().auth.getSession();
  const id = data?.session?.user?.id;
  if (!id) return null;
  const { data: k, error } = await db().from('kullanici').select('*').eq('id', id).maybeSingle();
  if (error) throw hata(error, 'Kullanıcı okunamadı');
  return k && k.aktif ? k : null;
}

// ---------------------------------------------------------------------------
// Kullanıcılar
// ---------------------------------------------------------------------------

export async function kullanicilar({ rol } = {}) {
  let q = db().from('kullanici').select('*').order('ad');
  if (rol) q = q.eq('rol', rol);
  return sonuc(await q, 'Kullanıcılar okunamadı');
}

export async function kullaniciKaydet(k) {
  if (!k?.id) throw new Error('Yeni kullanıcı için hesapAc kullanın.');
  return sonuc(
    await db().from('kullanici').update(sec('kullanici', k)).eq('id', k.id).select().single(),
    'Kullanıcı kaydedilemedi');
}

async function fonksiyon(govde) {
  const { data, error } = await db().functions.invoke('hesap-ac', { body: govde });
  if (error) {
    let mesaj = error.message;
    try {
      const j = await error.context?.json?.();
      if (j?.hata) mesaj = j.hata;
    } catch { /* gövde okunamadı */ }
    throw new Error(mesaj || 'Hesap işlemi yapılamadı.');
  }
  if (data?.hata) throw new Error(data.hata);
  return data;
}

export async function hesapAc({ ad, kullanici_adi, sifre, rol = 'ogrenci', alan = null, sinif = 11 }) {
  const d = await fonksiyon({ islem: 'ac', ad, kullanici_adi, sifre, rol, alan, sinif });
  return d.kullanici;
}

export async function sifreSifirla(id, yeniSifre) {
  await fonksiyon({ islem: 'sifre', id, sifre: yeniSifre });
}

// ---------------------------------------------------------------------------
// Kazanımlar
// ---------------------------------------------------------------------------

export async function kazanimlar({ ders, sinav, sinif } = {}) {
  return hepsi(() => {
    let q = db().from('kazanim').select('id, sinav, ders, sinif, konu, alt, sira, alan, kod, metin, surec, yks, notu');
    if (ders) q = q.eq('ders', ders);
    if (sinav) q = q.eq('sinav', sinav);
    if (sinif) q = q.eq('sinif', sinif);
    return q.order('ders').order('sira').order('id');
  }, 'Kazanımlar okunamadı');
}

export async function kazanim(id) {
  const k = sonuc(
    await db().from('kazanim').select('id, sinav, ders, sinif, konu, alt, sira, alan, kod, metin, surec, yks, notu').eq('id', id).maybeSingle(),
    'Kazanım okunamadı');
  if (!k) throw new Error('Kazanım bulunamadı: ' + id);
  return k;
}

// ---------------------------------------------------------------------------
// Denemeler
// ---------------------------------------------------------------------------

// sorular + anahtar → [{no, ders, ans, kazanim_id}]
function anahtarBirlestir(d, anahtar) {
  const a = anahtar || {};
  return {
    ...d,
    sorular: (d.sorular || []).map((s) => ({ ...s, ans: a[String(s.no)] ?? null })),
  };
}

async function anahtarlar(idler) {
  if (!idler.length) return {};
  const satirlar = sonuc(
    await db().from('deneme_anahtar').select('deneme_id, anahtar').in('deneme_id', idler),
    'Cevap anahtarı okunamadı');
  return Object.fromEntries(satirlar.map((s) => [s.deneme_id, s.anahtar]));
}

export async function denemeler({ durum } = {}) {
  let q = db().from('deneme').select('*').order('tarih', { ascending: false }).order('olusturma', { ascending: false });
  if (durum) q = Array.isArray(durum) ? q.in('durum', durum) : q.eq('durum', durum);
  const liste = sonuc(await q, 'Denemeler okunamadı');
  const an = await anahtarlar(liste.map((d) => d.id));
  return liste.map((d) => anahtarBirlestir(d, an[d.id]));
}

export async function deneme(id) {
  const d = sonuc(await db().from('deneme').select('*').eq('id', id).maybeSingle(), 'Deneme okunamadı');
  if (!d) throw new Error('Deneme bulunamadı.');
  const an = await anahtarlar([id]);
  return anahtarBirlestir(d, an[id]);
}

export async function denemeKaydet(d) {
  const satir = sec('deneme', d);
  let anahtar = null;
  if (Array.isArray(d.sorular)) {
    anahtar = {};
    satir.sorular = d.sorular.map(({ ans, ...geri }) => {
      if (ans) anahtar[String(geri.no)] = String(ans).toUpperCase();
      return geri;
    });
  }
  const kayit = await kaydet('deneme', satir);
  if (anahtar) {
    sonuc(
      await db().from('deneme_anahtar').upsert({ deneme_id: kayit.id, anahtar }, { onConflict: 'deneme_id' }),
      'Cevap anahtarı kaydedilemedi');
  }
  return deneme(kayit.id);
}

export async function denemeGorselYukle(deneme_id, no, blob) {
  const ad = `${deneme_id}/${no}.jpg`;
  sonuc(
    await db().storage.from('deneme').upload(ad, blob, { upsert: true, contentType: blob?.type || 'image/jpeg' }),
    'Görsel yüklenemedi');
  const yol = `deneme/${ad}`;
  sonuc(
    await db().from('deneme_gorsel').upsert({ deneme_id, no: Number(no), yol }, { onConflict: 'deneme_id,no' }),
    'Görsel kaydı yazılamadı');
  _imzaOnbellek.delete(yol);
  return yol;
}

// Denemeyi siler: cevaplar, anahtar ve görsel kayıtları veritabanında birlikte silinir (cascade);
// görsel dosyaları depodan ayrıca kaldırılır. Defterdeki bağlantı boşalır, defter kaydı kalır.
export async function denemeSil(id) {
  const g = sonuc(await db().from('deneme_gorsel').select('yol').eq('deneme_id', id), 'Deneme okunamadı') || [];
  const dosyalar = g.map((x) => x.yol.replace(/^deneme\//, '')).filter(Boolean);
  if (dosyalar.length) await db().storage.from('deneme').remove(dosyalar); // dosya kalırsa zararı yok
  return sonuc(await db().from('deneme').delete().eq('id', id), 'Deneme silinemedi');
}

// Denemenin kesilmiş soru görselleri: [{no, yol}]
export async function denemeGorselleri(deneme_id) {
  return sonuc(
    await db().from('deneme_gorsel').select('no, yol').eq('deneme_id', deneme_id).order('no'),
    'Soru görselleri okunamadı');
}

// Denemeyi kapatır ve öğrencilerin gönderdiği (onaysız) cevapları netiyle onaylar;
// onay tetikleyicisi yanlış/boş soruları deftere düşürür. Yalnız hoca.
export async function denemeKapat(deneme_id) {
  const d = await deneme(deneme_id);
  if (!d.sorular.some((s) => s.ans)) throw new Error('Cevap anahtarı girilmemiş; deneme kapatılamaz.');
  sonuc(await db().from('deneme').update({ durum: 'kapali' }).eq('id', deneme_id), 'Deneme kapatılamadı');
  const bekleyen = (await cevaplar({ deneme_id })).filter((c) => !c.onayli);
  for (const c of bekleyen) {
    sonuc(
      await db().from('deneme_cevap')
        .update({ onayli: true, ...netHesapla(d.sorular, c.cevaplar) })
        .eq('deneme_id', deneme_id).eq('ogrenci_id', c.ogrenci_id),
      'Cevap onaylanamadı');
  }
  return { onaylanan: bekleyen.length };
}

// ---------------------------------------------------------------------------
// Cevaplar
// ---------------------------------------------------------------------------

// net = D − Y/4; ders bazında ve toplam (core/net.js ile aynı kural)
function netHesapla(sorular, cevaplar) {
  const net = {};
  let toplam = 0;
  for (const s of sorular) {
    if (!s.ans) continue; // iptal soru
    const ders = s.ders || 'diger';
    const n = (net[ders] ||= { d: 0, y: 0, b: 0, net: 0 });
    const c = cevaplar?.[String(s.no)];
    if (!c) n.b++;
    else if (String(c).toUpperCase() === String(s.ans).toUpperCase()) n.d++;
    else n.y++;
  }
  for (const n of Object.values(net)) {
    n.net = Math.round((n.d - n.y / 4) * 100) / 100;
    toplam += n.net;
  }
  return { net, toplam_net: Math.round(toplam * 100) / 100 };
}

export async function cevaplar({ deneme_id, ogrenci_id } = {}) {
  return hepsi(() => {
    let q = db().from('deneme_cevap').select('*');
    if (deneme_id) q = q.eq('deneme_id', deneme_id);
    if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
    return q.order('zaman', { ascending: false }).order('ogrenci_id');
  }, 'Cevaplar okunamadı');
}

// Net'i hesaplar (anahtar görülebiliyorsa); onaylıysa veritabanı defteri doldurur
export async function cevapKaydet(c) {
  if (!c?.deneme_id) throw new Error('deneme_id gerekli.');
  const satir = sec('deneme_cevap', c);
  satir.ogrenci_id ||= await benimId();
  satir.cevaplar ||= {};
  const d = await deneme(c.deneme_id);
  if (d.sorular.some((s) => s.ans)) Object.assign(satir, netHesapla(d.sorular, satir.cevaplar));
  return sonuc(
    await db().from('deneme_cevap').upsert(satir, { onConflict: 'deneme_id,ogrenci_id' }).select().single(),
    'Cevap kaydedilemedi');
}

// ---------------------------------------------------------------------------
// Soru defteri
// ---------------------------------------------------------------------------

export async function defter({ ogrenci_id, durum, ders, kaynak } = {}) {
  return hepsi(() => {
    let q = db().from('defter').select('*');
    if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
    if (durum) q = Array.isArray(durum) ? q.in('durum', durum) : q.eq('durum', durum);
    if (ders) q = q.eq('ders', ders);
    if (kaynak) q = q.eq('kaynak', kaynak);
    return q.order('olusturma', { ascending: false }).order('id');
  }, 'Defter okunamadı');
}

export async function defterEkle(kayit, blob) {
  const satir = sec('defter', kayit);
  satir.id ||= crypto.randomUUID();
  satir.ogrenci_id ||= await benimId();
  satir.kaynak ||= 'foto';
  if (blob) {
    const ad = `${satir.ogrenci_id}/${satir.id}.jpg`;
    sonuc(
      await db().storage.from('foto').upload(ad, blob, { upsert: true, contentType: blob.type || 'image/jpeg' }),
      'Fotoğraf yüklenemedi');
    satir.gorsel_yol = `foto/${ad}`;
  }
  const { data, error } = await db().from('defter').insert(satir).select().single();
  if (error) {
    if (blob) await db().storage.from('foto').remove([`${satir.ogrenci_id}/${satir.id}.jpg`]);
    throw hata(error, 'Defter kaydı eklenemedi');
  }
  return data;
}

export async function defterGuncelle(id, alanlar) {
  const satir = sec('defter', alanlar);
  delete satir.id;
  return sonuc(
    await db().from('defter').update(satir).eq('id', id).select().single(),
    'Defter kaydı güncellenemedi');
}

export async function defterSil(id) {
  const k = sonuc(await db().from('defter').select('gorsel_yol').eq('id', id).maybeSingle(), 'Defter okunamadı');
  sonuc(await db().from('defter').delete().eq('id', id), 'Defter kaydı silinemedi');
  if (k?.gorsel_yol?.startsWith('foto/')) {
    // görsel silinemezse kayıt yine silinmiş sayılır
    await db().storage.from('foto').remove([k.gorsel_yol.slice('foto/'.length)]);
    _imzaOnbellek.delete(k.gorsel_yol);
  }
}

// ---------------------------------------------------------------------------
// Soru bankası ve ödev
// Cevap anahtarı ayrı `soru_anahtar` tablosunda (yalnız hoca/mesul okur). Öğrenci teslimi
// `odev_teslim` rpc'siyle yapar; sonuç ve o ödevin anahtarı odev_ogrenci satırına yazılır.
// ---------------------------------------------------------------------------

const SORU_KOLON = 'id, kaynak, sinav, ders, konu, kitap, sira, sayfa_url, kutu, w, h, secenek, video, kazanim_id, yil, zorluk, baglam';

// Yayınevi soruları özel "soru" kovasında: sayfa_url .../object/authenticated/soru/<ad> → 12 saatlik imzalı URL.
const SORU_DEPO = '/storage/v1/object/authenticated/soru/';
const _soruImza = new Map(); // ad → {url, bitis}

async function soruImzala(satirlar) {
  const ad = s => (s.sayfa_url || '').includes(SORU_DEPO) ? s.sayfa_url.split(SORU_DEPO)[1] : null;
  const simdi = Date.now();
  const gerek = [...new Set(satirlar.map(ad).filter(a => a && !(_soruImza.get(a)?.bitis > simdi)))];
  for (let i = 0; i < gerek.length; i += 500) {
    const { data, error } = await db().storage.from('soru').createSignedUrls(gerek.slice(i, i + 500), 12 * 3600);
    if (error) { console.warn('Soru görselleri imzalanamadı', error); break; }
    for (const d of data || []) if (d.signedUrl && d.path) _soruImza.set(d.path, { url: d.signedUrl, bitis: simdi + 11 * 3600 * 1000 });
  }
  for (const s of satirlar) { const a = ad(s); if (a && _soruImza.has(a)) s.sayfa_url = _soruImza.get(a).url; }
  return satirlar;
}

export async function sorular({ sinav, ders, konu, kazanim_id, idler } = {}) {
  if (idler) {
    const tekil = [...new Set(idler)].filter(Boolean);
    const tum = [];
    for (let i = 0; i < tekil.length; i += 200) { // URL boyu sınırı için parça parça
      tum.push(...sonuc(await db().from('soru').select(SORU_KOLON).in('id', tekil.slice(i, i + 200)), 'Sorular okunamadı'));
    }
    return soruImzala(tum);
  }
  return soruImzala(await hepsi(() => {
    let q = db().from('soru').select(SORU_KOLON);
    if (sinav) q = q.eq('sinav', sinav);
    if (ders) q = q.eq('ders', ders);
    if (konu) q = q.eq('konu', konu);
    if (kazanim_id) q = q.eq('kazanim_id', kazanim_id);
    return q.order('kitap').order('sira').order('id');
  }, 'Sorular okunamadı'));
}

export async function soruAnahtari(idler = []) {
  const tekil = [...new Set(idler)].filter(Boolean);
  const cikti = {};
  for (let i = 0; i < tekil.length; i += 200) {
    const l = sonuc(await db().from('soru_anahtar').select('soru_id, cevap').in('soru_id', tekil.slice(i, i + 200)), 'Cevap anahtarı okunamadı');
    for (const s of l) cikti[s.soru_id] = s.cevap;
  }
  return cikti;
}

export async function odevler() {
  return sonuc(await db().from('odev').select('*').order('olusturma', { ascending: false }), 'Ödevler okunamadı');
}

export async function odev(id) {
  return sonuc(await db().from('odev').select('*').eq('id', id).maybeSingle(), 'Ödev okunamadı');
}

export async function odevKaydet(o) {
  const satir = sec('odev', o);
  if (satir.soru_idler) satir.soru_idler = [...new Set(satir.soru_idler)];
  // Kısmi güncelleme (ör. yalnız durum) upsert ile zorunlu kolonlara takılmasın diye update
  const kayit = o.id
    ? sonuc(await db().from('odev').update(satir).eq('id', o.id).select().single(), 'Ödev kaydedilemedi')
    : sonuc(await db().from('odev').insert(satir).select().single(), 'Ödev kaydedilemedi');
  if (Array.isArray(o.ogrenci_idler) && o.ogrenci_idler.length) {
    sonuc(
      await db().from('odev_ogrenci')
        .upsert(o.ogrenci_idler.map((ogrenci_id) => ({ odev_id: kayit.id, ogrenci_id })), { onConflict: 'odev_id,ogrenci_id', ignoreDuplicates: true }),
      'Ödev öğrencilere verilemedi');
  }
  return kayit;
}

// Öğrenciyi ödevden çıkarır (teslim etmemişse)
export async function odevOgrenciCikar(odev_id, ogrenci_id) {
  const r = sonuc(await db().from('odev_ogrenci').select('teslim').eq('odev_id', odev_id).eq('ogrenci_id', ogrenci_id).maybeSingle(), 'Ödev okunamadı');
  if (r && r.teslim) throw new Error('Bu öğrenci ödevi teslim etti; çıkarılamaz.');
  sonuc(await db().from('odev_ogrenci').delete().eq('odev_id', odev_id).eq('ogrenci_id', ogrenci_id), 'Öğrenci çıkarılamadı');
}

export async function soruKazanimKaydet(id, kazanim_id) {
  return sonuc(await db().from('soru').update({ kazanim_id: kazanim_id || null }).eq('id', id).select('id, kazanim_id').single(), 'Kazanım kaydedilemedi');
}

export async function odevSil(id) {
  return sil('odev', id);
}

export async function odevOgrencileri({ odev_id, ogrenci_id } = {}) {
  return hepsi(() => {
    let q = db().from('odev_ogrenci').select('odev_id, ogrenci_id, cevaplar, anahtar, dogru, yanlis, bos, teslim, basla, sureler');
    if (odev_id) q = q.eq('odev_id', odev_id);
    if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
    return q.order('odev_id').order('ogrenci_id');
  }, 'Ödev durumları okunamadı');
}

export async function odevTeslim(odev_id, cevaplar) {
  return sonuc(await db().rpc('odev_teslim', { p_odev: odev_id, p_cevaplar: cevaplar || {} }), 'Ödev teslim edilemedi');
}

export async function odevSureKaydet(odev_id, sureler) {
  sonuc(await db().rpc('odev_sure_kaydet', { p_odev: odev_id, p_sureler: sureler || {} }), 'Süreler kaydedilemedi');
}

// Dış (yayın) denemeleri
export async function disDenemeler({ ogrenci_id } = {}) {
  return hepsi(() => {
    let q = db().from('dis_deneme').select('*');
    if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
    return q.order('tarih', { ascending: false }).order('olusturma', { ascending: false });
  }, 'Dış denemeler okunamadı');
}

export async function disDenemeKaydet(d) {
  const satir = sec('dis_deneme', d);
  satir.ogrenci_id ||= await benimId();
  return kaydet('dis_deneme', satir);
}

export async function disDenemeSil(id) {
  return sil('dis_deneme', id);
}

export async function odevBasla(odev_id) {
  return sonuc(await db().rpc('odev_basla', { p_odev: odev_id }), 'Deneme başlatılamadı');
}

export async function soruZorlukKaydet(id, zorluk) {
  return sonuc(await db().from('soru').update({ zorluk: zorluk || null }).eq('id', id).select('id, zorluk').single(), 'Zorluk kaydedilemedi');
}

// ---------------------------------------------------------------------------
// Çalışma kaydı ve konu planı
// ---------------------------------------------------------------------------

export async function calisma({ ogrenci_id, aralik } = {}) {
  const [bas, bit] = aralikAc(aralik);
  return hepsi(() => {
    let q = db().from('calisma').select('*');
    if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
    if (bas) q = q.gte('tarih', bas);
    if (bit) q = q.lte('tarih', bit);
    return q.order('tarih', { ascending: false }).order('olusturma', { ascending: false });
  }, 'Çalışma kayıtları okunamadı');
}

export async function calismaKaydet(c) {
  const satir = sec('calisma', c);
  satir.ogrenci_id ||= await benimId();
  return kaydet('calisma', satir);
}

export async function calismaSil(id) {
  return sil('calisma', id);
}

export async function konuPlan() {
  return sonuc(await db().from('konu_plan').select('ders, sinif, konu, ay').order('ay'), 'Konu planı okunamadı');
}

// satirlar: [{ders, sinif, konu, ay|null}] — ay null ise plandan çıkarılır
export async function konuPlanKaydet(satirlar) {
  const ekle = satirlar.filter((s) => s.ay).map((s) => sec('konu_plan', s));
  const cikar = satirlar.filter((s) => !s.ay);
  if (ekle.length) sonuc(await db().from('konu_plan').upsert(ekle, { onConflict: 'ders,sinif,konu' }), 'Konu planı kaydedilemedi');
  for (const s of cikar) {
    sonuc(await db().from('konu_plan').delete().eq('ders', s.ders).eq('sinif', s.sinif).eq('konu', s.konu), 'Konu planı kaydedilemedi');
  }
}

export async function odevDeftereEkle(odev_id, soru_id) {
  return sonuc(await db().rpc('odev_deftere_ekle', { p_odev: odev_id, p_soru: soru_id }), 'Deftere eklenemedi');
}

// ---------------------------------------------------------------------------
// Görseller: 1 saatlik imzalı URL (50 dk önbellek)
// ---------------------------------------------------------------------------

const _imzaOnbellek = new Map(); // yol → {url, bitis}

export async function gorselUrl(yol) {
  if (!yol) return null;
  const o = _imzaOnbellek.get(yol);
  if (o && o.bitis > Date.now()) return o.url;
  const i = yol.indexOf('/');
  const kova = yol.slice(0, i);
  const ad = yol.slice(i + 1);
  if (i < 1 || !['foto', 'deneme'].includes(kova)) throw new Error('Geçersiz görsel yolu: ' + yol);
  const { data, error } = await db().storage.from(kova).createSignedUrl(ad, 3600);
  if (error || !data?.signedUrl) throw hata(error || new Error('imza yok'), 'Görsel açılamadı');
  _imzaOnbellek.set(yol, { url: data.signedUrl, bitis: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}

// ---------------------------------------------------------------------------
// Günlük takip ve defter kontrolü
// ---------------------------------------------------------------------------

export async function gunluk({ ogrenci_id, tarih, aralik } = {}) {
  const [bas, bit] = aralikAc(aralik);
  return hepsi(() => {
    let q = db().from('gunluk').select('*');
    if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
    if (tarih) q = q.eq('tarih', tarih);
    if (bas) q = q.gte('tarih', bas);
    if (bit) q = q.lte('tarih', bit);
    return q.order('tarih', { ascending: false }).order('ogrenci_id');
  }, 'Günlük okunamadı');
}

export async function gunlukKaydet(g) {
  const satir = sec('gunluk', g);
  satir.ogrenci_id ||= await benimId();
  return kaydet('gunluk', satir, 'ogrenci_id,tarih');
}

export async function defterKontrol({ hafta } = {}) {
  let q = db().from('defter_kontrol').select('*');
  if (hafta) q = q.eq('hafta', hafta);
  return sonuc(await q.order('hafta', { ascending: false }), 'Defter kontrolü okunamadı');
}

export async function defterKontrolKaydet(k) {
  return kaydet('defter_kontrol', sec('defter_kontrol', k), 'ogrenci_id,hafta');
}

// ---------------------------------------------------------------------------
// Okul notları ve yazılı takvimi
// ---------------------------------------------------------------------------

export async function okulNotlari({ ogrenci_id } = {}) {
  let q = db().from('okul_not').select('*');
  if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
  return sonuc(await q.order('ders').order('donem').order('tur').order('sira'), 'Okul notları okunamadı');
}

export async function okulNotuKaydet(n) {
  const satir = sec('okul_not', n);
  satir.ogrenci_id ||= await benimId();
  return kaydet('okul_not', satir);
}

export async function okulNotuSil(id) {
  return sil('okul_not', id);
}

export async function yaziliTakvim() {
  return sonuc(await db().from('yazili_takvim').select('*').order('tarih'), 'Yazılı takvimi okunamadı');
}

export async function yaziliKaydet(y) {
  return kaydet('yazili_takvim', sec('yazili_takvim', y));
}

export async function yaziliSil(id) {
  return sil('yazili_takvim', id);
}

// ---------------------------------------------------------------------------
// Söz ve moral
// ---------------------------------------------------------------------------

export async function soz({ ogrenci_id, hafta } = {}) {
  let q = db().from('soz').select('*');
  if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
  if (hafta) q = q.eq('hafta', hafta);
  return sonuc(await q.order('hafta', { ascending: false }), 'Sözler okunamadı');
}

export async function sozKaydet(s) {
  const satir = sec('soz', s);
  satir.ogrenci_id ||= await benimId();
  return kaydet('soz', satir, 'ogrenci_id,hafta');
}

export async function moral({ ogrenci_id, aralik } = {}) {
  const [bas, bit] = aralikAc(aralik);
  let q = db().from('moral').select('*');
  if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
  if (bas) q = q.gte('tarih', bas);
  if (bit) q = q.lte('tarih', bit);
  return sonuc(await q.order('tarih', { ascending: false }), 'Moral kayıtları okunamadı');
}

export async function moralKaydet(m) {
  const satir = sec('moral', m);
  satir.ogrenci_id ||= await benimId();
  return kaydet('moral', satir, 'ogrenci_id,tarih');
}

// ---------------------------------------------------------------------------
// Bildirimler
// ---------------------------------------------------------------------------

export async function bildirimler() {
  return sonuc(
    await db().from('bildirim').select('*').order('tarih', { ascending: false }).limit(200),
    'Bildirimler okunamadı');
}

export async function bildirimGonder(b) {
  const satir = sec('bildirim', b);
  satir.alici_id ||= '*';
  return kaydet('bildirim', satir);
}

export async function bildirimSil(id) {
  return sil('bildirim', id);
}

export async function bildirimOkundu(id) {
  sonuc(await db().rpc('bildirim_okundu', { p_id: id }), 'Bildirim işaretlenemedi');
}

// ---------------------------------------------------------------------------
// Videolar
// ---------------------------------------------------------------------------

export async function videolar({ ders, kazanim_id } = {}) {
  let q = db().from('video').select('*');
  if (ders) q = q.eq('ders', ders);
  if (kazanim_id) q = q.eq('kazanim_id', kazanim_id);
  return sonuc(await q.order('ders').order('baslik'), 'Videolar okunamadı');
}

export async function videoKaydet(v) {
  return kaydet('video', sec('video', v));
}

export async function videoSil(id) {
  return sil('video', id);
}

// ---------------------------------------------------------------------------
// Ayarlar
// ---------------------------------------------------------------------------

export async function ayar(anahtar) {
  const r = sonuc(await db().from('ayar').select('deger').eq('anahtar', anahtar).maybeSingle(), 'Ayar okunamadı');
  return r ? r.deger : null;
}

export async function ayarKaydet(anahtar, deger) {
  sonuc(await db().from('ayar').upsert({ anahtar, deger }, { onConflict: 'anahtar' }), 'Ayar kaydedilemedi');
  return deger;
}
