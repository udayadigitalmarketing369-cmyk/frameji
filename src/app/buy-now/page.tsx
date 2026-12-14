"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Script from "next/script";
import { Plus, Minus, ShoppingBag, MapPin } from "lucide-react";
import MobileContainer from "@/components/MobileContainer";
import ProductDetailsHeader from "@/components/ProductDetailsHeader";
import BottomNav from "@/components/BottomNav";
import { useCart } from "@/context/CartContext";
import { useToast } from "@/context/ToastContext";
import { CURRENCY_SYMBOL } from "@/utils/currency";
import type { UploadedPhoto } from "@/components/PhotoUploader";
import styles from "./page.module.css";

interface BuyNowItem {
  id: string;
  productId: string;
  variantId: string;
  name: string;
  subtitle?: string;
  price: string;
  numericPrice: number;
  compareAtPrice?: string;
  image: string;
  size: string;
  color: string;
  quantity: number;
  customerInputs?: Record<string, string>;
  uploadedPhotos?: UploadedPhoto[];
}

export default function BuyNowPage() {
  const router = useRouter();
  const {
    isLoggedIn,
    user,
    setLoginModalOpen,
    addresses,
    selectedAddressId,
    selectAddress,
    addAddress,
  } = useCart();
  const { showToast, showDialog } = useToast();

  const [item, setItem] = useState<BuyNowItem | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showNewAddressForm, setShowNewAddressForm] = useState(false);

  // Inline shipping address form
  const [recipientName, setRecipientName] = useState("");
  const [phone, setPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [postalCode, setPostalCode] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = sessionStorage.getItem("frameji_buy_now_item");
        if (raw) {
          setItem(JSON.parse(raw));
        }
      } catch {
        // Ignore parse error
      }
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (user?.name && !recipientName) setRecipientName(user.name);
    if (user?.phone && !phone) setPhone(user.phone);
  }, [user, recipientName, phone]);

  const selectedAddress =
    addresses.find((a) => a.id === selectedAddressId) ||
    addresses.find((a) => a.isDefault) ||
    addresses[0];

  const updateQty = (nextQty: number) => {
    if (!item || nextQty < 1) return;
    const updated = { ...item, quantity: nextQty };
    setItem(updated);
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem("frameji_buy_now_item", JSON.stringify(updated));
      } catch {
        // Ignore storage error
      }
    }
  };

  const handlePlaceOrder = async () => {
    if (!item) return;

    if (!isLoggedIn) {
      showToast("Please sign in with your mobile number to complete your order.", "warning");
      setLoginModalOpen(true);
      return;
    }

    let addressIdToUse = !showNewAddressForm ? selectedAddress?.id : undefined;

    if (!addressIdToUse) {
      if (!recipientName.trim() || !phone.trim() || !line1.trim() || !city.trim() || !stateName.trim() || !postalCode.trim()) {
        showToast("Please fill in all shipping address fields.", "warning");
        return;
      }

      const saved = await addAddress({
        name: recipientName.trim(),
        phone: phone.trim(),
        street: line1.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
        cityState: `${city.trim()}, ${stateName.trim()}`,
        country: "IN",
        isDefault: addresses.length === 0,
      });

      if (!saved) {
        showToast("Could not save shipping address.", "error");
        return;
      }
    }

    setIsProcessing(true);
    try {
      // 1. Ensure this single item is added to active backend cart
      const cartRes = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: item.productId,
          product_id: item.productId,
          quantity: item.quantity,
          customer_inputs: item.customerInputs || {},
          uploadedPhotos: item.uploadedPhotos || [],
        }),
      });

      if (!cartRes.ok) {
        const errData = await cartRes.json().catch(() => ({}));
        showToast(errData.error || "Could not prepare order item.", "error");
        setIsProcessing(false);
        return;
      }

      // 2. Initiate checkout (POST /api/v1/orders + POST /api/v1/payments/initiate)
      const initRes = await fetch("/api/checkout/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address_id: addressIdToUse,
          provider: "razorpay",
          shipping_amount: "0.00",
          discount_amount: "0.00",
          shipping_address: !addressIdToUse
            ? {
                recipient_name: recipientName.trim(),
                phone: phone.trim(),
                line1: line1.trim(),
                city: city.trim(),
                state: stateName.trim(),
                postal_code: postalCode.trim(),
                country: "IN",
              }
            : undefined,
        }),
      });

      const orderData = await initRes.json();
      if (!initRes.ok || !orderData.success) {
        showToast(orderData.error || "Failed to initiate checkout.", "error");
        setIsProcessing(false);
        return;
      }

      const completeAndRedirect = () => {
        if (typeof window !== "undefined") {
          sessionStorage.removeItem("frameji_buy_now_item");
        }
        const targetId = orderData.internal_order_id || orderData.order_id;
        showDialog({
          title: "Order Placed!",
          message: `Order #${orderData.order_number || targetId} has been placed successfully.`,
          type: "success",
          confirmText: "View Order",
          onConfirm: () => router.push(`/order/${targetId}`),
        });
      };

      // 3. Open Razorpay if key_id + SDK available, otherwise confirm mock/cod payment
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
                  razorpay_payment_id: response.razorpay_payment_id,
                  succeed: true,
                }),
              });
            }
            setIsProcessing(false);
            completeAndRedirect();
          },
          prefill: {
            name: selectedAddress?.name || recipientName,
            contact: selectedAddress?.phone || phone,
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
        completeAndRedirect();
      }
    } catch {
      setIsProcessing(false);
      showToast("Something went wrong during checkout.", "error");
    }
  };

  const subtotal = item ? item.numericPrice * item.quantity : 0;

  return (
    <MobileContainer>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      <ProductDetailsHeader title="Buy Now" />

      <main className={styles.mainContent}>
        {!loaded ? null : !item ? (
          <div className={styles.card}>
            <div className={styles.emptyState}>
              <ShoppingBag size={40} strokeWidth={1.6} />
              <h3>No product selected</h3>
              <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: 0 }}>
                Choose a frame and click &ldquo;Buy Now&rdquo; to proceed directly to checkout.
              </p>
              <Link href="/products" className={styles.browseBtn}>
                Browse Frames
              </Link>
            </div>
          </div>
        ) : (
          <div className={styles.layoutGrid}>
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              {/* Single Product Summary */}
              <section className={styles.card}>
                <h2 className={styles.sectionTitle}>Order Item</h2>
                <div className={styles.itemRow}>
                  {item.image ? (
                    <img src={item.image} alt={item.name} className={styles.itemImage} />
                  ) : (
                    <div className={styles.itemImage} />
                  )}
                  <div className={styles.itemInfo}>
                    <h3 className={styles.itemName}>{item.name}</h3>
                    <div className={styles.itemMeta}>
                      {item.size ? `Size: ${item.size}` : ""}
                      {item.color ? ` • Color: ${item.color}` : ""}
                    </div>
                    <div className={styles.priceQtyRow}>
                      <div className={styles.priceGroup}>
                        <span className={styles.itemPrice}>
                          {CURRENCY_SYMBOL}
                          {(item.numericPrice * item.quantity).toFixed(2)}
                        </span>
                        {item.compareAtPrice && (
                          <span className={styles.comparePrice}>{item.compareAtPrice}</span>
                        )}
                      </div>
                      <div className={styles.qtyControls}>
                        <button
                          type="button"
                          className={styles.qtyBtn}
                          onClick={() => updateQty(item.quantity - 1)}
                          aria-label="Decrease quantity"
                        >
                          <Minus size={12} strokeWidth={2.5} />
                        </button>
                        <span className={styles.qtyText}>{item.quantity}</span>
                        <button
                          type="button"
                          className={styles.qtyBtn}
                          onClick={() => updateQty(item.quantity + 1)}
                          aria-label="Increase quantity"
                        >
                          <Plus size={12} strokeWidth={2.5} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {(item.uploadedPhotos?.length || Object.keys(item.customerInputs || {}).length > 0) && (
                  <div className={styles.customInputsBox}>
                    <span className={styles.customInputLabel}>Your Customization</span>
                    {item.uploadedPhotos && item.uploadedPhotos.length > 0 && (
                      <div className={styles.thumbStrip}>
                        {item.uploadedPhotos.map((p, idx) =>
                          p.dataUrl || p.fileUrl ? (
                            <img
                              key={p.id || idx}
                              src={p.dataUrl || p.fileUrl}
                              alt={p.name}
                              className={styles.thumbImg}
                            />
                          ) : null
                        )}
                      </div>
                    )}
                    {item.customerInputs &&
                      Object.entries(item.customerInputs).map(([k, v]) => (
                        <div key={k} style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                          <strong>{k}:</strong> {v}
                        </div>
                      ))}
                  </div>
                )}
              </section>

              {/* Shipping Address */}
              <section className={styles.card}>
                <h2 className={styles.sectionTitle}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <MapPin size={16} /> Shipping Address
                  </span>
                  {isLoggedIn && addresses.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowNewAddressForm(!showNewAddressForm)}
                      style={{
                        background: "none",
                        border: "none",
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                        textDecoration: "underline",
                        color: "var(--text-primary)",
                      }}
                    >
                      {showNewAddressForm ? "Use Saved Address" : "+ New Address"}
                    </button>
                  )}
                </h2>

                {isLoggedIn && addresses.length > 0 && !showNewAddressForm ? (
                  <div className={styles.addressList}>
                    {addresses.map((addr) => {
                      const active = (selectedAddress?.id || "") === addr.id;
                      return (
                        <div
                          key={addr.id}
                          onClick={() => selectAddress(addr.id)}
                          className={`${styles.addressCard} ${active ? styles.addressCardActive : ""}`}
                        >
                          <div className={styles.addressName}>{addr.name}</div>
                          <p className={styles.addressLine}>
                            {addr.street}, {addr.cityState} {addr.postalCode}
                          </p>
                          <p className={styles.addressLine}>{addr.phone}</p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className={styles.formGrid}>
                    <div className={styles.formGridTwo}>
                      <input
                        className={styles.input}
                        placeholder="Recipient Name"
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                      />
                      <input
                        className={styles.input}
                        placeholder="Phone Number"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </div>
                    <input
                      className={styles.input}
                      placeholder="Street / House / Flat No."
                      value={line1}
                      onChange={(e) => setLine1(e.target.value)}
                    />
                    <div className={styles.formGridTwo}>
                      <input
                        className={styles.input}
                        placeholder="City"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                      />
                      <input
                        className={styles.input}
                        placeholder="State"
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                      />
                    </div>
                    <input
                      className={styles.input}
                      placeholder="Postal Code"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                    />
                  </div>
                )}
              </section>
            </div>

            {/* Order Summary */}
            <aside className={styles.card}>
              <h2 className={styles.sectionTitle}>Payment Summary</h2>
              <div className={styles.summaryRow}>
                <span>Item Subtotal ({item.quantity})</span>
                <span>
                  {CURRENCY_SYMBOL}
                  {subtotal.toFixed(2)}
                </span>
              </div>
              <div className={styles.summaryRow}>
                <span>Shipping</span>
                <span style={{ color: "#16a34a", fontWeight: 600 }}>Free</span>
              </div>
              <div className={styles.summaryTotal}>
                <span>Total</span>
                <span>
                  {CURRENCY_SYMBOL}
                  {subtotal.toFixed(2)}
                </span>
              </div>
              <button
                type="button"
                className={styles.payBtn}
                disabled={isProcessing}
                onClick={handlePlaceOrder}
              >
                {isProcessing
                  ? "Processing..."
                  : isLoggedIn
                  ? `Pay ${CURRENCY_SYMBOL}${subtotal.toFixed(2)}`
                  : "Sign in & Continue"}
              </button>
            </aside>
          </div>
        )}
      </main>

      <BottomNav />
    </MobileContainer>
  );
}

