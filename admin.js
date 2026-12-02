const client = window.supremeMedia?.client || window.createSupabaseClient?.();
const records = new Map();
const products = new Map();
const productVariants = {
  lengths: Array.from({ length: 19 }, (_, index) => `${index + 12}"`),
  textures: ["Straight", "Body Wave", "Deep Wave", "Kinky Curly"],
  laceTypes: ["13x4", "5x5", "Frontal"],
  densities: ["150%", "180%", "250%"],
};
const money = (amount) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(Number(amount || 0));
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const fileExtension = (file) => ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" })[file.type];

function setMessage(id, text, error = false) {
  const element = document.querySelector(id);
  element.textContent = text;
  element.style.color = error ? "#a54838" : "#64764e";
}

function notify(text, error = false) {
  const element = document.querySelector("#dashboard-message");
  element.textContent = text;
  element.classList.toggle("show", Boolean(text));
  element.style.color = error ? "#a54838" : "#526a3c";
  if (text) window.setTimeout(() => { element.classList.remove("show"); }, 4200);
}

function showLogin(text = "") {
  document.querySelector("#admin-login").hidden = false;
  document.querySelector("#admin-workspace").hidden = true;
  document.querySelector("#login-message").textContent = text || window.SUPABASE_CONFIG_ERROR || "";
}

async function hasAdminAccess(user) {
  if (!user || !client) return false;
  const { data, error } = await client.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  return !error && Boolean(data);
}

async function openWorkspace() {
  document.querySelector("#admin-login").hidden = true;
  document.querySelector("#admin-workspace").hidden = false;
  await openView("overview");
}

if (!client) {
  showLogin(window.SUPABASE_CONFIG_ERROR || "Backend setup is not complete. Check supabase-config.js.");
  document.querySelector("#login-form").addEventListener("submit", (event) => event.preventDefault());
} else {
  client.auth.getSession().then(async ({ data, error }) => {
    if (error) return showLogin("Could not check your sign-in. Please try again.");
    if (await hasAdminAccess(data.session?.user)) await openWorkspace();
    else if (data.session) {
      await client.auth.signOut();
      showLogin("This account does not have store admin access.");
    }
  }).catch(() => showLogin("Could not connect to Supabase. Check the project URL and publishable key."));

  client.auth.onAuthStateChange((_event, session) => {
    if (!session) showLogin();
  });

  document.querySelector("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    document.querySelector("#login-message").textContent = "Signing in…";
    try {
      const { data, error } = await client.auth.signInWithPassword({ email: document.querySelector("#admin-email").value.trim(), password: document.querySelector("#admin-password").value });
      if (error) { showLogin(error.message); return; }
      if (!(await hasAdminAccess(data.user))) {
        await client.auth.signOut();
        showLogin("This account does not have store admin access.");
        return;
      }
      document.querySelector("#admin-password").value = "";
      await openWorkspace();
    } catch {
      showLogin("Could not connect to Supabase. Check the project URL and try again.");
    } finally { button.disabled = false; }
  });
}

document.querySelector("#sign-out").addEventListener("click", async () => {
  await client?.auth.signOut();
  showLogin("You have signed out.");
});

const viewNames = {
  overview: ["STORE OVERVIEW", "Today at a glance."],
  products: ["PRODUCTS & INVENTORY", "Manage your catalog, variants and stock."],
  gallery: ["GALLERY IMAGES", "Add and manage public hair gallery photos."],
  orders: ["ORDERS & PAYMENTS", "Track customer payments and fulfillment."],
  storefront: ["STOREFRONT CONTROLS", "Update announcement and homepage banners."],
  promos: ["DISCOUNT CODES", "Create and manage promotional offers."],
  customers: ["CUSTOMERS", "Customer contact directory."],
};
async function openView(name) {
  document.querySelectorAll(".side-link").forEach((button) => button.classList.toggle("active", button.dataset.view === name));
  document.querySelectorAll(".dashboard-view").forEach((section) => section.classList.toggle("active", section.dataset.page === name));
  document.querySelector("#page-title").textContent = viewNames[name][0];
  document.querySelector("#page-subtitle").textContent = viewNames[name][1];
  if (name === "overview") await loadOverview();
  if (name === "products") await loadProducts();
  if (name === "gallery") await loadGallery();
  if (name === "orders") await loadOrders();
  if (name === "storefront") await loadStorefront();
  if (name === "promos") await loadPromos();
  if (name === "customers") await loadCustomers();
}
document.querySelectorAll(".side-link").forEach((button) => button.addEventListener("click", () => openView(button.dataset.view)));
document.querySelectorAll("[data-open-view]").forEach((button) => button.addEventListener("click", () => openView(button.dataset.openView)));

