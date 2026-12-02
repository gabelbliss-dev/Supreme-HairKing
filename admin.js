const client = window.supremeMedia.client;
const loginForm = document.querySelector("#login-form");
const loginMessage = document.querySelector("#login-message");
const fileInput = document.querySelector("#image-file");
const preview = document.querySelector("#preview");
const placement = document.querySelector("#placement");
const message = document.querySelector("#form-message");
const records = new Map();
let selectedFile = null;

function showLogin(text = "") {
  document.querySelector("#admin-login").hidden = false;
  document.querySelector("#admin-workspace").hidden = true;
  loginMessage.textContent = text;
}

function showWorkspace() {
  document.querySelector("#admin-login").hidden = true;
  document.querySelector("#admin-workspace").hidden = false;
  loadLibrary();
}

async function checkAdmin(user) {
  if (!user) return false;
  const { data, error } = await client.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  return !error && Boolean(data);
}

if (!client) {
  showLogin("Backend setup is not complete. Add the Supabase URL and publishable key in supabase-config.js.");
  loginForm.addEventListener("submit", (event) => event.preventDefault());
} else {
  client.auth.getSession().then(async ({ data, error }) => {
    if (error) return showLogin("Could not check your sign-in. Please try again.");
    if (await checkAdmin(data.session?.user)) showWorkspace();
    else if (data.session) {
      await client.auth.signOut();
      showLogin("This account does not have store admin access.");
    }
  });

  client.auth.onAuthStateChange((_event, session) => {
    if (!session) showLogin();
  });

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginMessage.textContent = "Signing in…";
    const { data, error } = await client.auth.signInWithPassword({
      email: document.querySelector("#admin-email").value.trim(),
      password: document.querySelector("#admin-password").value,
    });
    if (error) return showLogin("Sign-in failed. Check your email and password.");
    if (!(await checkAdmin(data.user))) {
      await client.auth.signOut();
      return showLogin("This account does not have store admin access.");
    }
    document.querySelector("#admin-password").value = "";
    showWorkspace();
  });
}

document.querySelector("#sign-out").addEventListener("click", async () => {
  await client?.auth.signOut();
  showLogin("You have signed out.");
});

fileInput.addEventListener("change", () => {
  selectedFile = fileInput.files[0] || null;
  preview.hidden = true;
  message.textContent = "";
  if (!selectedFile) return;
  if (!/^image\/(jpeg|png|webp)$/.test(selectedFile.type) || selectedFile.size > 5 * 1024 * 1024) {
    selectedFile = null;
    fileInput.value = "";
    message.style.color = "#a54838";
    message.textContent = "Choose a JPG, PNG or WEBP image under 5 MB.";
    return;
  }
  preview.src = URL.createObjectURL(selectedFile);
  preview.hidden = false;
});

placement.addEventListener("change", () => {
  const isGallery = placement.value === "gallery";
  document.querySelector("#gallery-fields").hidden = !isGallery;
  document.querySelector("#product-fields").hidden = isGallery;
  document.querySelector("#image-title").required = isGallery;
});

function extensionFor(file) {
  return ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" })[file.type];
}

async function loadLibrary() {
  const list = document.querySelector("#library-list");
  list.innerHTML = '<div class="empty-library">Loading images…</div>';
  const { data, error } = await client.from("site_media").select("id,title,kind,product_key,texture,color,image_path,is_active,created_at").order("created_at", { ascending: false }).limit(50);
  if (error) { list.innerHTML = '<div class="empty-library">Could not load images. Check the Supabase setup and policies.</div>'; return; }
  records.clear();
  (data || []).forEach((record) => records.set(record.id, record));
  renderLibrary();
}

