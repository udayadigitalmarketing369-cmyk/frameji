"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Plus, Minus, Zap } from "lucide-react";
import FavoriteButton from "./FavoriteButton";
import DetailsAddToCart from "./DetailsAddToCart";
import PhotoUploader, { UploadedPhoto } from "./PhotoUploader";
import CustomerInputsSection, {
  CustomerMediaValue,
  mediaValuesToUploadedPhotos,
} from "./CustomerInputsSection";
import { Product, ProductVariant, PhotoRequirement } from "@/data/products";
import { useCart } from "@/context/CartContext";
import { useToast } from "@/context/ToastContext";
import { trackViewContent } from "@/utils/metaPixel";
import layoutStyles from "@/app/product/[id]/page.module.css";
import styles from "./ProductInteractiveSection.module.css";

interface ProductInteractiveSectionProps {
  product: Product;
}

export default function ProductInteractiveSection({ product }: ProductInteractiveSectionProps) {
  const router = useRouter();
  const { cartItems, updateQuantity } = useCart();
  const { showToast } = useToast();

  useEffect(() => {
    trackViewContent({
      id: product.id,
      name: product.name,
      category: product.category,
      price: product.numericPrice,
    });
  }, [product.id, product.name, product.category, product.numericPrice]);
  

  const addedVariantsInCart = cartItems.filter(
    (item) => item.productId === product.id || item.name === product.name
  );

  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [activeImage, setActiveImage] = useState<string>(product.image);
  const [selectedSize, setSelectedSize] = useState<string>("");
  const [selectedColor, setSelectedColor] = useState<string>("");
  const [displayPrice, setDisplayPrice] = useState<string>(product.price);
  const [uploadedPhotos, setUploadedPhotos] = useState<UploadedPhoto[]>([]);
  const [textInputs, setTextInputs] = useState<Record<string, string>>({});
  const [mediaInputs, setMediaInputs] = useState<Record<string, CustomerMediaValue>>({});

  const hasCustomerSchema =
    Boolean(product.customerInputSchema) &&
    Object.keys(product.customerInputSchema || {}).length > 0;

  const customerInputs: Record<string, string> = {};
  if (hasCustomerSchema) {
    for (const [k, v] of Object.entries(textInputs)) {
      if (v.trim()) customerInputs[k] = v.trim();
    }
    for (const [k, m] of Object.entries(mediaInputs)) {
      if (m) customerInputs[k] = m.fileUrl || m.name;
    }
  } else {
    uploadedPhotos.forEach((p, idx) => {
      customerInputs[p.fieldKey || `item_${idx + 1}`] = p.fileUrl || p.name;
    });
  }

  const effectiveUploadedPhotos = hasCustomerSchema
    ? mediaValuesToUploadedPhotos(mediaInputs)
    : uploadedPhotos;

  const handleBuyNow = () => {
    if (hasCustomerSchema && product.customerInputSchema) {
      for (const [key, cfg] of Object.entries(product.customerInputSchema)) {
        if (cfg?.required && !customerInputs[key]?.trim()) {
          showToast(`Please provide "${cfg.label || key}" before proceeding.`, "warning");
          return;
        }
      }
    } else if (product.photoRequirement && product.photoRequirement.minPhotos > 0) {
      if (effectiveUploadedPhotos.length < product.photoRequirement.minPhotos) {
        showToast(
          `Please upload at least ${product.photoRequirement.minPhotos} photo(s) before proceeding.`,
          "warning"
        );
        return;
      }
    }

    const buyNowPayload = {
      id: selectedVariant?.id || product.id,
      productId: product.id,
      variantId: selectedVariant?.id || product.id,
      name: product.name,
      subtitle: product.subtitle,
      price: selectedVariant?.price || product.price,
      numericPrice: selectedVariant?.numericPrice || product.numericPrice,
      compareAtPrice: selectedVariant?.compareAtPrice || product.compareAtPrice,
      image: selectedVariant?.image || product.image || "",
      size: selectedSize || "Standard",
      color: selectedColor || "",
      quantity: 1,
      customerInputs,
      uploadedPhotos: effectiveUploadedPhotos,
    };

    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem("frameji_buy_now_item", JSON.stringify(buyNowPayload));
      } catch {
        // Ignore quota error if base64 image is huge; strip dataUrl
        const stripped = {
          ...buyNowPayload,
          uploadedPhotos: effectiveUploadedPhotos.map((p) => ({ ...p, dataUrl: "" })),
        };
        sessionStorage.setItem("frameji_buy_now_item", JSON.stringify(stripped));
      }
    }
    router.push(`/buy-now/${encodeURIComponent(product.slug || product.id)}`);
  };

  const photoRequirement: PhotoRequirement = product.photoRequirement || {
    mode: product.frameType === "collage" ? "multiple" : "single",
    minPhotos: 1,
    maxPhotos: product.frameType === "collage" ? 6 : 1,
    maxFileSizeMB: 2,
    acceptedFormats: ["image/jpeg", "image/png", "image/webp"],
    label:
      product.frameType === "collage"
        ? "Upload multiple photos (max 2MB each)"
        : "Upload 1 photo (max 2MB)",
  };

  // Initialize selected options based on variants
  useEffect(() => {
    if (product.image) {
      setActiveImage(product.image);
    }
    if (product.variants && product.variants.length > 0) {
      // Find the first variant that has sizes or colors
      const firstVariant = product.variants[0];
      setSelectedVariant(firstVariant);
      setDisplayPrice(firstVariant.price);
      if (!product.image && firstVariant.image) {
        setActiveImage(firstVariant.image);
      }

      // Collect initial size/color from the first variant
      const initialSize = firstVariant.sizes[0] || product.sizes[0] || "";
      const initialColor = firstVariant.colors[0] || product.colors[0] || "";
      setSelectedSize(initialSize);
      setSelectedColor(initialColor);
    } else {
      setSelectedSize(product.sizes[0] || "");
      setSelectedColor(product.colors[0] || "");
    }
  }, [product]);

  // Update selected variant when size or color changes
  useEffect(() => {
    if (!product.variants || product.variants.length === 0) return;

    // Attempt to match size AND color
    let match = product.variants.find((v) => {
      const matchesSize = selectedSize ? v.sizes.includes(selectedSize) : true;
      const matchesColor = selectedColor ? v.colors.includes(selectedColor) : true;
      return matchesSize && matchesColor;
    });

    // Fallback 1: match size only
    if (!match && selectedSize) {
      match = product.variants.find((v) => v.sizes.includes(selectedSize));
    }

    // Fallback 2: match color only
    if (!match && selectedColor) {
      match = product.variants.find((v) => v.colors.includes(selectedColor));
    }

    if (match) {
      setSelectedVariant(match);
      setDisplayPrice(match.price);
      if (match.image) {
        setActiveImage(match.image);
      }
    }
  }, [selectedSize, selectedColor, product.variants]);

  const fullStarsCount = Math.floor(product.rating);

  return (
    <main className={layoutStyles.mainContent}>
      {/* Left Column - Product Image & Gallery */}
      <div className={layoutStyles.imageBlock}>
        <div className={layoutStyles.imageCard}>
          {activeImage ? (
            <Image
              src={activeImage}
              alt={product.name}
              width={400}
              height={420}
              className={layoutStyles.productImage}
              style={{
                viewTransitionName: `product-image-${product.id}`,
              } as React.CSSProperties}
              priority
            />
          ) : (
            <div style={{
              width: "100%",
              height: "100%",
              backgroundColor: "var(--input-bg)",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              fontSize: "96px",
              fontWeight: 700,
              color: "var(--text-secondary)",
              userSelect: "none"
            }}>!</div>
          )}
          {product.limited && (
            <span className={layoutStyles.limitedBadge}>LIMITED</span>
          )}
          <FavoriteButton
            isLiked={product.isLiked}
            productId={product.id}
            variantId={selectedVariant?.id}
            productName={product.name}
          />
        </div>

        {/* Thumbnail Image Gallery */}
        {product.images && product.images.length > 1 && (
          <div className={styles.gallery}>
            {product.images.map((imgUrl, index) => {
              const isActive = activeImage === imgUrl;
              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => setActiveImage(imgUrl)}
                  className={`${styles.thumbnailWrapper} ${isActive ? styles.activeThumbnail : ""}`}
                  aria-label={`View image ${index + 1}`}
                >
                  <Image
                    src={imgUrl}
                    alt={`${product.name} gallery image ${index + 1}`}
                    width={70}
                    height={70}
                    className={styles.thumbnail}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right Column - Product Details & Selectors */}
      <div className={layoutStyles.infoBlock}>
        <div className={layoutStyles.titlePriceRow}>
          <div>
            <h1 className={layoutStyles.title}>{product.name}</h1>
            {selectedVariant && selectedVariant.name !== product.name && (
              <span className={styles.variantLabel}>
                Variant: {selectedVariant.name}
              </span>
            )}
          </div>
          <div className={layoutStyles.priceGroup}>
            <span className={layoutStyles.price}>{displayPrice}</span>
            {(selectedVariant?.compareAtPrice || product.compareAtPrice) && (
              <span className={layoutStyles.comparePrice}>
                {selectedVariant?.compareAtPrice || product.compareAtPrice}
              </span>
            )}
          </div>
        </div>

        <p className={layoutStyles.description}>{product.description}</p>

        {/* Dynamic Selectors Row */}
        <div className={layoutStyles.optionsRow}>
          {/* Colors Selector */}
          {product.colors && product.colors.length > 0 && (
            <div className={layoutStyles.optionSection}>
              <h4 className={layoutStyles.optionLabel}>Color</h4>
              <div className={styles.colorsRow}>
                {product.colors.map((color) => {
                  const isActive = selectedColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setSelectedColor(color)}
                      className={`${styles.colorCircle} ${isActive ? styles.colorCircleActive : ""}`}
                      aria-label={`Select color ${color}`}
                    >
                      <span
                        className={styles.innerColor}
                        style={{ backgroundColor: color }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sizes Selector */}
          {product.sizes && product.sizes.length > 0 && (
            <div className={layoutStyles.optionSection}>
              <h4 className={layoutStyles.optionLabel}>Frame Size</h4>
              <div className={styles.sizesRow}>
                {product.sizes.map((size) => {
                  const isActive = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setSelectedSize(size)}
                      className={`${styles.sizePill} ${isActive ? styles.sizePillActive : styles.sizePillInactive}`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Dynamic Customer Inputs (from product.customer_input_schema) */}
        {hasCustomerSchema && product.customerInputSchema ? (
          <CustomerInputsSection
            productId={product.id}
            schema={product.customerInputSchema}
            textValues={textInputs}
            mediaValues={mediaInputs}
            onTextChange={(key, val) =>
              setTextInputs((prev) => ({ ...prev, [key]: val }))
            }
            onMediaChange={(key, val) =>
              setMediaInputs((prev) => {
                const next = { ...prev };
                if (val) {
                  next[key] = val;
                } else {
                  delete next[key];
                }
                return next;
              })
            }
          />
        ) : product.photoRequirement ? (
          <PhotoUploader
            productId={product.id}
            frameType={product.frameType}
            requirement={photoRequirement}
            photos={uploadedPhotos}
            onChange={setUploadedPhotos}
          />
        ) : null}

        {/* Add to Cart & Buy Now Actions */}
        <div className={layoutStyles.actionContainer}>
          <div style={{ flex: 1 }}>
            <DetailsAddToCart
              id={product.id}
              variantId={selectedVariant?.id || product.id}
              name={product.name}
              price={selectedVariant?.price || product.price}
              numericPrice={selectedVariant?.numericPrice || product.numericPrice}
              image={selectedVariant?.image || product.image || ""}
              size={selectedSize}
              color={selectedColor}
              uploadedPhotos={effectiveUploadedPhotos}
              minPhotosRequired={hasCustomerSchema ? 0 : product.photoRequirement?.minPhotos || 0}
              customerInputs={customerInputs}
              customerInputSchema={product.customerInputSchema}
            />
          </div>
          <div style={{ flex: 1 }}>
            <button
              type="button"
              className={layoutStyles.buyNowButton}
              onClick={handleBuyNow}
            >
              <Zap size={16} strokeWidth={2.4} />
              <span>Buy Now</span>
            </button>
          </div>
        </div>

        {/* List of Added Variants in Cart */}
        {addedVariantsInCart.length > 0 && (
          <div className={styles.addedVariantsSection}>
            <h4 className={styles.addedVariantsTitle}>Added Variants in Cart</h4>
            <div className={styles.addedVariantsList}>
              {addedVariantsInCart.map((item) => (
                <div key={item.id} className={styles.addedVariantRow}>
                  <div className={styles.addedVariantInfo}>
                    <span className={styles.addedVariantName}>
                      {item.size} {item.color ? `/ ${item.color}` : ""}
                    </span>
                    <span className={styles.addedVariantPrice}>{item.price}</span>
                  </div>

                  <div className={styles.addedVariantQtyControls}>
                    <button
                      className={styles.addedVariantQtyBtn}
                      onClick={() => updateQuantity(item.id, item.size, item.color, item.quantity - 1)}
                      aria-label="Decrease quantity"
                    >
                      <Minus size={12} strokeWidth={2.5} />
                    </button>
                    <span className={styles.addedVariantQtyText}>{item.quantity}</span>
                    <button
                      className={styles.addedVariantQtyBtn}
                      onClick={() => updateQuantity(item.id, item.size, item.color, item.quantity + 1)}
                      aria-label="Increase quantity"
                    >
                      <Plus size={12} strokeWidth={2.5} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