async function loadOverview() {
  if (!client) return;
  const [paid, pending, productCount, lowStock, recent] = await Promise.all([
    client.from("orders").select("total_ngn").eq("payment_status", "paid"),
    client.from("orders").select("id", { count: "exact", head: true }).eq("payment_status", "pending"),
    client.from("products").select("id", { count: "exact", head: true }).eq("is_active", true),
    client.from("products").select("stock_status,stock_quantity,low_stock_threshold").eq("is_active", true),
    client.from("orders").select("id,order_number,customer_name,total_ngn,payment_status,created_at").order("created_at", { ascending: false }).limit(6),
  ]);
  if (paid.error || pending.error || productCount.error || lowStock.error || recent.error) {
    notify("Dashboard data could not load. Run admin-dashboard-schema.sql and confirm this account is an admin.", true);
    return;
  }
  const revenue = (paid.data || []).reduce((sum, order) => sum + Number(order.total_ngn), 0);
  document.querySelector("#metric-revenue").textContent = money(revenue);
  document.querySelector("#metric-pending").textContent = pending.count || 0;
  document.querySelector("#metric-products").textContent = productCount.count || 0;
  const lowCount = (lowStock.data || []).filter((product) => getStockStatus(product) === "low_stock").length;
  document.querySelector("#metric-low-stock").textContent = lowCount;
  const tbody = document.querySelector("#recent-orders");
  tbody.innerHTML = (recent.data || []).map((order) => `<tr><td><b>${escapeHtml(order.order_number)}</b></td><td>${escapeHtml(order.customer_name)}</td><td>${new Date(order.created_at).toLocaleDateString("en-NG")}</td><td><span class="status-badge ${order.payment_status}">${escapeHtml(capitalize(order.payment_status))}</span></td><td>${money(order.total_ngn)}</td></tr>`).join("");
  document.querySelector("#recent-orders-empty").hidden = Boolean(recent.data?.length);
}