function renderLibrary() {
  const list = document.querySelector("#library-list");
  const items = [...records.values()];
  if (!items.length) { list.innerHTML = '<div class="empty-library">No managed images yet. Upload a gallery photo or replace a product image to get started.</div>'; return; }
  const escapeText = (value) => String(value || "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  list.innerHTML = items.map((item) => {
    const { data: file } = client.storage.from("site-images").getPublicUrl(item.image_path);
    const title = item.kind === "product" ? item.product_key : item.title;
    return `<div class="library-item"><img src="${file.publicUrl}" alt=""><div><b>${escapeText(title)}</b><small>${item.kind === "product" ? "Product image" : `Gallery photo · ${item.texture} · ${item.color}`}${item.is_active ? " · Live" : " · Replaced"}</small></div><button type="button" data-id="${item.id}">REMOVE</button></div>`;
  }).join("");
  list.querySelectorAll("button").forEach((button) => button.addEventListener("click", () => removeImage(button.dataset.id, button)));
}

formUpload();
function formUpload() {
  document.querySelector("#upload-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!client || !selectedFile) return;
    const submit = event.currentTarget.querySelector("button[type=submit]");
    submit.disabled = true;
    message.style.color = "#817d76";
    message.textContent = "Uploading image…";
    const isGallery = placement.value === "gallery";
    const productKey = document.querySelector("#product-name").value;
    const id = crypto.randomUUID();
    const path = `${id}.${extensionFor(selectedFile)}`;
    const storage = client.storage.from("site-images");
    const { error: uploadError } = await storage.upload(path, selectedFile, { contentType: selectedFile.type, upsert: false });
    if (uploadError) {
      message.style.color = "#a54838";
      message.textContent = `Upload failed: ${uploadError.message}`;
      submit.disabled = false;
      return;
    }
    if (!isGallery) {
      const { error } = await client.from("site_media").update({ is_active: false }).eq("kind", "product").eq("product_key", productKey).eq("is_active", true);
      if (error) {
        await storage.remove([path]);
        message.style.color = "#a54838";
        message.textContent = `Could not replace the product image: ${error.message}`;
        submit.disabled = false;
        return;
      }
    }
    const row = {
      id,
      title: isGallery ? document.querySelector("#image-title").value.trim() : productKey,
      kind: isGallery ? "gallery" : "product",
      product_key: isGallery ? null : productKey,
      texture: isGallery ? document.querySelector("#texture").value : null,
      color: isGallery ? document.querySelector("#color").value : null,
      image_path: path,
    };
    const { error: saveError } = await client.from("site_media").insert(row);
    if (saveError) {
      await storage.remove([path]);
      if (!isGallery) {
        const previous = [...records.values()].find((record) => record.kind === "product" && record.product_key === productKey && record.is_active);
        if (previous) await client.from("site_media").update({ is_active: true }).eq("id", previous.id);
      }
      message.style.color = "#a54838";
      message.textContent = `Image uploaded but could not be published: ${saveError.message}`;
      submit.disabled = false;
      return;
    }
    message.style.color = "#526a46";
    message.textContent = "Image published. It will now appear for all website visitors.";
    event.currentTarget.reset();
    selectedFile = null;
    preview.hidden = true;
    placement.dispatchEvent(new Event("change"));
    submit.disabled = false;
    await loadLibrary();
  });
}

async function removeImage(id, button) {
  const item = records.get(id);
  if (!item) return;
  button.disabled = true;
  const { error } = await client.from("site_media").delete().eq("id", id);
  if (error) {
    message.style.color = "#a54838";
    message.textContent = `Could not remove image: ${error.message}`;
    button.disabled = false;
    return;
  }
  await client.storage.from("site-images").remove([item.image_path]);
  if (item.kind === "product" && item.is_active) {
    const previous = [...records.values()].filter((candidate) => candidate.kind === "product" && candidate.product_key === item.product_key && !candidate.is_active).sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
    if (previous) await client.from("site_media").update({ is_active: true }).eq("id", previous.id);
  }
  await loadLibrary();
}

placement.dispatchEvent(new Event("change"));
