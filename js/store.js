import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://pzjyqfinoearwqlcxcyr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_6qlJiINJccJTqbuEEuwzAQ_3YJBg_bZ";
const WHATSAPP_NUMBER = "919391796645";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const grid = document.getElementById("product-grid");
const CART_KEY = "ranvita_cart_v1";
let productsById = new Map();
let cart = readCart();

const money = (value) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0
}).format(Number(value || 0));

function readCart() {
  try {
    const value = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    return Array.isArray(value) ? value.filter(x => x && typeof x.id === "string" && Number.isInteger(x.qty) && x.qty > 0) : [];
  } catch { return []; }
}
function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  renderCart();
}
function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}
async function getImageUrl(path) {
  if (!path) return "";
  const { data, error } = await supabase.storage.from("products").createSignedUrl(path, 3600);
  if (error) { console.warn("Product image:", error.message); return ""; }
  return data.signedUrl;
}
function productCard(product, imageUrl) {
  const name = escapeHtml(product.name);
  const description = escapeHtml(product.description || "");
  const category = escapeHtml(product.category || "Handmade");
  const discounted = Number(product.discount_price) > 0 && Number(product.original_price) > Number(product.discount_price);
  const currentPrice = discounted ? product.discount_price : product.price;
  const price = money(currentPrice);
  const image = imageUrl
    ? `<div class="w-full aspect-square flex items-center justify-center bg-white p-2"><img data-product-preview src="${escapeHtml(imageUrl)}" alt="${name}" title="Click to zoom" class="w-full h-full object-contain cursor-zoom-in" loading="lazy"></div>`
    : `<div class="w-full aspect-square flex items-center justify-center bg-[#F8E8EE] text-[#A8798C]"><i class="fa-solid fa-gift text-4xl"></i></div>`;
  return `
    <article class="h-full bg-white rounded-xl shadow-md overflow-hidden border border-[#F1DDE4] flex flex-col hover:shadow-xl transition-shadow">
      <div class="relative overflow-hidden">${image}<span class="absolute top-2 right-2 bg-[#75465A]/90 text-white text-[10px] px-2 py-1 rounded-full">${category}</span></div>
      <div class="p-3 text-center flex-grow flex flex-col">
        <h3 class="font-semibold text-sm text-[#533344] line-clamp-2 min-h-10">${name}</h3>
        ${description ? `<p class="text-xs text-gray-500 mt-1 line-clamp-2 min-h-8">${description}</p>` : ""}
        <div class="mt-2 flex items-center justify-center gap-2 flex-wrap"><p class="text-[#75465A] font-bold text-base">${price}</p>${discounted ? `<span class="text-xs text-gray-500 line-through">${money(product.original_price)}</span><span class="text-[10px] font-bold text-white bg-pink-600 rounded-full px-2 py-1">SALE</span>` : `<span class="text-[10px] font-semibold text-green-700 border border-green-200 bg-green-50 rounded-full px-2 py-1">Price Fixed</span>`}${product.is_new_arrival ? `<span class="text-[10px] font-bold text-white bg-[#A65373] rounded-full px-2 py-1">NEW</span>` : ""}</div>
        <button type="button" data-add-cart="${escapeHtml(product.id)}" class="mt-auto pt-3 w-full bg-[#A65373] hover:bg-purple-900 text-white text-xs py-2.5 px-2 rounded-lg font-semibold"><i class="fa-solid fa-bag-shopping mr-1"></i> Add to Cart</button>
      </div>
    </article>`;
}
function openProductImage(src, alt) {
  const modal = document.getElementById("product-image-modal");
  const largeImage = document.getElementById("product-image-large");
  if (!modal || !largeImage) return;
  largeImage.src = src;
  largeImage.alt = alt || "Enlarged product";
  modal.classList.remove("hidden");
  document.body.classList.add("overflow-hidden");
}
function closeProductImage() {
  const modal = document.getElementById("product-image-modal");
  const largeImage = document.getElementById("product-image-large");
  modal?.classList.add("hidden");
  if (largeImage) largeImage.src = "";
  document.body.classList.remove("overflow-hidden");
}
document.getElementById("close-product-image")?.addEventListener("click", closeProductImage);
document.getElementById("product-image-modal")?.addEventListener("click", event => {
  if (event.target.id === "product-image-modal") closeProductImage();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeProductImage();
});