function capitalize(value) { return String(value || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }
function whatsappNumber(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.startsWith("0") ? `234${digits.slice(1)}` : digits;
}
function getStockStatus(product) {
  if (product.stock_status === "sold_out" || Number(product.stock_quantity) === 0) return "sold_out";
  if (product.stock_status === "low_stock" || Number(product.stock_quantity) <= Number(product.low_stock_threshold)) return "low_stock";
  return "in_stock";
}
function slugify(value) { return String(value).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
function imageUrl(path) { return path ? client.storage.from("site-images").getPublicUrl(path).data.publicUrl : "images/logo.png"; }

function renderVariantChecks() {
  const groups = [["lengths", "#variant-lengths"], ["textures", "#variant-textures"], ["laceTypes", "#variant-lace"], ["densities", "#variant-density"]];
  groups.forEach(([key, selector]) => {
    document.querySelector(selector).innerHTML = productVariants[key].map((value) => `<label><input type="checkbox" value="${escapeHtml(value)}" data-variant="${key}"> ${escapeHtml(value)}</label>`).join("");
  });
}
renderVariantChecks();

function readVariants() {
  return Object.fromEntries(Object.keys(productVariants).map((key) => [key, [...document.querySelectorAll(`input[data-variant="${key}"]:checked`)].map((input) => input.value)]));
}
function setVariants(options = {}) {
  document.querySelectorAll("input[data-variant]").forEach((input) => { input.checked = (options[input.dataset.variant] || []).includes(input.value); });
}

async function loadProducts() {
  const { data, error } = await client.from("products").select("*").order("updated_at", { ascending: false });
  if (error) return notify(`Products could not load: ${error.message}`, true);
  products.clear();
  (data || []).forEach((product) => products.set(product.id, product));
  const tbody = document.querySelector("#products-table");
  tbody.innerHTML = (data || []).map((product) => { const stockStatus = getStockStatus(product); return `<tr><td><div class="product-cell"><img src="${escapeHtml(imageUrl(product.image_path))}" alt=""><div><b>${escapeHtml(product.name)}</b><small>${escapeHtml(capitalize(product.hair_type))}</small></div></div></td><td>${money(product.price_ngn)}</td><td>${product.stock_quantity}</td><td>${[product.is_best_seller ? "Best seller" : "", product.is_new_arrival ? "New arrival" : ""].filter(Boolean).map(escapeHtml).join(" · ") || "—"}</td><td><span class="status-badge ${stockStatus}">${capitalize(stockStatus)}</span>${!product.is_active ? ' <span class="status-badge inactive">Hidden</span>' : ""}</td><td><button class="table-action" data-edit-product="${product.id}">EDIT</button><button class="table-action delete" data-delete-product="${product.id}">DELETE</button></td></tr>`; }).join("");
  document.querySelector("#products-empty").hidden = Boolean(data?.length);
}

function resetProductForm() {
  document.querySelector("#product-form").reset();
  document.querySelector("#product-id").value = "";
  document.querySelector("#product-form-title").textContent = "Add product";
  document.querySelector("#product-active").checked = true;
  document.querySelector("#product-quantity").value = 0;
  document.querySelector("#product-threshold").value = 5;
  document.querySelector("#product-image-preview").hidden = true;
  document.querySelector("#product-image-preview").dataset.currentPath = "";
  setVariants();
  setMessage("#product-message", "");
}
function editProduct(product) {
  resetProductForm();
  document.querySelector("#product-id").value = product.id;
  document.querySelector("#product-form-title").textContent = "Edit product";
  document.querySelector("#product-name").value = product.name;
  document.querySelector("#product-type").value = product.hair_type;
  document.querySelector("#product-price").value = product.price_ngn;
  document.querySelector("#product-quantity").value = product.stock_quantity;
  document.querySelector("#product-stock").value = product.stock_status;
  document.querySelector("#product-threshold").value = product.low_stock_threshold;
  document.querySelector("#product-description").value = product.description;
  document.querySelector("#product-best").checked = product.is_best_seller;
  document.querySelector("#product-new").checked = product.is_new_arrival;
  document.querySelector("#product-active").checked = product.is_active;
  setVariants(product.variant_options);
  const preview = document.querySelector("#product-image-preview");
  preview.dataset.currentPath = product.image_path;
  if (product.image_path) { preview.src = imageUrl(product.image_path); preview.hidden = false; }
  document.querySelector("#product-form").hidden = false;
  document.querySelector("#product-form").scrollIntoView({ behavior: "smooth", block: "start" });
}

document.querySelector("#new-product").addEventListener("click", () => { resetProductForm(); document.querySelector("#product-form").hidden = false; });
document.querySelector("#close-product-form").addEventListener("click", () => { document.querySelector("#product-form").hidden = true; });
document.querySelector("#cancel-product").addEventListener("click", () => { document.querySelector("#product-form").hidden = true; });
document.querySelector("#products-table").addEventListener("click", async (event) => {
  const edit = event.target.closest("[data-edit-product]");
  const remove = event.target.closest("[data-delete-product]");
  if (edit) editProduct(products.get(edit.dataset.editProduct));
  if (remove && window.confirm("Delete this product from the store?")) {
    const { error } = await client.from("products").delete().eq("id", remove.dataset.deleteProduct);
    if (error) notify(`Could not delete product: ${error.message}`, true); else { notify("Product deleted."); await loadProducts(); await loadOverview(); }
  }
});

document.querySelector("#product-image-file").addEventListener("change", (event) => {
  const file = event.target.files[0];
  const preview = document.querySelector("#product-image-preview");
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
    event.target.value = "";
    setMessage("#product-message", "Choose a JPG, PNG or WEBP image under 5 MB.", true);
    return;
  }
  preview.src = URL.createObjectURL(file);
  preview.hidden = false;
});

async function uploadImage(file) {
  const path = `${crypto.randomUUID()}.${fileExtension(file)}`;
  const { error } = await client.storage.from("site-images").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  return path;
}

document.querySelector("#product-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = document.querySelector("#save-product");
  button.disabled = true;
  setMessage("#product-message", "Saving product…");
  try {
    const id = document.querySelector("#product-id").value;
    const file = document.querySelector("#product-image-file").files[0];
    let imagePath = document.querySelector("#product-image-preview").dataset.currentPath || "";
    let uploadedPath = "";
    if (file) { uploadedPath = await uploadImage(file); imagePath = uploadedPath; }
    const name = document.querySelector("#product-name").value.trim();
    const record = {
      name, slug: slugify(name), description: document.querySelector("#product-description").value.trim(),
      hair_type: document.querySelector("#product-type").value, price_ngn: Number(document.querySelector("#product-price").value),
      image_path: imagePath, variant_options: readVariants(), stock_status: document.querySelector("#product-stock").value,
      stock_quantity: Number(document.querySelector("#product-quantity").value), low_stock_threshold: Number(document.querySelector("#product-threshold").value),
      is_best_seller: document.querySelector("#product-best").checked, is_new_arrival: document.querySelector("#product-new").checked,
      is_active: document.querySelector("#product-active").checked, updated_at: new Date().toISOString(),
    };
    const result = id ? await client.from("products").update(record).eq("id", id) : await client.from("products").insert(record);
    if (result.error) { if (uploadedPath) await client.storage.from("site-images").remove([uploadedPath]); throw result.error; }
    setMessage("#product-message", "Product saved.");
    notify("Product saved.");
    document.querySelector("#product-form").hidden = true;
    await loadProducts(); await loadOverview();
    document.dispatchEvent(new CustomEvent("supreme-media-loaded"));
  } catch (error) { setMessage("#product-message", error.message || "Could not save product.", true); }
  finally { button.disabled = false; }
});

