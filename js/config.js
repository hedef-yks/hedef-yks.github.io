// Uygulama ayarları.
export const UYGULAMA_ADI = "Hedef Sınıfı";
export const SURUM = "0.3.0";

// 'supabase': gerçek sunucu (yurt adına açılan "hedef-sinifi" projesi, Frankfurt)
// 'yerel'   : bu cihazda, örnek verilerle (deneme/gösterim). Adrese ?yerel eklenirse yerel mod açılır.
const yerelIstendi = typeof location !== "undefined" && new URLSearchParams(location.search).has("yerel");
export const BACKEND = yerelIstendi ? "yerel" : "supabase";

// Herkese açık (publishable) anahtar: tarayıcıda durabilir, güvenliği RLS sağlar.
// Gizli (secret / service_role) anahtar buraya ASLA yazılmaz.
export const SUPABASE_URL = "https://avolkmdcqradvmnqhzua.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_aEF1p5RRsFzaqkSTSroVIQ_9_klyyDu";
