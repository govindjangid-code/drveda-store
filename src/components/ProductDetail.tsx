"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BadgeCheck, ChevronDown, ChevronLeft, ChevronRight, Leaf, Minus, Plus, ShoppingBag, Star } from "lucide-react";
import ProductArt from "@/components/ProductArt";
import { brandAssets } from "@/data/brandAssets";
import { fallbackProducts } from "@/data/catalog";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { CartLine, formatRupees, isPurchasable, Product, ProductVariant } from "@/lib/types";

export default function ProductDetail({ slug }: { slug: string }) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [imageIndex, setImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [accordion, setAccordion] = useState("description");
  const relatedShelf = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLoading(true);
    setImageIndex(0);
    setQuantity(1);
    setNotice("");
    setError("");
    const fallback = fallbackProducts.find((item) => item.slug === slug);
    if (!supabase) {
      setProduct(fallback ?? null);
      setRelatedProducts(fallbackProducts.filter((item) => item.slug !== slug).slice(0, 7));
      setLoading(false);
      return;
    }
    let active = true;
    const loadProducts = async () => {
      const [productResult, relatedResult] = await Promise.all([
        supabase.from("products")
          .select("*,product_images(id,product_id,storage_path,alt_text,position),product_variants(id,product_id,label,pack_quantity,selling_price,mrp,position)")
          .eq("slug", slug).eq("is_visible", true).eq("draft", false).maybeSingle(),
        supabase.from("products")
          .select("*,product_images(id,product_id,storage_path,alt_text,position)")
          .neq("slug", slug).eq("is_visible", true).eq("draft", false)
          .order("is_best_seller", { ascending: false }).limit(8)
          .order("position", { referencedTable: "product_images", ascending: true }),
      ]);
      if (!active) return;
      if (productResult.error) {
        setProduct(null);
        setError(`Could not load this product: ${productResult.error.message}`);
      } else if (!productResult.data) {
        setProduct(null);
        setError("This product has not been published to the storefront yet.");
      } else setProduct(productResult.data as Product);
      if (!relatedResult.error) setRelatedProducts((relatedResult.data ?? []) as Product[]);
      setLoading(false);
    };
    void loadProducts().catch((reason: unknown) => {
      if (!active) return;
      setProduct(null);
      setRelatedProducts([]);
      setError(reason instanceof Error ? `Could not load this product: ${reason.message}` : "Could not load this product.");
      setLoading(false);
    });
    return () => { active = false; };
  }, [slug, supabase]);

  const variants = useMemo<ProductVariant[]>(() => {
    if (product?.product_variants?.length) {
      return product.product_variants.slice().sort((a, b) => a.position - b.position);
    }
    if (!product || product.selling_price === null) return [];
    return [{
      id: `default-${product.id}`,
      product_id: product.id,
      label: "1 Pack",
      pack_quantity: 1,
      selling_price: product.selling_price,
      mrp: product.mrp,
      position: 0,
    }];
  }, [product]);
  const selectedVariant = variants.find((variant) => variant.id === selectedVariantId) ?? variants[0];
  const images = product?.product_images?.slice().sort((a, b) => a.position - b.position) ?? [];
  const photo = images[imageIndex] && supabase
    ? supabase.storage.from("product-images").getPublicUrl(images[imageIndex].storage_path).data.publicUrl
    : brandAssets.products[slug] ?? null;
  const reviews = product?.reviews ?? [];
  const averageRating = reviews.length
    ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
    : 0;
  const bestValueId = variants.length > 1
    ? variants.reduce((best, variant) => variant.selling_price / variant.pack_quantity < best.selling_price / best.pack_quantity ? variant : best).id
    : "";
  const availablePacks = product && selectedVariant
    ? 20
    : 0;
  const canPurchase = Boolean(product && selectedVariant && isPurchasable(product) && availablePacks > 0);

  useEffect(() => {
    if (variants.length) setSelectedVariantId(variants[0].id);
  }, [variants]);

  function addToBag(buyNow = false) {
    if (!product || !selectedVariant || !canPurchase) return;
    try {
      const current = JSON.parse(localStorage.getItem("drveda-cart") || "[]") as CartLine[];
      const existing = current.find((line) => line.product.id === product.id && line.variant?.id === selectedVariant.id);
      const cart = existing
        ? current.map((line) => line.product.id === product.id && line.variant?.id === selectedVariant.id
          ? { ...line, product, variant: selectedVariant, quantity: Math.min(line.quantity + quantity, availablePacks) }
          : line)
        : [...current, { product, variant: selectedVariant, quantity }];
      localStorage.setItem("drveda-cart", JSON.stringify(cart));
      setNotice(`${selectedVariant.label} added to your bag.`);
      if (buyNow) window.location.href = "/?buyNow=1";
    } catch {
      setError("Could not update your bag. Please try again.");
    }
  }

  function scrollRelated(direction: -1 | 1) {
    relatedShelf.current?.scrollBy({ left: direction * 320, behavior: "smooth" });
  }

  const detailRows: [string, string, string][] = product ? [
    ["description", "Product Description", product.description],
    ["benefits", "Benefits", product.benefits.join("\n") || "Details will be added after review."],
    ["usage", "How to Use", product.usage_instructions],
    ["ingredients", "Ingredients", product.ingredients.join(", ") || "Details will be added after review."],
    ["specifications", "Product Details", Object.entries(product.specifications ?? {}).map(([key, value]) => `${key}: ${value}`).join(" · ") || "Details will be added after review."],
  ] : [];

  return <>
    <header className="detail-header">
      <a className="detail-back" href="/"><ArrowLeft size={16} /> BACK TO STORE</a>
      <a href="/" className="wordmark">DrVeda<small>CARE BEGINS WITH NATURE</small></a>
      <a className="detail-bag" href="/?bag=1"><ShoppingBag size={18} /> BAG</a>
    </header>
    {!supabase && <div className="setup-notice">Configure Supabase environment variables to load live product information.</div>}
    {loading ? <div className="loading-state"><span className="spinner" /> Loading product…</div>
      : !product ? <div className="detail-unavailable">{error && <p className="form-error">{error}</p>}<h1>This product isn’t available right now.</h1><a className="button-primary" href="/">CONTINUE EXPLORING</a></div>
        : <main className="product-detail-page">
          <div className="detail-gallery">
            <div className="detail-main-image">{photo
              ? <img src={photo} alt={images[imageIndex]?.alt_text || product.name} fetchPriority="high" />
              : <ProductArt product={product} view={imageIndex} />}</div>
            {images.length > 1 && <div className="detail-thumbnails">{images.map((image, index) => {
              const thumbnail = supabase?.storage.from("product-images").getPublicUrl(image.storage_path).data.publicUrl;
              return <button key={image.id} className={index === imageIndex ? "active" : ""} onClick={() => setImageIndex(index)} aria-label={`View product image ${index + 1}`}>
                {thumbnail && <img src={thumbnail} alt="" loading="lazy" />}
              </button>;
            })}</div>}
          </div>
          <section className="detail-copy">
            <p className="eyebrow"><Leaf size={14} /> {product.category.toUpperCase()}</p>
            <h1>{product.name}</h1>
            {reviews.length > 0 && <a className="detail-rating-summary" href="#customer-reviews"><span>{averageRating.toFixed(1)}</span><span className="detail-stars">{Array.from({ length: 5 }, (_, index) => <Star key={index} size={13} fill={index < Math.round(averageRating) ? "currentColor" : "none"} />)}</span><small>{reviews.length} customer {reviews.length === 1 ? "review" : "reviews"}</small></a>}
            <div className="detail-prices"><strong>{selectedVariant ? formatRupees(selectedVariant.selling_price) : "Price coming soon"}</strong>
              {selectedVariant?.mrp !== null && selectedVariant?.mrp !== undefined && selectedVariant.mrp > selectedVariant.selling_price && <>
                <del>{formatRupees(selectedVariant.mrp)}</del>
                <span>{Math.round((1 - selectedVariant.selling_price / selectedVariant.mrp) * 100)}% OFF</span>
              </>}
            </div>
            <p className="detail-description">{product.description}</p>
            <div className="detail-meta"><span><BadgeCheck size={16} /> Thoughtfully made</span><span><Leaf size={16} /> Care begins with nature</span></div>
            {variants.length > 0 && <fieldset className="detail-variants">
              <legend>CHOOSE YOUR PACK</legend>
              <div className="detail-variant-grid">{variants.map((variant) => {
                const discount = variant.mrp !== null && variant.mrp > variant.selling_price
                  ? Math.round((1 - variant.selling_price / variant.mrp) * 100)
                  : 0;
                return <button type="button" key={variant.id} className={`detail-variant-card ${selectedVariant?.id === variant.id ? "selected" : ""}`} onClick={() => { setSelectedVariantId(variant.id); setQuantity(1); setNotice(""); }}>
                  {variant.id === bestValueId && <span className="variant-best-value">BEST VALUE</span>}
                  <strong>{variant.label}</strong><small>{variant.pack_quantity} {variant.pack_quantity === 1 ? "unit" : "units"}</small>
                  <b>{formatRupees(variant.selling_price)}</b>
                  {variant.mrp !== null && variant.mrp > variant.selling_price && <del>{formatRupees(variant.mrp)}</del>}
                  {discount > 0 && <em>{discount}% OFF</em>}
                </button>;
              })}</div>
            </fieldset>}
            <div className="detail-quantity"><span>QUANTITY</span><div>
              <button onClick={() => setQuantity(Math.max(1, quantity - 1))} aria-label="Decrease"><Minus size={14} /></button>
              <strong>{quantity}</strong>
              <button onClick={() => setQuantity(Math.min(availablePacks, quantity + 1))} aria-label="Increase" disabled={quantity >= availablePacks}><Plus size={14} /></button>
            </div><small>Up to 20 packs per order</small></div>
            <button className="button-primary detail-add" onClick={() => addToBag()} disabled={!canPurchase}>
              {canPurchase ? <>ADD TO CART — {formatRupees((selectedVariant?.selling_price ?? 0) * quantity)} <ArrowRight size={16} /></>
                : "COMING SOON"}
            </button>
            <button className="detail-buy-now" onClick={() => addToBag(true)} disabled={!canPurchase}>BUY NOW <ArrowRight size={16} /></button>
            {notice && <p className="detail-success">{notice} <a href="/?bag=1">View bag</a></p>}
            {error && <p className="form-error">{error}</p>}
            <div className="detail-accordions">{detailRows.map(([key, title, text]) => <div className="faq-row" key={key}>
              <button onClick={() => setAccordion(accordion === key ? "" : key)}><span>{title}</span><ChevronDown size={17} className={accordion === key ? "rotate" : ""} /></button>
              {accordion === key && <p>{text}</p>}
            </div>)}</div>
          </section>
          <section className="detail-story">
            <p className="eyebrow">MADE FOR YOUR EVERYDAY ROUTINE</p>
            <h2>Care that feels good, every day.</h2>
            {product.benefits.length > 0 && <ul>{product.benefits.map((benefit) => <li key={benefit}><BadgeCheck size={17} />{benefit}</li>)}</ul>}
            {product.ingredients.length > 0 && <div className="detail-ingredients"><span>KEY INGREDIENTS</span><p>{product.ingredients.join(" · ")}</p></div>}
          </section>
          <section className="detail-reviews" id="customer-reviews">
            <p className="eyebrow">REAL PEOPLE. REAL RESULTS.</p><h2>Customer Reviews</h2>
            {reviews.length ? <><div className="reviews-score"><strong>{averageRating.toFixed(1)}</strong><div><span className="detail-stars">{Array.from({ length: 5 }, (_, index) => <Star key={index} size={16} fill={index < Math.round(averageRating) ? "currentColor" : "none"} />)}</span><small>Based on {reviews.length} reviews</small></div></div>
              <div className="detail-review-grid">{reviews.map((review, index) => <article key={`${review.name}-${index}`}><span className="detail-stars">{Array.from({ length: 5 }, (_, star) => <Star key={star} size={12} fill={star < review.rating ? "currentColor" : "none"} />)}</span><h3>{review.title}</h3><p>{review.comment}</p><small>{review.name}</small></article>)}</div>
            </> : <p className="detail-no-reviews">Reviews for this product will appear here once they are added by the DrVeda team.</p>}
          </section>
          {relatedProducts.length > 0 && <section className="related-products">
            <div className="related-heading">
              <div><p className="eyebrow">KEEP EXPLORING</p><h2>YOU MAY ALSO LIKE</h2></div>
              <div className="related-controls">
                <button type="button" onClick={() => scrollRelated(-1)} aria-label="Scroll to previous products"><ChevronLeft size={18} /></button>
                <button type="button" onClick={() => scrollRelated(1)} aria-label="Scroll to more products"><ChevronRight size={18} /></button>
              </div>
            </div>
            <div className="related-product-list" ref={relatedShelf}>
              {relatedProducts.map((related) => {
                const image = related.product_images?.slice().sort((a, b) => a.position - b.position)[0];
                const imageSrc = image && supabase
                  ? supabase.storage.from("product-images").getPublicUrl(image.storage_path).data.publicUrl
                  : brandAssets.products[related.slug];
                return <article className="related-product-card" key={related.id}>
                  <a className="related-product-image" href={`/products/${related.slug}`}>
                    {imageSrc ? <img src={imageSrc} alt={image?.alt_text || related.name} loading="lazy" /> : <ProductArt product={related} />}
                  </a>
                  <div className="related-product-info">
                    <p>{related.category}</p>
                    <h3><a href={`/products/${related.slug}`}>{related.name}</a></h3>
                    <div><strong>{related.selling_price !== null ? formatRupees(related.selling_price) : "Price coming soon"}</strong>
                      {related.mrp !== null && related.selling_price !== null && related.mrp > related.selling_price && <del>{formatRupees(related.mrp)}</del>}
                    </div>
                    <a className="related-product-button" href={`/products/${related.slug}`}>VIEW PRODUCT <ArrowRight size={14} /></a>
                  </div>
                </article>;
              })}
            </div>
          </section>}
          <a className="detail-more" href="/#all-products">DISCOVER MORE <ArrowRight size={15} /></a>
        </main>}
    <footer className="site-footer detail-footer"><div className="footer-brand"><a href="/" className="wordmark">DrVeda</a><h2>CARE BEGINS<br />WITH <span>DRVEDA</span></h2><p>Thoughtful everyday care,<br />inspired by nature.</p></div><div><h4>EXPLORE</h4><a href="/">Our collection</a><a href="/#ingredients">Ingredients</a></div><div><h4>NEED A HAND?</h4><a href="mailto:support@drveda.in">Contact us</a></div></footer>
  </>;
}
