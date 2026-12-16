"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  Truck,
  Sparkles,
  Plus,
  Minus,
  Lock,
  ArrowLeft,
} from "lucide-react";
import { Product } from "@/data/products";
import { useCart } from "@/context/CartContext";
import { useToast } from "@/context/ToastContext";
import { useBranding } from "@/context/BrandingContext";
import { CURRENCY_SYMBOL } from "@/utils/currency";
import {
  generateEventId,
  getMetaAttribution,
  trackAddPaymentInfo,
  trackInitiateCheckout,
  trackPurchase,
  trackViewContent,
} from "@/utils/metaPixel";
import CustomerInputsSection, {
  CustomerMediaValue,
} from "@/components/CustomerInputsSection";
import PhotoUploader, { UploadedPhoto } from "@/components/PhotoUploader";
import styles from "./BuyNowLanding.module.css";

interface BuyNowLandingProps {
  product: Product;
}

export default function BuyNowLanding({ product }: BuyNowLandingProps) {
  const router = useRouter();
  const { user, addresses, selectedAddressId, selectAddress } = useCart();
  const { showToast, showDialog } = useToast();
  const branding = useBranding();

  const [activeImage, setActiveImage] = useState(product.image);
  const [selectedSize, setSelectedSize] = useState(product.sizes?.[0] || "");
  const [selectedColor, setSelectedColor] = useState(product.colors?.[0] || "");
  const [quantity, setQuantity] = useState(1);

  const [textInputs, setTextInputs] = useState<Record<string, string>>({});
  const [mediaInputs, setMediaInputs] = useState<Record<string, CustomerMediaValue>>({});
  const [uploadedPhotos, setUploadedPhotos] = useState<UploadedPhoto[]>([]);

  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [useNewAddress, setUseNewAddress] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const hasCustomerSchema =
    Boolean(product.customerInputSchema) &&
    Object.keys(product.customerInputSchema || {}).length > 0;

  useEffect(() => {
    trackViewContent({
      id: product.id,
      name: product.name,
      category: product.category,
      price: product.numericPrice,
    });
  }, [product.id, product.name, product.category, product.numericPrice]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = sessionStorage.getItem("frameji_buy_now_item");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.productId === product.id) {
            if (parsed.size) setSelectedSize(parsed.size);
            if (parsed.color) setSelectedColor(parsed.color);
            if (parsed.quantity) setQuantity(Number(parsed.quantity) || 1);
            if (parsed.customerInputs && typeof parsed.customerInputs === "object") {
              setTextInputs(parsed.customerInputs);
            }
            if (Array.isArray(parsed.uploadedPhotos)) {
              setUploadedPhotos(parsed.uploadedPhotos);
            }
          }
        }
      } catch {
        // Ignore parse errors
      }
    }
  }, [product.id]);

  useEffect(() => {
    if (user?.phone && !phone) setPhone(user.phone.replace(/^\+91/, ""));
    if (user?.name && !fullName) setFullName(user.name);
  }, [user, phone, fullName]);

  const selectedAddress =
    addresses.find((a) => a.id === selectedAddressId) ||
    addresses.find((a) => a.isDefault) ||
    addresses[0];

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

  const savings =
    product.numericCompareAtPrice && product.numericCompareAtPrice > product.numericPrice
      ? product.numericCompareAtPrice - product.numericPrice
      : 0;
  const discountPct =
    savings > 0 && product.numericCompareAtPrice
      ? Math.round((savings / product.numericCompareAtPrice) * 100)
      : 0;

  const subtotal = product.numericPrice * quantity;

  const handleExpressCheckout = async (e: React.FormEvent) => {
    e.preventDefault();

    if (hasCustomerSchema && product.customerInputSchema) {
      for (const [key, cfg] of Object.entries(product.customerInputSchema)) {
        if (cfg?.required && !customerInputs[key]?.trim()) {
          showToast(`Please provide "${cfg.label || key}" before ordering.`, "warning");
          return;
        }
      }
    } else if (product.photoRequirement && product.photoRequirement.minPhotos > 0) {
      if (uploadedPhotos.length < product.photoRequirement.minPhotos) {
        showToast(
          `Please upload at least ${product.photoRequirement.minPhotos} photo(s) before ordering.`,
          "warning"
        );
        return;
      }
    }

    const cleanedPhone = phone.replace(/\D/g, "");
    if (cleanedPhone.length < 10) {
      showToast("Please enter a valid 10-digit mobile number.", "warning");
      return;
    }
    const formattedPhone = phone.trim().startsWith("+")
      ? phone.trim()
      : `+91${cleanedPhone.slice(-10)}`;

    const usingSavedAddress = Boolean(selectedAddress) && !useNewAddress;
    const shippingAddress =
      usingSavedAddress && selectedAddress
        ? {
            recipient_name: selectedAddress.name || fullName.trim() || "Customer",
            phone: selectedAddress.phone || formattedPhone,
            line1: selectedAddress.street || selectedAddress.streetAddress1 || "",
            city:
              selectedAddress.city ||
              selectedAddress.cityState?.split(",")[0]?.trim() ||
              "",
            state:
              selectedAddress.state ||
              selectedAddress.cityState?.split(",")[1]?.trim() ||
              "",
            postal_code: selectedAddress.postalCode || "000000",
            country: selectedAddress.country || "IN",
          }
        : {
            recipient_name: fullName.trim(),
            phone: formattedPhone,
            line1: line1.trim(),
            city: city.trim(),
            state: stateName.trim(),
            postal_code: postalCode.trim(),
            country: "IN",
          };

    if (
      !shippingAddress.recipient_name ||
      !shippingAddress.line1 ||
      !shippingAddress.city ||
      !shippingAddress.state ||
      !shippingAddress.postal_code
    ) {
      showToast("Please complete all shipping address fields.", "warning");
      return;
    }

    setIsProcessing(true);
    const purchaseEventId = generateEventId("purchase");
    const pixelItems = [
      { id: product.id, quantity, item_price: product.numericPrice },
    ];
    trackInitiateCheckout({ items: pixelItems, value: subtotal });
    try {
      const res = await fetch("/api/checkout/express", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: formattedPhone,
          full_name: shippingAddress.recipient_name,
          shipping_address: shippingAddress,
          items: [
            {
              product_id: product.id,
              quantity,
              customer_inputs: customerInputs,
            },
          ],
          provider: "razorpay",
          tax_amount: "0.00",
          shipping_amount: "0.00",
          discount_amount: "0.00",
          extra_data: {
            ...getMetaAttribution(),
            meta_event_id: purchaseEventId,
          },
        }),
      });

      const orderData = await res.json();
      if (!res.ok || !orderData.success) {
        showToast(orderData.error || "Could not complete express checkout.", "error");
        setIsProcessing(false);
        return;
      }

      trackAddPaymentInfo({ items: pixelItems, value: subtotal });

      const finishOrder = () => {
        if (typeof window !== "undefined") {
          sessionStorage.removeItem("frameji_buy_now_item");
        }
        const targetId = orderData.internal_order_id || orderData.order_id;
        const purchaseOrderId = String(orderData.order_number || targetId);
        trackPurchase({
          orderId: purchaseOrderId,
          items: pixelItems,
          value: subtotal,
          eventID: purchaseEventId,
        });
        showDialog({
          title: "Order Confirmed!",
          message: `Order #${orderData.order_number || targetId} has been placed successfully.`,
          type: "success",
          confirmText: "Track Order",
          onConfirm: () => router.push(`/order/${targetId}`),
        });
      };

      if (typeof window !== "undefined" && (window as any).Razorpay && orderData.key_id) {
        const options = {
          key: orderData.key_id,
          amount: orderData.amount,
          currency: orderData.currency || "INR",
          name: "Frameji.in",
          description: `${product.name} • Order #${orderData.order_number || orderData.order_id}`,
          order_id: orderData.order_id,
          handler: async (response: any) => {
            if (orderData.payment_id && response?.razorpay_payment_id) {
              await fetch("/api/verify-payment", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  payment_id: orderData.payment_id,
                  razorpay_order_id: response.razorpay_order_id || orderData.order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  succeed: true,
                }),
              });
            }
            setIsProcessing(false);
            finishOrder();
          },
          prefill: {
            name: shippingAddress.recipient_name,
            contact: formattedPhone,
            email: user?.email || "",
          },
          modal: {
            ondismiss: () => {
              setIsProcessing(false);
              showToast("Payment cancelled. You can retry anytime.", "info");
            },
          },
          theme: { color: "#000000" },
        };

        const rzp = new (window as any).Razorpay(options);
        rzp.on("payment.failed", async () => {
          if (orderData.payment_id) {
            await fetch("/api/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                payment_id: orderData.payment_id,
                provider_payment_id: orderData.order_id,
                succeed: false,
              }),
            }).catch(() => {});
          }
          setIsProcessing(false);
          showToast("Payment failed. Please try again.", "error");
        });
        rzp.open();
        setIsProcessing(false);
      } else {
        if (orderData.payment_id) {
          await fetch("/api/verify-payment", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              payment_id: orderData.payment_id,
              provider_payment_id: orderData.order_id,
              succeed: true,
            }),
          });
        }
        setIsProcessing(false);
        finishOrder();
      }
    } catch {
      setIsProcessing(false);
      showToast("Network error during express checkout.", "error");
    }
  };

  return (
    <div className={styles.pageWrapper}>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />

      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <Link href="/" className={styles.brandLink} aria-label="Frameji.in Home">
            <span className={styles.backCircle}>
              <ArrowLeft size={16} />
            </span>
            {branding.logo_url ? (
              <img
                src={branding.logo_url}
                alt={branding.logo_alt || branding.brand_name || "Logo"}
                width={96}
                height={28}
                style={{ objectFit: "contain" }}
              />
            ) : (
              <span style={{ fontWeight: 800, fontSize: 16 }}>
                {branding.brand_name || branding.logo_alt}
              </span>
            )}
          </Link>
          {/* <span className={styles.securePill}>
            <Lock size={12} />
            100% Secure Checkout
          </span> */}
        </div>
      </header>

      <main className={styles.mainContainer}>
        <div className={styles.landingGrid}>
          {/* Left Column: Hero Showcase & Product Customization */}
          <div className={styles.showcaseCol}>
            <div className={styles.heroSection}>
              <div className={styles.galleryBlock}>
                <div className={styles.heroImageCard}>
                  {discountPct > 0 && (
                    <span className={styles.discountTag}>{discountPct}% OFF</span>
                  )}
                  {activeImage ? (
                    <img src={activeImage} alt={product.name} className={styles.heroImage} />
                  ) : (
                    <span style={{ fontSize: 48, color: "var(--text-secondary)" }}>🖼️</span>
                  )}
                </div>

                {product.images && product.images.length > 1 && (
                  <div className={styles.thumbRow}>
                    {product.images.map((imgUrl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveImage(imgUrl)}
                        className={`${styles.thumbBtn} ${
                          activeImage === imgUrl ? styles.thumbBtnActive : ""
                        }`}
                        aria-label={`View image ${idx + 1}`}
                      >
                        <img
                          src={imgUrl}
                          alt={`${product.name} ${idx + 1}`}
                          className={styles.thumbImg}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className={styles.productInfoCard}>
                <h1 className={styles.productTitle}>{product.name}</h1>
                <div className={styles.priceRow}>
                  <span className={styles.offerPrice}>{product.price}</span>
                  {product.compareAtPrice && (
                    <span className={styles.originalPrice}>{product.compareAtPrice}</span>
                  )}
                  {savings > 0 && (
                    <span className={styles.savingsBadge}>
                      Save {CURRENCY_SYMBOL}
                      {savings.toFixed(0)}
                    </span>
                  )}
                </div>
                <p className={styles.description}>{product.description}</p>

                {(product.sizes?.length > 0 || product.colors?.length > 0) && (
                  <div className={styles.optionsWrap}>
                    {product.sizes && product.sizes.length > 0 && (
                      <div>
                        <span className={styles.optionLabel}>Frame Size</span>
                        <div className={styles.pillsRow}>
                          {product.sizes.map((size) => (
                            <button
                              key={size}
                              type="button"
                              onClick={() => setSelectedSize(size)}
                              className={`${styles.sizePill} ${
                                selectedSize === size ? styles.sizePillActive : ""
                              }`}
                            >
                              {size}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {product.colors && product.colors.length > 0 && (
                      <div>
                        <span className={styles.optionLabel}>Finish / Color</span>
                        <div className={styles.pillsRow}>
                          {product.colors.map((color) => (
                            <button
                              key={color}
                              type="button"
                              onClick={() => setSelectedColor(color)}
                              className={`${styles.colorDot} ${
                                selectedColor === color ? styles.colorDotActive : ""
                              }`}
                              aria-label={`Select color ${color}`}
                            >
                              <span
                                className={styles.colorInner}
                                style={{ backgroundColor: color }}
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className={styles.trustStrip}>
              <div className={styles.trustItem}>
                <Sparkles size={18} />
                <span>Handcrafted Finish</span>
              </div>
              <div className={styles.trustItem}>
                <ShieldCheck size={18} />
                <span>Razorpay Protected</span>
              </div>
              <div className={styles.trustItem}>
                <Truck size={18} />
                <span>Free Delivery</span>
              </div>
            </div>

            {(hasCustomerSchema || product.photoRequirement) && (
              <div className={styles.productInfoCard}>
                <h2 className={styles.checkoutTitle} style={{ marginBottom: 4 }}>
                  Customize Your Frame
                </h2>
                <p className={styles.checkoutSub} style={{ marginBottom: 4 }}>
                  Upload your photo(s) or enter custom details below.
                </p>
                {hasCustomerSchema && product.customerInputSchema ? (
                  <CustomerInputsSection
                    productId={product.id}
                    schema={product.customerInputSchema}
                    textValues={textInputs}
                    mediaValues={mediaInputs}
                    onTextChange={(k, v) => setTextInputs((prev) => ({ ...prev, [k]: v }))}
                    onMediaChange={(k, v) =>
                      setMediaInputs((prev) => {
                        const next = { ...prev };
                        if (v) next[k] = v;
                        else delete next[k];
                        return next;
                      })
                    }
                  />
                ) : product.photoRequirement ? (
                  <PhotoUploader
                    productId={product.id}
                    frameType={product.frameType}
                    requirement={product.photoRequirement}
                    photos={uploadedPhotos}
                    onChange={setUploadedPhotos}
                  />
                ) : null}
              </div>
            )}
          </div>

          {/* Right Column: Express Checkout Form */}
          <form
            id="express-checkout-form"
            className={styles.checkoutCol}
            onSubmit={handleExpressCheckout}
          >
            <div className={styles.checkoutHeader}>
              <h2 className={styles.checkoutTitle}>Express Checkout</h2>
              <span className={styles.stepBadge}>Fast Order</span>
            </div>
            <p className={styles.checkoutSub}>
              No account needed — enter your mobile &amp; shipping details to order.
            </p>

            <p className={styles.formSectionLabel}>1. Contact Details</p>
            <div className={styles.formGroup}>
              <div className={styles.fieldWrap}>
                <label className={styles.fieldLabel} htmlFor="express-phone">
                  Mobile Number
                </label>
                <div className={styles.phoneRow}>
                  <span className={styles.countryBox}>+91</span>
                  <input
                    id="express-phone"
                    type="tel"
                    className={styles.input}
                    placeholder="99445 22104"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    maxLength={14}
                    required
                  />
                </div>
              </div>

              <div className={styles.fieldWrap}>
                <label className={styles.fieldLabel} htmlFor="express-name">
                  Full Name
                </label>
                <input
                  id="express-name"
                  type="text"
                  className={styles.input}
                  placeholder="Recipient full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 10,
              }}
            >
              <p className={styles.formSectionLabel} style={{ margin: 0 }}>
                2. Shipping Address
              </p>
              {addresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => setUseNewAddress(!useNewAddress)}
                  style={{
                    background: "none",
                    border: "none",
                    fontSize: 12,
                    fontWeight: 700,
                    textDecoration: "underline",
                    cursor: "pointer",
                    color: "var(--text-primary)",
                  }}
                >
                  {useNewAddress ? "Use Saved" : "+ New Address"}
                </button>
              )}
            </div>

            {addresses.length > 0 && !useNewAddress ? (
              <div style={{ marginBottom: 16 }}>
                {addresses.map((addr) => {
                  const active = selectedAddress?.id === addr.id;
                  return (
                    <div
                      key={addr.id}
                      onClick={() => selectAddress(addr.id)}
                      className={`${styles.addressCard} ${
                        active ? styles.addressCardActive : ""
                      }`}
                    >
                      <div style={{ fontSize: 13, fontWeight: 700 }}>{addr.name}</div>
                      <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                        {addr.street}, {addr.cityState} {addr.postalCode}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className={styles.formGroup}>
                <div className={styles.fieldWrap}>
                  <label className={styles.fieldLabel} htmlFor="express-line1">
                    Street / House / Flat No.
                  </label>
                  <input
                    id="express-line1"
                    type="text"
                    className={styles.input}
                    placeholder="12 Temple Street"
                    value={line1}
                    onChange={(e) => setLine1(e.target.value)}
                    required
                  />
                </div>
                <div className={styles.twoCol}>
                  <div className={styles.fieldWrap}>
                    <label className={styles.fieldLabel} htmlFor="express-city">
                      City
                    </label>
                    <input
                      id="express-city"
                      type="text"
                      className={styles.input}
                      placeholder="Namakkal"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      required
                    />
                  </div>
                  <div className={styles.fieldWrap}>
                    <label className={styles.fieldLabel} htmlFor="express-state">
                      State
                    </label>
                    <input
                      id="express-state"
                      type="text"
                      className={styles.input}
                      placeholder="Tamil Nadu"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className={styles.fieldWrap}>
                  <label className={styles.fieldLabel} htmlFor="express-pin">
                    PIN / Postal Code
                  </label>
                  <input
                    id="express-pin"
                    type="text"
                    className={styles.input}
                    placeholder="637014"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    required
                  />
                </div>
              </div>
            )}

            <div className={styles.qtyBar}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>Quantity</span>
              <div className={styles.qtyControls}>
                <button
                  type="button"
                  className={styles.qtyBtn}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                >
                  <Minus size={12} strokeWidth={2.5} />
                </button>
                <span style={{ fontSize: 14, fontWeight: 700 }}>{quantity}</span>
                <button
                  type="button"
                  className={styles.qtyBtn}
                  onClick={() => setQuantity((q) => q + 1)}
                  aria-label="Increase quantity"
                >
                  <Plus size={12} strokeWidth={2.5} />
                </button>
              </div>
            </div>

            <div className={styles.summaryBox}>
              <div className={styles.summaryRow}>
                <span>
                  Subtotal ({quantity} item{quantity > 1 ? "s" : ""})
                </span>
                <span>
                  {CURRENCY_SYMBOL}
                  {subtotal.toFixed(2)}
                </span>
              </div>
              {savings > 0 && (
                <div className={styles.summaryRow} style={{ color: "#15803d", fontWeight: 600 }}>
                  <span>Offer Savings</span>
                  <span>
                    -{CURRENCY_SYMBOL}
                    {(savings * quantity).toFixed(2)}
                  </span>
                </div>
              )}
              <div className={styles.summaryRow}>
                <span>Shipping</span>
                <span style={{ color: "#15803d", fontWeight: 600 }}>Free</span>
              </div>
              <div className={styles.summaryTotal}>
                <span>Total</span>
                <span>
                  {CURRENCY_SYMBOL}
                  {subtotal.toFixed(2)}
                </span>
              </div>
            </div>

            <button type="submit" className={styles.ctaBtn} disabled={isProcessing}>
              <Lock size={15} />
              <span>
                {isProcessing
                  ? "Processing..."
                  : `Place Order • ${CURRENCY_SYMBOL}${subtotal.toFixed(2)}`}
              </span>
            </button>
          </form>
        </div>
      </main>

      {/* Sticky Mobile & Tablet Bottom Bar */}
      <div className={styles.mobileStickyBar}>
        <div className={styles.mobilePriceCol}>
          <span className={styles.mobileTotalLabel}>
            Total ({quantity} item{quantity > 1 ? "s" : ""})
          </span>
          <span className={styles.mobileTotalVal}>
            {CURRENCY_SYMBOL}
            {subtotal.toFixed(2)}
          </span>
        </div>
        <button
          type="submit"
          form="express-checkout-form"
          className={styles.mobileCtaBtn}
          disabled={isProcessing}
        >
          <Lock size={14} />
          <span>{isProcessing ? "Processing..." : "Place Order"}</span>
        </button>
      </div>
    </div>
  );
}
