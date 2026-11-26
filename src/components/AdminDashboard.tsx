"use client";

import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowUp, ArrowDown, ImagePlus, LogOut, Plus, Save, Trash2, Upload, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { Product, ProductImage, ProductReview, ProductVariant } from "@/lib/types";

type AdminProduct = Product & { product_images: ProductImage[] };
type ProductForm = Omit<Product, "id" | "product_images" | "product_variants">;
type VariantForm = Omit<ProductVariant, "id" | "product_id" | "selling_price"> & { id?: string; selling_price: number | null };

const blankVariants = (): VariantForm[] => [1, 2, 3].map((pack) => ({
  label: `${pack} Pack`, pack_quantity: pack, selling_price: null, mrp: null, position: pack - 1,
}));

const blankProduct = (): ProductForm => ({
  slug: "", name: "", sku: "", category: "", mrp: null, selling_price: null, discount_percent: 0,
  description: "DRAFT: Product description requires admin review.", ingredients: [], benefits: [], reviews: [],
  usage_instructions: "DRAFT: Usage instructions require admin review.", specifications: {},
  inventory: 0, is_visible: false, is_featured: false, is_best_seller: false, draft: true,
});

export default function AdminDashboard() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [session, setSession] = useState<{ access_token: string; user: { email?: string } } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authorized, setAuthorized] = useState(false);
  const [editing, setEditing] = useState(false);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [selected, setSelected] = useState<AdminProduct | null>(null);
  const [form, setForm] = useState<ProductForm>(blankProduct());
  const [specificationsText, setSpecificationsText] = useState("{}");
  const [images, setImages] = useState<ProductImage[]>([]);
  const [variants, setVariants] = useState<VariantForm[]>(blankVariants());
  const [reviewsText, setReviewsText] = useState("[]");
  const [removedPaths, setRemovedPaths] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) void checkAdmin(data.session.access_token, data.session.user.email);
    });
  }, [supabase]);

  async function checkAdmin(token: string, userEmail?: string) {
    if (!supabase) return;
    setBusy(true); setError("");
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) { setError("Sign in again to continue."); setBusy(false); return; }
    const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    if (profileError) {
      await supabase.auth.signOut();
      setError(`Could not verify admin access: ${profileError.message}`);
      setBusy(false); return;
    }
    if (profile?.role !== "admin") {
      await supabase.auth.signOut();
      setError("This account is not authorized to access the admin dashboard.");
      setBusy(false); return;
    }
    setSession({ access_token: token, user: { email: userEmail } });
    setAuthorized(true);
    await loadProducts();
    setBusy(false);
  }

  async function loadProducts(): Promise<AdminProduct[]> {
    if (!supabase) return [];
    const { data, error: loadError } = await supabase.from("products")
      .select("*,product_images(id,product_id,storage_path,alt_text,position),product_variants(id,product_id,label,pack_quantity,selling_price,mrp,position)")
      .order("created_at", { ascending: false });
    if (loadError) setError(`Could not load products: ${loadError.message}`);
    else setProducts((data ?? []) as AdminProduct[]);
    return (data ?? []) as AdminProduct[];
  }

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setError(""); setBusy(true);
    if (!supabase) { setError("Configure Supabase environment variables before signing in."); setBusy(false); return; }
    const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError || !data.session) { setError(signInError?.message || "Sign in failed."); setBusy(false); return; }
    await checkAdmin(data.session.access_token, data.user.email);
  }

  function editProduct(product: AdminProduct | null) {
    setEditing(true);
    setSelected(product);
    setForm(product ? {
      slug: product.slug, name: product.name, sku: product.sku, category: product.category,
      mrp: product.mrp, selling_price: product.selling_price, discount_percent: product.discount_percent,
      description: product.description, ingredients: product.ingredients, benefits: product.benefits, reviews: product.reviews ?? [],
      usage_instructions: product.usage_instructions, specifications: product.specifications,
      inventory: product.inventory, is_visible: product.is_visible, is_featured: product.is_featured,
      is_best_seller: product.is_best_seller, draft: product.draft,
    } : blankProduct());
    setSpecificationsText(JSON.stringify(product?.specifications ?? {}, null, 2));
    setReviewsText(JSON.stringify(product?.reviews ?? [], null, 2));
    setVariants(product?.product_variants?.slice().sort((a, b) => a.position - b.position).map(({ id, label, pack_quantity, selling_price, mrp, position }) => ({
      id, label, pack_quantity, selling_price, mrp, position,
    })) ?? blankVariants());
    setImages(product?.product_images?.slice().sort((a, b) => a.position - b.position) ?? []);
    setRemovedPaths([]); setError(""); setMessage("");
  }

  async function sendAdminRequest(url: string, method: string, payload?: unknown) {
    if (!session || !supabase) throw new Error("Admin session expired. Sign in again.");
    const requestWithToken = (token: string) => fetch(url, {
      method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
    });
    const { data: { session: currentSession }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw new Error(`Could not read admin session: ${sessionError.message}`);
    if (!currentSession) throw new Error("Admin session expired. Sign in again.");
    let response = await requestWithToken(currentSession.access_token);
    if (response.status === 401) {
      const { data: { session: refreshedSession }, error: refreshError } = await supabase.auth.refreshSession();
      if (refreshError || !refreshedSession) throw new Error("Admin session expired. Sign in again.");
      setSession({ access_token: refreshedSession.access_token, user: { email: refreshedSession.user.email } });
      response = await requestWithToken(refreshedSession.access_token);
    }
    const result = response.status === 204 ? null : await response.json();
    if (!response.ok) throw new Error(result?.error || "Admin request failed.");
    return result;
  }

  async function saveProduct(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !session) return;
    setSaving(true); setError(""); setMessage("");
    let productId = selected?.id;
    try {
      const configuredVariants = variants.filter((variant): variant is VariantForm & { selling_price: number } =>
        variant.selling_price !== null && Boolean(variant.label.trim())
        && Number.isInteger(variant.pack_quantity) && variant.pack_quantity >= 1);
      if (configuredVariants.some((variant) => variant.mrp !== null && variant.selling_price > variant.mrp)) {
        throw new Error("A pack selling price cannot exceed its original price.");
      }
      const firstVariant = configuredVariants[0];
      const payload = {
        ...form, name: form.name.trim(), slug: form.slug.trim(), sku: form.sku.trim(), category: form.category.trim(),
        description: form.description.trim(), usage_instructions: form.usage_instructions.trim(),
        specifications: (specificationsText.trim() ? JSON.parse(specificationsText) : {}) as Record<string, string>,
        reviews: (reviewsText.trim() ? JSON.parse(reviewsText) : []) as ProductReview[],
        selling_price: firstVariant?.selling_price ?? form.selling_price,
        mrp: firstVariant ? firstVariant.mrp : form.mrp,
        discount_percent: firstVariant?.mrp && firstVariant.selling_price !== null
          ? Math.round((1 - firstVariant.selling_price / firstVariant.mrp) * 100)
          : 0,
      };
      if (!payload.specifications || typeof payload.specifications !== "object" || Array.isArray(payload.specifications)
        || Object.values(payload.specifications).some((value) => typeof value !== "string")) {
        throw new Error("Specifications must be a JSON object with text values.");
      }
      if (!productId) {
        const result = await sendAdminRequest("/api/admin/products", "POST", { ...payload, is_visible: false });
        productId = result.product.id;
      }
      const savedImages = await sendAdminRequest(`/api/admin/products/${productId}/images`, "PUT",
        images.map((image, position) => ({ storage_path: image.storage_path, alt_text: image.alt_text, position })));
      void savedImages;
      await sendAdminRequest(`/api/admin/products/${productId}/variants`, "PUT", configuredVariants.map(({ id, label, pack_quantity, selling_price, mrp }) => ({
        ...(id ? { id } : {}),
        label,
        pack_quantity,
        selling_price,
        mrp,
      })));
      await sendAdminRequest(`/api/admin/products/${productId}`, "PATCH", payload);
      if (removedPaths.length) {
        const { error: removeError } = await supabase.storage.from("product-images").remove(removedPaths);
        if (removeError) throw new Error(`Product saved, but old image cleanup failed: ${removeError.message}`);
      }
      setMessage("Product saved to Supabase.");
      const refreshed = await loadProducts();
      const updated = refreshed.find((p) => p.id === productId);
      if (updated) editProduct(updated);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save product."); }
    finally { setSaving(false); }
  }

  async function uploadFiles(event: ChangeEvent<HTMLInputElement>, replaceIndex?: number) {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    if (replaceIndex !== undefined && files.length && !window.confirm("Replace this product image? The current image will be removed after you save.")) return;
    if (!supabase || !selected || !files.length) {
      if (!selected && files.length) setError("Save the product first, then upload images.");
      return;
    }
    setError("");
    const additions: ProductImage[] = [];
    for (const file of files) {
      if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
        setError(`${file.name}: select an image under 10 MB.`); continue;
      }
      const path = `${selected.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
      const { error: uploadError } = await supabase.storage.from("product-images").upload(path, file, { upsert: false, contentType: file.type });
      if (uploadError) { setError(`Could not upload ${file.name}: ${uploadError.message}`); continue; }
      additions.push({ id: crypto.randomUUID(), product_id: selected.id, storage_path: path, alt_text: `${form.name} product image`, position: 0 });
    }
    if (replaceIndex !== undefined && additions.length) {
      const replaced = images[replaceIndex];
      setRemovedPaths((current) => [...current, replaced.storage_path]);
      setImages((current) => current.map((image, index) => index === replaceIndex ? additions[0] : image));
      if (additions.length > 1) setImages((current) => [...current, ...additions.slice(1)]);
    } else setImages((current) => [...current, ...additions]);
  }

  function removeImage(index: number) {
    const removed = images[index];
    if (removed) setRemovedPaths((current) => [...current, removed.storage_path]);
    setImages((current) => current.filter((_, position) => position !== index));
  }

  function moveImage(index: number, direction: -1 | 1) {
    const next = index + direction;
    if (next < 0 || next >= images.length) return;
    const reordered = [...images];
    [reordered[index], reordered[next]] = [reordered[next], reordered[index]];
    setImages(reordered);
  }

  async function deleteProduct(product: AdminProduct) {
    if (!window.confirm(`Permanently delete “${product.name}” and its image records? This cannot be undone.`)) return;
    setError(""); setMessage("");
    try {
      await sendAdminRequest(`/api/admin/products/${product.id}`, "DELETE");
      if (supabase && product.product_images.length) {
        const { error: storageError } = await supabase.storage.from("product-images").remove(product.product_images.map((image) => image.storage_path));
        if (storageError) setError(`Product deleted, but some stored images need cleanup: ${storageError.message}`);
      }
      setMessage(`${product.name} deleted.`);
      await loadProducts();
      if (selected?.id === product.id) { setEditing(false); setSelected(null); }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Delete failed."); }
  }

  async function signOut() {
    await supabase?.auth.signOut();
    setSession(null); setAuthorized(false); setProducts([]);
  }

  if (!supabase) return <main className="admin-login-page"><div className="admin-login-card"><a className="wordmark" href="/">DrVeda</a><h1>Admin setup needed</h1><p>Add Supabase credentials to <code>.env.local</code>, apply the SQL migration, and restart the app.</p><a className="text-link" href="/">BACK TO STOREFRONT</a></div></main>;
  if (!authorized) return <main className="admin-login-page"><form className="admin-login-card" onSubmit={signIn}><a className="wordmark" href="/">DrVeda</a><p className="eyebrow">SECURE ADMIN ACCESS</p><h1>Welcome back.</h1><p>Sign in with an authorized DrVeda administrator account.</p><label>Email<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>{error && <p className="form-error">{error}</p>}<button className="button-primary full-width" disabled={busy}>{busy ? "CHECKING ACCESS…" : "SIGN IN"}</button><a className="admin-back" href="/">← Back to store</a></form></main>;

  return <main className="admin-page"><header className="admin-topbar"><a href="/" className="admin-brand"><span className="wordmark">DrVeda</span><span>STORE ADMIN</span></a><div><span>{session?.user.email}</span><button onClick={signOut}><LogOut size={15} /> Sign out</button></div></header>
    <div className="admin-layout"><aside className="admin-sidebar"><a href="/"><ArrowLeft size={16} /> View storefront</a><p>CATALOGUE</p><button className={!selected ? "active" : ""} onClick={() => editProduct(null)}>All products <span>{products.length}</span></button><button onClick={() => editProduct(null)}><Plus size={15} /> Add new product</button><small>Product changes publish to the storefront when saved and visible.</small></aside>
      <section className="admin-main">{message && <div className="success-notice">{message}<button onClick={() => setMessage("")}>Dismiss</button></div>}{error && <div className="error-notice">{error}<button onClick={() => setError("")}>Dismiss</button></div>}
        {!editing ? <><div className="admin-page-heading"><div><p className="eyebrow">YOUR DRVEDA STORE</p><h1>Product catalogue</h1><p>Manage product details, visibility, stock and images.</p></div><button className="button-primary" onClick={() => editProduct(null)}><Plus size={16} /> ADD PRODUCT</button></div><div className="admin-product-list"><div className="admin-list-head"><span>PRODUCT</span><span>PRICE</span><span>STOCK</span><span>STATUS</span><span>ACTIONS</span></div>{products.map((product) => <article className="admin-list-row" key={product.id}><div className="admin-list-product"><div className="admin-mini-art"><div className="mini-bottle">D</div></div><div><strong>{product.name}</strong><small>{product.sku} · {product.category}</small></div></div><span>{product.selling_price === null ? "Draft price" : `₹${product.selling_price}`}</span><span>{product.inventory}</span><span className={product.is_visible && !product.draft ? "status-live" : "status-draft"}>{product.is_visible && !product.draft ? "Live" : "Draft"}</span><div className="admin-row-actions"><button onClick={() => editProduct(product)}>Edit</button><button aria-label={`Delete ${product.name}`} onClick={() => void deleteProduct(product)}><Trash2 size={15} /></button></div></article>)}</div></> :
          <form className="product-editor" onSubmit={saveProduct}><div className="admin-page-heading editor-heading"><div><button type="button" className="back-button" onClick={() => { setEditing(false); setSelected(null); setForm(blankProduct()); }}><ArrowLeft size={15} /> All products</button><h1>{selected ? "Edit product" : "Add a product"}</h1><p>Enter a name, selling price, and one priced pack to publish. Other details and images are optional.</p></div><div className="editor-actions"><button type="button" className="button-quiet" onClick={() => selected && void deleteProduct(selected)} disabled={!selected}><Trash2 size={14} /> Delete</button><button className="button-primary" disabled={saving}><Save size={15} /> {saving ? "SAVING…" : "SAVE PRODUCT"}</button></div></div>
            <section className="editor-section"><h2>Product details</h2><p>Only the product name, selling price, and one priced pack are needed to publish. You can save partial drafts too.</p><div className="editor-grid"><label>Product name<input maxLength={140} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value, slug: form.slug || e.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") })} /></label><label>URL slug<input pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} /></label><label>SKU<input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} /></label><label>Category<input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label><label>MRP (₹)<input type="number" min="0" step="0.01" value={form.mrp ?? ""} onChange={(e) => setForm({ ...form, mrp: e.target.value === "" ? null : Number(e.target.value) })} /></label><label>Selling price (₹)<input type="number" min="0" step="0.01" value={form.selling_price ?? ""} onChange={(e) => setForm({ ...form, selling_price: e.target.value === "" ? null : Number(e.target.value) })} /></label><label>Discount (%)<input type="number" min="0" max="100" step="0.01" value={form.discount_percent} onChange={(e) => setForm({ ...form, discount_percent: Number(e.target.value) })} /><small>Pack options below provide the live prices; the first pack updates the catalogue price.</small></label><label>Inventory / stock<input type="number" min="0" step="1" value={form.inventory} onChange={(e) => setForm({ ...form, inventory: Number(e.target.value) })} /></label></div><div className="variant-editor-heading"><div><h3>Pack options</h3><small>Configure one or more options (up to four) before publishing. Inventory is not checked or changed at checkout.</small></div><button type="button" className="button-quiet" onClick={() => setVariants((current) => current.length >= 4 ? current : [...current, { label: `${current.length + 1} Pack`, pack_quantity: current.length + 1, selling_price: null, mrp: null, position: current.length }])} disabled={variants.length >= 4}><Plus size={14} /> ADD OPTION</button></div><div className="variant-editor-list">{variants.map((variant, index) => <div className="variant-editor-row" key={variant.id ?? index}><label>Label<input value={variant.label} onChange={(e) => setVariants((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, label: e.target.value } : item))} /></label><label>Pack quantity<input type="number" min="0" step="1" value={variant.pack_quantity} onChange={(e) => setVariants((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, pack_quantity: Number(e.target.value) } : item))} /></label><label>Price (₹)<input type="number" min="0" step="0.01" value={variant.selling_price ?? ""} onChange={(e) => setVariants((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, selling_price: e.target.value === "" ? null : Number(e.target.value) } : item))} /></label><label>Original price (₹)<input type="number" min="0" step="0.01" value={variant.mrp ?? ""} onChange={(e) => setVariants((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, mrp: e.target.value === "" ? null : Number(e.target.value) } : item))} /></label><button type="button" className="variant-remove" aria-label={`Remove ${variant.label}`} onClick={() => setVariants((current) => current.filter((_, itemIndex) => itemIndex !== index))} disabled={variants.length <= 1}><X size={15} /></button></div>)}</div><label className="editor-block">Description<textarea rows={4} maxLength={8000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label><div className="editor-grid"><label>Ingredients <small>One per line. Keep as draft until verified.</small><textarea rows={5} value={form.ingredients.join("\n")} onChange={(e) => setForm({ ...form, ingredients: e.target.value.split("\n").map((x) => x.trim()).filter(Boolean)})} /></label><label>Benefits <small>One per line. Do not publish unverified claims.</small><textarea rows={5} value={form.benefits.join("\n")} onChange={(e) => setForm({ ...form, benefits: e.target.value.split("\n").map((x) => x.trim()).filter(Boolean)})} /></label></div><label className="editor-block">Usage instructions<textarea rows={3} value={form.usage_instructions} onChange={(e) => setForm({ ...form, usage_instructions: e.target.value })} /></label><label className="editor-block">Specifications <small>Enter a JSON object, e.g. {"{"}"size":"30 ml"{"}"}</small><textarea rows={3} value={specificationsText} onChange={(e) => setSpecificationsText(e.target.value)} /></label><label className="editor-block">Customer reviews <small>JSON list of reviewed entries: name, rating (1–5), title, comment.</small><textarea rows={5} value={reviewsText} onChange={(e) => setReviewsText(e.target.value)} /></label></section>
            <section className="editor-section"><div className="editor-title-row"><div><h2>Product images</h2><p>Images are optional for publishing. JPG, PNG, WebP or AVIF · max 10 MB each.</p></div><label className="upload-button"><Upload size={15} /> ADD IMAGES<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={(e) => void uploadFiles(e)} disabled={!selected} /></label></div>{!selected && <p className="upload-hint">Save the product first before adding images.</p>}<div className="image-manager">{images.map((image, index) => { const url = supabase.storage.from("product-images").getPublicUrl(image.storage_path).data.publicUrl; return <div className="managed-image" key={image.id}><img src={url} alt={image.alt_text} /><span>IMAGE {index + 1}</span><div><button type="button" title="Move left" disabled={index === 0} onClick={() => moveImage(index, -1)}><ArrowUp size={14} /></button><button type="button" title="Move right" disabled={index === images.length - 1} onClick={() => moveImage(index, 1)}><ArrowDown size={14} /></button><label title="Replace image"><ImagePlus size={14} /><input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(e) => void uploadFiles(e, index)} /></label><button type="button" title="Delete image" onClick={() => { if (window.confirm("Delete this product image? Save your changes to confirm.")) removeImage(index); }}><X size={14} /></button></div></div>; })}<label className="image-dropzone"><ImagePlus size={22} /><span>Drop images or browse files</span><small>{images.length} uploaded · optional</small><input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={(e) => void uploadFiles(e)} disabled={!selected} /></label></div></section>
            <section className="editor-section visibility-section"><h2>Storefront visibility</h2><p>Draft products are not shown to customers or available for checkout.</p><label className="toggle-row"><div><strong>Visible on storefront</strong><small>Requires complete, reviewed product information and five product images.</small></div><input type="checkbox" checked={form.is_visible} disabled={form.draft} onChange={(e) => setForm({ ...form, is_visible: e.target.checked })} /></label><label className="toggle-row"><div><strong>Featured product</strong><small>Show in the homepage favourites collection.</small></div><input type="checkbox" checked={form.is_featured} onChange={(e) => setForm({ ...form, is_featured: e.target.checked })} /></label><label className="toggle-row"><div><strong>Best seller</strong><small>Add the best seller label to this product.</small></div><input type="checkbox" checked={form.is_best_seller} onChange={(e) => setForm({ ...form, is_best_seller: e.target.checked })} /></label><label className="toggle-row draft-row"><div><strong>Keep as draft</strong><small>Draft products cannot be visible or purchased.</small></div><input type="checkbox" checked={form.draft} onChange={(e) => setForm({ ...form, draft: e.target.checked, is_visible: e.target.checked ? false : form.is_visible })} /></label></section>
            <div className="editor-bottom"><button className="button-primary" disabled={saving}><Save size={15} /> {saving ? "SAVING…" : "SAVE PRODUCT"}</button></div>
          </form>}
      </section>
    </div>
  </main>;
}
