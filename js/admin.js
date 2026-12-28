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
let editingCategory = null;
let categoryRows = [];
let cropImage = null;
let cropZoom = 1;
let cropOffsetX = 0;
let cropOffsetY = 0;
let dragging = false;
let lastPointerX = 0;
let lastPointerY = 0;
const cropCanvas = $("image-canvas");
const cropContext = cropCanvas.getContext("2d");

function showMessage(element, message, isError = false) {
  element.textContent = message;
  element.className = isError ? "text-sm text-red-700" : "text-sm text-green-700";
}

function safe(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[c]);
}

function drawCropPreview() {
  if (!cropImage) return;
  const size = cropCanvas.width;
  cropContext.fillStyle = "#ffffff";
  cropContext.fillRect(0, 0, size, size);
  const scale = Math.min(size / cropImage.naturalWidth, size / cropImage.naturalHeight) * cropZoom;
  const width = cropImage.naturalWidth * scale;
  const height = cropImage.naturalHeight * scale;
  cropContext.drawImage(cropImage, (size - width) / 2 + cropOffsetX, (size - height) / 2 + cropOffsetY, width, height);
}
$("product-image").addEventListener("change", () => {
  const file = $("product-image").files[0];
  if (!file) { cropImage = null; $("image-editor").classList.add("hidden"); return; }
  if (!file.type.startsWith("image/")) {
    showMessage(productMessage, "Please choose an image file.", true);
    $("product-image").value = "";
    return;
  }
  const imageUrl = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    cropImage = image;
    cropZoom = 1; cropOffsetX = 0; cropOffsetY = 0;
    $("image-zoom").value = "1";
    $("image-editor").classList.remove("hidden");
    drawCropPreview();
    URL.revokeObjectURL(imageUrl);
  };
  image.onerror = () => {
    URL.revokeObjectURL(imageUrl);
    showMessage(productMessage, "Could not open this photo. Please choose another image.", true);
  };
  image.src = imageUrl;
});
$("image-zoom").addEventListener("input", event => {
  cropZoom = Number(event.target.value);
  drawCropPreview();
});
$("image-reset").addEventListener("click", () => {
  cropZoom = 1; cropOffsetX = 0; cropOffsetY = 0;
  $("image-zoom").value = "1";
  drawCropPreview();
});
cropCanvas.addEventListener("pointerdown", event => {
  if (!cropImage) return;
  dragging = true; lastPointerX = event.clientX; lastPointerY = event.clientY;
  cropCanvas.setPointerCapture(event.pointerId);
});
cropCanvas.addEventListener("pointermove", event => {
  if (!dragging) return;
  const rect = cropCanvas.getBoundingClientRect();
  cropOffsetX += (event.clientX - lastPointerX) * cropCanvas.width / rect.width;
  cropOffsetY += (event.clientY - lastPointerY) * cropCanvas.height / rect.height;
  lastPointerX = event.clientX; lastPointerY = event.clientY;
  drawCropPreview();
});
for (const eventName of ["pointerup", "pointercancel"]) {
  cropCanvas.addEventListener(eventName, () => { dragging = false; });
}
function getAdjustedPhoto() {
  return new Promise((resolve, reject) => {
    cropCanvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not prepare the adjusted photo.")), "image/jpeg", 0.92);
  });
}

