// Supabase project URL and publishable key are safe to use in the browser.
// Never put a secret/service-role key in this file.
window.SUPABASE_CONFIG = {
  url: "https://khsgttpnydscskeqbpun.supabase.co",
  publishableKey: "sb_publishable_o2IEO1mZ7KBUZ03dlimF7Q_qIH3Ktzp",
};


window.createSupabaseClient = () => {
  const config = window.SUPABASE_CONFIG;
  if (!window.supabase) {
    window.SUPABASE_CONFIG_ERROR = "The Supabase library did not load. Check your internet connection or the CDN script.";
    return null;
  }
  if (!config?.url || !config?.publishableKey) {
    window.SUPABASE_CONFIG_ERROR = "Add the Supabase project URL and publishable key to supabase-config.js.";
    return null;
  }
  try {
    const projectUrl = new URL(config.url);
    if (projectUrl.protocol !== "https:" || projectUrl.hostname === "supabase.co") {
      window.SUPABASE_CONFIG_ERROR = "The Supabase URL must be the full project URL, for example https://your-project-ref.supabase.co.";
      return null;
    }
  } catch {
    window.SUPABASE_CONFIG_ERROR = "The Supabase project URL in supabase-config.js is not valid.";
    return null;
  }
  try {
    window.SUPABASE_CONFIG_ERROR = "";
    return window.supabase.createClient(config.url, config.publishableKey);
  } catch {
    window.SUPABASE_CONFIG_ERROR = "Supabase could not initialize. Check the project URL and publishable key.";
    return null;
  }
};
