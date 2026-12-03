// Etüt planı (hoca / mesul): yazılıya kadar akşam etüdünde hangi gün hangi konu; her hafta için Cuma testi.
import { bugun } from "../core/util.js";
import { etutPlani, planHtml } from "../core/etut.js";
import { $$ } from "../core/ui.js";
import { sayfaBaslik } from "./ortak.js";
import { cumaTestiPenceresi } from "./odev.js";

export async function etutEkrani(el, params, ctx) {
  const plan = await etutPlani(ctx.api);
  if (!ctx.gecerli()) return;
  el.innerHTML = sayfaBaslik("Etüt planı") + planHtml(plan, bugun(), { cumaDugmesi: !ctx.salt });
  $$("[data-cuma]", el).forEach(b => b.onclick = async () => {
    b.disabled = true;
    try { await cumaTestiPenceresi(ctx, plan, Number(b.dataset.cuma)); } finally { b.disabled = false; }
  });
}