async function loadStoreCategories() {
  const { data, error } = await supabase.from("store_categories")
    .select("name").eq("is_active", true).order("sort_order", { ascending: true }).order("name", { ascending: true });
  if (error) { console.warn("Store categories:", error.message); return; }
  const links = (data || []).map(item => ({ name: String(item.name || "").trim(), href: `index.html?category=${encodeURIComponent(String(item.name || "").trim())}#products` }));
  const desktop = document.getElementById("dynamic-category-links");
  const mobile = document.getElementById("mobile-category-links");
  if (desktop) desktop.innerHTML = links.map(x => `<a href="${escapeHtml(x.href)}" class="text-[#FFF7F8] hover:text-[#FBE8EF] transition-colors">${escapeHtml(x.name)}</a>`).join("");
  if (mobile) mobile.innerHTML = links.map(x => `<a href="${escapeHtml(x.href)}" class="block px-3 py-2 rounded-md text-[#FBE8EF] hover:text-white hover:bg-[#9B4B6A]">${escapeHtml(x.name)}</a>`).join("");
}
async function loadProducts() {
  if (!grid) return;
  const { data, error } = await supabase.from("products")
    .select("id,name,description,price,category,image_path,sort_order,is_new_arrival,original_price,discount_price")
    .eq("is_active", true).order("sort_order", { ascending: true }).order("created_at", { ascending: false });
  if (error) {
    console.error("Supabase products error:", error);
    grid.innerHTML = '<p class="col-span-full text-center text-red-700 py-10">Products could not be loaded. Please contact us on WhatsApp.</p>';
    return;
  }
  productsById = new Map((data || []).map(p => [p.id, p]));
  renderCart();
  const requestedCategory = new URLSearchParams(window.location.search).get("category") || "all";
  const categoryKey = requestedCategory.toLowerCase().replace(/[^a-z]/g, "");
  const visibleProducts = (data || []).filter(product => {
    const category = String(product.category || "").toLowerCase().replace(/[^a-z]/g, "");
    if (categoryKey === "all" || !categoryKey) return true;
    if (categoryKey === "offers") return Number(product.discount_price) > 0 && Number(product.original_price) > Number(product.discount_price);
    if (categoryKey === "bouquets") return category.includes("bouquet") || category.includes("flower");
    if (categoryKey === "customizedgift") return category.includes("customizedgift") || (category.includes("customized") && category.includes("gift"));
    if (categoryKey === "keychains") return category.includes("keychain") || (category.includes("key") && category.includes("chain"));
    if (categoryKey === "homedecors") return category.includes("homedecor") || (category.includes("home") && category.includes("decor"));
    if (categoryKey === "festivethemes") return category.includes("festivetheme") || (category.includes("festive") && category.includes("theme"));
    return category === categoryKey;
  });
  const heading = document.querySelector("#products h2");
  const headings = { bouquets: "Bouquets", customizedgift: "Customized Gift", keychains: "Key Chains", homedecors: "Home Decors", festivethemes: "Festive Themes", offers: "Special Offers" };
  if (heading) heading.textContent = headings[categoryKey] || (categoryKey === "all" ? "Featured Products" : requestedCategory);
  if (!visibleProducts.length) {
    grid.innerHTML = '<p class="col-span-full text-center text-[#80566A] py-10">No products found in this category yet. Please check back soon!</p>';
    for (const id of ["new-arrivals-section", "discount-section"]) document.getElementById(id)?.classList.add("hidden");
    return;
  }
  const cards = await Promise.all(visibleProducts.map(async p => ({ product: p, html: productCard(p, await getImageUrl(p.image_path)) })));
  grid.innerHTML = cards.map(x => x.html).join("");
  const isAllProducts = categoryKey === "all" || !categoryKey;
  const newItems = cards.filter(x => isAllProducts && x.product.is_new_arrival);
  const saleItems = cards.filter(x => isAllProducts && Number(x.product.discount_price) > 0 && Number(x.product.original_price) > Number(x.product.discount_price));
  const newSection = document.getElementById("new-arrivals-section");
  const saleSection = document.getElementById("discount-section");
  const newGrid = document.getElementById("new-arrivals-grid");
  const saleGrid = document.getElementById("discount-grid");
  if (newSection && newGrid) { newSection.classList.toggle("hidden", !newItems.length); newGrid.innerHTML = newItems.map(x => x.html).join(""); }
  if (saleSection && saleGrid) { saleSection.classList.toggle("hidden", !saleItems.length); saleGrid.innerHTML = saleItems.map(x => x.html).join(""); }
  for (const target of [grid, newGrid, saleGrid]) {
    target?.querySelectorAll("[data-add-cart]").forEach(button => button.addEventListener("click", () => addToCart(button.dataset.addCart)));
    target?.querySelectorAll("[data-product-preview]").forEach(image => image.addEventListener("click", () => openProductImage(image.src, image.alt)));
  }

}
function addToCart(id) {
  const product = productsById.get(id);
  if (!product) return;
  const existing = cart.find(item => item.id === id);
  if (existing) existing.qty += 1;
  else cart.push({ id, qty: 1 });
  saveCart();
  const drawer = document.getElementById("cart-drawer");
  if (drawer) drawer.classList.remove("hidden");
}
function renderCart() {
  const list = document.getElementById("cart-items");
  const badge = document.getElementById("cart-badge");
  const totalNode = document.getElementById("cart-total");
  if (!list || !badge || !totalNode) return;
  cart = cart.filter(item => productsById.has(item.id));
  const count = cart.reduce((sum, item) => sum + item.qty, 0);
  badge.textContent = String(count);
  const total = cart.reduce((sum, item) => { const p = productsById.get(item.id); return sum + Number(p?.discount_price > 0 && p?.original_price > p?.discount_price ? p.discount_price : p?.price || 0) * item.qty; }, 0);
  totalNode.textContent = money(total);
  if (!cart.length) {
    list.innerHTML = '<p class="text-gray-500 text-sm py-4">Your cart is empty. Add a product to begin your order.</p>';
    return;
  }
  list.innerHTML = cart.map(item => {
    const p = productsById.get(item.id);
    if (!p) return "";
    return `<article class="border rounded-xl p-3">
      <div class="flex justify-between gap-2"><div class="min-w-0"><p class="font-semibold text-sm text-[#533344]">${escapeHtml(p.name)}</p><p class="text-xs text-gray-500">${money(p.discount_price > 0 && p.original_price > p.discount_price ? p.discount_price : p.price)} each${p.discount_price > 0 && p.original_price > p.discount_price ? ` · Sale (was ${money(p.original_price)})` : " · Price fixed"}</p></div>
      <button type="button" data-remove="${escapeHtml(p.id)}" aria-label="Remove ${escapeHtml(p.name)}" class="text-red-600 px-2"><i class="fa-solid fa-trash"></i></button></div>
      <div class="flex items-center gap-3 mt-2"><button type="button" data-minus="${escapeHtml(p.id)}" class="border rounded w-8 h-8">−</button><span class="text-sm font-semibold">${item.qty}</span><button type="button" data-plus="${escapeHtml(p.id)}" class="border rounded w-8 h-8">+</button><span class="ml-auto font-semibold text-sm">${money(Number(p.discount_price > 0 && p.original_price > p.discount_price ? p.discount_price : p.price) * item.qty)}</span></div>
    </article>`;
  }).join("");
  list.querySelectorAll("[data-plus]").forEach(b => b.addEventListener("click", () => changeQty(b.dataset.plus, 1)));
  list.querySelectorAll("[data-minus]").forEach(b => b.addEventListener("click", () => changeQty(b.dataset.minus, -1)));
  list.querySelectorAll("[data-remove]").forEach(b => b.addEventListener("click", () => {
    cart = cart.filter(item => item.id !== b.dataset.remove); saveCart();
  }));
}
function changeQty(id, delta) {
  const item = cart.find(x => x.id === id);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) cart = cart.filter(x => x.id !== id);
  saveCart();
}
function setupCart() {
  const drawer = document.getElementById("cart-drawer");
  const close = () => drawer?.classList.add("hidden");
  document.getElementById("close-cart")?.addEventListener("click", close);
  document.getElementById("cart-backdrop")?.addEventListener("click", close);
  document.getElementById("order-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const messageNode = document.getElementById("order-message");
    if (!cart.length) {
      messageNode.textContent = "Please add at least one product to your cart.";
      return;
    }
    const name = document.getElementById("customer-name").value.trim();
    const phone = document.getElementById("customer-phone").value.trim();
    const date = document.getElementById("dispatch-date").value || "Not specified";
    const location = document.getElementById("delivery-location").value.trim();
    const notes = document.getElementById("custom-notes").value.trim() || "None";
    if (!name || !phone || !location) {
      messageNode.textContent = "Please fill in your name, phone number and delivery location.";
      return;
    }
    const whatsappWindow = window.open("about:blank", "_blank");
    if (!whatsappWindow) {
      messageNode.textContent = "Please allow pop-ups to continue to WhatsApp.";
      return;
    }
    messageNode.textContent = "Preparing your order with product photo links...";
    const lines = await Promise.all(cart.map(async item => {
      const p = productsById.get(item.id);
      const photoUrl = p.image_path ? await getImageUrl(p.image_path) : "";
      return [
        `• ${p.name} × ${item.qty} = ${money(Number(p.discount_price > 0 && p.original_price > p.discount_price ? p.discount_price : p.price) * item.qty)}${p.discount_price > 0 && p.original_price > p.discount_price ? ` (Discounted from ${money(p.original_price)})` : " (Price fixed)"}`,
        photoUrl ? `Photo: ${photoUrl}` : "Photo: Not available"
      ].join("\n");
    }));
    const total = cart.reduce((sum, item) => { const p = productsById.get(item.id); return sum + Number(p.discount_price > 0 && p.original_price > p.discount_price ? p.discount_price : p.price) * item.qty; }, 0);
    const text = [
      "Hello Ranvita Creations! I would like to place an order.",
      "", "*ORDER DETAILS*", ...lines, `*Estimated total: ${money(total)}*`,
      "", "*BULK ORDERS:* Special discounted prices are available for bulk quantities. Please ask for a bulk order quote.",
      "", "*CUSTOMER DETAILS*", `Name: ${name}`, `Phone: ${phone}`,
      `Preferred dispatch date: ${date}`, `Delivery location: ${location}`,
      `Customization: ${notes}`,
      "", "Please confirm availability, delivery charges and final order details. Thank you!"
    ].join("\n");
    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
    whatsappWindow.location.href = url;
    messageNode.textContent = "Opening WhatsApp...";

  });
  renderCart();
}

