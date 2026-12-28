import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://pzjyqfinoearwqlcxcyr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_6qlJiINJccJTqbuEEuwzAQ_3YJBg_bZ";
const WHATSAPP_NUMBER = "919391796645";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const grid = document.getElementById("product-grid");
const money = (value) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0
}).format(Number(value || 0));

async function getImageUrl(path) {
  if (!path) return "";
  // The products bucket is private, so request a short-lived URL.
  const { data, error } = await supabase.storage.from("products").createSignedUrl(path, 3600);
  if (error) {
    console.warn("Could not load product image:", error.message);
    return "";
  }
  return data.signedUrl;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function productCard(product, imageUrl) {
  const name = escapeHtml(product.name);
  const description = escapeHtml(product.description || "");
  const category = escapeHtml(product.category || "Handmade");
  const price = money(product.price);
  const message = encodeURIComponent(`Hello Ranvita Creations! I would like to enquire about ${product.name} (${price}).`);
  const image = imageUrl
    ? `<img src="${imageUrl}" alt="${name}" class="w-full h-40 sm:h-48 object-cover" loading="lazy">`
    : `<div class="w-full h-40 sm:h-48 flex items-center justify-center bg-purple-100 text-purple-500"><i class="fa-solid fa-gift text-4xl"></i></div>`;

  return `
    <article class="bg-white rounded-xl shadow-md overflow-hidden border border-purple-100 flex flex-col hover:shadow-xl transition-shadow">
      <div class="relative overflow-hidden">
        ${image}
        <span class="absolute top-2 right-2 bg-purple-800/85 text-white text-[10px] px-2 py-1 rounded-full">${category}</span>
      </div>
      <div class="p-3 text-center flex-grow flex flex-col">
        <h3 class="font-semibold text-sm text-purple-950">${name}</h3>
        ${description ? `<p class="text-xs text-gray-500 mt-1">${description}</p>` : ""}
        <p class="text-purple-800 font-bold text-base mt-2">${price}</p>
        <a href="https://wa.me/${WHATSAPP_NUMBER}?text=${message}" target="_blank" rel="noopener"
          class="mt-auto pt-3">
          <span class="w-full inline-flex items-center justify-center gap-2 bg-[#5c2e82] hover:bg-purple-900 text-white text-xs py-2.5 px-2 rounded-lg font-medium">
            <i class="fa-brands fa-whatsapp text-emerald-300"></i> Enquire on WhatsApp
          </span>
        </a>
      </div>
    </article>`;
}

async function loadProducts() {
  if (!grid) return;
  const { data, error } = await supabase
    .from("products")
    .select("id,name,description,price,category,image_path")
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Supabase products error:", error);
    grid.innerHTML = '<p class="col-span-full text-center text-red-700 py-10">Products could not be loaded right now. Please try again later or contact us on WhatsApp.</p>';
    return;
  }

  if (!data || data.length === 0) {
    grid.innerHTML = '<p class="col-span-full text-center text-purple-700 py-10">New handmade products are coming soon. Please check back shortly!</p>';
    return;
  }

  const cards = await Promise.all(data.map(async (product) => {
    const imageUrl = await getImageUrl(product.image_path);
    return productCard(product, imageUrl);
  }));
  grid.innerHTML = cards.join("");
}

loadProducts();
