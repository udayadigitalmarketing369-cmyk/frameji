"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { Plus, Minus, Lock, ArrowLeft, Tag, AlertCircle, ShoppingBag } from "lucide-react";
import type { ParsedMetaItem } from "@/app/checkout/page";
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
} from "@/utils/metaPixel";
import styles from "./BuyNowLanding.module.css";

interface MetaCheckoutClientProps {
  initialItems: ParsedMetaItem[];
  couponCode: string;
  unresolvedIds: string[];
  hasProductsParam: boolean;
}

export default function MetaCheckoutClient({
  initialItems,
  couponCode,
  unresolvedIds,
  hasProductsParam,
}: MetaCheckoutClientProps) {
  const router = useRouter();
  const { user, cartItems, clearCart, applyCoupon, appliedCoupon, discountAmount } = useCart();
  const { showToast, showDialog } = useToast();
  const branding = useBranding();

  const [items, setItems] = useState<ParsedMetaItem[]>(() => {
    if (hasProductsParam) return initialItems;
    return cartItems.map((ci) => ({
      product: {
        id: ci.productId || ci.id,
        name: ci.name,
        subtitle: ci.subtitle || "",
        description: "",
        price: ci.price,
        numericPrice: ci.numericPrice,
        image: ci.image,
        rating: 0,
        reviewsCount: 0,
        colors: ci.color ? [ci.color] : [],
        sizes: ci.size ? [ci.size] : [],
      },
      quantity: ci.quantity,
    }));
  });

  const [promoCode, setPromoCode] = useState(couponCode);
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (user?.phone && !phone) setPhone(user.phone.replace(/^\+91/, ""));
    if (user?.name && !fullName) setFullName(user.name);
  }, [user, phone, fullName]);

  useEffect(() => {
    if (couponCode) {
      applyCoupon(couponCode).catch(() => {});
    }
  }, [couponCode, applyCoupon]);

  const updateItemQty = (productId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setItems((prev) => prev.filter((it) => it.product.id !== productId));
      return;
    }
    setItems((prev) =>
      prev.map((it) => (it.product.id === productId ? { ...it, quantity: nextQty } : it))
    );
  };

  const subtotal = items.reduce(
    (sum, it) => sum + it.product.numericPrice * it.quantity,
    0
  );
  const total = Math.max(0, subtotal - discountAmount);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      showToast("Your checkout cart is empty.", "warning");
      return;
    }

    const cleanedPhone = phone.replace(/\D/g, "");
    if (cleanedPhone.length < 10) {
      showToast("Please enter a valid 10-digit mobile number.", "warning");
      return;
    }
    const formattedPhone = phone.trim().startsWith("+")
      ? phone.trim()
      : `+91${cleanedPhone.slice(-10)}`;

    if (!fullName.trim() || !line1.trim() || !city.trim() || !stateName.trim() || !postalCode.trim()) {
      showToast("Please complete all shipping address fields.", "warning");
      return;
    }

    setIsProcessing(true);
    const purchaseEventId = generateEventId("purchase");
    const pixelItems = items.map((it) => ({
      id: it.product.id,
      quantity: it.quantity,
      item_price: it.product.numericPrice,
    }));
    trackInitiateCheckout({ items: pixelItems, value: total });
    try {
      const res = await fetch("/api/checkout/express", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: formattedPhone,
          full_name: fullName.trim(),
          shipping_address: {
            recipient_name: fullName.trim(),
            phone: formattedPhone,
            line1: line1.trim(),
            city: city.trim(),
            state: stateName.trim(),
            postal_code: postalCode.trim(),
            country: "IN",
          },
          items: items.map((it) => ({
            product_id: it.product.id,
            quantity: it.quantity,
            customer_inputs: {},
          })),
          provider: "razorpay",
          tax_amount: "0.00",
          shipping_amount: "0.00",
          discount_amount: discountAmount.toFixed(2),
          notes: promoCode ? `Coupon: ${promoCode}` : null,
          extra_data: {
            ...getMetaAttribution(),
            meta_event_id: purchaseEventId,
          },
        }),
      });

      const orderData = await res.json();
      if (!res.ok || !orderData.success) {
        showToast(orderData.error || "Could not complete checkout.", "error");
        setIsProcessing(false);
        return;
      }

      trackAddPaymentInfo({ items: pixelItems, value: total });

      const finishOrder = () => {
        if (!hasProductsParam) clearCart();
        const targetId = orderData.internal_order_id || orderData.order_id;
        const purchaseOrderId = String(orderData.order_number || targetId);
        trackPurchase({
          orderId: purchaseOrderId,
          items: pixelItems,
          value: total,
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
          description: `Order #${orderData.order_number || orderData.order_id}`,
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
            name: fullName.trim(),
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
      showToast("Network error during checkout.", "error");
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
          <span className={styles.securePill}>
            <Lock size={12} />
            100% Secure Checkout
          </span>
        </div>
      </header>

      <main className={styles.mainContainer}>
        {unresolvedIds.length > 0 && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 14px",
              marginBottom: 18,
              borderRadius: 12,
              backgroundColor: "rgba(245, 158, 11, 0.12)",
              color: "#92400e",
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <AlertCircle size={16} />
            <span>
              Some product IDs could not be found in the catalog: {unresolvedIds.join(", ")}
            </span>
          </div>
        )}

        {items.length === 0 ? (
          <div className={styles.productInfoCard} style={{ textAlign: "center", padding: "48px 24px" }}>
            <ShoppingBag size={40} style={{ margin: "0 auto 12px" }} />
            <h1 className={styles.productTitle}>Your checkout cart is empty</h1>
            <p className={styles.description} style={{ marginBottom: 20 }}>
              Browse our handcrafted photo frames to start an order.
            </p>
            <Link
              href="/products"
              className={styles.ctaBtn}
              style={{ maxWidth: 220, margin: "0 auto", textDecoration: "none" }}
            >
              Browse Frames
            </Link>
          </div>
        ) : (
          <div className={styles.landingGrid}>
            {/* Left Column: Populated Cart Items & Coupon */}
            <div className={styles.showcaseCol}>
              <div className={styles.productInfoCard}>
                <h1 className={styles.productTitle} style={{ fontSize: 20, marginBottom: 16 }}>
                  Checkout Items ({items.reduce((acc, i) => acc + i.quantity, 0)})
                </h1>
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  {items.map((it) => (
                    <div
                      key={it.product.id}
                      style={{
                        display: "flex",
                        gap: 14,
                        alignItems: "center",
                        paddingBottom: 14,
                        borderBottom: "1px solid rgba(0, 0, 0, 0.06)",
                      }}
                    >
                      {it.product.image ? (
                        <img
                          src={it.product.image}
                          alt={it.product.name}
                          width={72}
                          height={72}
                          style={{
                            borderRadius: 12,
                            objectFit: "cover",
                            backgroundColor: "var(--input-bg)",
                            flexShrink: 0,
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 72,
                            height: 72,
                            borderRadius: 12,
                            backgroundColor: "var(--input-bg)",
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>
                          {it.product.name}
                        </div>
                        <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
                          <span style={{ fontSize: 15, fontWeight: 700 }}>{it.product.price}</span>
                          {it.product.compareAtPrice && (
                            <span className={styles.originalPrice} style={{ fontSize: 12 }}>
                              {it.product.compareAtPrice}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className={styles.qtyControls}>
                        <button
                          type="button"
                          className={styles.qtyBtn}
                          onClick={() => updateItemQty(it.product.id, it.quantity - 1)}
                          aria-label="Decrease quantity"
                        >
                          <Minus size={12} strokeWidth={2.5} />
                        </button>
                        <span style={{ fontSize: 13, fontWeight: 700 }}>{it.quantity}</span>
                        <button
                          type="button"
                          className={styles.qtyBtn}
                          onClick={() => updateItemQty(it.product.id, it.quantity + 1)}
                          aria-label="Increase quantity"
                        >
                          <Plus size={12} strokeWidth={2.5} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Coupon display */}
                <div style={{ marginTop: 14, display: "flex", gap: 8, alignItems: "center" }}>
                  <Tag size={16} />
                  <input
                    type="text"
                    className={styles.input}
                    placeholder="Coupon code (optional)"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                  />
                  <button
                    type="button"
                    className={styles.sizePill}
                    onClick={() => {
                      if (promoCode.trim()) applyCoupon(promoCode.trim());
                    }}
                  >
                    Apply
                  </button>
                </div>
                {(appliedCoupon || promoCode) && (
                  <p style={{ fontSize: 12, color: "#15803d", fontWeight: 600, margin: "8px 0 0 0" }}>
                    Coupon attached: {(appliedCoupon || promoCode).toUpperCase()}
                  </p>
                )}
              </div>
            </div>

            {/* Right Column: Express Checkout Form */}
            <form
              id="meta-checkout-form"
              className={styles.checkoutCol}
              onSubmit={handleCheckout}
            >
              <div className={styles.checkoutHeader}>
                <h2 className={styles.checkoutTitle}>Express Checkout</h2>
                <span className={styles.stepBadge}>Fast Order</span>
              </div>
              <p className={styles.checkoutSub}>
                Enter your mobile &amp; delivery address to complete your order.
              </p>

              <p className={styles.formSectionLabel}>1. Contact Details</p>
              <div className={styles.formGroup}>
                <div className={styles.fieldWrap}>
                  <label className={styles.fieldLabel} htmlFor="meta-phone">
                    Mobile Number
                  </label>
                  <div className={styles.phoneRow}>
                    <span className={styles.countryBox}>+91</span>
                    <input
                      id="meta-phone"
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
                  <label className={styles.fieldLabel} htmlFor="meta-name">
                    Full Name
                  </label>
                  <input
                    id="meta-name"
                    type="text"
                    className={styles.input}
                    placeholder="Recipient full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>
              </div>

              <p className={styles.formSectionLabel}>2. Shipping Address</p>
              <div className={styles.formGroup}>
                <div className={styles.fieldWrap}>
                  <label className={styles.fieldLabel} htmlFor="meta-line1">
                    Street / House / Flat No.
                  </label>
                  <input
                    id="meta-line1"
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
                    <label className={styles.fieldLabel} htmlFor="meta-city">
                      City
                    </label>
                    <input
                      id="meta-city"
                      type="text"
                      className={styles.input}
                      placeholder="Namakkal"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      required
                    />
                  </div>
                  <div className={styles.fieldWrap}>
                    <label className={styles.fieldLabel} htmlFor="meta-state">
                      State
                    </label>
                    <input
                      id="meta-state"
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
                  <label className={styles.fieldLabel} htmlFor="meta-pin">
                    PIN / Postal Code
                  </label>
                  <input
                    id="meta-pin"
                    type="text"
                    className={styles.input}
                    placeholder="637014"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className={styles.summaryBox}>
                <div className={styles.summaryRow}>
                  <span>Subtotal</span>
                  <span>
                    {CURRENCY_SYMBOL}
                    {subtotal.toFixed(2)}
                  </span>
                </div>
                {discountAmount > 0 && (
                  <div className={styles.summaryRow} style={{ color: "#15803d", fontWeight: 600 }}>
                    <span>Discount</span>
                    <span>
                      -{CURRENCY_SYMBOL}
                      {discountAmount.toFixed(2)}
                    </span>
                  </div>
                )}
                <div className={styles.summaryRow}>
                  <span>Shipping</span>
                  <span style={{ color: "#16a34a", fontWeight: 600 }}>Free</span>
                </div>
                <div className={styles.summaryTotal}>
                  <span>Total</span>
                  <span>
                    {CURRENCY_SYMBOL}
                    {total.toFixed(2)}
                  </span>
                </div>
              </div>

              <button type="submit" className={styles.ctaBtn} disabled={isProcessing}>
                <Lock size={15} />
                <span>
                  {isProcessing
                    ? "Processing..."
                    : `Place Order • ${CURRENCY_SYMBOL}${total.toFixed(2)}`}
                </span>
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}

