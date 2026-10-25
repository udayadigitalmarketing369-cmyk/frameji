"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./CategorySlider.module.css";
import { SaleorCategory } from "@/services/saleor";

interface CategorySliderProps {
  categories?: SaleorCategory[];
}

export default function CategorySlider({ categories = [] }: CategorySliderProps) {
  const router = useRouter();
  const [activeCategory, setActiveCategory] = useState(categories[0]?.id || "");

  if (!categories || categories.length === 0) {
    return null;
  }

  const handleCategoryClick = (id: string, slug?: string) => {
    setActiveCategory(id);
    router.push(`/products?category=${encodeURIComponent(slug || id)}`);
  };

  return (
    <div className={styles.sliderContainer}>
      <div className={`${styles.slider} no-scrollbar`}>
        {categories.map((category) => {
          const isActive = category.id === activeCategory;
          return (
            <button
              key={category.id}
              className={`${styles.pill} ${isActive ? styles.activePill : styles.inactivePill}`}
              onClick={() => handleCategoryClick(category.id, category.slug)}
            >
              <span className={styles.emojiCircle}>
                {category.emoji || "📦"}
              </span>
              <span className={styles.name}>{category.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
