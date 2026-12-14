"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Plus, Minus, X, ChevronLeft, ShoppingBag, Check, Trash2 } from "lucide-react";
import MobileContainer from "@/components/MobileContainer";
import BottomNav from "@/components/BottomNav";
import { useCart, Address } from "@/context/CartContext";
import { useToast } from "@/context/ToastContext";
import { CURRENCY_SYMBOL } from "@/utils/currency";
import styles from "./page.module.css";

export default function MobileCartPage() {
  const router = useRouter();
  const {
    cartId,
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
    addresses,
    selectedAddressId,
    selectAddress,
    addAddress,
    editAddress,
    isLoggedIn,
    setLoginModalOpen,
  } = useCart();
  const { showToast, showDialog } = useToast();

  // Env Checkout Policy flags
  const isOtpMandatory = process.env.NEXT_PUBLIC_CHECKOUT_OTP_MANDATORY === "true";
  const isSignupOtpMandatory = process.env.NEXT_PUBLIC_SIGNUP_OTP_MANDATORY === "true";

  const [promoCode, setPromoCode] = useState("");
  const [isSelectingAddress, setIsSelectingAddress] = useState(false);
  const [isProcessingCheckout, setIsProcessingCheckout] = useState(false);

  // Guest Information States
  const [guestPhone, setGuestPhone] = useState("");
  const [createAccountOpt, setCreateAccountOpt] = useState(false);
  const [emailOffers, setEmailOffers] = useState(false);

  // Guest Shipping Address States
  const [guestName, setGuestName] = useState("");
  const [guestStreet, setGuestStreet] = useState("");
  const [guestCityState, setGuestCityState] = useState("");
  const [guestCountry, setGuestCountry] = useState("UK");

  // In-cart Address Modal State
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [editingCartAddressId, setEditingCartAddressId] = useState<string | null>(null);
  const [modalAddrName, setModalAddrName] = useState("");
  const [modalAddrStreet, setModalAddrStreet] = useState("");
  const [modalAddrCity, setModalAddrCity] = useState("");
  const [modalAddrState, setModalAddrState] = useState("");
  const [modalAddrPostalCode, setModalAddrPostalCode] = useState("");
  const [modalAddrCountry, setModalAddrCountry] = useState("India");
  const [modalAddrPhone, setModalAddrPhone] = useState("");
  const [modalAddrDefault, setModalAddrDefault] = useState(false);
  const [isModalSaving, setIsModalSaving] = useState(false);

  const openAddAddressModal = () => {
    setEditingCartAddressId(null);
    setModalAddrName("");
    setModalAddrStreet("");
    setModalAddrCity("");
    setModalAddrState("");
    setModalAddrPostalCode("");
    setModalAddrCountry("India");
    setModalAddrPhone("");
    setModalAddrDefault(addresses.length === 0);
    setIsAddressModalOpen(true);
  };

  const openEditAddressModal = (addr: Address) => {
    setEditingCartAddressId(addr.id);
    setModalAddrName(addr.name || "");
    setModalAddrStreet(addr.street || addr.streetAddress1 || "");
    setModalAddrCity(addr.city || "");
    setModalAddrState(addr.state || "");
    setModalAddrPostalCode(addr.postalCode || "");
    setModalAddrCountry(addr.country || "India");
    setModalAddrPhone(addr.phone || "");
    setModalAddrDefault(Boolean(addr.isDefault));
    setIsAddressModalOpen(true);
  };

  const handleSaveModalAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalAddrName.trim() || !modalAddrStreet.trim() || !modalAddrCity.trim() || !modalAddrState.trim() || !modalAddrPostalCode.trim() || !modalAddrPhone.trim()) {
      showToast("Please fill in all required address fields.", "warning");
      return;
    }

    setIsModalSaving(true);
    const payload = {
      name: modalAddrName.trim(),
      street: modalAddrStreet.trim(),
      streetAddress1: modalAddrStreet.trim(),
      cityState: `${modalAddrCity.trim()}, ${modalAddrState.trim()} ${modalAddrPostalCode.trim()}`,
      city: modalAddrCity.trim(),
      state: modalAddrState.trim(),
      postalCode: modalAddrPostalCode.trim(),
      country: modalAddrCountry.trim() || "India",
      phone: modalAddrPhone.trim(),
      isDefault: modalAddrDefault,
    };

    let success = false;
    if (editingCartAddressId) {
      success = await editAddress(editingCartAddressId, payload);
    } else {
      success = await addAddress(payload);
    }

    setIsModalSaving(false);
    if (success) {
      showToast(editingCartAddressId ? "Address updated successfully" : "Address added successfully", "success");
      setIsAddressModalOpen(false);
    }
  };

  const selectedAddress = addresses.find((a) => a.id === selectedAddressId) || addresses.find((a) => a.isDefault) || addresses[0];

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
    if (isLoggedIn) {
      if (addresses.length === 0) {
        showDialog({
          title: "Shipping Address Required",
          message: "Please add a delivery address to your profile before proceeding to checkout.",
          type: "warning",
          confirmText: "Add Address",
          cancelText: "Cancel",
          onConfirm: () => openAddAddressModal(),
        });
        return;
      }
    } else {
      // Guest checkout controls
      if (isOtpMandatory) {
        showDialog({
          title: "Mobile Verification Required",
          message: "Please verify your mobile number with a quick OTP to proceed with checkout.",
          type: "info",
          confirmText: "Verify with OTP",
          cancelText: "Cancel",
          onConfirm: () => setLoginModalOpen(true),
        });
        return;
      }

      // Validate guest details
      if (!guestPhone || !guestName || !guestStreet || !guestCityState || !guestCountry) {
        showToast("Please fill out all contact details and shipping address fields.", "warning");
        return;
      }
    }

    setIsProcessingCheckout(true);

    // 1. Load Razorpay Script
    const isScriptLoaded = await loadRazorpayScript();
    if (!isScriptLoaded) {
      showToast("Failed to load Razorpay payment gateway. Please check your internet connection.", "error");
      setIsProcessingCheckout(false);
      return;
    }

    try {
      // 2. Call /api/checkout/initiate (creates order + initiates Razorpay payment)
      const resOrder = await fetch("/api/checkout/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address_id: selectedAddress?.id,
          provider: "razorpay",
          shipping_amount: shippingCost.toFixed(2),
          discount_amount: discountAmount.toFixed(2),
          shipping_address: !selectedAddress
            ? {
                recipient_name: guestName,
                phone: guestPhone,
                line1: guestStreet,
                city: guestCityState.split(",")[0]?.trim() || guestCityState || "City",
                state: guestCityState.split(",")[1]?.trim() || "State",
                postal_code: guestCityState.split(",")[2]?.trim() || "000000",
                country: guestCountry || "IN",
              }
            : undefined,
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
                  razorpay_payment_id: response.razorpay_payment_id,
                  succeed: true,
                }),
              });
            }

            clearCart();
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
          name: orderData.shipping_address?.name || (isLoggedIn ? (selectedAddress?.name || "") : guestName),
          contact: orderData.shipping_address?.phone || (isLoggedIn ? (selectedAddress?.phone || "") : guestPhone),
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

            {/* Authentication / Contact flow */}
            {!isLoggedIn && (
              <>
                {isOtpMandatory ? (
                  <div className={styles.loginWall}>
                    <p className={styles.loginWallText}>OTP verification is required to proceed with purchase.</p>
                    <button
                      className={styles.loginWallBtn}
                      type="button"
                      onClick={() => setLoginModalOpen(true)}
                    >
                      Log in / Verify OTP
                    </button>
                  </div>
                ) : (
                  <div className={styles.guestSection}>
                    <div className={styles.guestSectionHeader}>
                      <h4 className={styles.sectionTitle}>Contact</h4>
                      <div className={styles.loginOffer}>
                        <span>Have an account?</span>
                        <button
                          type="button"
                          className={styles.loginBtnLink}
                          onClick={() => setLoginModalOpen(true)}
                        >
                          Log in
                        </button>
                      </div>
                    </div>

                    <div className={styles.formGroup}>
                      <label className={styles.formLabel}>Phone number</label>
                      <input
                        type="tel"
                        placeholder="e.g. +44 7911 123456"
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        className={styles.guestInput}
                        required
                      />
                    </div>

                    <div className={styles.checkboxGroup}>
                      <label className={styles.checkboxLabel}>
                        <input
                          type="checkbox"
                          checked={createAccountOpt}
                          onChange={(e) => setCreateAccountOpt(e.target.checked)}
                          className={styles.checkboxInput}
                        />
                        <span>Create an account for faster checkout next time</span>
                      </label>
                    </div>

                    {createAccountOpt && (
                      <div className={styles.accountCreationSubForm}>
                        {isSignupOtpMandatory ? (
                          <p className={styles.otpNotice}>An OTP will be sent to confirm registration upon proceeding.</p>
                        ) : (
                          <p className={styles.otpNotice}>Your phone number will be used as your account login password.</p>
                        )}
                      </div>
                    )}

                    <div className={styles.checkboxGroup}>
                      <label className={styles.checkboxLabel}>
                        <input
                          type="checkbox"
                          checked={emailOffers}
                          onChange={(e) => setEmailOffers(e.target.checked)}
                          className={styles.checkboxInput}
                        />
                        <span>Email me with news and offers</span>
                      </label>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Shipping Address Section */}
            {(isLoggedIn || (!isLoggedIn && !isOtpMandatory)) && (
              <div className={styles.addressSection}>
                {isLoggedIn ? (
                  <>
                    <div className={styles.sectionHeader}>
                      <h4 className={styles.sectionTitle}>Shipping Address</h4>
                      <div className={styles.addressActions}>
                        {selectedAddress && (
                          <button
                            type="button"
                            className={styles.editAddressBtn}
                            onClick={() => openEditAddressModal(selectedAddress)}
                          >
                            Edit
                          </button>
                        )}
                        {addresses.length > 0 && (
                          <button
                            type="button"
                            className={styles.changeAddressBtn}
                            onClick={() => setIsSelectingAddress(!isSelectingAddress)}
                          >
                            {isSelectingAddress ? "Done" : "Change"}
                          </button>
                        )}
                      </div>
                    </div>

                    {addresses.length === 0 ? (
                      <div className={styles.noAddressBox}>
                        <p className={styles.noAddressText}>No shipping addresses saved.</p>
                        <button
                          type="button"
                          className={styles.addAddressLink}
                          onClick={openAddAddressModal}
                        >
                          Add Address
                        </button>
                      </div>
                    ) : (
                      <>
                        {selectedAddress && (
                          <div className={styles.selectedAddressCard}>
                            <div className={styles.selectedHeader}>
                              <span className={styles.selectedName}>{selectedAddress.name}</span>
                              {selectedAddress.isDefault && (
                                <span className={styles.miniBadge}>Default</span>
                              )}
                            </div>
                            <p className={styles.selectedStreet}>{selectedAddress.street || selectedAddress.streetAddress1}</p>
                            <p className={styles.selectedCity}>{selectedAddress.cityState}</p>
                            {selectedAddress.phone && <p className={styles.selectedCity}>Phone: {selectedAddress.phone}</p>}
                          </div>
                        )}

                        {isSelectingAddress && (
                          <div className={styles.otherAddressesSection}>
                            <span className={styles.otherAddressesTitle}>Choose another address:</span>
                            {addresses.filter((addr) => addr.id !== selectedAddress?.id).length === 0 ? (
                              <p className={styles.noOtherText}>No other addresses saved.</p>
                            ) : (
                              <div className={styles.addressSelectorList}>
                                {addresses
                                  .filter((addr) => addr.id !== selectedAddress?.id)
                                  .map((addr) => (
                                    <div
                                      key={addr.id}
                                      className={styles.selectorCard}
                                      onClick={() => {
                                        selectAddress(addr.id);
                                        setIsSelectingAddress(false);
                                      }}
                                    >
                                      <div className={styles.selectorHeader}>
                                        <span className={styles.selectorName}>{addr.name}</span>
                                        {addr.isDefault && <span className={styles.miniBadge}>Default</span>}
                                      </div>
                                      <p className={styles.selectorStreet}>{addr.street || addr.streetAddress1}</p>
                                      <p className={styles.selectorCity}>{addr.cityState}</p>
                                    </div>
                                  ))}
                              </div>
                            )}
                            <div style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
                              <button
                                type="button"
                                className={styles.manageAddressBtnInline}
                                onClick={openAddAddressModal}
                                style={{ background: "var(--foreground)", color: "var(--background)" }}
                              >
                                + Add Address
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <h4 className={styles.sectionTitle} style={{ marginBottom: "12px" }}>Shipping Address</h4>
                    <div className={styles.formGrid}>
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
                        <label className={styles.formLabel}>City, State & Zip Code</label>
                        <input
                          type="text"
                          placeholder="London, NW1 6XE"
                          value={guestCityState}
                          onChange={(e) => setGuestCityState(e.target.value)}
                          className={styles.guestInput}
                          required
                        />
                      </div>
                      <div className={styles.formGroup}>
                        <label className={styles.formLabel}>Country</label>
                        <input
                          type="text"
                          placeholder="UK"
                          value={guestCountry}
                          onChange={(e) => setGuestCountry(e.target.value)}
                          className={styles.guestInput}
                          required
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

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
                <span>{CURRENCY_SYMBOL}{shippingCost.toFixed(2)}</span>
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

      {/* In-Cart Address Create/Edit Modal */}
      {isAddressModalOpen && (
        <div className={styles.cartAddressModalOverlay} onClick={() => setIsAddressModalOpen(false)}>
          <div className={styles.cartAddressModalContent} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 style={{ fontSize: "16px", fontWeight: "750" }}>
                {editingCartAddressId ? "Edit Shipping Address" : "Add Shipping Address"}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddressModalOpen(false)}
                style={{ background: "none", border: "none", fontSize: "22px", cursor: "pointer", color: "var(--text-secondary)", lineHeight: 1 }}
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveModalAddress} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Full Name / Label *</label>
                <input
                  type="text"
                  className={styles.formInput}
                  value={modalAddrName}
                  onChange={(e) => setModalAddrName(e.target.value)}
                  placeholder="e.g. Home, Jane Doe"
                  required
                />
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Street Address *</label>
                <input
                  type="text"
                  className={styles.formInput}
                  value={modalAddrStreet}
                  onChange={(e) => setModalAddrStreet(e.target.value)}
                  placeholder="e.g. MG Road, Trinity Metro"
                  required
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>City *</label>
                  <input
                    type="text"
                    className={styles.formInput}
                    value={modalAddrCity}
                    onChange={(e) => setModalAddrCity(e.target.value)}
                    placeholder="e.g. Bengaluru"
                    required
                  />
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>State *</label>
                  <input
                    type="text"
                    className={styles.formInput}
                    value={modalAddrState}
                    onChange={(e) => setModalAddrState(e.target.value)}
                    placeholder="e.g. Karnataka"
                    required
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Postal Code *</label>
                  <input
                    type="text"
                    className={styles.formInput}
                    value={modalAddrPostalCode}
                    onChange={(e) => setModalAddrPostalCode(e.target.value)}
                    placeholder="e.g. 560001"
                    required
                  />
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Country *</label>
                  <input
                    type="text"
                    className={styles.formInput}
                    value={modalAddrCountry}
                    onChange={(e) => setModalAddrCountry(e.target.value)}
                    placeholder="e.g. India"
                    required
                  />
                </div>
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Phone Number *</label>
                <input
                  type="tel"
                  className={styles.formInput}
                  value={modalAddrPhone}
                  onChange={(e) => setModalAddrPhone(e.target.value)}
                  placeholder="e.g. +91 9876543210"
                  required
                />
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "8px", margin: "6px 0" }}>
                <input
                  type="checkbox"
                  id="modal-default-addr"
                  checked={modalAddrDefault}
                  onChange={(e) => setModalAddrDefault(e.target.checked)}
                />
                <label htmlFor="modal-default-addr" style={{ fontSize: "12px", cursor: "pointer" }}>
                  Set as default shipping address
                </label>
              </div>

              <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
                <button
                  type="submit"
                  disabled={isModalSaving}
                  style={{
                    flex: 1,
                    height: "44px",
                    borderRadius: "22px",
                    backgroundColor: "var(--foreground)",
                    color: "var(--background)",
                    fontWeight: 700,
                    border: "none",
                    cursor: "pointer"
                  }}
                >
                  {isModalSaving ? "Saving..." : editingCartAddressId ? "Update Address" : "Save Address"}
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddressModalOpen(false)}
                  style={{
                    height: "44px",
                    padding: "0 20px",
                    borderRadius: "22px",
                    backgroundColor: "transparent",
                    color: "var(--text-secondary)",
                    border: "1px solid var(--border-color)",
                    cursor: "pointer"
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <BottomNav />
    </MobileContainer>
  );
}
