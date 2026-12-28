import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://pzjyqfinoearwqlcxcyr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_6qlJiINJccJTqbuEEuwzAQ_3YJBg_bZ";
const OWNER_UID = "526adeef-91e3-42df-afed-5ddd0b98d476";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = (id) => document.getElementById(id);
const loginPanel = $("login-panel");
const adminPanel = $("admin-panel");
const loginMessage = $("login-message");
const productMessage = $("product-message");
const productsBox = $("admin-products");
let editingProduct = null;

function showMessage(element, message, isError = false) {
  element.textContent = message;
  element.className = isError ? "text-sm text-red-700" : "text-sm text-green-700";
}

function safe(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[c]);
}

async function checkSession() {
  const { data: { session } } = await supabase.auth.getSession();
  if (session && session.user.id === OWNER_UID) {
    loginPanel.classList.add("hidden");
    adminPanel.classList.remove("hidden");
    $("owner-email").textContent = session.user.email || "Owner account";
    await loadProducts();
  } else {
    if (session) await supabase.auth.signOut();
    adminPanel.classList.add("hidden");
    loginPanel.classList.remove("hidden");
  }
}

$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  showMessage(loginMessage, "Signing in...");
  const { data, error } = await supabase.auth.signInWithPassword({
    email: $("email").value.trim(),
    password: $("password").value
  });
  if (error) return showMessage(loginMessage, error.message, true);
  if (data.user.id !== OWNER_UID) {
    await supabase.auth.signOut();
    return showMessage(loginMessage, "This account is not authorized as the store owner.", true);
  }
  $("password").value = "";
  showMessage(loginMessage, "");
  await checkSession();
});

$("logout").addEventListener("click", async () => {
  await supabase.auth.signOut();
  await checkSession();
});

async function loadProducts() {
  productsBox.textContent = "Loading products...";
  const { data, error } = await supabase.from("products")
    .select("id,name,price,category,is_active,image_path")
    .order("created_at", { ascending: false });
  if (error) {
    productsBox.textContent = error.message;
    return;
  }
  if (!data.length) {
    productsBox.textContent = "No products added yet.";
    return;
  }
  productsBox.innerHTML = data.map(p => `
    <article class="border rounded-xl p-3 flex items-center justify-between gap-3">
      <div class="min-w-0"><p class="font-semibold text-purple-950">${safe(p.name)}</p><p class="text-xs text-gray-500">${safe(p.category)} · ₹${Number(p.price).toLocaleString("en-IN")} · ${p.is_active ? "Visible" : "Hidden"}</p></div>
      <div class="flex gap-2 shrink-0">
        <button data-edit="${p.id}" class="text-xs border border-purple-200 text-purple-800 rounded-lg px-3 py-2">Edit</button>
        <button data-toggle="${p.id}" data-active="${p.is_active}" class="text-xs border rounded-lg px-3 py-2">${p.is_active ? "Hide" : "Show"}</button>
        <button data-delete="${p.id}" class="text-xs text-red-700 border border-red-200 rounded-lg px-3 py-2">Delete</button>
      </div>
    </article>`).join("");

  productsBox.querySelectorAll("[data-edit]").forEach(button => {
    button.addEventListener("click", () => {
      const p = data.find(item => item.id === button.dataset.edit);
      if (!p) return;
      editingProduct = p;
      $("product-name").value = p.name || "";
      $("product-category").value = p.category || "Other";
      $("product-price").value = p.price;
      $("product-description").value = p.description || "";
      $("product-image").value = "";
      $("form-heading").textContent = "Edit product";
      $("save-product").textContent = "Update product";
      $("cancel-edit").classList.remove("hidden");
      $("product-form").scrollIntoView({behavior:"smooth", block:"start"});
    });
  });
  productsBox.querySelectorAll("[data-toggle]").forEach(button => {
    button.addEventListener("click", async () => {
      const id = button.dataset.toggle;
      const next = button.dataset.active !== "true";
      const { error } = await supabase.from("products").update({is_active: next}).eq("id", id);
      if (error) alert(error.message); else await loadProducts();
    });
  });
  productsBox.querySelectorAll("[data-delete]").forEach(button => {
    button.addEventListener("click", async () => {
      if (!confirm("Delete this product? This cannot be undone.")) return;
      const { error } = await supabase.from("products").delete().eq("id", button.dataset.delete);
      if (error) alert(error.message); else await loadProducts();
    });
  });
}

$("product-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.id !== OWNER_UID) {
    return showMessage(productMessage, "Please sign in with the owner account again.", true);
  }
  const saveButton = $("save-product");
  saveButton.disabled = true;
  showMessage(productMessage, "Saving product...");
  let imagePath = null;
  const file = $("product-image").files[0];

  try {
    if (file) {
      if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
      if (file.size > 5 * 1024 * 1024) throw new Error("Image must be 5 MB or smaller.");
      const extension = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      imagePath = `${user.id}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from("products").upload(imagePath, file, {
        cacheControl: "3600", upsert: false, contentType: file.type
      });
      if (uploadError) throw uploadError;
    }

    const product = {
      name: $("product-name").value.trim(),
      description: $("product-description").value.trim() || null,
      price: Number($("product-price").value),
      category: $("product-category").value,
      image_path: imagePath || editingProduct?.image_path || null,
      is_active: editingProduct ? editingProduct.is_active : true
    };
    const wasEditing = Boolean(editingProduct);
    const query = editingProduct
      ? supabase.from("products").update(product).eq("id", editingProduct.id)
      : supabase.from("products").insert(product);
    const { error } = await query;
    if (error) {
      if (imagePath) await supabase.storage.from("products").remove([imagePath]);
      throw error;
    }
    if (editingProduct && imagePath && editingProduct.image_path) {
      await supabase.storage.from("products").remove([editingProduct.image_path]);
    }
    resetProductForm();
    showMessage(productMessage, wasEditing ? "Product updated successfully." : "Product saved successfully.");
    await loadProducts();
  } catch (error) {
    showMessage(productMessage, error.message || "Could not save product.", true);
  } finally {
    saveButton.disabled = false;
  }
});

function resetProductForm() {
  editingProduct = null;
  $("product-form").reset();
  $("form-heading").textContent = "Add a product";
  $("save-product").textContent = "Save product";
  $("cancel-edit").classList.add("hidden");
}
$("cancel-edit").addEventListener("click", resetProductForm);
$("refresh-products").addEventListener("click", loadProducts);
supabase.auth.onAuthStateChange(() => {
  setTimeout(checkSession, 0);
});
checkSession();
