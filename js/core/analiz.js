// Deneme dışı sonuçları kazanım analizine katmak için ortak satırlar:
// teslim edilmiş ödevler (soru soru, kazanımı soru bankasından) + kazanımı seçilmiş çalışma kayıtları.
// Dönüş: [{ogrenci_id, kazanim_id, dogru, yanlis, bos, kaynak: "odev"|"calisma", tarih}]
// kazanimBasarisi(denemeler, cevaplar, ek) bu satırları denemelerle birlikte toplar.

const SORU_KAZ = new Map(); // soru_id → kazanim_id (oturum boyunca önbellek)

export async function ekVeri(api, ogrenci_id = null) {
  const [satirlar, calismalar] = await Promise.all([
    api.odevOgrencileri(ogrenci_id ? { ogrenci_id } : {}).catch(() => []),
    api.calisma(ogrenci_id ? { ogrenci_id } : {}).catch(() => []),
  ]);
  const teslimli = satirlar.filter(s => s.teslim && s.anahtar);
  const eksik = new Set();
  for (const s of teslimli) for (const id of Object.keys(s.anahtar)) if (!SORU_KAZ.has(id)) eksik.add(id);
  if (eksik.size) {
    const l = await api.sorular({ idler: [...eksik] }).catch(() => []);
    for (const q of l) SORU_KAZ.set(q.id, q.kazanim_id || null);
    for (const id of eksik) if (!SORU_KAZ.has(id)) SORU_KAZ.set(id, null);
  }
  const ek = [];
  for (const s of teslimli) {
    const tarih = String(s.teslim).slice(0, 10);
    for (const [id, dogru] of Object.entries(s.anahtar)) {
      const k = SORU_KAZ.get(id); if (!k || !dogru) continue;
      const v = s.cevaplar ? s.cevaplar[id] : null;
      ek.push({ ogrenci_id: s.ogrenci_id, kazanim_id: k, dogru: v === dogru ? 1 : 0, yanlis: v && v !== dogru ? 1 : 0, bos: v ? 0 : 1, kaynak: "odev", tarih });
    }
  }
  for (const c of calismalar) {
    if (!c.kazanim_id) continue;
    ek.push({ ogrenci_id: c.ogrenci_id, kazanim_id: c.kazanim_id, dogru: c.dogru || 0, yanlis: c.yanlis || 0, bos: c.bos || 0, kaynak: "calisma", tarih: c.tarih });
  }
  return ek;
}
