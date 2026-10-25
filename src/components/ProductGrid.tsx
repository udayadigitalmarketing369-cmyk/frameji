"use client";

import React from "react";
import ProductCard from "./ProductCard";
import styles from "./ProductGrid.module.css";
import { Product } from "@/data/products";

interface ProductGridProps {
  products?: Product[];
}

export default function ProductGrid({ products }: ProductGridProps) {
  const displayProducts = products || [];
  return (
    <div className={styles.gridContainer}>
      <div className={styles.grid}>
        {displayProducts.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </div>
  );
}
