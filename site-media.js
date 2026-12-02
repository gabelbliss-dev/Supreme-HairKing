(() => {
  const productFiles = {
    "Bone Straight Bundles": "images/Bone Straight.jpg",
    "Loose Deep Wave Bundles": "images/Loose Deep Wave Human Hair Bundles and Closure Loose Wave Bundles With Lace Closure Big.jpg",
    "Bounce Wave Bundles": "images/bounce.jpg",
    "Pixie Curl Bundles": "images/pixie curl.jpg",
    "Honey Blonde Straight Weave": "images/XCCOCO Hair Ombre Honey Blonde Straight Weave Dark….jpg",
  };
  const client = window.createSupabaseClient?.();
  const media = { products: {}, gallery: [] };

  window.supremeMedia = {
    client,
    ready: Promise.resolve(),
    productImage(name, fallback) { return media.products[name] || fallback; },
    gallery() { return media.gallery; },
  };

  if (!client) {
    window.supremeMedia.ready = Promise.reject(new Error("Add the Supabase project URL and publishable key to supabase-config.js."));
    window.supremeMedia.ready.catch(() => {});
    return;
  }

  window.supremeMedia.ready = client.from("site_media").select("id,title,kind,product_key,texture,color,image_path,created_at").eq("is_active", true).order("created_at", { ascending: false }).then(({ data, error }) => {
    if (error) throw error;
    (data || []).forEach((item) => {
      const { data: publicFile } = client.storage.from("site-images").getPublicUrl(item.image_path);
      if (item.kind === "product" && item.product_key) media.products[item.product_key] = publicFile.publicUrl;
      if (item.kind === "gallery") media.gallery.push({ id: item.id, image: publicFile.publicUrl, name: item.title, texture: item.texture, color: item.color, type: "bundles" });
    });
    Object.entries(productFiles).forEach(([name, file]) => {
      const replacement = media.products[name];
      if (!replacement) return;
      document.querySelectorAll("img").forEach((image) => {
        if (image.getAttribute("src") === file) image.src = replacement;
      });
    });
    document.dispatchEvent(new CustomEvent("supreme-media-loaded"));
  }).catch((error) => {
    console.warn("Supreme HairKing shared images could not be loaded.", error.message);
  });
})();
