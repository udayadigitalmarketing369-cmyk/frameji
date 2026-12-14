"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, ShoppingCart, Plus, Minus } from "lucide-react";
import styles from "./ProductCard.module.css";
import { Product } from "@/data/products";
import { useCart } from "@/context/CartContext";
import {
  ACTIVE_PRODUCT_CARD_HOVER_STYLE,
  ProductCardHoverStyle,
  getProductCardHoverClass,
  normalizeProductCardHoverStyle,
} from "@/config/cardStyles";

interface ProductCardProps {
  product: Product;
  hoverStyle?: ProductCardHoverStyle;
}

export default function ProductCard({ product, hoverStyle }: ProductCardProps) {
  const router = useRouter();
  const { cartItems, addToCart, updateQuantity, isFavourite, toggleFavourite } = useCart();
  const liked = isFavourite(product.id) || product.isLiked || false;

  // Optional URL search param override for instant browser testing (?cardHover=slide-vertical, etc.)
  const [urlHoverStyle, setUrlHoverStyle] = useState<ProductCardHoverStyle | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const param = new URLSearchParams(window.location.search).get("cardHover");
      if (param) {
        setUrlHoverStyle(normalizeProductCardHoverStyle(param));
      }
    }
  }, []);

  const effectiveHoverStyle = urlHoverStyle || normalizeProductCardHoverStyle(hoverStyle || ACTIVE_PRODUCT_CARD_HOVER_STYLE);
  const hoverClass = styles[getProductCardHoverClass(effectiveHoverStyle)] || "";

  const defaultVariant = product.variants?.[0];
  const variantId = defaultVariant?.id || product.id;
  const size = defaultVariant?.sizes?.[0] || product.sizes?.[0] || "Standard";
  const color = defaultVariant?.colors?.[0] || product.colors?.[0] || "";

  // Get current quantity of the default variant / product from the cart
  const cartItem = cartItems.find(
    (i) => i.id === variantId || i.variantId === variantId || i.productId === product.id
  );
  const quantity = cartItem ? cartItem.quantity : 0;

  const handleIncrement = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (quantity === 0) {
      if (
        (product.photoRequirement && product.photoRequirement.minPhotos > 0) ||
        (product.customerInputSchema && Object.keys(product.customerInputSchema).length > 0)
      ) {
        router.push(`/product/${product.id}`);
        return;
      }
      addToCart({
        id: variantId,
        variantId,
        productId: product.id,
        name: product.name,
        price: defaultVariant?.price || product.price,
        numericPrice: defaultVariant?.numericPrice || product.numericPrice,
        image: defaultVariant?.image || product.image || "",
        size,
        color
      });
    } else {
      updateQuantity(variantId, size, color, quantity + 1);
    }
  };

  const handleDecrement = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (quantity > 0) {
      updateQuantity(variantId, size, color, quantity - 1);
    }
  };

  const handleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    await toggleFavourite(product.id, variantId, product.name);
  };

  const handleNavigate = (e: React.MouseEvent) => {
    e.preventDefault();
    const doc = document as any;
    if (doc.startViewTransition) {
      doc.startViewTransition(() => {
        router.push(`/product/${product.id}`);
      });
    } else {
      router.push(`/product/${product.id}`);
    }
  };

  return (
    <div className={`${styles.card} ${hoverClass}`}>
      <Link 
        href={`/product/${product.id}`} 
        className={styles.cardLink}
        onClick={handleNavigate}
      >
        <div className={styles.imageWrapper}>
          {product.image ? (
            <Image
              src={product.image}
              alt={product.name}
              width={180}
              height={190}
              className={styles.productImage}
              style={{
                viewTransitionName: `product-image-${product.id}`,
              } as React.CSSProperties}
              priority
            />
          ) : (
            <div className={styles.imagePlaceholder}>!</div>
          )}
        </div>
        <div className={styles.details}>
          <div className={styles.info}>
            <h3 className={styles.title}>{product.name}</h3>
            <p className={styles.subtitle}>{product.subtitle}</p>
            <div className={styles.priceRow}>
              <span className={styles.price}>{product.price}</span>
              {product.compareAtPrice && (
                <span className={styles.comparePrice}>{product.compareAtPrice}</span>
              )}
            </div>
          </div>
        </div>
      </Link>
      
      {/* Floating Like Action */}
      <button
        className={`${styles.likeButton} ${liked ? styles.liked : ""}`}
        onClick={handleLike}
        aria-label={liked ? "Unlike product" : "Like product"}
      >
        <Heart
          size={14}
          className={styles.heartIcon}
          fill={liked ? "var(--like-active)" : "none"}
          stroke={liked ? "var(--like-active)" : "currentColor"}
          strokeWidth={2}
        />
      </button>

      {/* Floating Cart Action */}
      <div className={styles.cartActionWrapper}>
        <div className={`${styles.cartWrapper} ${quantity > 0 ? styles.expanded : ""}`}>
          <button
            className={styles.cartButton}
            onClick={handleIncrement}
            aria-label="Add to cart"
            style={{
              opacity: quantity === 0 ? 1 : 0,
              pointerEvents: quantity === 0 ? "auto" : "none",
              transform: quantity === 0 ? "scale(1)" : "scale(0.7)",
            }}
          >
            <ShoppingCart size={15} className={styles.cartIcon} strokeWidth={2.5} />
          </button>
          
          <div
            className={styles.quantitySelector}
            style={{
              opacity: quantity > 0 ? 1 : 0,
              pointerEvents: quantity > 0 ? "auto" : "none",
              transform: quantity > 0 ? "scale(1)" : "scale(0.8)",
            }}
          >
            <button
              className={styles.qtyButton}
              onClick={handleDecrement}
              aria-label="Decrease quantity"
            >
              <Minus size={11} strokeWidth={2.5} />
            </button>
            <span className={styles.quantityText}>{quantity}</span>
            <button
              className={styles.qtyButton}
              onClick={handleIncrement}
              aria-label="Increase quantity"
            >
              <Plus size={11} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