async function loadOrders() {
  const { data, error } = await client.from("orders").select("*,order_items(product_name,variant_label,quantity)").order("created_at", { ascending: false }).limit(200);
  if (error) return notify(`Orders could not load: ${error.message}`, true);
  document.querySelector("#orders-table").innerHTML = (data || []).map((order) => {
    const contact = order.whatsapp || order.phone;
    const digits = whatsappNumber(contact);
    const items = (order.order_items || []).map((item) => `${escapeHtml(item.product_name)}${item.variant_label ? ` · ${escapeHtml(item.variant_label)}` : ""} ×${item.quantity}`).join("<br>") || "—";
    return `<tr><td><b>${escapeHtml(order.order_number)}</b><br><small>${new Date(order.created_at).toLocaleDateString("en-NG")}</small></td><td>${escapeHtml(order.customer_name)}</td><td>${escapeHtml(order.phone)}${digits ? `<br><a class="wa-link" target="_blank" rel="noopener" href="https://wa.me/${digits}">Chat on WhatsApp ↗</a>` : ""}</td><td>${escapeHtml(order.delivery_address)}</td><td><div class="order-items">${items}</div></td><td>${money(order.total_ngn)}</td><td><span class="status-badge ${order.payment_status}">${capitalize(order.payment_status)}</span></td><td><select class="table-select" data-fulfillment="${order.id}">${["processing", "dispatched", "delivered"].map((status) => `<option value="${status}" ${order.fulfillment_status === status ? "selected" : ""}>${capitalize(status)}</option>`).join("")}</select></td></tr>`;
  }).join("");
  document.querySelector("#orders-empty").hidden = Boolean(data?.length);
}
document.querySelector("#orders-table").addEventListener("change", async (event) => {
  const select = event.target.closest("[data-fulfillment]");
  if (!select) return;
  const { error } = await client.from("orders").update({ fulfillment_status: select.value }).eq("id", select.dataset.fulfillment);
  if (error) notify(`Fulfillment status was not updated: ${error.message}`, true); else notify("Fulfillment status updated.");
});

