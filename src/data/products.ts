import productsJson from "./products.json";
import categoriesJson from "./categories.json";

export interface ProductVariant {
  id: string;
  name: string;
  price: string;
  numericPrice: number;
  compareAtPrice?: string;
  numericCompareAtPrice?: number;
  sizes: string[];
  colors: string[];
  image?: string;
  sku?: string;
  packSize?: number;
}

export interface CustomerInputFieldSchema {
  type: "text" | "image" | "video" | "file" | string;
  label: string;
  required?: boolean;
  max_length?: number;
  max_upload_size_mb?: number;
  allowed_extensions?: string[];
}

export interface ProductBrand {
  id?: string;
  code?: string;
  name?: string;
  logoUrl?: string;
}

export interface ProductAttributes {
  emoji?: string;
  origin?: string;
  [key: string]: any;
}

export interface PhotoRequirement {
  mode: "single" | "multiple";
  minPhotos: number;
  maxPhotos: number;
  maxFileSizeMB: number;
  acceptedFormats: string[];
  label: string;
  fieldKeys?: string[];
}

export interface Product {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  price: string;
  numericPrice: number;
  compareAtPrice?: string;
  numericCompareAtPrice?: number;
  image: string;
  isLiked?: boolean;
  rating: number;
  reviewsCount: number;
  colors: string[];
  sizes: string[];
  limited?: boolean;
  category?: string;
  categories?: string[];
  frameType?: "single" | "collage";
  photoRequirement?: PhotoRequirement;
  images?: string[];
  variants?: ProductVariant[];
  code?: string;
  slug?: string;
  brand?: ProductBrand;
  attributes?: ProductAttributes;
  customerInputSchema?: Record<string, CustomerInputFieldSchema>;
}

export interface LocalCategory {
  id: string;
  name: string;
  slug: string;
  emoji: string;
  status?: string;
}

export const LOCAL_CATEGORIES: LocalCategory[] = categoriesJson as LocalCategory[];

export const PRODUCTS: Product[] = (productsJson as any[]).map((item) => {
  const firstVariant = item.variants?.[0];
  return {
    id: item.id,
    code: item.code,
    name: item.name,
    slug: item.slug,
    subtitle: item.subtitle,
    description: item.description,
    price: firstVariant?.price || item.price || "₹0.00",
    numericPrice: firstVariant?.numericPrice ?? item.numericPrice ?? 0,
    image: item.image || firstVariant?.image || "",
    rating: item.rating ?? 4.8,
    reviewsCount: item.reviewsCount ?? 0,
    colors: item.colors || [],
    sizes: item.sizes || [],
    limited: Boolean(item.limited),
    category: item.category,
    categories: item.categories || [],
    frameType: item.frameType || "single",
    photoRequirement: item.photoRequirement,
    images: item.images || [],
    variants: item.variants || [],
  };
});
