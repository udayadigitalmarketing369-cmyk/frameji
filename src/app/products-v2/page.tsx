"use client";

import React, { useState, useEffect } from "react";
import MobileContainer from "@/components/MobileContainer";
import ProductDetailsHeader from "@/components/ProductDetailsHeader";
import ProductCard from "@/components/ProductCard";
import BottomNav from "@/components/BottomNav";
import { Product } from "@/data/products";
import { getProducts, getCategories } from "@/services/saleor";
import { Search, SlidersHorizontal, X, Loader2 } from "lucide-react";
import { CURRENCY_SYMBOL } from "@/utils/currency";
import { trackSearch } from "@/utils/metaPixel";
import styles from "./page.module.css";

const PRICE_RANGES = [
  { id: "all", label: "All Prices" },
  { id: "under-1000", label: `Under ${CURRENCY_SYMBOL}1,000` },
  { id: "1000-2000", label: `${CURRENCY_SYMBOL}1,000 - ${CURRENCY_SYMBOL}2,000` },
  { id: "over-2000", label: `Over ${CURRENCY_SYMBOL}2,000` },
];

export default function ProductsV2Page() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedSize, setSelectedSize] = useState("All");
  const [selectedPriceRange, setSelectedPriceRange] = useState("all");
  const [minPrice, setMinPrice] = useState<number>(0);
  const [maxPrice, setMaxPrice] = useState<number>(50);
  const [maxCatalogPrice, setMaxCatalogPrice] = useState<number>(50);
  const [showFilterPanel, setShowFilterPanel] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<{ id: string; rawId?: string; name: string; emoji: string }[]>([]);
  const [sizes, setSizes] = useState<string[]>(["All"]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const cat = params.get("category");
      if (cat) {
        setSelectedCategory(cat);
      }
    }

    async function loadData() {
      try {
        const [fetchedProducts, fetchedCategories] = await Promise.all([
          getProducts(50),
          getCategories(50),
        ]);
        setProducts(fetchedProducts);

        // Calculate max price from products
        if (fetchedProducts.length > 0) {
          const highestPrice = Math.max(...fetchedProducts.map((p) => p.numericPrice));
          const ceiling = Math.ceil(highestPrice || 50);
          setMaxCatalogPrice(ceiling);
          setMaxPrice(ceiling);
        }

        // Derive dynamic categories from API
        if (fetchedCategories && fetchedCategories.length > 0) {
          setCategories([
            { id: "all", name: "All", emoji: "🛍️" },
            ...fetchedCategories.map((c) => ({
              id: c.slug,
              rawId: c.id,
              name: c.name,
              emoji: c.emoji || "🛍️",
            })),
          ]);
        }

        // Derive dynamic sizes/packSizes from fetched API products
        const uniqueSizes = Array.from(
          new Set(fetchedProducts.flatMap((p) => p.sizes || []))
        ).filter(Boolean);
        setSizes(["All", ...uniqueSizes]);
      } catch (err) {
        console.error("Failed to load products/categories in ProductsV2:", err);
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) return;
    const t = setTimeout(() => trackSearch(q), 600);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const handlePricePreset = (presetId: string) => {
    setSelectedPriceRange(presetId);
    if (presetId === "all") {
      setMinPrice(0);
      setMaxPrice(maxCatalogPrice);
    } else if (presetId === "under-1000") {
      setMinPrice(0);
      setMaxPrice(1000);
    } else if (presetId === "1000-2000") {
      setMinPrice(1000);
      setMaxPrice(2000);
    } else if (presetId === "over-2000") {
      setMinPrice(2000);
      setMaxPrice(maxCatalogPrice);
    }
  };

  const handleMinPriceChange = (val: number) => {
    const clamped = Math.max(0, Math.min(val, maxPrice));
    setMinPrice(clamped);
    setSelectedPriceRange("custom");
  };

  const handleMaxPriceChange = (val: number) => {
    const clamped = Math.max(minPrice, Math.min(val, maxCatalogPrice));
    setMaxPrice(clamped);
    setSelectedPriceRange("custom");
  };

  const matchedCatV2 =
    selectedCategory === "all"
      ? null
      : categories.find(
          (c) =>
            c.id.toLowerCase() === selectedCategory.toLowerCase() ||
            c.rawId === selectedCategory ||
            c.name.toLowerCase() === selectedCategory.toLowerCase()
        );

  const filteredProducts = products.filter((product) => {
    const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase());
    const targetId = matchedCatV2?.rawId || selectedCategory;
    const matchesCategory =
      selectedCategory === "all" ||
      product.category === targetId ||
      product.category?.toLowerCase() === selectedCategory.toLowerCase() ||
      product.categories?.includes(targetId) ||
      product.categories?.includes(selectedCategory);
    const matchesSize = selectedSize === "All" || product.sizes.includes(selectedSize);
    const matchesPrice = product.numericPrice >= minPrice && product.numericPrice <= maxPrice;

    return matchesSearch && matchesCategory && matchesSize && matchesPrice;
  });

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedCategory("all");
    setSelectedSize("All");
    setSelectedPriceRange("all");
    setMinPrice(0);
    setMaxPrice(maxCatalogPrice);
  };

  return (
    <MobileContainer>
      <ProductDetailsHeader title="Catalog Explorer" />

      <main className={styles.mainContent}>
        {/* Search bar row */}
        <div className={styles.searchRow}>
          <div className={styles.searchContainer}>
            <Search size={18} className={styles.searchIcon} strokeWidth={2.5} />
            <input
              type="text"
              placeholder="Search catalog..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={styles.searchInput}
            />
          </div>
          <button
            onClick={() => setShowFilterPanel(!showFilterPanel)}
            className={`${styles.filterToggle} ${showFilterPanel ? styles.filterActive : ""}`}
            aria-label="Toggle filters panel"
          >
            <SlidersHorizontal size={18} strokeWidth={2.5} />
          </button>
        </div>

        {/* Collapsible filter container */}
        {showFilterPanel && (
          <div className={styles.filterPanel}>
            {/* Categories filter */}
            <div className={styles.filterSection}>
              <h4 className={styles.filterLabel}>Category</h4>
              <div className={`${styles.horizontalSlider} no-scrollbar`}>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`${styles.pill} ${selectedCategory === cat.id ? styles.pillActive : styles.pillInactive}`}
                    type="button"
                  >
                    <span className={styles.pillEmoji}>{cat.emoji}</span>
                    <span>{cat.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Size filters */}
            <div className={styles.filterSection}>
              <h4 className={styles.filterLabel}>Size</h4>
              <div className={styles.sizesRow}>
                {sizes.map((sz) => (
                  <button
                    key={sz}
                    onClick={() => setSelectedSize(sz)}
                    className={`${styles.sizeBtn} ${selectedSize === sz ? styles.sizeActive : styles.sizeInactive}`}
                    type="button"
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            {/* Price filters */}
            <div className={styles.filterSection}>
              <h4 className={styles.filterLabel}>Price Range</h4>
              
              {/* Presets */}
              <div className={styles.priceRow}>
                {PRICE_RANGES.map((pr) => (
                  <button
                    key={pr.id}
                    onClick={() => handlePricePreset(pr.id)}
                    className={`${styles.priceBtn} ${selectedPriceRange === pr.id ? styles.priceActive : styles.priceInactive}`}
                    type="button"
                  >
                    {pr.label}
                  </button>
                ))}
              </div>

              {/* From & To Numeric Inputs + Dual Sliders */}
              <div className={styles.priceRangeContainer}>
                {/* Numeric Inputs */}
                <div className={styles.priceInputsRow}>
                  <div className={styles.priceInputGroup}>
                    <label className={styles.priceInputLabel}>From</label>
                    <div className={styles.priceInputWrapper}>
                      <span className={styles.currencySymbol}>{CURRENCY_SYMBOL}</span>
                      <input
                        type="number"
                        min={0}
                        max={maxPrice}
                        step={0.5}
                        value={minPrice}
                        onChange={(e) => handleMinPriceChange(parseFloat(e.target.value) || 0)}
                        className={styles.priceNumberInput}
                      />
                    </div>
                  </div>

                  <span className={styles.priceDash}>–</span>

                  <div className={styles.priceInputGroup}>
                    <label className={styles.priceInputLabel}>To</label>
                    <div className={styles.priceInputWrapper}>
                      <span className={styles.currencySymbol}>{CURRENCY_SYMBOL}</span>
                      <input
                        type="number"
                        min={minPrice}
                        max={maxCatalogPrice}
                        step={0.5}
                        value={maxPrice}
                        onChange={(e) => handleMaxPriceChange(parseFloat(e.target.value) || 0)}
                        className={styles.priceNumberInput}
                      />
                    </div>
                  </div>
                </div>

                {/* Single Slider with Two Points */}
                <div className={styles.dualSliderWrapper}>
                  <div className={styles.dualSliderTrackContainer}>
                    <div className={styles.dualSliderTrack} />
                    <div
                      className={styles.dualSliderRange}
                      style={{
                        left: `${(minPrice / (maxCatalogPrice || 1)) * 100}%`,
                        width: `${(((maxPrice - minPrice)) / (maxCatalogPrice || 1)) * 100}%`,
                      }}
                    />
                    <input
                      type="range"
                      min={0}
                      max={maxCatalogPrice}
                      step={0.5}
                      value={minPrice}
                      onChange={(e) => handleMinPriceChange(parseFloat(e.target.value))}
                      className={styles.dualRangeInput}
                      style={{ zIndex: minPrice > maxCatalogPrice - 10 ? 5 : 3 }}
                    />
                    <input
                      type="range"
                      min={0}
                      max={maxCatalogPrice}
                      step={0.5}
                      value={maxPrice}
                      onChange={(e) => handleMaxPriceChange(parseFloat(e.target.value))}
                      className={styles.dualRangeInput}
                      style={{ zIndex: 4 }}
                    />
                  </div>
                  <div className={styles.sliderReadoutRow}>
                    <span>Min: <strong>{CURRENCY_SYMBOL}{minPrice.toFixed(2)}</strong></span>
                    <span>Max: <strong>{CURRENCY_SYMBOL}{maxPrice.toFixed(2)}</strong></span>
                  </div>
                </div>
              </div>
            </div>

            {/* Reset Action */}
            {(selectedCategory !== "all" || selectedSize !== "All" || selectedPriceRange !== "all" || searchQuery !== "" || minPrice > 0 || maxPrice < maxCatalogPrice) && (
              <button onClick={resetFilters} className={styles.resetButton} type="button">
                Clear Filters <X size={12} strokeWidth={3} style={{ marginLeft: 6 }} />
              </button>
            )}
          </div>
        )}

        {/* Feedback metadata */}
        <div className={styles.resultsInfo}>
          <span className={styles.resultsText}>
            Showing {filteredProducts.length} {filteredProducts.length === 1 ? "result" : "results"}
          </span>
        </div>

        {/* Dynamic products list grid */}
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
            <p className={styles.emptyText}>No products match selected filters.</p>
            <button onClick={resetFilters} className={styles.emptyResetBtn}>
              Reset filters
            </button>
          </div>
        )}
      </main>

      <BottomNav />
    </MobileContainer>
  );
}