async function loadCustomerGallery() {
  const gallery = document.getElementById("customer-gallery-grid");
  if (!gallery) return;
  const { data, error } = await supabase.from("customer_gallery")
    .select("id,customer_name,review_text,rating,media_path,media_type")
    .eq("is_active", true).order("created_at", { ascending: false });
  if (error) {
    console.warn("Customer gallery:", error.message);
    gallery.innerHTML = '<p class="col-span-full text-center text-sm text-[#966B7D] py-5">Our customer memories will be shared here soon.</p>';
    return;
  }
  if (!data?.length) {
    gallery.innerHTML = '<p class="col-span-full text-center text-sm text-[#966B7D] py-5">Our customer memories will be shared here soon. Stay tuned!</p>';
    return;
  }
  const cards = await Promise.all(data.map(async item => {
    const { data: urlData } = supabase.storage.from("customer-gallery").getPublicUrl(item.media_path);
    const url = urlData?.publicUrl || "";
    const media = item.media_type?.startsWith("video/")
      ? `<video src="${url}" controls playsinline preload="metadata" class="w-full aspect-square object-cover bg-black"></video>`
      : `<img src="${url}" alt="Customer memory" loading="lazy" class="w-full aspect-square object-cover bg-white">`;
    const stars = item.rating ? `<p class="text-amber-500 text-sm">${"★".repeat(Number(item.rating))}${"☆".repeat(5 - Number(item.rating))}</p>` : "";
    return `<article class="bg-white rounded-xl overflow-hidden border border-[#F1DDE4] shadow-sm">
      <div class="relative">${media}<span class="absolute top-2 left-2 bg-[#63384B]/85 text-white text-[10px] px-2 py-1 rounded-full">${item.media_type?.startsWith("video/") ? "Customer Video" : "Customer Photo"}</span></div>
      <div class="p-3 text-center">${stars}<p class="text-sm text-gray-700 mt-1">${escapeHtml(item.review_text || "")}</p><p class="text-xs text-[#75465A] font-semibold mt-2">${escapeHtml(item.customer_name || "Our Happy Customer")}</p></div>
    </article>`;
  }));
  gallery.innerHTML = cards.join("");
}

setupCart();
loadStoreCategories();
loadProducts();
loadCustomerGallery();
