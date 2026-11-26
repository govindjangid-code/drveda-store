"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { ArrowRight, BadgeCheck, Leaf, Menu, Search, UserRound, X } from "lucide-react";
import ProductArt from "@/components/ProductArt";
import { brandAssets, homepageProductOrder } from "@/data/brandAssets";
import { fallbackProducts } from "@/data/catalog";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { formatRupees, Product } from "@/lib/types";

export type InfoPageType = "about" | "contact" | "ingredients" | "blogs" | "track" | "returns" | "collections" | "policy";

const journalEntries = [
  ["Everyday rituals", "A slower start: making a little room for yourself", "A small pause can be a lovely way to begin the day. Find the simple rhythm that feels right for you."],
  ["Care notes", "The little things that make a routine feel like yours", "A thoughtful routine is personal. Keep what feels good, change what does not, and make space for the everyday."],
  ["A moment for you", "Take a breath, take your time", "There is no one-size-fits-all way to care for yourself. Start with one gentle moment and see where it leads."],
];

export default function InfoPage({ type }: { type: InfoPageType }) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [products, setProducts] = useState<Product[]>([]);
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<{ order_number: string; status: string; payment_status: string; created_at: string; order_items: { product_name: string; quantity: number }[] } | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!supabase || (type !== "ingredients" && type !== "collections")) return;
    supabase.from("products").select("*,product_images(id,product_id,storage_path,alt_text,position)")
      .eq("is_visible", true).eq("draft", false).order("created_at", { ascending: false })
      .then(({ data, error: resultError }) => {
        if (resultError) setError(`Could not load products: ${resultError.message}`);
        else setProducts((data ?? []) as Product[]);
      });
  }, [supabase, type]);

  async function findOrder(event: FormEvent) {
    event.preventDefault(); setLoading(true); setError(""); setOrder(null);
    try {
      const response = await fetch(`/api/orders/track?order=${encodeURIComponent(orderNumber)}&phone=${encodeURIComponent(phone)}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Order lookup failed.");
      setOrder(result.order);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Order lookup failed."); }
    finally { setLoading(false); }
  }

  function sendContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const subject = encodeURIComponent(String(formData.get("subject") || "DrVeda support"));
    const body = encodeURIComponent(`Name: ${formData.get("name")}\nEmail: ${formData.get("email")}\nPhone: ${formData.get("phone")}\nOrder ID: ${formData.get("order")}\n\n${formData.get("message")}`);
    window.location.href = `mailto:support@drveda.in?subject=${subject}&body=${body}`;
    setNotice("Your email app will open with your message ready to send.");
  }

  const titles: Record<InfoPageType, [string, string, string]> = {
    about: ["OUR STORY", "Care begins with a little inspiration.", "Every day is an opportunity to make a little room for care. DrVeda is here to make everyday self-care feel simple, considered, and personal."],
    contact: ["WE’RE HERE TO HELP", "Get in touch.", "Have a question about an order or the collection? Send our support team a note and we’ll be glad to help."],
    ingredients: ["KNOW YOUR INGREDIENTS", "A closer look at your routine.", "Explore ingredient information shared by DrVeda for each reviewed product. Product details are managed in the admin catalogue."],
    blogs: ["NOTES FOR EVERY DAY", "A little inspiration.", "Thoughtful notes for everyday routines, small rituals, and making space for yourself."],
    track: ["ORDER UPDATES", "Track your order.", "Enter the order number and mobile number used at checkout to look up its current status."],
    returns: ["HERE TO HELP", "Returns & exchange.", "For help with an order or a return request, contact DrVeda support with your order number and registered phone."],
    collections: ["FIND YOUR EVERYDAY", "The DrVeda collection.", "Explore the live product collection. Prices and availability are managed by DrVeda."],
    policy: ["IMPORTANT INFORMATION", "Policy details are being reviewed.", "Please contact DrVeda support for the latest policy information before placing an order."],
  };
  const [eyebrow, title, intro] = titles[type];
  const collectionProducts = [...products].sort((a, b) => {
    const aIndex = homepageProductOrder.indexOf(a.slug);
    const bIndex = homepageProductOrder.indexOf(b.slug);
    return (aIndex < 0 ? Number.MAX_SAFE_INTEGER : aIndex) - (bIndex < 0 ? Number.MAX_SAFE_INTEGER : bIndex);
  });

  return <>
    {type === "collections" ? <>
      <div className="announcement homepage-announcement"><div className="promo-marquee">FREE DELIVERY ON ALL ORDERS <b>✦</b> BUY 1 GET 1 SALE <b>✦</b> LIMITED TIME OFFERS <b>✦</b></div></div>
      <header className="site-header homepage-header">
        <div className="home-header-main">
          <button className="mobile-menu-toggle" type="button" aria-label={mobileMenuOpen ? "Close menu" : "Open menu"} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(!mobileMenuOpen)}><Menu size={18} /></button>
          <label className="home-search"><Search size={15} /><span>Search</span></label>
          <a href="/" className="wordmark home-wordmark">DrVeda</a>
          <div className="home-header-actions"><a href="/admin" aria-label="Login"><UserRound size={15} /></a><a href="/track-your-order" aria-label="Cart" className="icon-btn bag-button"><Search size={17} /></a></div>
        </div>
        {mobileMenuOpen && <button className="mobile-menu-backdrop" type="button" aria-label="Close menu" onClick={() => setMobileMenuOpen(false)} />}
        <nav className={`home-nav ${mobileMenuOpen ? "is-open" : ""}`} onClick={() => setMobileMenuOpen(false)} aria-label="Main navigation">
          <button className="mobile-nav-close" type="button" aria-label="Close menu" onClick={() => setMobileMenuOpen(false)}><X size={20} /></button>
          <a href="/collections">OUR COLLECTIONS</a><a href="/ingredients">INGREDIENTS</a><a href="/track-your-order">TRACK ORDER</a><a href="/return-or-exchange">RETURN/EXCHANGE</a><a href="/about-us">ABOUT US</a><a href="/contact-us">CONTACT US</a><a href="/blogs">BLOGS</a><a href="/admin">LOGIN</a>
        </nav>
      </header>
    </> : <header className="info-header"><a className="wordmark" href="/">DrVeda<small>CARE BEGINS WITH NATURE</small></a><nav><a href="/collections">COLLECTION</a><a href="/ingredients">INGREDIENTS</a><a href="/track-your-order">TRACK ORDER</a><a href="/return-or-exchange">RETURNS</a><a href="/about-us">ABOUT</a><a href="/contact-us">CONTACT</a><a href="/blogs">BLOGS</a></nav><a className="info-shop-link" href="/">SHOP <ArrowRight size={14} /></a></header>}
    <main className={type === "collections" ? "collection-page" : "info-page"}>
      {type === "collections"
        ? <section className="collection-campaign"><img src={brandAssets.hero[0]} alt="DrVeda complete self-care range" /><a href="#collection-products" className="campaign-shop">SHOP NOW <ArrowRight size={11} /></a></section>
        : <div className="info-hero"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{intro}</p></div>}
      {type === "about" && <><section className="about-copy"><h2>Our story</h2><p>Inspired by the everyday, DrVeda believes that caring for yourself can be simple, thoughtful, and easy to make your own. The collection brings together products for personal routines, with product details shared clearly so you can make an informed choice.</p><p>Every routine is different. We want to help you find the little moments that feel right for you, at your own pace.</p></section><section className="milestones"><p className="eyebrow">WHAT MATTERS TO US</p><div><article><Leaf /><h3>Purity</h3><p>Clear product information helps you choose with confidence.</p></article><article><BadgeCheck /><h3>Purpose</h3><p>Everyday care, with thoughtful details in view.</p></article><article><Search /><h3>People</h3><p>Your routine is yours. Make it feel like you.</p></article></div></section></>}
      {type === "contact" && <section className="contact-layout"><form className="contact-form" onSubmit={sendContact}><h2>Send us a message</h2><div className="editor-grid"><label>Name *<input name="name" required /></label><label>Email *<input name="email" type="email" required /></label><label>Phone<input name="phone" type="tel" /></label><label>Order ID<input name="order" /></label></div><label className="editor-block">Subject<input name="subject" /></label><label className="editor-block">Message *<textarea rows={5} name="message" required /></label><button className="button-primary">SEND MESSAGE <ArrowRight size={15} /></button>{notice && <p className="detail-success">{notice}</p>}</form><aside className="support-card"><p className="eyebrow">SUPPORT</p><h2>We’re just a note away.</h2><p>Email</p><a href="mailto:support@drveda.in">support@drveda.in</a><p>Support hours</p><span>Monday to Saturday · 10 am–6 pm</span></aside></section>}
      {type === "track" && <section className="order-lookup"><div className="lookup-icon"><Search /></div><form onSubmit={findOrder}><div className="editor-grid"><label>Order number<input required placeholder="e.g. DR12345ABCDE" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} /></label><label>Mobile number<input required type="tel" maxLength={10} placeholder="10-digit mobile number" value={phone} onChange={(e) => setPhone(e.target.value)} /></label></div><button className="button-primary" disabled={loading}>{loading ? "LOOKING UP…" : "TRACK ORDER"} <ArrowRight size={15} /></button></form>{error && <p className="form-error">{error}</p>}{order && <article className="order-result"><div><small>ORDER</small><strong>{order.order_number}</strong></div><div><small>STATUS</small><strong>{order.status.toUpperCase()}</strong></div><div><small>PAYMENT</small><strong>{order.payment_status.toUpperCase()}</strong></div><ul>{order.order_items.map((item, index) => <li key={`${item.product_name}-${index}`}>{item.product_name} · Qty {item.quantity}</li>)}</ul><p>Placed {new Date(order.created_at).toLocaleDateString("en-IN")}</p></article>}</section>}
      {type === "returns" && <section className="returns-card"><div className="lookup-icon"><ArrowRight /></div><h2>Need help with an order?</h2><p>Contact support with your order number and the phone number used at checkout. Our team can help you with the next steps for your request.</p><a className="button-primary" href="/contact-us">CONTACT SUPPORT <ArrowRight size={15} /></a><p className="policy-note">Return and exchange eligibility depends on the order and the current DrVeda policy. Please confirm details with support before sending a product back.</p></section>}
      {type === "ingredients" && <section className="ingredient-list">{products.length === 0 ? <p className="empty-products">Ingredient details are being reviewed. Check back when products are published.</p> : products.map((product) => <article key={product.id}><div>{product.product_images?.[0] && supabase ? <img src={supabase.storage.from("product-images").getPublicUrl(product.product_images[0].storage_path).data.publicUrl} alt={product.name} /> : <ProductArt product={product} />}</div><section><p className="eyebrow">{product.category.toUpperCase()}</p><h2>{product.name}</h2><p>{product.ingredients.length ? "Ingredients listed for this product:" : "Ingredient information is not available yet."}</p>{product.ingredients.length > 0 && <ul>{product.ingredients.map((ingredient) => <li key={ingredient}>{ingredient}</li>)}</ul>}<a className="text-link" href={`/products/${product.slug}`}>VIEW PRODUCT <ArrowRight size={15} /></a></section></article>)}</section>}
      {type === "collections" && <section className="collection-grid-section" id="collection-products">
        <div className="reference-section-title"><span /><h2>COMPLETE COLLECTION</h2><span /></div>
        {collectionProducts.length > 0
          ? <div className="collection-product-grid">{collectionProducts.map((product) => {
              const photo = product.product_images?.[0] && supabase
                ? supabase.storage.from("product-images").getPublicUrl(product.product_images[0].storage_path).data.publicUrl
                : brandAssets.products[product.slug];
              return <article className="product-card" key={product.id}>
                <a href={`/products/${product.slug}`} className="product-card-photo">{photo ? <img src={photo} alt={product.name} /> : <ProductArt product={product} />}</a>
                <div className="product-card-copy"><p className="product-category">{product.category}</p><h3><a href={`/products/${product.slug}`}>{product.name}</a></h3><div className="price-row"><strong>{product.selling_price !== null ? formatRupees(product.selling_price) : "Price coming soon"}</strong>{product.mrp && product.selling_price && product.mrp > product.selling_price && <del>{formatRupees(product.mrp)}</del>}</div><a className="add-btn" href={`/products/${product.slug}`}>VIEW PRODUCT <ArrowRight size={15} /></a></div>
              </article>;
            })}</div>
          : <div className="collection-product-grid">{fallbackProducts.map((product) => <article className="product-card" key={product.slug}><a href={`/products/${product.slug}`} className="product-card-photo"><img src={brandAssets.products[product.slug]} alt={product.name} /></a><div className="product-card-copy"><p className="product-category">{product.category}</p><h3><a href={`/products/${product.slug}`}>{product.name}</a></h3><div className="price-row"><strong>{formatRupees(product.selling_price ?? 299)}</strong></div><a className="add-btn" href={`/products/${product.slug}`}>BUY NOW <ArrowRight size={15} /></a></div></article>)}</div>}
      </section>}
      {type === "collections" && <>
        <section className="review-section"><div className="reference-section-title"><span /><h2>ON THE #GRAM</h2><span /></div><div className="instagram-cards">{brandAssets.instagram.map((src, index) => <a href="https://www.instagram.com/" key={src} target="_blank" rel="noreferrer"><img src={src} alt={`DrVeda customer story ${index + 1}`} /><span>VIEW STORY ↗</span></a>)}</div></section>
        <section className="celebrity-section"><p>LOVED BY</p><h2>SONAKSHI &amp; ZAHEER</h2><img src={brandAssets.celebrity} alt="Sonakshi Sinha and Zaheer Iqbal with DrVeda" /></section>
        <section className="science-section"><div className="science-copy"><small>Science-Backed</small><h2>Skincare</h2><p>Dermatologically tested formulations for safe, effective and visible results.</p><div className="science-points"><span>◉<small>DERMATOLOGICALLY<br />TESTED</small></span><span>✳<small>SCIENCE<br />BACKED</small></span><span>◉<small>SAFE FOR<br />DAILY USE</small></span></div></div><img src={brandAssets.dermatologist} alt="Dr. Chandni Jain Gupta" /><span className="doctor-caption">DR. CHANDNI JAIN GUPTA<small>DERMATOLOGIST</small></span></section>
        <section className="marketplace-section"><h2>We’re also available at</h2><div>{brandAssets.marketplaces.map((src, index) => <img key={src} src={src} alt={`DrVeda retail partner ${index + 1}`} />)}</div></section>
      </>}
      {type === "blogs" && <section className="blog-grid info-blog-grid">{brandAssets.blogs.map((blog) => <article key={blog.slug}><a href={`/blogs/${blog.slug}`}><img src={blog.image} alt={blog.title} /></a><h2><a href={`/blogs/${blog.slug}`}>{blog.title}</a></h2><a className="blog-read-more" href={`/blogs/${blog.slug}`}>READ MORE</a></article>)}</section>}
      {type === "policy" && <section className="returns-card"><p>Policy information on the website is a draft and has not been supplied for publication. Please contact <a href="mailto:support@drveda.in">support@drveda.in</a> for current details.</p></section>}
    </main>
    <footer className={type === "collections" ? "site-footer home-footer" : "site-footer"}><div className="footer-brand">{type === "collections" ? <h2>CARE BEGINS<br />WITH <span>DRVEDA</span></h2> : <a href="/" className="wordmark">DrVeda</a>}<p>+91 9540638607</p><a href="mailto:support@drveda.in">support@drveda.in</a><p>Monday To Saturday 10am To 6pm</p></div><div><h4>CATEGORIES</h4><a href="/collections">Our Combos</a><a href="/ingredients">Ingredients</a><a href="/track-your-order">Track Order</a><a href="/return-or-exchange">Return/Exchange</a></div><div><h4>ABOUT US</h4><a href="/about-us">About Us</a><a href="/contact-us">Contact Us</a><a href="/blogs">Blogs</a><a href="/admin">Login</a></div><div><h4>OUR POLICIES</h4><a href="/policies/privacy-policy">Privacy Policy</a><a href="/policies/refund-policy">Refund Policy</a><a href="/policies/shipping-policy">Shipping Policy</a><a href="/policies/terms-of-service">Terms of Service</a><a href="/policies/return-policy">Return Policy</a></div><div className="copyright">Copyright © {new Date().getFullYear()} DrVeda All Rights Reserved.</div></footer>
  </>;
}
