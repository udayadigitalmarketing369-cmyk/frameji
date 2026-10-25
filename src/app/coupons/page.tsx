"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import MobileContainer from "@/components/MobileContainer";
import BottomNav from "@/components/BottomNav";
import { useCart } from "@/context/CartContext";
import { useToast } from "@/context/ToastContext";
import { ChevronLeft, Info, Check, Trash2 } from "lucide-react";
import { CURRENCY_SYMBOL } from "@/utils/currency";
import styles from "./page.module.css";

interface Coupon {
  code: string;
  value: string;
  title: string;
  description: string;
  expiry: string;
}

export default function CouponsPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const { appliedCoupon, applyCoupon, removeCoupon } = useCart();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [manualCode, setManualCode] = useState("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    const fetchCoupons = async () => {
      try {
        // 1. Try local REST endpoint /api/coupons
        const res = await fetch("/api/coupons");
        if (res.ok) {
          const data = await res.json();
          if (data?.coupons && data.coupons.length > 0) {
            const mapped = data.coupons.map((c: any) => {
              const expiryDate = c.expires_at
                ? new Date(c.expires_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
                : "No Expiry";

              let valueText = "";
              if (c.percentage > 0) {
                valueText = `${c.percentage}% OFF`;
              } else if (c.amount_minor > 0) {
                valueText = `${CURRENCY_SYMBOL}${(c.amount_minor / 100).toFixed(0)} OFF`;
              } else {
                valueText = "SPECIAL";
              }

              const desc = c.description
                ? c.description
                : (c.min_cart_amount_minor > 0
                    ? `Valid on orders above ${CURRENCY_SYMBOL}${(c.min_cart_amount_minor / 100).toFixed(0)}`
                    : `Get ${valueText} on your order`);

              return {
                code: c.code,
                value: valueText,
                title: c.name || c.code,
                description: desc,
                expiry: `Expires: ${expiryDate}`,
              };
            });
            setCoupons(mapped);
            return;
          }
        }
      } catch (e) {
        console.warn("REST coupon fetch failed, trying GraphQL fallback:", e);
      }

      // 2. Fallback to GraphQL query GetVouchers
      try {
        const graphqlUrl = process.env.NEXT_PUBLIC_GRAPHQL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/graphql";
        const tenantId = process.env.NEXT_PUBLIC_TENANT_ID || "8b195902-5805-41dc-9525-0fd490c0c4f7";
        const query = `
          query GetVouchers {
            vouchers(first: 20) {
              edges {
                node {
                  id
                  name
                  code
                  discountValueType
                  discountValue
                  startDate
                  endDate
                }
              }
            }
          }
        `;

        const gqlRes = await fetch(graphqlUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Tenant-ID": tenantId,
          },
          body: JSON.stringify({ query }),
        });
        const resData = await gqlRes.json();
        const edges = resData?.data?.vouchers?.edges || [];
        if (edges.length > 0) {
          const mapped = edges.map((e: any) => {
            const v = e.node;
            const expiryDate = v.endDate
              ? new Date(v.endDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
              : "No Expiry";
            const valueText = v.discountValueType === "PERCENTAGE"
              ? `${v.discountValue}% OFF`
              : `${CURRENCY_SYMBOL}${v.discountValue} OFF`;

            return {
              code: v.code,
              value: valueText,
              title: v.name || v.code,
              description: `Get ${valueText} on your order!`,
              expiry: `Expires: ${expiryDate}`,
            };
          });
          setCoupons(mapped);
          return;
        }
      } catch (err) {
        console.error("Failed to fetch vouchers via GraphQL:", err);
      }

      setCoupons([]);
    };

    fetchCoupons();
  }, []);

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => {
      setCopiedCode(null);
    }, 2000);
  };

  const handleManualApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    const success = await applyCoupon(manualCode);
    if (success) {
      showToast(`Success! Coupon ${manualCode.toUpperCase()} applied.`, "success");
      setManualCode("");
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
        <h2 className={styles.title}>My Coupons</h2>
        <button
          onClick={() => showToast("Promo codes can be applied inside checkout carts.", "info")}
          className={styles.iconButton}
          aria-label="Help Info"
        >
          <Info size={20} strokeWidth={1.8} className={styles.icon} />
        </button>
      </header>

      <main className={styles.mainContent}>
        {/* Manual Input Form */}
        <div className={styles.manualSection}>
          <form onSubmit={handleManualApply} className={styles.manualForm}>
            <input
              type="text"
              placeholder="Enter promo code manually..."
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              className={styles.manualInput}
            />
            <button type="submit" className={styles.manualApplyBtn}>
              Apply
            </button>
          </form>

          {appliedCoupon && (
            <div className={styles.activeCouponAlert}>
              <div className={styles.activeAlertLeft}>
                <Check size={14} className={styles.activeCheck} strokeWidth={3} />
                <span className={styles.activeText}>
                  Active Coupon: <strong>{appliedCoupon}</strong>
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
        </div>

        {/* Coupons Ticket Cards List */}
        {coupons.length > 0 ? (
          <div className={styles.couponsList}>
            {coupons.map((coupon) => {
              const isApplied = appliedCoupon === coupon.code;
              return (
                <div key={coupon.code} className={`${styles.ticketCard} ${isApplied ? styles.ticketCardActive : ""}`}>
                  {/* Ticket Punchouts circles */}
                  <div className={styles.punchoutLeft} />
                  <div className={styles.punchoutRight} />

                  {/* Left Side (Value Indicator) */}
                  <div className={`${styles.valueSection} ${isApplied ? styles.valueSectionActive : ""}`}>
                    <span className={styles.valueText}>{coupon.value}</span>
                    <span className={styles.valueSub}>OFF</span>
                  </div>

                  {/* Dashed Separator */}
                  <div className={styles.divider} />

                  {/* Right Side (Promo Info and Actions) */}
                  <div className={styles.infoSection}>
                    <div className={styles.meta}>
                      <h3 className={styles.couponTitle}>{coupon.title}</h3>
                      <p className={styles.description}>{coupon.description}</p>
                      <span className={styles.expiry}>{coupon.expiry}</span>
                    </div>

                    <div className={styles.codeRow}>
                      <div className={styles.codeBox}>
                        <span className={styles.codeText}>{coupon.code}</span>
                      </div>

                      <div className={styles.actionsGroup}>
                        <button
                          onClick={() => handleCopy(coupon.code)}
                          className={`${styles.copyBtn} ${copiedCode === coupon.code ? styles.copiedActive : ""}`}
                          type="button"
                        >
                          {copiedCode === coupon.code ? "Copied!" : "Copy"}
                        </button>

                        <button
                          onClick={async () => {
                            if (isApplied) {
                              await removeCoupon();
                            } else {
                              await applyCoupon(coupon.code);
                            }
                          }}
                          className={`${styles.applyBtn} ${isApplied ? styles.applyBtnActive : styles.applyBtnInactive}`}
                          type="button"
                        >
                          {isApplied ? "Applied" : "Apply"}
                        </button>
                      </div>
                    </div>
                  </div>

                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ padding: "60px 20px", textAlign: "center", color: "var(--text-secondary)" }}>
            <p style={{ fontSize: "16px", fontWeight: 600 }}>No active coupons available right now.</p>
            <p style={{ fontSize: "13px", marginTop: "6px" }}>Check back later for special seasonal discounts!</p>
          </div>
        )}
      </main>

      <BottomNav />
    </MobileContainer>
  );
}
