"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownToLine, ArrowRight, Check, ChevronLeft, ChevronRight, Copy, Heart, Menu, Minus, Play, Plus, Search, ShoppingBag, Smartphone, UserRound, Volume2, VolumeX, X } from "lucide-react";
import QRCode from "qrcode";
import ProductArt from "@/components/ProductArt";
import { brandAssets, homepageProductOrder } from "@/data/brandAssets";
import { fallbackProducts } from "@/data/catalog";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { CartLine, formatRupees, isPurchasable, isUuid, Product } from "@/lib/types";
import { MERCHANT_UPI_ID } from "@/lib/payment";

type CheckoutDetails = {
  name: string; email: string; phone: string; address: string; city: string; state: string; pincode: string;
};

const emptyDetails: CheckoutDetails = { name: "", email: "", phone: "", address: "", city: "", state: "", pincode: "" };
const formatPaymentAmount = (amount: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(amount);

function createCheckoutToken() {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error("Secure checkout is unavailable in this browser. Please update your browser and try again.");
  }
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function imageUrl(product: Product, supabase: ReturnType<typeof createSupabaseBrowserClient>) {
  const first = product.product_images?.[0];
  if (!first || !supabase) return null;
  return supabase.storage.from("product-images").getPublicUrl(first.storage_path).data.publicUrl;
}

function refreshCartProducts(cart: CartLine[], products: Product[]) {
  return cart.map((line) => {
    const product = products.find((entry) => entry.id === line.product.id)
      ?? products.find((entry) => entry.slug === line.product.slug);
    const variant = product?.product_variants?.find((entry) => entry.id === line.variant.id)
      ?? (!isUuid(line.variant.id) ? product?.product_variants?.[0] : undefined)
      ?? line.variant;
    return { ...line, product: product ?? line.product, variant };
  });
}

function ProductTile({ product, supabase, salesBadge, subtitle, onAddToCart }: {
  product: Product; supabase: ReturnType<typeof createSupabaseBrowserClient>;
  salesBadge?: string; subtitle?: string; onAddToCart?: (product: Product) => void;
}) {
  const [activeImage, setActiveImage] = useState(0);
  const [favorite, setFavorite] = useState(false);
  const images = product.product_images ?? [];
  const photo = imageUrl({ ...product, product_images: images.slice(activeImage, activeImage + 1) }, supabase)
    ?? brandAssets.products[product.slug];
  return (
    <article className="product-card">
      <div className="product-card-photo">
        <a className="product-card-image-link" href={`/products/${product.slug}`} aria-label={`View ${product.name}`}>
          {photo ? <img src={photo} alt={images[activeImage]?.alt_text || product.name} loading="lazy" /> : <ProductArt product={product} view={activeImage} />}
        </a>
        <button className={`favorite-btn ${favorite ? "is-favorite" : ""}`} aria-label="Save product" onClick={() => setFavorite(!favorite)}><Heart size={17} fill={favorite ? "currentColor" : "none"} /></button>
        {product.is_best_seller && <span className="card-tag">BEST SELLER</span>}
        {images.length > 1 && <div className="image-dots">{images.slice(0, 5).map((image, index) => <button key={image.id} aria-label={`View image ${index + 1}`} className={index === activeImage ? "active" : ""} onClick={() => setActiveImage(index)} />)}</div>}
      </div>
      {salesBadge && <div className="results-sales-badge">{salesBadge}</div>}
      <div className="product-card-copy">
        <p className="product-category">{product.category}</p>
        <div className="product-card-heading"><h3><a href={`/products/${product.slug}`}>{product.name}</a></h3>
          <div className="price-row"><strong>{product.selling_price !== null ? formatRupees(product.selling_price) : "Price coming soon"}</strong>{product.mrp !== null && product.selling_price !== null && product.mrp > product.selling_price && <><del>{formatRupees(product.mrp)}</del><span>{product.discount_percent}% OFF</span></>}</div>
        </div>
        {(subtitle || salesBadge) && <p className="product-card-subtitle">{subtitle ?? product.description}</p>}
        {onAddToCart
          ? <button className="add-btn" type="button" disabled={!isPurchasable(product)} onClick={() => onAddToCart(product)}>{isPurchasable(product) ? "ADD TO CART" : product.inventory === 0 ? "OUT OF STOCK" : "COMING SOON"} <Plus size={15} /></button>
          : <a className="add-btn" href={`/products/${product.slug}`}>{isPurchasable(product) ? "VIEW PRODUCT" : product.inventory === 0 ? "OUT OF STOCK" : "COMING SOON"} <Plus size={15} /></a>}
      </div>
    </article>
  );
}

export default function Storefront() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [expandedFooter, setExpandedFooter] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [heroSlide, setHeroSlide] = useState(0);
  const [brandVideoPlaying, setBrandVideoPlaying] = useState(false);
  const [brandVideoMuted, setBrandVideoMuted] = useState(true);
  const [query, setQuery] = useState("");
  const [details, setDetails] = useState(emptyDetails);
  const [checkoutStage, setCheckoutStage] = useState<"details" | "payment">("details");
  const [upiPayment, setUpiPayment] = useState<{ orderNumber: string; total: number; paymentLink: string } | null>(null);
  const [qrCode, setQrCode] = useState("");
  const [upiCopied, setUpiCopied] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<"pending" | "paid" | "failed">("pending");
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [loading, setLoading] = useState(true);
  const [cartLoaded, setCartLoaded] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const brandVideoRef = useRef<HTMLVideoElement>(null);
  const checkoutTokenRef = useRef<{ cartKey: string; token: string } | null>(null);

  useEffect(() => {
    if (!upiPayment) {
      setQrCode("");
      return;
    }
    let active = true;
    QRCode.toDataURL(upiPayment.paymentLink, { width: 280, margin: 1, errorCorrectionLevel: "M" })
      .then((dataUrl) => { if (active) setQrCode(dataUrl); })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? `Could not generate the payment QR code: ${reason.message}` : "Could not generate the payment QR code.");
      });
    return () => { active = false; };
  }, [upiPayment]);

  useEffect(() => {
    const stored = localStorage.getItem("drveda-cart");
    if (stored) {
      try {
        const saved = JSON.parse(stored) as (Partial<CartLine> & { product: Product; quantity: number })[];
        setCart(saved.filter((line) => line.product && line.quantity > 0).map((line) => {
          const variant = line.variant ?? line.product.product_variants?.[0] ?? {
            id: `default-${line.product.id}`,
            product_id: line.product.id,
            label: "1 Pack",
            pack_quantity: 1,
            selling_price: line.product.selling_price ?? 0,
            mrp: line.product.mrp,
            position: 0,
          };
          return { product: line.product, variant, quantity: Math.min(line.quantity, 20) };
        }));
      } catch { localStorage.removeItem("drveda-cart"); }
    }
    setCartLoaded(true);
    const navigationAction = new URLSearchParams(window.location.search);
    if (navigationAction.has("buyNow")) setCheckoutOpen(true);
    else if (navigationAction.has("bag")) setCartOpen(true);
    if (!supabase) { setLoading(false); return; }
    let active = true;
    supabase.from("products")
      .select("*,product_images(id,product_id,storage_path,alt_text,position),product_variants(id,product_id,label,pack_quantity,selling_price,mrp,position)")
      .eq("is_visible", true).eq("draft", false).order("created_at", { ascending: false })
      .order("position", { referencedTable: "product_images", ascending: true })
      .then(({ data, error: fetchError }) => {
      if (!active) return;
      if (fetchError) setError(`Could not load products: ${fetchError.message}`);
      else {
        const currentProducts = (data ?? []) as Product[];
        setProducts(currentProducts);
        setCart((current) => refreshCartProducts(current, currentProducts));
      }
        setLoading(false);
      });
    const channel = supabase.channel("store-products").on("postgres_changes", { event: "*", schema: "public", table: "products" }, () => {
      supabase.from("products").select("*,product_images(id,product_id,storage_path,alt_text,position),product_variants(id,product_id,label,pack_quantity,selling_price,mrp,position)")
        .eq("is_visible", true).eq("draft", false).order("created_at", { ascending: false })
        .order("position", { referencedTable: "product_images", ascending: true })
        .then(({ data }) => {
          const currentProducts = (data ?? []) as Product[];
          setProducts(currentProducts);
          setCart((current) => refreshCartProducts(current, currentProducts));
        });
    }).subscribe();
    return () => { active = false; void supabase.removeChannel(channel); };
  }, [supabase]);

  useEffect(() => { if (cartLoaded) localStorage.setItem("drveda-cart", JSON.stringify(cart)); }, [cart, cartLoaded]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [mobileMenuOpen]);

  useEffect(() => {
    const video = brandVideoRef.current;
    if (!video) return;

    const playWhenVisible = () => {
      if (document.visibilityState === "visible" && video.paused) {
        void video.play().catch(() => {});
      }
    };

    video.muted = true;
    void video.play().catch(() => {});

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) playWhenVisible();
      else video.pause();
    }, { threshold: 0.25 });
    observer.observe(video);

    document.addEventListener("visibilitychange", playWhenVisible);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", playWhenVisible);
    };
  }, []);

  const filtered = (products.length > 0 ? products : fallbackProducts)
    .filter((p) => p.name.toLowerCase().includes(query.toLowerCase()) || p.category.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => {
      const aOrder = homepageProductOrder.indexOf(a.slug);
      const bOrder = homepageProductOrder.indexOf(b.slug);
      return (aOrder < 0 ? Number.MAX_SAFE_INTEGER : aOrder) - (bOrder < 0 ? Number.MAX_SAFE_INTEGER : bOrder);
    });
  const liveBestSellers = filtered.filter((product) => product.is_best_seller);
  const bestSellers = liveBestSellers.length > 0
    ? liveBestSellers
    : fallbackProducts.filter((product) => product.is_best_seller).slice(0, 4);
  const cartTotal = cart.reduce((sum, line) => sum + line.variant.selling_price * line.quantity, 0);
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);

  const toggleBrandVideo = () => {
    const video = brandVideoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => setError("Could not play the DrVeda brand video."));
    } else {
      video.pause();
    }
  };

  useEffect(() => {
    const timer = window.setInterval(() => setHeroSlide((current) => (current + 1) % brandAssets.hero.length), 6000);
    return () => window.clearInterval(timer);
  }, []);

  const changeQuantity = (id: string, variantId: string, delta: number) => setCart((current) => current
    .map((item) => item.product.id === id && item.variant.id === variantId
      ? { ...item, quantity: Math.min(20, item.quantity + delta) }
      : item)
    .filter((item) => item.quantity > 0));

  const addProductToCart = (product: Product) => {
    if (!isPurchasable(product)) return;
    const variant = product.product_variants?.slice().sort((a, b) => a.position - b.position)[0] ?? {
      id: `default-${product.id}`,
      product_id: product.id,
      label: "1 Pack",
      pack_quantity: 1,
      selling_price: product.selling_price ?? 0,
      mrp: product.mrp,
      position: 0,
    };
    const maxQuantity = 20;
    const existing = cart.find((line) => line.product.id === product.id && line.variant.id === variant.id);
    if (existing && existing.quantity >= maxQuantity) {
      setError("You’ve added all available units of this product.");
      setCartOpen(true);
      return;
    }
    setCart((current) => {
      const currentLine = current.find((line) => line.product.id === product.id && line.variant.id === variant.id);
      return currentLine
        ? current.map((line) => line.product.id === product.id && line.variant.id === variant.id
          ? { ...line, quantity: Math.min(maxQuantity, line.quantity + 1) }
          : line)
        : [...current, { product, variant, quantity: 1 }];
    });
    setError("");
    setCartOpen(true);
  };

  async function submitOrder(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!supabase) {
      setError("Store setup is incomplete. Configure Supabase URL, anon key, and server service-role key before placing an order.");
      return;
    }
    if (cart.some(({ product, variant }) => !isUuid(product.id) || !isUuid(variant.id))) {
      setError("Your bag contains old demo product data. Remove those items, refresh after Supabase is configured, then add live products.");
      return;
    }
    setPlacingOrder(true);
    try {
      const cartKey = JSON.stringify(cart.map(({ product, variant, quantity }) => ({
        product_id: product.id,
        variant_id: variant.id,
        quantity,
      })).sort((left, right) => left.product_id.localeCompare(right.product_id) || left.variant_id.localeCompare(right.variant_id)));
      if (!checkoutTokenRef.current || checkoutTokenRef.current.cartKey !== cartKey) {
        const savedAttempt = sessionStorage.getItem("drveda-checkout-attempt");
        if (savedAttempt) {
          try {
            const parsed = JSON.parse(savedAttempt) as { cartKey?: string; token?: string };
            if (parsed.cartKey === cartKey && parsed.token && isUuid(parsed.token)) {
              checkoutTokenRef.current = { cartKey, token: parsed.token };
            }
          } catch { sessionStorage.removeItem("drveda-checkout-attempt"); }
        }
        if (!checkoutTokenRef.current || checkoutTokenRef.current.cartKey !== cartKey) {
          checkoutTokenRef.current = { cartKey, token: createCheckoutToken() };
        }
        sessionStorage.setItem("drveda-checkout-attempt", JSON.stringify(checkoutTokenRef.current));
      }
      const response = await fetch("/api/checkout/order", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "upi",
          checkout_token: checkoutTokenRef.current.token,
          customer: details,
          items: cart.map(({ product, variant, quantity }) => ({ product_id: product.id, variant_id: variant.id, quantity })),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not create your order.");
      const orderNumber = result.order.order_number as string;
      const total = Number(result.total);
      const paymentParams = new URLSearchParams({
        pa: MERCHANT_UPI_ID,
        pn: "DrVeda",
        am: total.toFixed(2),
        cu: "INR",
        tn: `DrVeda order ${orderNumber}`,
        tr: orderNumber,
      });
      setUpiPayment({ orderNumber, total, paymentLink: `upi://pay?${paymentParams.toString()}` });
      setCheckoutStage("payment");
      setPaymentNotice("");
      setPaymentStatus("pending");
      setCart([]);
      sessionStorage.removeItem("drveda-checkout-attempt");
      checkoutTokenRef.current = null;
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Something went wrong."); }
    finally { setPlacingOrder(false); }
  }

  const openCheckout = () => {
    setCheckoutStage("details");
    setUpiPayment(null);
    setPaymentNotice("");
    setPaymentStatus("pending");
    setError("");
    setCheckoutOpen(true);
  };

  const openUpiApp = (app: "phonepe" | "paytm" | "other") => {
    if (!upiPayment) return "#";
    const queryString = upiPayment.paymentLink.slice("upi://pay?".length);
    if (app === "phonepe") return `phonepe://pay?${queryString}`;
    if (app === "paytm") return `paytmmp://pay?${queryString}`;
    return upiPayment.paymentLink;
  };

  async function checkPaymentStatus() {
    if (!upiPayment) return;
    setCheckingPayment(true);
    setError("");
    try {
      const response = await fetch(`/api/orders/track?order=${encodeURIComponent(upiPayment.orderNumber)}&phone=${encodeURIComponent(details.phone)}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not check the payment status.");
      const status = result.order.payment_status;
      if (status !== "paid" && status !== "failed" && status !== "pending") {
        throw new Error("The order returned an unexpected payment status.");
      }
      setPaymentStatus(status);
      setPaymentNotice(status === "paid"
        ? "Payment successful. Your transfer has been verified."
        : status === "failed"
          ? "Payment failed. Please contact DrVeda support if money was deducted."
          : `Order ${upiPayment.orderNumber} is still pending. Payment is marked successful only after transfer verification.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not check the payment status.");
    } finally {
      setCheckingPayment(false);
    }
  }

  const productShelf = (title: string, list: Product[], id: string) => (
    <section className={`reference-shelf${id === "all-products" ? " all-products-shelf" : ""}${id === "all-products" && query ? " has-query" : ""}`} id={id}>
      <div className="reference-section-title"><span /><h2>{title}</h2><span /></div>
      {list.length > 0
        ? <div className="reference-product-grid">{list.map((product) => <ProductTile key={product.id} product={product} supabase={supabase} salesBadge="2L+ UNITS SOLD" onAddToCart={addProductToCart} />)}</div>
        : <div className="shelf-placeholder"><span>THE DRVEDA COLLECTION</span><strong>Thoughtful everyday care.</strong><a href="/collections">EXPLORE THE COLLECTION <ArrowRight size={13} /></a></div>}
    </section>
  );
  const underEye = products.find((product) => product.slug === "under-eye-roll-on")
    ?? fallbackProducts.find((product) => product.slug === "under-eye-roll-on");
  const magicGlow = products.find((product) => product.slug === "magic-glow-roll-on")
    ?? fallbackProducts.find((product) => product.slug === "magic-glow-roll-on");

  return (
    <>
      <div className="announcement homepage-announcement"><div className="promo-marquee">{Array.from({ length: 4 }, (_, index) => <span key={index}>YOUR DAILY CARE ROUTINE <b>✦</b> THOUGHTFULLY MADE FOR YOU <b>✦</b> FIND YOUR DRVEDA FAVOURITE <b>✦</b></span>)}</div></div>
      <header className="site-header homepage-header">
        <div className="home-header-main">
          <button className="mobile-menu-toggle" type="button" aria-label={mobileMenuOpen ? "Close menu" : "Open menu"} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(!mobileMenuOpen)}><Menu size={18} /></button>
          <label className="home-search"><Search size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search products" /></label>
          <a href="/" className="wordmark home-wordmark">DrVeda</a>
          <div className="home-header-actions"><a href="/admin" aria-label="Login"><UserRound size={15} /></a><button className="icon-btn mobile-search-toggle" aria-label="Search products" aria-expanded={mobileSearchOpen} onClick={() => setMobileSearchOpen(!mobileSearchOpen)}><Search size={16} /></button><button className="icon-btn bag-button" aria-label="Open bag" onClick={() => setCartOpen(true)}><ShoppingBag size={17} /><span>{itemCount}</span></button></div>
        </div>
        {mobileSearchOpen && <label className="mobile-search-panel"><Search size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products" aria-label="Search products" autoFocus /></label>}
        {mobileMenuOpen && <button className="mobile-menu-backdrop" type="button" aria-label="Close menu" onClick={() => setMobileMenuOpen(false)} />}
        <nav className={`home-nav ${mobileMenuOpen ? "is-open" : ""}`} onClick={() => setMobileMenuOpen(false)}>
          <button className="mobile-nav-close" type="button" aria-label="Close menu" onClick={() => setMobileMenuOpen(false)}><X size={20} /></button>
          <a href="/collections">OUR COLLECTIONS</a><a href="/ingredients">INGREDIENTS</a><a href="/track-your-order">TRACK ORDER</a>
          <a href="/return-or-exchange">RETURN/EXCHANGE</a><a href="/about-us">ABOUT US</a><a href="/contact-us">CONTACT US</a><a href="/blogs">BLOGS</a><a href="/admin">LOGIN</a>
        </nav>
      </header>

      <main className="home-main">
        {notice && <div className="success-notice">{notice}<button onClick={() => setNotice("")}>Dismiss</button></div>}
        {error && !cartOpen && <div className="error-notice">{error}<button onClick={() => setError("")}>Dismiss</button></div>}
        <div className="sale-ticker sale-ticker-top" aria-label="Sale">BLACK FRIDAY <em>SALE</em> <span>✦</span> BLACK FRIDAY <em>SALE</em> <span>✦</span></div>
        <section className="campaign-hero" aria-label="DrVeda featured products">
          <img src={brandAssets.hero[heroSlide]} alt={heroSlide === 0 ? "Under Eye Roll-On by DrVeda" : "Magic Glow Roll-On by DrVeda"} />
          <button className="campaign-arrow campaign-prev" onClick={() => setHeroSlide((heroSlide + brandAssets.hero.length - 1) % brandAssets.hero.length)} aria-label="Previous campaign"><ChevronLeft size={17} /></button>
          <button className="campaign-arrow campaign-next" onClick={() => setHeroSlide((heroSlide + 1) % brandAssets.hero.length)} aria-label="Next campaign"><ChevronRight size={17} /></button>
          <div className="campaign-dots">{brandAssets.hero.map((_, index) => <button key={index} aria-label={`Campaign ${index + 1}`} className={heroSlide === index ? "active" : ""} onClick={() => setHeroSlide(index)} />)}</div>
        </section>
        <div className="sale-ticker" aria-label="Sale">BLACK FRIDAY <em>SALE</em> <span>✦</span> BLACK FRIDAY <em>SALE</em></div>
        <section className="why-drveda">
          <div className="why-mobile-heading reference-section-title"><span /><h2>WHY DRVEDA?</h2><span /></div>
          <div className="why-video">
            <video
              ref={brandVideoRef}
              muted={brandVideoMuted}
              autoPlay
              loop
              playsInline
              preload="metadata"
              poster={brandAssets.whyDrveda}
              aria-label="DrVeda Under Eye Roll-On in use"
              onPlay={() => setBrandVideoPlaying(true)}
              onPause={() => setBrandVideoPlaying(false)}
            >
              <source src="/videos/drveda-brand-story.mp4" type="video/mp4" />
              Your browser does not support video playback.
            </video>
            {!brandVideoPlaying && <button className="brand-video-play" type="button" onClick={toggleBrandVideo} aria-label="Play DrVeda brand video"><Play size={27} fill="currentColor" /></button>}
            <button className="brand-video-mute" type="button" onClick={() => setBrandVideoMuted((muted) => !muted)} aria-label={brandVideoMuted ? "Unmute DrVeda brand video" : "Mute DrVeda brand video"}>{brandVideoMuted ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
          </div>
          <div className="why-copy"><span>WHY DRVEDA?</span><h2>Pure Care,<br /><em>Visible Results.</em></h2><p>At DrVeda, we make science-backed personal care simpler and smarter. Our innovative formulations are designed to deliver targeted results through quick, effortless applications, making effective skincare fit seamlessly into your everyday routine.</p><a href="/about-us">Know More <ArrowRight size={13} /></a></div>
        </section>
        <section className="featured-press"><h2>As featured in</h2><div>{brandAssets.mediaLogos.map((src, index) => <img src={src} key={src} alt={`Featured publication ${index + 1}`} loading="lazy" />)}</div></section>
        {loading ? <div className="loading-state"><span className="spinner" /> Finding your feel-good essentials…</div> : null}
        <section className="results-section">
          <div className="reference-section-title"><span /><h2>UNDER EYE ROLL-ON</h2><span /></div>
          <div className="results-layout"><a href="/products/under-eye-roll-on" className="results-image"><img src={brandAssets.visibleResults.underEye} alt="Under Eye Roll-On visible results" loading="lazy" /></a>{underEye && <ProductTile product={underEye} supabase={supabase} salesBadge="2L+ UNITS SOLD" subtitle="For Dark Circles & Puffiness" onAddToCart={addProductToCart} />}</div>
        </section>
        {productShelf("BEST SELLERS", bestSellers, "products")}
        <form className="mobile-inline-search" role="search" onSubmit={(event) => event.preventDefault()}><Search size={22} aria-hidden="true" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" aria-label="Search products" /><button type="button" aria-label="Clear search" onClick={() => setQuery("")}><X size={20} /></button></form>
        <section className="results-section magic-results"><div className="reference-section-title"><span /><h2>MAGIC GLOW ROLL-ON</h2><span /></div><div className="results-layout"><a href="/products/magic-glow-roll-on" className="results-image"><img src={brandAssets.visibleResults.magicGlow} alt="Magic Glow Roll-On visible results" loading="lazy" /></a>{magicGlow && <ProductTile product={magicGlow} supabase={supabase} salesBadge="2L+ UNITS SOLD" onAddToCart={addProductToCart} />}</div></section>
        <section className="review-section"><div className="reference-section-title"><span /><h2>CUSTOMER REVIEWS</h2><span /></div><div className="review-cards">{brandAssets.reviews.map((src, index) => <img key={src} src={src} alt={`DrVeda customer review ${index + 1}`} loading="lazy" />)}</div></section>
        <section className="instagram-section"><div className="reference-section-title"><span /><h2>ON THE #GRAM</h2><span /></div><div className="instagram-cards">{brandAssets.instagram.map((src, index) => <a href="https://www.instagram.com/" key={src} target="_blank" rel="noreferrer"><img src={src} alt={`DrVeda customer story ${index + 1}`} loading="lazy" /><span>VIEW STORY ↗</span></a>)}</div></section>
        <section className="celebrity-section"><p>LOVED BY</p><h2>SONAKSHI &amp; ZAHEER</h2><img src={brandAssets.celebrity} alt="Sonakshi Sinha and Zaheer Iqbal with DrVeda products" loading="lazy" /></section>
        <section className="science-section"><div className="science-copy"><small>Science-Backed</small><h2>Skincare</h2><p>Dermatologically tested formulations for safe, effective and visible results.</p><div className="science-points"><span>◉<small>DERMATOLOGICALLY<br />TESTED</small></span><span>✳<small>SCIENCE<br />BACKED</small></span><span>◉<small>SAFE FOR<br />DAILY USE</small></span></div></div><img src={brandAssets.dermatologist} alt="Dr. Chandni Jain Gupta, Dermatologist" loading="lazy" /><span className="doctor-caption">DR. CHANDNI JAIN GUPTA<small>DERMATOLOGIST</small></span></section>
        {productShelf("OUR COLLECTION", filtered, "all-products")}
        {query && filtered.length === 0 && <div className="empty-products">No products match “{query}”. Try another search.</div>}
        <section className="blog-section"><div className="reference-section-title"><span /><h2>ON THE BLOG</h2><span /></div><div className="blog-grid">{brandAssets.blogs.map((blog) => <article key={blog.slug}><a href={`/blogs/${blog.slug}`}><img src={blog.image} alt={blog.title} loading="lazy" /></a><h3><a href={`/blogs/${blog.slug}`}>{blog.title}</a></h3><a className="blog-read-more" href={`/blogs/${blog.slug}`}>READ MORE</a></article>)}</div></section>
        <section className="marketplace-section"><h2>We’re also available at</h2><div>{brandAssets.marketplaces.map((src, index) => <img key={src} src={src} alt={`DrVeda retail partner ${index + 1}`} loading="lazy" />)}</div></section>
      </main>
      <footer className="site-footer home-footer">
        <div className="footer-brand"><h2>CARE BEGINS<br />WITH <span>DRVEDA</span></h2><p>+91 9540638607</p><a href="mailto:support@drveda.in">support@drveda.in</a><p>Monday To Saturday 10am To 6pm</p><div className="social-links"><a href="https://www.facebook.com/" aria-label="Facebook">f</a><a href="https://www.instagram.com/" aria-label="Instagram">◎</a><a href="https://www.youtube.com/" aria-label="YouTube">▶</a></div></div>
        <div className={`home-footer-group ${expandedFooter === "categories" ? "expanded" : ""}`}>
          <h4 className="desktop-footer-heading">CATEGORIES</h4><button className="mobile-footer-heading" aria-expanded={expandedFooter === "categories"} onClick={() => setExpandedFooter(expandedFooter === "categories" ? null : "categories")}><span>CATEGORIES</span><Plus size={14} /></button>
          <div className="home-footer-links"><a href="/collections">Our Combos</a><a href="/ingredients">Ingredients</a><a href="/track-your-order">Track Order</a><a href="/return-or-exchange">Return/Exchange</a></div>
        </div>
        <div className={`home-footer-group ${expandedFooter === "about" ? "expanded" : ""}`}>
          <h4 className="desktop-footer-heading">ABOUT US</h4><button className="mobile-footer-heading" aria-expanded={expandedFooter === "about"} onClick={() => setExpandedFooter(expandedFooter === "about" ? null : "about")}><span>ABOUT US</span><Plus size={14} /></button>
          <div className="home-footer-links"><a href="/about-us">About Us</a><a href="/contact-us">Contact Us</a><a href="/blogs">Blogs</a><a href="/admin">Login</a></div>
        </div>
        <div className={`home-footer-group ${expandedFooter === "policies" ? "expanded" : ""}`}>
          <h4 className="desktop-footer-heading">OUR POLICIES</h4><button className="mobile-footer-heading" aria-expanded={expandedFooter === "policies"} onClick={() => setExpandedFooter(expandedFooter === "policies" ? null : "policies")}><span>OUR POLICIES</span><Plus size={14} /></button>
          <div className="home-footer-links"><a href="/policies/privacy-policy">Privacy Policy</a><a href="/policies/refund-policy">Refund Policy</a><a href="/policies/shipping-policy">Shipping Policy</a><a href="/policies/terms-of-service">Terms of Service</a><a href="/policies/return-policy">Return Policy</a></div>
        </div>
        <div className="copyright">Copyright © {new Date().getFullYear()} DrVeda All Rights Reserved.</div>
      </footer>

      {cartOpen && <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setCartOpen(false); }}><aside className="cart-drawer"><div className="drawer-heading"><h2>Your bag <span>({itemCount})</span></h2><button className="icon-btn" onClick={() => setCartOpen(false)} aria-label="Close bag"><X /></button></div>{cart.length === 0 ? <div className="cart-empty"><ShoppingBag size={42} /><h3>Your bag is taking a little break.</h3><p>Come back when something feels right.</p><button className="button-primary" onClick={() => setCartOpen(false)}>CONTINUE EXPLORING</button></div> : <>      <div className="cart-items">{cart.map(({ product, variant, quantity }) => <article className="cart-item" key={`${product.id}-${variant.id}`}><div className="cart-thumb"><ProductArt product={product} /></div><div className="cart-item-info"><h3>{product.name}</h3><small>{variant.label}</small><strong>{formatRupees(variant.selling_price * quantity)}</strong><div className="quantity"><button aria-label="Decrease quantity" onClick={() => changeQuantity(product.id, variant.id, -1)}><Minus size={13} /></button><span>{quantity}</span><button aria-label="Increase quantity" disabled={quantity >= 20} onClick={() => changeQuantity(product.id, variant.id, 1)}><Plus size={13} /></button></div></div><button className="remove-link" onClick={() => setCart(cart.filter((line) => line.product.id !== product.id || line.variant.id !== variant.id))}>Remove</button></article>)}</div><div className="cart-summary"><div><span>Subtotal</span><strong>{formatRupees(cartTotal)}</strong></div><p>Shipping and any applicable charges are confirmed at checkout.</p><button className="button-primary full-width" onClick={() => { setCartOpen(false); openCheckout(); }}>CONTINUE TO CHECKOUT <ArrowRight size={16} /></button></div></>}</aside></div>}
      {checkoutOpen && <div className="overlay checkout-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !placingOrder) setCheckoutOpen(false); }}>
        <section className="checkout-modal payment-modal" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
          <div className="payment-heading">
            <div><p className="eyebrow">DRVEDA SECURE CHECKOUT</p><h2 id="checkout-title">{checkoutStage === "payment" ? "Complete your payment" : "Delivery details"}</h2></div>
            <button className="icon-btn" onClick={() => setCheckoutOpen(false)} aria-label="Close checkout"><X size={19} /></button>
          </div>
          {error && <p className="form-error payment-error">{error}</p>}
          {checkoutStage === "details" && <form className="checkout-shipping-form" onSubmit={submitOrder}>
            <p className="shipping-intro">Add your delivery details to create a secure order reference and prepare your UPI payment.</p>
            <div className="checkout-fields">
              {(["name", "email", "phone", "address", "city", "state", "pincode"] as const).map((key) => <label key={key} className={key === "address" ? "wide-field" : ""}>{key === "pincode" ? "PINCODE" : key.toUpperCase()}<input required value={details[key]} onChange={(e) => setDetails({ ...details, [key]: e.target.value })} type={key === "email" ? "email" : key === "phone" || key === "pincode" ? "tel" : "text"} maxLength={key === "phone" ? 10 : undefined} /></label>)}
            </div>
            <div className="checkout-line-items">
              <p>ORDER SUMMARY</p>
              {cart.map(({ product, variant, quantity }) => <div key={`${product.id}-${variant.id}`}>
                <span>{product.name} · {variant.label}<small>{formatPaymentAmount(variant.selling_price)} × {quantity}</small></span>
                <strong>{formatPaymentAmount(variant.selling_price * quantity)}</strong>
              </div>)}
            </div>
            <div className="payment-subtotal"><span>Payable amount</span><strong>{formatPaymentAmount(cartTotal)}</strong></div>
            <button className="button-primary full-width payment-continue" type="submit" disabled={placingOrder || cart.length === 0}>{placingOrder ? "PREPARING PAYMENT…" : "CONTINUE TO PAYMENT"} <ArrowRight size={15} /></button>
            <p className="payment-footnote">Amount is recalculated from current product prices. UPI payments remain pending until verified.</p>
          </form>}
          {checkoutStage === "payment" && upiPayment && <div className="payment-content">
            <div className="payment-badges"><span>● UPI PAYMENT</span><span className={`payment-status-badge status-${paymentStatus}`}>● {paymentStatus === "paid" ? "SUCCESSFUL" : paymentStatus.toUpperCase()}</span></div>
            <p className="payment-amount">{formatPaymentAmount(upiPayment.total)}</p>
            <div className="payment-account">
              <span>Account <strong>DrVeda</strong></span>
              <span>UID <strong>{MERCHANT_UPI_ID}</strong></span>
              <span>Ref <strong>{upiPayment.orderNumber}</strong></span>
            </div>
            <div className="payment-qr">{qrCode ? <img src={qrCode} alt={`Scannable UPI payment QR for order ${upiPayment.orderNumber}`} /> : <span>Preparing secure QR…</span>}</div>
            <div className="payment-qr-actions">
              <a className="qr-download" href={qrCode || undefined} download={`drveda-${upiPayment.orderNumber}-upi.png`} aria-disabled={!qrCode}><ArrowDownToLine size={14} /> SAVE QR CODE</a>
              <button type="button" className={`copy-upi${upiCopied ? " copied" : ""}`} onClick={async () => {
                try {
                  await navigator.clipboard.writeText(MERCHANT_UPI_ID);
                  setUpiCopied(true);
                  window.setTimeout(() => setUpiCopied(false), 1800);
                } catch { setError("Could not copy the UPI ID. Please copy it manually: " + MERCHANT_UPI_ID); }
              }}>{upiCopied ? <Check size={13} /> : <Copy size={13} />}{upiCopied ? "COPIED" : "COPY UPI ID"}</button>
            </div>
            <section className="payment-instructions"><h3>HOW TO COMPLETE YOUR PAYMENT</h3><ol>
              <li><span>1</span>Save or scan the QR code above.</li>
              <li><span>2</span>Open PhonePe, Paytm, or another UPI app.</li>
              <li><span>3</span>Scan the QR code or use the UPI ID.</li>
              <li><span>4</span>Verify DrVeda and the exact amount.</li>
              <li><span>5</span>Complete payment in your UPI app.</li>
            </ol></section>
            <div className="upi-options-heading">OR PAY DIRECTLY USING UPI</div>
            <div className="upi-app-options">
              {([
                ["phonepe", "PhonePe", "Pay directly with PhonePe UPI", "Ph"],
                ["paytm", "Paytm", "Pay directly with Paytm UPI", "Pay"],
                ["other", "Other UPI Apps", "BHIM, GPay, WhatsApp, and more", "UPI"],
              ] as const).map(([app, name, description, mark]) => <a className={`upi-app-card upi-${app}`} key={app} href={openUpiApp(app)}><span className="upi-app-icon">{app === "other" ? <Smartphone size={17} /> : mark}</span><span className="upi-app-copy"><strong>{name}</strong><small>{description}</small></span><ArrowRight size={15} /></a>)}
            </div>
            <p className="upi-app-note">Your order is <strong>pending</strong> until the incoming transfer is verified. Opening a UPI app does not confirm payment.</p>
            {paymentNotice && <p className="payment-pending-notice" role="status">{paymentNotice}</p>}
            <button className="payment-confirm-button" type="button" disabled={checkingPayment} onClick={checkPaymentStatus}>{checkingPayment ? "CHECKING PAYMENT…" : "I HAVE COMPLETED PAYMENT"}</button>
            <a className="back-to-store" href="/track-your-order">TRACK ORDER STATUS</a>
            <button className="back-to-store payment-close" type="button" onClick={() => setCheckoutOpen(false)}>BACK TO STORE</button>
          </div>}
        </section>
      </div>}
    </>
  );
}
