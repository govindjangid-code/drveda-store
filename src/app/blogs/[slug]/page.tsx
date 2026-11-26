import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { getBlogArticle } from "@/data/blogArticles";
import { brandAssets } from "@/data/brandAssets";

export function generateStaticParams() {
  return [
    { slug: "how-to-get-natural-glowing-skin-at-home" },
    { slug: "what-are-the-best-ways-to-reduce-stress-and-improve-focus" },
    { slug: "top-essential-oils-for-pain-relief-and-inflammation" },
  ];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = getBlogArticle(slug);
  return article ? { title: `${article.title} — DrVeda`, description: article.intro } : {};
}

export default async function BlogArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = getBlogArticle(slug);
  if (!article) notFound();

  const related = brandAssets.blogs.filter((blog) => blog.slug !== slug);

  return <>
    <div className="announcement homepage-announcement"><div className="promo-marquee">YOUR DAILY CARE ROUTINE <b>✦</b> THOUGHTFULLY MADE FOR YOU <b>✦</b></div></div>
    <header className="blog-detail-header">
      <a href="/" className="wordmark">DrVeda<small>CARE BEGINS WITH NATURE</small></a>
      <nav><a href="/collections">OUR COLLECTIONS</a><a href="/blogs">BLOGS</a><a href="/about-us">ABOUT US</a></nav>
      <a className="info-shop-link" href="/collections">SHOP <ArrowRight size={14} /></a>
    </header>
    <main className="blog-detail-page">
      <article>
        <a className="blog-back-link" href="/blogs"><ArrowLeft size={15} /> BACK TO BLOG</a>
        <h1>{article.title}</h1>
        <p className="blog-detail-intro">{article.intro}</p>
        <img className="blog-detail-hero" src={article.image} alt={article.title} />
        <div className="blog-detail-content">
          {article.sections.map((section, index) => {
            if (section.type === "heading") return <h2 key={index}>{section.text}</h2>;
            if (section.type === "list") return <ul key={index}>{section.items.map((item) => <li key={item}>{item}</li>)}</ul>;
            return <p key={index}>{section.text}</p>;
          })}
        </div>
      </article>
      <aside className="blog-related">
        <h2>Related Posts</h2>
        {related.map((blog) => <a key={blog.slug} href={`/blogs/${blog.slug}`}><img src={blog.image} alt={blog.title} /><span><strong>{blog.title}</strong><small>READ MORE</small></span></a>)}
      </aside>
    </main>
  </>;
}
