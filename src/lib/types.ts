export type ProductImage = {
  id: string;
  product_id: string;
  storage_path: string;
  alt_text: string;
  position: number;
};

export type ProductVariant = {
  id: string;
  product_id: string;
  label: string;
  pack_quantity: number;
  selling_price: number;
  mrp: number | null;
  position: number;
};

export type ProductReview = {
  name: string;
  rating: number;
  title: string;
  comment: string;
};

export type Product = {
  id: string;
  slug: string;
  name: string;
  sku: string;
  category: string;
  mrp: number | null;
  selling_price: number | null;
  discount_percent: number;
  description: string;
  ingredients: string[];
  benefits: string[];
  usage_instructions: string;
  specifications: Record<string, string>;
  inventory: number;
  is_visible: boolean;
  is_featured: boolean;
  is_best_seller: boolean;
  draft: boolean;
  product_images?: ProductImage[];
  product_variants?: ProductVariant[];
  reviews?: ProductReview[];
};

export type CartLine = { product: Product; variant: ProductVariant; quantity: number };

export const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

export const isPurchasable = (product: Product) =>
  isUuid(product.id) && !product.draft && product.is_visible && product.selling_price !== null;

export const formatRupees = (amount: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);