async function listImages() {
  const { data, error } = await client.storage.from("site-images").list("", { limit: 100, sortBy: { column: "created_at", order: "desc" } });
  if (error) throw error;
  return (data || []).filter((file) => file.id && file.name).map((file) => file.name);
}
async function loadStorefront() {
  try {
    const [{ data: settings, error }, paths] = await Promise.all([
      client.from("store_settings").select("announcement_text,hero_image_path,promo_image_path").eq("id", true).single(),
      listImages(),
    ]);
    if (error) throw error;
    const hero = document.querySelector("#hero-image-select");
    const promo = document.querySelector("#promo-image-select");
    hero.innerHTML = '<option value="">Use current website image</option>' + paths.map((path) => `<option value="${escapeHtml(path)}">${escapeHtml(path)}</option>`).join("");
    promo.innerHTML = '<option value="">No promo image</option>' + paths.map((path) => `<option value="${escapeHtml(path)}">${escapeHtml(path)}</option>`).join("");
    document.querySelector("#announcement-text").value = settings.announcement_text || "";
    hero.value = settings.hero_image_path || "";
    promo.value = settings.promo_image_path || "";
  } catch (error) { notify(`Storefront settings could not load: ${error.message}`, true); }
}
document.querySelector("#storefront-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  button.disabled = true;
  setMessage("#storefront-message", "Saving storefront settings…");
  try {
    const file = document.querySelector("#banner-file").files[0];
    let uploadedPath = "";
    if (file) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) throw new Error("Choose a JPG, PNG or WEBP banner under 5 MB.");
      uploadedPath = await uploadImage(file);
    }
    const uploadTarget = document.querySelector("#banner-target").value;
    const hero = uploadedPath && uploadTarget === "hero" ? uploadedPath : document.querySelector("#hero-image-select").value;
    const promo = uploadedPath && uploadTarget === "promo" ? uploadedPath : document.querySelector("#promo-image-select").value;
    const { error } = await client.from("store_settings").update({ announcement_text: document.querySelector("#announcement-text").value.trim(), hero_image_path: hero, promo_image_path: promo, updated_at: new Date().toISOString() }).eq("id", true);
    if (error) { if (uploadedPath) await client.storage.from("site-images").remove([uploadedPath]); throw error; }
    setMessage("#storefront-message", "Storefront settings saved.");
    document.querySelector("#banner-file").value = "";
    await loadStorefront();
    document.dispatchEvent(new CustomEvent("supreme-media-loaded"));
  } catch (error) { setMessage("#storefront-message", error.message || "Could not save settings.", true); }
  finally { button.disabled = false; }
});

