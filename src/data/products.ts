export interface ProductVariant {
  id: string;
  name: string;
  price: string;
  numericPrice: number;
  sizes: string[];
  colors: string[];
  image?: string;
  sku?: string;
  packSize?: number;
}

export interface ProductBrand {
  id?: string;
  code?: string;
  name?: string;
  logoUrl?: string;
}

export interface ProductAttributes {
  emoji?: string;
  is_gluten_free?: boolean;
  is_organic?: boolean;
  is_vegan?: boolean;
  origin?: string;
  shelf_life?: string;
  storage_temp?: string;
  [key: string]: any;
}

export interface Product {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  price: string;
  numericPrice: number;
  image: string;
  isLiked?: boolean;
  rating: number;
  reviewsCount: number;
  colors: string[];
  sizes: string[];
  limited?: boolean;
  category?: string;
  images?: string[];
  variants?: ProductVariant[];
  code?: string;
  slug?: string;
  brand?: ProductBrand;
  attributes?: ProductAttributes;
}

export const PRODUCTS: Product[] = [];
