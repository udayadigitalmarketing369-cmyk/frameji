"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Plus, Minus, X, ChevronLeft, ShoppingBag, Check, Trash2 } from "lucide-react";
import MobileContainer from "@/components/MobileContainer";
import BottomNav from "@/components/BottomNav";
import { useCart } from "@/context/CartContext";
import { useToast } from "@/context/ToastContext";
import { CURRENCY_SYMBOL } from "@/utils/currency";
import {
  generateEventId,
  getMetaAttribution,
  trackAddPaymentInfo,
  trackInitiateCheckout,
  trackPurchase,
} from "@/utils/metaPixel";
import styles from "./page.module.css";

export default function MobileCartPage() {
  const router = useRouter();
  const {
    user,
    cartItems,
    clearCart,
    updateQuantity,
    removeFromCart,
    subtotal,
    shippingCost,
    appliedCoupon,
    discountAmount,
    applyCoupon,
    removeCoupon,
    isLoggedIn,
  } = useCart();
  const { showToast, showDialog } = useToast();

  const [promoCode, setPromoCode] = useState("");
  const [isProcessingCheckout, setIsProcessingCheckout] = useState(false);

  // Express Checkout Contact & Shipping Address States
  const [guestPhone, setGuestPhone] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestStreet, setGuestStreet] = useState("");
  const [guestCity, setGuestCity] = useState("");
  const [guestState, setGuestState] = useState("");
  const [guestPostalCode, setGuestPostalCode] = useState("");
  const [guestCountry, setGuestCountry] = useState("IN");

  useEffect(() => {
    if (user?.phone && !guestPhone) setGuestPhone(user.phone);
    if (user?.name && !guestName) setGuestName(user.name);
  }, [user, guestPhone, guestName]);

  const totalAmount = Math.max(0, subtotal - discountAmount + shippingCost);

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode.trim()) {
      showToast("Please enter a coupon code.", "warning");
      return;
    }
    const success = await applyCoupon(promoCode);
    if (success) {
      showToast(`Promo code ${promoCode.toUpperCase()} applied!`, "success");
    }
  };

  // Helper to load Razorpay Checkout Script
  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if ((window as any).Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleCheckout = async () => {
    const cleanedPhone = guestPhone.replace(/\D/g, "");
    if (cleanedPhone.length < 10) {
      showToast("Please enter a valid 10-digit mobile number.", "warning");
      return;
    }
    const formattedPhone = guestPhone.trim().startsWith("+")
      ? guestPhone.trim()
      : `+91${cleanedPhone.slice(-10)}`;

    if (!guestName.trim() || !guestStreet.trim() || !guestCity.trim() || !guestState.trim() || !guestPostalCode.trim()) {
      showToast("Please fill out all contact details and shipping address fields.", "warning");
      return;
    }

    setIsProcessingCheckout(true);

    const purchaseEventId = generateEventId("purchase");
    const pixelItems = cartItems.map((item) => ({
      id: item.productId || item.id,
      quantity: item.quantity,
      item_price: item.numericPrice,
    }));
    trackInitiateCheckout({ items: pixelItems, value: totalAmount });

    // 1. Load Razorpay Script
    const isScriptLoaded = await loadRazorpayScript();
    if (!isScriptLoaded) {
      showToast("Failed to load Razorpay payment gateway. Please check your internet connection.", "error");
      setIsProcessingCheckout(false);
      return;
    }

    try {
      // 2. Call /api/checkout/express (POST /api/v1/payments/express-checkout)
      const resOrder = await fetch("/api/checkout/express", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: formattedPhone,
          full_name: guestName.trim(),
          shipping_address: {
            recipient_name: guestName.trim(),
            phone: formattedPhone,
            line1: guestStreet.trim(),
            city: guestCity.trim(),
            state: guestState.trim(),
            postal_code: guestPostalCode.trim(),
            country: guestCountry.trim() || "IN",
          },
          items: cartItems.map((item) => ({
            product_id: item.productId || item.id,
            quantity: item.quantity,
            customer_inputs: item.customerInputs || {},
          })),
          provider: "razorpay",
          shipping_amount: shippingCost.toFixed(2),
          discount_amount: discountAmount.toFixed(2),
          extra_data: {
            ...getMetaAttribution(),
            meta_event_id: purchaseEventId,
          },
        }),
      });

      const orderData = await resOrder.json();
      if (!orderData.success && !orderData.order_id) {
        showDialog({
          title: "Payment Initialization Failed",
          message: orderData.error || "Unable to initiate payment with the gateway. Please try again.",
          type: "error",
          confirmText: "OK",
        });
        setIsProcessingCheckout(false);
        return;
      }

      trackAddPaymentInfo({ items: pixelItems, value: totalAmount });

      // 4. Setup Razorpay Checkout parameters using order data
      const options = {
        key: orderData.key_id || orderData.payment_gateway?.key_id || orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: orderData.payment_gateway?.gateway_name || "Frameji.in",
        description: `Order #${orderData.order_number || orderData.order_id}`,
        order_id: orderData.order_id || orderData.orderId,
        handler: async function (response: any) {
          try {
            if (!response?.razorpay_payment_id) {
              showToast("Payment was not completed by the gateway. Please try again.", "error");
              return;
            }

            if (orderData.payment_id) {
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

            clearCart();
            const finalOrderId = orderData.order_number || orderData.internal_order_id || orderData.order_id;
            trackPurchase({
              orderId: String(finalOrderId),
              items: pixelItems,
              value: totalAmount,
              eventID: purchaseEventId,
            });
            showDialog({
              title: "Payment Successful!",
              message: `Payment ID: ${response.razorpay_payment_id}. Order #${orderData.order_number || orderData.internal_order_id || orderData.order_id} has been placed successfully and is now being processed.`,
              type: "success",
              confirmText: "View Order",
              onConfirm: () => {
                router.push(`/order/${orderData.internal_order_id || orderData.order_id}`);
              },
            });
          } catch (err: any) {
            console.error("Order completion error:", err);
            showToast("Payment processed successfully! Redirecting to orders...", "info");
            router.push("/orders");
          } finally {
            setIsProcessingCheckout(false);
          }
        },
        prefill: {
          name: orderData.shipping_address?.recipient_name || guestName,
          contact: orderData.shipping_address?.phone || formattedPhone,
          email: user?.email || "",
        },
        modal: {
          ondismiss: function () {
            console.warn("Razorpay checkout modal dismissed by user");
            setIsProcessingCheckout(false);
            showToast("Payment cancelled. You can retry checkout anytime.", "info");
          },
        },
        theme: {
          color: "#000000",
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on("payment.failed", async function (failResponse: any) {
        console.error("Razorpay payment failed:", failResponse.error);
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
        setIsProcessingCheckout(false);
        showDialog({
          title: "Payment Failed",
          message: failResponse.error?.description || failResponse.error?.reason || "Payment could not be completed by your bank. Please try another payment method.",
          type: "error",
          confirmText: "Try Again",
        });
      });
      rzp.open();
      setIsProcessingCheckout(false);
    } catch (err: any) {
      console.error("Razorpay setup error:", err);
      setIsProcessingCheckout(false);
      showToast(`Razorpay checkout initialization failed: ${err.message}`, "error");
    }
  };

  return (
    <MobileContainer>
      {/* Header bar */}
      <header className={styles.header}>
        <button
          onClick={() => router.back()}
          className={styles.iconButton}
          aria-label="Go back"
        >
          <ChevronLeft size={22} strokeWidth={1.8} className={styles.icon} />
        </button>
        <h2 className={styles.title}>Cart</h2>
        <button className={styles.iconButton} aria-label="Cart Overview">
          <ShoppingBag size={22} strokeWidth={1.8} className={styles.icon} />
        </button>
      </header>

      <main className={styles.mainContent}>
        {cartItems.length > 0 ? (
          <>
            {/* Cart Items */}
            <div className={styles.itemsList}>
              {cartItems.map((item) => (
                <div key={`${item.id}-${item.size}-${item.color}`} className={styles.cartItem}>
                  {/* Image Container with Delete Overlay */}
                  <div className={styles.imageContainer}>
                    {item.image && item.image !== "!" ? (
                      <Image
                        src={item.image}
                        alt={item.name}
                        width={90}
                        height={100}
                        className={styles.itemImage}
                      />
                    ) : (
                      <div
                        style={{
                          width: 90,
                          height: 100,
                          backgroundColor: "var(--input-bg)",
                          display: "flex",
                          justifyContent: "center",
                          alignItems: "center",
                          fontSize: "24px",
                          fontWeight: 700,
                          color: "var(--text-secondary)",
                          borderRadius: "var(--radius-md)",
                          userSelect: "none"
                        }}
                      >
                        !
                      </div>
                    )}
                    <button
                      onClick={() => removeFromCart(item.id, item.size, item.color)}
                      className={styles.removeButton}
                      aria-label="Remove item"
                    >
                      <X size={10} strokeWidth={3} className={styles.closeIcon} />
                    </button>
                  </div>

                  {/* Details Info */}
                  <div className={styles.itemInfo}>
                    <h3 className={styles.itemName}>{item.name}</h3>
                    <p className={styles.itemSubtitle}>{item.subtitle}</p>
                    <span className={styles.itemSize}>{item.size}</span>
                    {item.uploadedPhotos && item.uploadedPhotos.length > 0 && (
                      <div style={{ marginTop: 6, marginBottom: 4 }}>
                        <span style={{ fontSize: 11, fontWeight: 600, color: "#16a34a", display: "block", marginBottom: 4 }}>
                          {item.uploadedPhotos.length} photo{item.uploadedPhotos.length === 1 ? "" : "s"} attached
                        </span>
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          {item.uploadedPhotos.slice(0, 5).map((p, idx) =>
                            p.dataUrl ? (
                              <img
                                key={p.id || idx}
                                src={p.dataUrl}
                                alt={p.name}
                                width={32}
                                height={32}
                                style={{ borderRadius: 4, objectFit: "cover", border: "1px solid rgba(0,0,0,0.1)" }}
                              />
                            ) : null
                          )}
                          {item.uploadedPhotos.length > 5 && (
                            <span style={{ fontSize: 10, fontWeight: 700, alignSelf: "center", color: "var(--text-secondary)" }}>
                              +{item.uploadedPhotos.length - 5}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                    
                    <div className={styles.priceRow}>
                      <span className={styles.itemPrice}>{item.price}</span>
                      {/* Quantity Controls */}
                      <div className={styles.quantityControls}>
                        <button
                          onClick={() => updateQuantity(item.id, item.size, item.color, item.quantity - 1)}
                          className={styles.qtyBtn}
                          aria-label="Decrease quantity"
                        >
                          <Minus size={11} strokeWidth={3} />
                        </button>
                        <span className={styles.qtyText}>{item.quantity}</span>
                        <button
                          onClick={() => updateQuantity(item.id, item.size, item.color, item.quantity + 1)}
                          className={styles.qtyBtn}
                          aria-label="Increase quantity"
                        >
                          <Plus size={11} strokeWidth={3} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Promo Code Input */}
            {!appliedCoupon ? (
              <form onSubmit={handleApplyPromo} className={styles.promoForm}>
                <input
                  type="text"
                  placeholder="Enter Discount code"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  className={styles.promoInput}
                />
                <button type="submit" className={styles.promoButton}>
                  Apply code
                </button>
              </form>
            ) : (
              <div className={styles.activeCouponAlert}>
                <div className={styles.activeAlertLeft}>
                  <Check size={14} className={styles.activeCheck} strokeWidth={3} />
                  <span className={styles.activeText}>
                    Coupon <strong>{appliedCoupon}</strong> applied (-{CURRENCY_SYMBOL}{discountAmount.toFixed(2)})
                  </span>
                </div>
                <button
                  onClick={removeCoupon}
                  className={styles.removeCouponBtn}
                  title="Remove applied coupon"
                  type="button"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            )}

            <div className={styles.couponsLinkContainer}>
              <button
                type="button"
                className={styles.couponsLink}
                onClick={() => router.push("/coupons")}
              >
                View Available Coupons
              </button>
            </div>

            {/* Express Contact & Shipping Address */}
            <div className={styles.addressSection}>
              <h4 className={styles.sectionTitle} style={{ marginBottom: "12px" }}>
                Contact &amp; Shipping Address
              </h4>
              <div className={styles.formGrid}>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Phone number</label>
                  <input
                    type="tel"
                    placeholder="e.g. +91 99445 22104"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    className={styles.guestInput}
                    required
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Full name</label>
                  <input
                    type="text"
                    placeholder="First and last name"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    className={styles.guestInput}
                    required
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Street address</label>
                  <input
                    type="text"
                    placeholder="Apartment, suite, unit, building, street"
                    value={guestStreet}
                    onChange={(e) => setGuestStreet(e.target.value)}
                    className={styles.guestInput}
                    required
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>City</label>
                  <input
                    type="text"
                    placeholder="Namakkal"
                    value={guestCity}
                    onChange={(e) => setGuestCity(e.target.value)}
                    className={styles.guestInput}
                    required
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>State</label>
                  <input
                    type="text"
                    placeholder="Tamil Nadu"
                    value={guestState}
                    onChange={(e) => setGuestState(e.target.value)}
                    className={styles.guestInput}
                    required
                  />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Postal / PIN Code</label>
                  <input
                    type="text"
                    placeholder="637014"
                    value={guestPostalCode}
                    onChange={(e) => setGuestPostalCode(e.target.value)}
                    className={styles.guestInput}
                    required
                  />
                </div>
              </div>
            </div>

            {/* Price Breakdowns */}
            <div className={styles.pricingSummary}>
              <div className={styles.summaryRow}>
                <span>Sub total:</span>
                <span>{CURRENCY_SYMBOL}{subtotal.toFixed(2)}</span>
              </div>
              {appliedCoupon && (
                <div className={styles.summaryRow}>
                  <span>Discount ({appliedCoupon}):</span>
                  <span>-{CURRENCY_SYMBOL}{discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className={styles.summaryRow}>
                <span>Shipping:</span>
                <span style={shippingCost === 0 ? { color: "#16a34a", fontWeight: 600 } : undefined}>
                  {shippingCost === 0 ? "Free" : `${CURRENCY_SYMBOL}${shippingCost.toFixed(2)}`}
                </span>
              </div>
              <div className={`${styles.summaryRow} ${styles.totalRow}`}>
                <span>Total:</span>
                <span>{CURRENCY_SYMBOL}{totalAmount.toFixed(2)}</span>
              </div>
            </div>

            <div className={styles.actionContainer}>
              <button
                className={styles.checkoutBtn}
                type="button"
                onClick={handleCheckout}
                disabled={isProcessingCheckout}
                style={{ opacity: isProcessingCheckout ? 0.7 : 1, cursor: isProcessingCheckout ? "not-allowed" : "pointer" }}
              >
                {isProcessingCheckout ? "Initiating Payment..." : "Proceed to checkout"}
              </button>
            </div>
          </>
        ) : (
          <div className={styles.emptyState}>
            <p>Your cart is empty</p>
          </div>
        )}
      </main>

      <BottomNav />
    </MobileContainer>
  );
}
