(() => {
  const productFiles = {
    "Bone Straight Bundles": "images/Bone Straight.jpg",
    "Loose Deep Wave Bundles": "images/Loose Deep Wave Human Hair Bundles and Closure Loose Wave Bundles With Lace Closure Big.jpg",
    "Bounce Wave Bundles": "images/bounce.jpg",
    "Pixie Curl Bundles": "images/pixie curl.jpg",
    "Honey Blonde Straight Weave": "images/XCCOCO Hair Ombre Honey Blonde Straight Weave Dark….jpg",
  };
  const client = window.createSupabaseClient?.();
  const media = { products: {}, gallery: [], catalog: [], catalogLoaded: false, settings: null };
  const storage = client?.storage.from("site-images");
  const publicUrl = (path) => path && storage ? storage.getPublicUrl(path).data.publicUrl : "";

  window.supremeMedia = {
    client,
    ready: Promise.resolve(),
    productImage(name, fallback) { return media.products[name] || fallback; },
    gallery() { return media.gallery; },
    catalog() { return media.catalog; },
    catalogLoaded() { return media.catalogLoaded; },
    settings() { return media.settings; },
  };
  if (!client) {
    window.supremeMedia.ready = Promise.reject(new Error(window.SUPABASE_CONFIG_ERROR || "Supabase is not configured."));
    window.supremeMedia.ready.catch(() => {});
    return;
  }

  window.supremeMedia.ready = Promise.all([
    client.from("site_media").select("id,title,kind,product_key,texture,color,image_path,created_at").eq("is_active", true).order("created_at", { ascending: false }),
    client.from("products").select("*").eq("is_active", true).order("updated_at", { ascending: false }),
    client.from("store_settings").select("announcement_text,hero_image_path,promo_image_path").eq("id", true).maybeSingle(),
  ]).then(([mediaResult, productResult, settingsResult]) => {
    if (mediaResult.error) console.warn("Shared gallery images could not be loaded.", mediaResult.error.message);
    else (mediaResult.data || []).forEach((item) => {
      const url = publicUrl(item.image_path);
      if (item.kind === "product" && item.product_key) media.products[item.product_key] = url;
      if (item.kind === "gallery") media.gallery.push({ id: item.id, image: url, name: item.title, texture: item.texture, color: item.color, type: "bundles" });
    });

    if (productResult.error) console.warn("Store products could not be loaded.", productResult.error.message);
    else {
      media.catalogLoaded = true;
      media.catalog = (productResult.data || []).map((product) => ({ ...product, public_image: publicUrl(product.image_path) || media.products[product.name] || productFiles[product.name] || "images/Bone Straight.jpg" }));
      media.catalog.forEach((product) => { media.products[product.name] = product.public_image; });
    }

    if (settingsResult.error) console.warn("Storefront settings could not be loaded.", settingsResult.error.message);
    else if (settingsResult.data) {
      media.settings = {
        announcement_text: settingsResult.data.announcement_text || "",
        hero_image_url: publicUrl(settingsResult.data.hero_image_path),
        promo_image_url: publicUrl(settingsResult.data.promo_image_path),
      };
    }

    Object.entries(productFiles).forEach(([name, file]) => {
      const replacement = media.products[name];
      if (!replacement) return;
      document.querySelectorAll("img").forEach((image) => {
        if (image.getAttribute("src") === file) image.src = replacement;
      });
    });
    if (media.settings) {
      const announcement = document.querySelector("#announcement-bar-text");
      if (announcement) { announcement.textContent = media.settings.announcement_text; announcement.hidden = !media.settings.announcement_text; }
      const hero = document.querySelector("#hero-image");
      if (hero && media.settings.hero_image_url) hero.src = media.settings.hero_image_url;
      const promo = document.querySelector("#promo-banner-image");
      if (promo && media.settings.promo_image_url) promo.src = media.settings.promo_image_url;
    }

    if (media.catalogLoaded && media.catalog.length) {
      const featured = [...media.catalog].sort((a, b) => Number(b.is_best_seller) - Number(a.is_best_seller) || Number(b.is_new_arrival) - Number(a.is_new_arrival))[0];
      const heroName = document.querySelector("#hero-product-name");
      const heroPrice = document.querySelector("#hero-product-price");
      const heroImage = document.querySelector("#hero-image");
      if (heroName) heroName.textContent = featured.name;
      if (heroPrice) heroPrice.textContent = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(Number(featured.price_ngn));
      if (heroImage && !media.settings?.hero_image_url) heroImage.src = featured.public_image;
      const add = document.querySelector(".add-size");
      if (add) {
        add.dataset.name = featured.name;
        const soldOut = featured.stock_status === "sold_out" || Number(featured.stock_quantity) === 0;
        add.disabled = soldOut;
        if (soldOut) add.textContent = "SOLD OUT";
        else add.innerHTML = `♧ &nbsp; ADD TO BAG <span>${String(featured.variant_options?.lengths?.[0] || "20").replace(/"/g, "&quot;")}</span>`;
      }
      const category = document.querySelector(".hero-detail small");
      if (category) category.textContent = `HUMAN HAIR · ${String(featured.hair_type).toUpperCase()}`;
      const lengths = featured.variant_options?.lengths || [];
      if (lengths.length) {
        const sizes = document.querySelector(".sizes");
        if (sizes) sizes.innerHTML = lengths.slice(0, 4).map((length, index) => `<button class="${index === 0 ? "active" : ""}">${String(length).replace(/"/g, "&quot;")}</button>`).join("");
        const sizeLabel = document.querySelector(".add-size span");
        if (sizeLabel) sizeLabel.textContent = lengths[0];
      }
    } else if (media.catalogLoaded) {
      const heroName = document.querySelector("#hero-product-name");
      const heroPrice = document.querySelector("#hero-product-price");
      const add = document.querySelector(".add-size");
      if (heroName) heroName.textContent = "Add a product to get started";
      if (heroPrice) heroPrice.textContent = "";
      if (add) add.hidden = true;
    }
    document.dispatchEvent(new CustomEvent("supreme-media-loaded"));
  }).catch((error) => {
    console.warn("Supreme HairKing shared store data could not be loaded.", error.message);
  });
})();
