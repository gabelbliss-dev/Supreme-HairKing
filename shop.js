const shopProducts = [
  { name: "Bone Straight Bundles", category: "STRAIGHT", collection: "straight", price: 100, image: "images/Bone Straight.jpg", colors: ["#111", "#3a2117", "#6f4736"], popular: 1 },
  { name: "Loose Deep Wave Bundles", category: "WAVY", collection: "deep wave", price: 150, image: "images/Loose Deep Wave Human Hair Bundles and Closure Loose Wave Bundles With Lace Closure Big.jpg", colors: ["#111", "#3a2117"], popular: 2 },
  { name: "Bounce Wave Bundles", category: "WAVY", collection: "wave", price: 0, image: "images/bounce.jpg", colors: ["#111", "#5e3a2d"], popular: 3 },
  { name: "Pixie Curl Bundles", category: "CURLY", collection: "curly", price: 0, image: "images/pixie curl.jpg", colors: ["#111"], popular: 4 },
  { name: "Honey Blonde Straight Weave", category: "COLOURED", collection: "coloured straight", price: 0, image: "images/XCCOCO Hair Ombre Honey Blonde Straight Weave Dark….jpg", colors: ["#b88b45", "#3a2117"], popular: 5 },
];
const shopGrid = document.querySelector("#shop-grid");
const money = (price) => price ? `$${price}` : "Price on request";
function renderShop() {
  const query = document.querySelector("#shop-search").value.trim().toLowerCase();
  const chosen = [...document.querySelectorAll(".shop-filters input[type=checkbox]:checked")].map((input) => input.value);
  const max = Number(document.querySelector("#max-price").value);
  const sort = document.querySelector("#shop-sort").value;
  let matches = shopProducts.filter((product) => {
    const matchesQuery = `${product.name} ${product.category}`.toLowerCase().includes(query);
    const matchesCollection = !chosen.length || chosen.some((tag) => product.collection.includes(tag));
    return matchesQuery && matchesCollection && product.price <= max;
  });
  if (sort === "low") matches.sort((a, b) => a.price - b.price);
  if (sort === "high") matches.sort((a, b) => b.price - a.price);
  if (sort === "popular") matches.sort((a, b) => a.popular - b.popular);
  if (sort === "new") matches.reverse();
  document.querySelector("#shop-count").textContent = `${matches.length} ${matches.length === 1 ? "product" : "products"}`;
  document.querySelector("#shop-count-mobile").textContent = `${matches.length} ${matches.length === 1 ? "product" : "products"}`;
  shopGrid.innerHTML = matches.length ? matches.map((product) => { const image = window.supremeMedia?.productImage(product.name, product.image) || product.image; return `<article class="product-card"><div class="product-image"><span class="new-badge">New</span><button class="favorite" aria-label="Save ${product.name}">♡</button><img src="${image}" alt="${product.name}" loading="lazy"></div><p class="product-meta">HUMAN HAIR · ${product.category}</p><h3>${product.name}</h3><div class="price">${money(product.price)}</div><div class="swatches">${product.colors.map((color) => `<i class="swatch" style="background:${color}"></i>`).join("")}<span class="color-note">${product.colors.length} colours</span></div><button class="quick-add" type="button">VIEW PRODUCT</button></article>`; }).join("") : '<p class="empty-results">No hair found. Try another collection or clear your filters.</p>';
}
document.querySelector("#shop-search").addEventListener("input", renderShop);
document.querySelector("#shop-sort").addEventListener("change", renderShop);
document.querySelectorAll(".shop-filters input[type=checkbox]").forEach((input) => input.addEventListener("change", renderShop));
document.querySelector("#max-price").addEventListener("input", (event) => { document.querySelector("#price-value").textContent = `$${event.target.value}`; renderShop(); });
document.querySelector(".clear-filters").addEventListener("click", () => { document.querySelectorAll(".shop-filters input[type=checkbox]").forEach((input) => input.checked = false); document.querySelector("#max-price").value = 200; document.querySelector("#price-value").textContent = "$200"; document.querySelector("#shop-search").value = ""; renderShop(); });
const collection = new URLSearchParams(location.search).get("collection");
if (collection) { const filter = document.querySelector(`.shop-filters input[value="${collection}"]`); if (filter) filter.checked = true; }
const requestedSort = new URLSearchParams(location.search).get("sort");
if (["new", "popular"].includes(requestedSort)) document.querySelector("#shop-sort").value = requestedSort;
document.querySelector(".collection-trigger").addEventListener("click", (event) => { const nav = event.currentTarget.closest(".collection-nav"); const open = nav.classList.toggle("menu-open"); event.currentTarget.setAttribute("aria-expanded", String(open)); });
document.addEventListener("click", (event) => { const nav = document.querySelector(".collection-nav"); if (!nav.contains(event.target)) { nav.classList.remove("menu-open"); document.querySelector(".collection-trigger").setAttribute("aria-expanded", "false"); } });
document.addEventListener("keydown", (event) => { if (event.key === "Escape") { document.querySelector(".collection-nav").classList.remove("menu-open"); document.querySelector(".collection-trigger").setAttribute("aria-expanded", "false"); } });
document.querySelector(".menu-toggle").addEventListener("click", (event) => { const open = document.querySelector(".nav").classList.toggle("open"); event.currentTarget.setAttribute("aria-expanded", String(open)); });
document.querySelector("#filter-toggle").addEventListener("click", () => document.querySelector(".shop-filters").classList.toggle("filters-open"));
renderShop();
document.addEventListener("supreme-media-loaded", renderShop);
