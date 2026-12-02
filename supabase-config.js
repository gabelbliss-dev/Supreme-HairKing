// Supabase project URL and publishable key are safe to use in the browser.
// Never put a secret/service-role key in this file.
window.SUPABASE_CONFIG = {
  url: "https://khsgttpnydscskeqbpun.supabase.co",
  publishableKey: "sb_publishable_o2IEO1mZ7KBUZ03dlimF7Q_qIH3Ktzp",
};


window.createSupabaseClient = () => {
  const config = window.SUPABASE_CONFIG;
  if (!window.supabase || !config?.url || !config?.publishableKey) return null;
  try {
    const projectUrl = new URL(config.url);
    if (projectUrl.protocol !== "https:" || projectUrl.hostname === "supabase.co") return null;
  } catch {
    return null;
  }
  return window.supabase.createClient(config.url, config.publishableKey);
};