async function checkSession() {
  const { data: { session } } = await supabase.auth.getSession();
  if (session && session.user.id === OWNER_UID) {
    loginPanel.classList.add("hidden");
    adminPanel.classList.remove("hidden");
    $("owner-email").textContent = session.user.email || "Owner account";
    await loadCategories();
    await loadProducts();
    await loadGallery();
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

async function loadCategories() {
  const box = $("admin-categories");
  const select = $("product-category");
  if (!box || !select) return;
  box.textContent = "Loading categories...";
  const { data, error } = await supabase.from("store_categories")
    .select("id,name,sort_order,is_active").order("sort_order", { ascending: true }).order("name", { ascending: true });
  if (error) {
    box.textContent = error.message + " — Please run the category setup SQL in Supabase.";
    select.innerHTML = '<option value="">Category setup required</option>';
    return;
  }
  categoryRows = data || [];
  const active = categoryRows.filter(c => c.is_active);
  const previous = select.value;
  select.innerHTML = '<option value="">Choose a category</option>' + active.map(c => `<option value="${safe(c.name)}">${safe(c.name)}</option>`).join("");
  if (active.some(c => c.name === previous)) select.value = previous;
  box.innerHTML = categoryRows.length ? categoryRows.map(c => `
    <div class="flex flex-wrap items-center justify-between gap-2 border rounded-lg p-3">
      <span class="font-medium text-sm">${safe(c.name)} ${c.is_active ? "" : '<span class="text-xs text-gray-400">(Hidden)</span>'}</span>
      <div class="flex gap-2">
        <button type="button" data-category-edit="${c.id}" class="text-xs border rounded-lg px-3 py-2">Rename</button>
        <button type="button" data-category-toggle="${c.id}" data-active="${c.is_active}" class="text-xs border rounded-lg px-3 py-2">${c.is_active ? "Hide" : "Show"}</button>
        <button type="button" data-category-delete="${c.id}" class="text-xs text-red-700 border border-red-200 rounded-lg px-3 py-2">Delete</button>
      </div>
    </div>`).join("") : '<p class="text-sm text-gray-500">No categories yet. Add your first category above.</p>';
  box.querySelectorAll("[data-category-edit]").forEach(button => button.addEventListener("click", () => {
    editingCategory = categoryRows.find(c => c.id === button.dataset.categoryEdit);
    if (!editingCategory) return;
    $("category-name").value = editingCategory.name;
    $("save-category").textContent = "Save Rename";
    $("cancel-category-edit").classList.remove("hidden");
    $("category-name").focus();
  }));
  box.querySelectorAll("[data-category-toggle]").forEach(button => button.addEventListener("click", async () => {
    const { error: updateError } = await supabase.from("store_categories")
      .update({ is_active: button.dataset.active !== "true" }).eq("id", button.dataset.categoryToggle);
    if (updateError) return showMessage($("category-message"), updateError.message, true);
    await loadCategories();
  }));
  box.querySelectorAll("[data-category-delete]").forEach(button => button.addEventListener("click", async () => {
    const category = categoryRows.find(c => c.id === button.dataset.categoryDelete);
    if (!category || !confirm(`Delete category "${category.name}"? Products assigned to it keep their saved category text, but this category will disappear from the menu.`)) return;
    const { error: deleteError } = await supabase.from("store_categories").delete().eq("id", category.id);
    if (deleteError) return showMessage($("category-message"), deleteError.message, true);
    if (editingCategory?.id === category.id) resetCategoryForm();
    showMessage($("category-message"), "Category deleted.");
    await loadCategories();
  }));
}
function resetCategoryForm() {
  editingCategory = null;
  $("category-form").reset();
  $("save-category").textContent = "Add Category";
  $("cancel-category-edit").classList.add("hidden");
}
$("category-form")?.addEventListener("submit", async event => {
  event.preventDefault();
  const name = $("category-name").value.trim().replace(/\s+/g, " ");
  if (!name) return;
  const button = $("save-category");
  button.disabled = true;
  try {
    if (editingCategory) {
      const oldName = editingCategory.name;
      const { error: productsError } = await supabase.from("products").update({ category: name }).eq("category", oldName);
      if (productsError) throw productsError;
      const { error } = await supabase.from("store_categories").update({ name }).eq("id", editingCategory.id);
      if (error) throw error;
      showMessage($("category-message"), "Category renamed and assigned products updated.");
    } else {
      const { error } = await supabase.from("store_categories").insert({ name, is_active: true });
      if (error) throw error;
      showMessage($("category-message"), "Category added. It is available in the product form and website menu.");
    }
    resetCategoryForm();
    await loadCategories();
    await loadProducts();
  } catch (error) {
    showMessage($("category-message"), error.message || "Could not save category.", true);
  } finally {
    button.disabled = false;
  }
});
$("cancel-category-edit")?.addEventListener("click", resetCategoryForm);

const GALLERY_BUCKET = "customer-gallery";
const galleryMessage = $("gallery-message");
const galleryItemsBox = $("admin-gallery-items");

async function loadGallery() {
  if (!galleryItemsBox) return;
  galleryItemsBox.textContent = "Loading customer memories...";
  const { data, error } = await supabase.from("customer_gallery")
    .select("id,customer_name,review_text,rating,media_path,media_type,is_active,created_at")
    .order("created_at", { ascending: false });
  if (error) {
    galleryItemsBox.textContent = error.message + " — Please check the customer_gallery table setup.";
    return;
  }
  if (!data?.length) {
    galleryItemsBox.textContent = "No customer photos or videos uploaded yet.";
    return;
  }
  galleryItemsBox.innerHTML = data.map(item => `
    <article class="border rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0 flex-1">
        <p class="font-semibold text-purple-950">${safe(item.customer_name || "Customer")}</p>
        <p class="text-xs text-amber-600">${item.rating ? "★".repeat(Number(item.rating)) + "☆".repeat(5 - Number(item.rating)) : "No rating"} · ${item.media_type?.startsWith("video/") ? "Video" : "Photo"} · ${item.is_active ? "Visible on website" : "Hidden"}</p>
        <p class="text-sm text-gray-600 mt-1 break-words">${safe(item.review_text || "No written review")}</p>
      </div>
      <div class="flex gap-2 shrink-0">
        <button type="button" data-gallery-toggle="${item.id}" data-active="${item.is_active}" class="text-xs border rounded-lg px-3 py-2">${item.is_active ? "Hide" : "Show"}</button>
        <button type="button" data-gallery-delete="${item.id}" data-path="${safe(item.media_path)}" class="text-xs text-red-700 border border-red-200 rounded-lg px-3 py-2">Delete</button>
      </div>
    </article>`).join("");

  galleryItemsBox.querySelectorAll("[data-gallery-toggle]").forEach(button => {
    button.addEventListener("click", async () => {
      const { error: updateError } = await supabase.from("customer_gallery")
        .update({ is_active: button.dataset.active !== "true" }).eq("id", button.dataset.galleryToggle);
      if (updateError) alert(updateError.message); else await loadGallery();
    });
  });
  galleryItemsBox.querySelectorAll("[data-gallery-delete]").forEach(button => {
    button.addEventListener("click", async () => {
      if (!confirm("Delete this customer photo/video and review? This cannot be undone.")) return;
      const { error: deleteError } = await supabase.from("customer_gallery").delete().eq("id", button.dataset.galleryDelete);
      if (deleteError) return alert(deleteError.message);
      await supabase.storage.from(GALLERY_BUCKET).remove([button.dataset.path]);
      await loadGallery();
    });
  });
}

$("gallery-form")?.addEventListener("submit", async event => {
  event.preventDefault();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.id !== OWNER_UID) return showMessage(galleryMessage, "Please sign in with the owner account.", true);
  const file = $("gallery-file").files[0];
  if (!file) return showMessage(galleryMessage, "Please choose a customer photo or video.", true);
  if (!(file.type.startsWith("image/") || file.type.startsWith("video/"))) return showMessage(galleryMessage, "Please choose an image or video file.", true);
  if (file.size > 50 * 1024 * 1024) return showMessage(galleryMessage, "Please choose a file smaller than 50 MB.", true);
  const button = $("save-gallery-item");
  button.disabled = true;
  showMessage(galleryMessage, "Uploading customer memory...");
  const extension = (file.name.split(".").pop() || "file").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
  try {
    const { error: uploadError } = await supabase.storage.from(GALLERY_BUCKET).upload(path, file, {
      cacheControl: "3600", upsert: false, contentType: file.type
    });
    if (uploadError) throw uploadError;
    const { error: insertError } = await supabase.from("customer_gallery").insert({
      customer_name: $("gallery-customer-name").value.trim() || null,
      rating: $("gallery-rating").value ? Number($("gallery-rating").value) : null,
      review_text: $("gallery-review").value.trim() || null,
      media_path: path,
      media_type: file.type,
      is_active: true
    });
    if (insertError) {
      await supabase.storage.from(GALLERY_BUCKET).remove([path]);
      throw insertError;
    }
    $("gallery-form").reset();
    showMessage(galleryMessage, "Customer memory uploaded successfully!");
    await loadGallery();
  } catch (error) {
    showMessage(galleryMessage, error.message || "Could not upload this customer memory.", true);
  } finally {
    button.disabled = false;
  }
});
$("refresh-gallery")?.addEventListener("click", loadGallery);

$("logout").addEventListener("click", async () => {
  await supabase.auth.signOut();
  await checkSession();
});

async function loadProducts() {
  productsBox.textContent = "Loading products...";
  const { data, error } = await supabase.from("products")
    .select("id,name,description,price,category,is_active,image_path,sort_order,is_new_arrival,original_price,discount_price")
    .order("sort_order", { ascending: true }).order("created_at", { ascending: false });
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
      <div class="min-w-0"><p class="font-semibold text-purple-950">${safe(p.name)}</p><p class="text-xs text-gray-500">${safe(p.category)} · ₹${Number(p.price).toLocaleString("en-IN")}${p.discount_price > 0 && p.original_price > p.discount_price ? ` (Sale ₹${Number(p.discount_price).toLocaleString("en-IN")})` : ""} · ${p.is_new_arrival ? "New Arrival · " : ""}${p.is_active ? "Visible" : "Hidden"}</p><p class="text-xs text-gray-400">Order: ${Number(p.sort_order || 0)}</p></div>
      <div class="flex gap-2 shrink-0">
        <button data-up="${p.id}" class="text-xs border rounded-lg px-2 py-2" title="Move up">↑</button><button data-down="${p.id}" class="text-xs border rounded-lg px-2 py-2" title="Move down">↓</button><button data-edit="${p.id}" class="text-xs border border-purple-200 text-purple-800 rounded-lg px-3 py-2">Edit</button>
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
      $("original-price").value = p.original_price ?? "";
      $("discount-price").value = p.discount_price ?? "";
      $("sort-order").value = p.sort_order ?? 0;
      $("is-new-arrival").checked = Boolean(p.is_new_arrival);
      $("product-description").value = p.description || "";
      $("product-image").value = "";
      $("form-heading").textContent = "Edit product";
      $("save-product").textContent = "Update product";
      $("cancel-edit").classList.remove("hidden");
      $("product-form").scrollIntoView({behavior:"smooth", block:"start"});
    });
  });
  productsBox.querySelectorAll("[data-up], [data-down]").forEach(button => {
    button.addEventListener("click", async () => {
      const movingId = button.dataset.up || button.dataset.down;
      const ordered = [...data];
      const index = ordered.findIndex(p => p.id === movingId);
      const nextIndex = button.dataset.up ? index - 1 : index + 1;
      if (index < 0 || nextIndex < 0 || nextIndex >= ordered.length) return;
      [ordered[index], ordered[nextIndex]] = [ordered[nextIndex], ordered[index]];
      for (let position = 0; position < ordered.length; position++) {
        const { error: orderError } = await supabase.from("products")
          .update({sort_order: (position + 1) * 10}).eq("id", ordered[position].id);
        if (orderError) return alert(orderError.message);
      }
      await loadProducts();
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
      if (!cropImage) throw new Error("Please wait for the photo preview to finish loading.");
      const adjustedPhoto = await getAdjustedPhoto();
      if (adjustedPhoto.size > 5 * 1024 * 1024) throw new Error("Adjusted photo is larger than 5 MB.");
      imagePath = `${user.id}/${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await supabase.storage.from("products").upload(imagePath, adjustedPhoto, {
        cacheControl: "3600", upsert: false, contentType: "image/jpeg"
      });
      if (uploadError) throw uploadError;
    }

    const product = {
      name: $("product-name").value.trim(),
      description: $("product-description").value.trim() || null,
      price: Number($("product-price").value),
      category: $("product-category").value,
      original_price: $("original-price").value ? Number($("original-price").value) : null,
      discount_price: $("discount-price").value ? Number($("discount-price").value) : null,
      sort_order: Number($("sort-order").value || 0),
      is_new_arrival: $("is-new-arrival").checked,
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
