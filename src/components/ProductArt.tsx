import type { Product } from "@/lib/types";

const palettes = [
  ["#f1a51c", "#fff3d4"], ["#e16e38", "#fff0e7"], ["#487cc4", "#eaf3ff"],
  ["#55a778", "#ebf7ef"], ["#df6988", "#fff0f4"], ["#7359aa", "#f0edff"],
];

function colorFor(value: string) {
  return [...value].reduce((sum, char) => sum + char.charCodeAt(0), 0) % palettes.length;
}

export default function ProductArt({ product, view = 0 }: { product: Product; view?: number }) {
  const [accent, background] = palettes[(colorFor(product.slug) + view) % palettes.length];
  const packageType = /scrub|mousse|wash/i.test(product.name) ? "jar"
    : /serum|peel/i.test(product.name) ? "serum" : "rollon";
  return (
    <div className={`product-art art-view-${view % 5} art-${packageType}`} style={{ "--accent": accent, "--art-bg": background } as React.CSSProperties}>
      <div className="art-glow" />
      {packageType === "jar" ? (
        <div className="jar-pack">
          <div className="jar-lid" /><div className="jar-label"><span>DrVeda</span><strong>{product.name}</strong><small>CARE • NATURE • YOU</small></div>
        </div>
      ) : (
        <div className={`bottle-pack package-${packageType}`}>
          <div className="bottle-cap" /><div className="bottle-neck" />
          <div className="bottle-body"><span>DrVeda</span><strong>{product.name}</strong><small>BOTANICAL CARE</small><i /></div>
        </div>
      )}
      <span className="art-shadow" />
      <span className="art-caption">DRVEDA · {product.category.toUpperCase()}</span>
    </div>
  );
}