async function loadGallery() {
  const { data, error } = await client.from("site_media").select("id,title,texture,color,image_path").eq("kind", "gallery").eq("is_active", true).order("created_at", { ascending: false });
  if (error) return notify(`Gallery images could not load: ${error.message}`, true);
  document.querySelector("#gallery-table").innerHTML = (data || []).map((item) => `<tr><td><img class="banner-preview" src="${escapeHtml(imageUrl(item.image_path))}" alt=""></td><td>${escapeHtml(item.title)}</td><td>${capitalize(item.texture)}</td><td>${capitalize(item.color)}</td><td><button class="table-action delete" data-remove-gallery="${item.id}">REMOVE</button></td></tr>`).join("");
  document.querySelector("#gallery-empty").hidden = Boolean(data?.length);
}
document.querySelector("#gallery-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const file = document.querySelector("#gallery-file").files[0];
  if (!file) return;
  const button = event.currentTarget.querySelector("button[type=submit]"); button.disabled = true;
  setMessage("#gallery-message", "Uploading gallery image…");
  try {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) throw new Error("Choose a JPG, PNG or WEBP image under 5 MB.");
    const path = await uploadImage(file);
    const { error } = await client.from("site_media").insert({ title: document.querySelector("#gallery-title").value.trim(), kind: "gallery", texture: document.querySelector("#gallery-texture").value, color: document.querySelector("#gallery-color").value, image_path: path });
    if (error) { await client.storage.from("site-images").remove([path]); throw error; }
    event.currentTarget.reset();
    setMessage("#gallery-message", "Gallery image published.");
    await loadGallery();
    document.dispatchEvent(new CustomEvent("supreme-media-loaded"));
  } catch (error) { setMessage("#gallery-message", error.message, true); }
  finally { button.disabled = false; }
});
document.querySelector("#gallery-table").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-remove-gallery]");
  if (!button || !window.confirm("Remove this image from the public gallery?")) return;
  const { data: item } = await client.from("site_media").select("image_path").eq("id", button.dataset.removeGallery).single();
  const { error } = await client.from("site_media").delete().eq("id", button.dataset.removeGallery);
  if (error) return notify(`Could not remove image: ${error.message}`, true);
  // Leave the stored file in place because it may also be selected as a banner.
  await loadGallery(); document.dispatchEvent(new CustomEvent("supreme-media-loaded"));
});

async function loadPromos() {
  const { data, error } = await client.from("promo_codes").select("*").order("created_at", { ascending: false });
  if (error) return notify(`Discount codes could not load: ${error.message}`, true);
  document.querySelector("#promos-table").innerHTML = (data || []).map((promo) => `<tr><td><b>${escapeHtml(promo.code)}</b></td><td>${promo.discount_percent}%</td><td><span class="status-badge ${promo.is_active ? "active" : "inactive"}">${promo.is_active ? "Active" : "Inactive"}</span></td><td><button class="table-action" data-toggle-promo="${promo.id}" data-active="${promo.is_active}">${promo.is_active ? "DEACTIVATE" : "ACTIVATE"}</button></td></tr>`).join("");
  document.querySelector("#promos-empty").hidden = Boolean(data?.length);
}
document.querySelector("#promo-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const { error } = await client.from("promo_codes").insert({ code: document.querySelector("#promo-code").value.trim().toUpperCase(), discount_percent: Number(document.querySelector("#promo-discount").value) });
  if (error) return setMessage("#promo-message", error.message, true);
  event.currentTarget.reset(); setMessage("#promo-message", "Discount code created."); await loadPromos();
});
document.querySelector("#promos-table").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-toggle-promo]"); if (!button) return;
  const { error } = await client.from("promo_codes").update({ is_active: button.dataset.active !== "true" }).eq("id", button.dataset.togglePromo);
  if (error) notify(`Could not update discount code: ${error.message}`, true); else await loadPromos();
});

async function loadCustomers() {
  const { data, error } = await client.from("customer_profiles").select("user_id,email,full_name,phone,created_at").order("created_at", { ascending: false }).limit(500);
  if (error) return notify(`Customer directory could not load: ${error.message}`, true);
  document.querySelector("#customer-count").textContent = `${data?.length || 0} ${data?.length === 1 ? "customer" : "customers"}`;
  document.querySelector("#customers-table").innerHTML = (data || []).map((customer) => {
    const digits = whatsappNumber(customer.phone);
    return `<tr><td><b>${escapeHtml(customer.full_name || "Customer")}</b></td><td>${escapeHtml(customer.email)}</td><td>${escapeHtml(customer.phone || "—")}</td><td>${new Date(customer.created_at).toLocaleDateString("en-NG")}</td><td>${digits ? `<a class="wa-link" target="_blank" rel="noopener" href="https://wa.me/${digits}">CHAT ↗</a>` : "—"}</td></tr>`;
  }).join("");
  document.querySelector("#customers-empty").hidden = Boolean(data?.length);
}

document.querySelector("#product-form").hidden = true;
