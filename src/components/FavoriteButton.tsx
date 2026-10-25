"use client";

import React, { useState } from "react";
import { Heart } from "lucide-react";
import { useCart } from "@/context/CartContext";
import styles from "./FavoriteButton.module.css";

interface FavoriteButtonProps {
  isLiked?: boolean;
  productId?: string;
  variantId?: string;
  productName?: string;
  desiredQuantity?: number;
}

export default function FavoriteButton({
  isLiked = false,
  productId,
  variantId,
  productName,
  desiredQuantity = 1,
}: FavoriteButtonProps) {
  const { isFavourite, toggleFavourite } = useCart();
  const [localLiked, setLocalLiked] = useState(isLiked);

  const liked = productId ? isFavourite(productId) : localLiked;

  const handleToggle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();

    if (productId) {
      await toggleFavourite(productId, variantId, productName, desiredQuantity);
    } else {
      setLocalLiked(!localLiked);
    }
  };

  return (
    <button
      className={`${styles.button} ${liked ? styles.liked : ""}`}
      onClick={handleToggle}
      aria-label="Like product"
      type="button"
    >
      <Heart
        size={18}
        className={styles.icon}
        fill={liked ? "var(--like-active)" : "none"}
        stroke={liked ? "var(--like-active)" : "currentColor"}
        strokeWidth={2}
      />
    </button>
  );
}
