// Kitapçık: soru görsellerini A4 sayfalara (iki sütun) dizer, sonda cevap/kaynak sayfası; PDF yapar.
// Sayfalar canvas'a çizildiği için Türkçe karakterler PDF'te sorunsuz çıkar.
// jsPDF 2.5.1 index.html'de cdnjs'den yüklenir (window.jspdf).

const W = 1240, H = 1754, M = 70, GAP = 40, CW = (W - 2 * M - GAP) / 2;
const kisalt = (t, n) => t.length > n ? t.slice(0, n - 1) + "…" : t;

function resimYukle(src) {
  return new Promise(res => { if (!src) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
}

// sorular: [{gorsel (url|null), ust: "Matematik · Bölünebilme", yedek: "görsel yoksa yazılacak metin", cevapSatiri: "..."}]
// secenek: {baslik, sagUst, cevapBasligi}
export async function sayfalariCiz(sorular, { baslik, sagUst = "", cevapBasligi = "Kaynaklar ve cevaplar" }) {
  const sayfalar = [];
  let ctx, col, y;
  const yeniSayfa = () => {
    const p = document.createElement("canvas"); p.width = W; p.height = H; ctx = p.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#12355b"; ctx.fillRect(0, 0, W, 110);
    ctx.fillStyle = "#fff"; ctx.font = "600 34px Inter, Arial, sans-serif"; ctx.textBaseline = "middle";
    ctx.fillText(kisalt("Hedef Sınıfı · " + baslik, 48), M, 55);
    ctx.font = "26px Inter, Arial, sans-serif"; ctx.textAlign = "right"; ctx.fillText(sagUst, W - M, 55);
    ctx.textAlign = "left"; ctx.textBaseline = "top"; col = 0; y = 140; sayfalar.push(p);
  };
  yeniSayfa();
  const resimler = await Promise.all(sorular.map(s => resimYukle(s.gorsel)));
  sorular.forEach((s, i) => {
    const im = resimler[i], sc = im ? CW / im.width : 1, ih = im ? Math.min(im.height * sc, 760) : 80, gerek = 44 + ih + 40;
    if (y + gerek > H - 80) { if (col === 0) { col = 1; y = 140; } else yeniSayfa(); }
    const cx = M + col * (CW + GAP);
    ctx.fillStyle = "#12355b"; ctx.font = "600 24px Inter, Arial, sans-serif"; ctx.fillText("Soru " + (i + 1), cx, y);
    ctx.fillStyle = "#666"; ctx.font = "19px Inter, Arial, sans-serif"; ctx.fillText(kisalt(s.ust || "", 46), cx + 110, y + 3); y += 40;
    if (im) { const h = Math.min(im.height * sc, 760); ctx.drawImage(im, 0, 0, im.width, h / sc, cx, y, CW, h); ctx.strokeStyle = "#ddd"; ctx.lineWidth = 2; ctx.strokeRect(cx, y, CW, h); y += h; }
    else { ctx.fillStyle = "#333"; ctx.font = "22px Inter, Arial, sans-serif"; ctx.fillText(kisalt(s.yedek || "(görsel yok)", 44), cx, y + 20); y += 80; }
    y += 40;
  });
  // Cevap / kaynak sayfası
  yeniSayfa();
  ctx.fillStyle = "#12355b"; ctx.font = "600 30px Inter, Arial, sans-serif"; ctx.fillText(cevapBasligi, M, 150);
  y = 210; ctx.font = "22px Inter, Arial, sans-serif"; ctx.fillStyle = "#222";
  sorular.forEach((s, i) => {
    if (y > H - 80) { yeniSayfa(); y = 160; ctx.font = "22px Inter, Arial, sans-serif"; ctx.fillStyle = "#222"; }
    ctx.fillText(kisalt((i + 1) + ". " + (s.cevapSatiri || ""), 95), M, y); y += 36;
  });
  sayfalar.forEach((p, i) => { const c = p.getContext("2d"); c.fillStyle = "#888"; c.font = "20px Inter, Arial, sans-serif"; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillText((i + 1) + " / " + sayfalar.length, W / 2, H - 50); });
  return sayfalar;
}

export function onizlemeler(sayfalar, genislik = 420) {
  return sayfalar.map(p => { const c = document.createElement("canvas"); c.width = genislik; c.height = Math.round(genislik * H / W); c.getContext("2d").drawImage(p, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.8); });
}

export function pdfYap(sayfalar) {
  if (!window.jspdf) throw new Error("PDF aracı yüklenemedi. İnternet bağlantısını kontrol edin.");
  const pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
  sayfalar.forEach((p, i) => { if (i) pdf.addPage(); pdf.addImage(p.toDataURL("image/jpeg", 0.85), "JPEG", 0, 0, 210, 297); });
  return pdf.output("blob");
}

// Dosyayı indirir (telefonda paylaş menüsü varsa onu dener)
export async function indir(blob, dosyaAdi) {
  try {
    const f = new File([blob], dosyaAdi, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [f] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) { await navigator.share({ files: [f], title: dosyaAdi }); return; }
  } catch (e) { if (e && e.name === "AbortError") return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = dosyaAdi;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
