export interface FallbackFavourite {
  id: string;
  tenant_id?: string;
  customer_id?: string;
  session_id?: string;
  product_id: string;
  variant_id?: string;
  product_name: string;
  variant_title?: string;
  unit_price_minor: number;
  unit_price: number;
  currency: string;
  image_url: string;
  is_in_stock: boolean;
  stock_quantity: number;
  desired_quantity: number;
  created_at: string;
}

// Global in-memory storage fallback persisted across Next.js dev module re-evaluations
const globalStore: Map<string, FallbackFavourite[]> =
  (globalThis as any).__favouritesStore || new Map<string, FallbackFavourite[]>();
(globalThis as any).__favouritesStore = globalStore;

export function getFallbackFavourites(key: string): FallbackFavourite[] {
  if (!globalStore.has(key)) {
    globalStore.set(key, []);
  }
  return globalStore.get(key) || [];
}

export function saveFallbackFavourites(key: string, items: FallbackFavourite[]): void {
  globalStore.set(key, items);
}

// Helper to remove item by favourite ID across ALL keys
export function removeFallbackFavouriteById(id: string): boolean {
  let removed = false;
  for (const [key, items] of globalStore.entries()) {
    const filtered = items.filter((it: FallbackFavourite) => it.id !== id);
    if (filtered.length !== items.length) {
      globalStore.set(key, filtered);
      removed = true;
    }
  }
  return removed;
}

// Helper to remove item by product ID across ALL keys
export function removeFallbackFavouriteByProductId(productId: string): boolean {
  let removed = false;
  for (const [key, items] of globalStore.entries()) {
    const filtered = items.filter((it: FallbackFavourite) => it.product_id !== productId);
    if (filtered.length !== items.length) {
      globalStore.set(key, filtered);
      removed = true;
    }
  }
  return removed;
}
