"use client";

import React, { useState, useEffect } from "react";
import MobileContainer from "@/components/MobileContainer";
import ProductDetailsHeader from "@/components/ProductDetailsHeader";
import ProductCard from "@/components/ProductCard";
import BottomNav from "@/components/BottomNav";
import { Product } from "@/data/products";
import { getProducts, getCategories, SaleorCategory } from "@/services/saleor";
import { Search, Loader2, X } from "lucide-react";
import { trackSearch } from "@/utils/metaPixel";
import styles from "./page.module.css";

export default function ExploreProductsPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<SaleorCategory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cat: string | null = null;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      cat = params.get("category");
      if (cat) {
        setSelectedCategory(cat);
      }
    }

    async function loadProducts() {
      try {
        const [fetchedProducts, fetchedCategories] = await Promise.all([
          getProducts(50),
          getCategories(50),
        ]);
        setProducts(fetchedProducts);
        setCategories(fetchedCategories);
      } catch (err) {
        console.error("Failed to fetch products:", err);
        setProducts([]);
      } finally {
        setLoading(false);
      }
    }

    loadProducts();
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) return;
    const t = setTimeout(() => trackSearch(q), 600);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const matchedCategory = selectedCategory
    ? categories.find(
        (c) =>
          c.id === selectedCategory ||
          c.slug.toLowerCase() === selectedCategory.toLowerCase() ||
          c.name.toLowerCase() === selectedCategory.toLowerCase()
      )
    : null;

  const filteredProducts = products.filter((product) => {
    const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase());
    if (!selectedCategory) return matchesSearch;

    const targetId = matchedCategory?.id || selectedCategory;
    const targetSlug = matchedCategory?.slug || selectedCategory;
    const matchesCategory =
      product.category === targetId ||
      product.category?.toLowerCase() === targetSlug.toLowerCase() ||
      product.categories?.includes(targetId) ||
      product.categories?.includes(targetSlug);
    return matchesSearch && Boolean(matchesCategory);
  });

  return (
    <MobileContainer>
      <ProductDetailsHeader title="Explore Products" />
      
      <main className={styles.mainContent}>
        {/* Full-width Search Input */}
        <div className={styles.searchContainer}>
          <Search size={20} className={styles.searchIcon} strokeWidth={2} />
          <input
            type="text"
            placeholder="Search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={styles.searchInput}
          />
        </div>

        {/* Active Category Filter Badge */}
        {selectedCategory && (
          <div style={{ display: "flex", gap: "8px", marginBottom: "16px", marginTop: "-4px", flexWrap: "wrap" }}>
            <span style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "6px 14px",
              borderRadius: "16px",
              backgroundColor: "rgba(229, 166, 60, 0.08)",
              border: "1px solid rgba(229, 166, 60, 0.15)",
              fontSize: "12px",
              fontWeight: 600,
              color: "#d48d1e"
            }}>
              Category: {selectedCategory.toUpperCase().replace("-", " ")}
              <button 
                onClick={() => {
                  setSelectedCategory(null);
                  if (typeof window !== "undefined") {
                    window.history.replaceState({}, "", "/products");
                  }
                }} 
                style={{
                  background: "none",
                  border: "none",
                  padding: "0",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  color: "#d48d1e",
                  marginLeft: "2px"
                }}
                type="button"
                aria-label="Remove category filter"
              >
                <X size={14} strokeWidth={2.5} />
              </button>
            </span>
          </div>
        )}

        {/* Loading / Product Grid */}
        {loading ? (
          <div className={styles.loadingState} style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "200px" }}>
            <Loader2 className="animate-spin" size={32} style={{ color: "var(--primary-color, #e5a63c)" }} />
          </div>
        ) : filteredProducts.length > 0 ? (
          <div className={styles.grid}>
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className={styles.emptyState}>
            <p className={styles.emptyText}>No products found matching &quot;{searchQuery || selectedCategory}&quot;</p>
          </div>
        )}
      </main>

      <BottomNav />
    </MobileContainer>
  );
}
