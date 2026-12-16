"use client";

import React, { useState } from "react";
import { useCart } from "@/context/CartContext";
import { useBranding } from "@/context/BrandingContext";
import { trackCompleteRegistration } from "@/utils/metaPixel";
import { X, Phone, User, ChevronRight } from "lucide-react";
import Link from "next/link";
import styles from "./LoginModal.module.css";

export default function LoginModal() {
  const { isLoginModalOpen, setLoginModalOpen, login } = useCart();
  const branding = useBranding();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isLoginModalOpen) return null;

  const resetState = () => {
    setPhoneNumber("");
    setFullName("");
    setError("");
    setIsSubmitting(false);
  };

  const handleClose = () => {
    setLoginModalOpen(false);
    resetState();
  };

  const handlePhoneLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const cleaned = phoneNumber.replace(/\D/g, "");
    if (cleaned.length < 10) {
      setError("Please enter a valid 10-digit phone number");
      return;
    }

    try {
      setIsSubmitting(true);
      const formattedPhone = `+91${cleaned}`;
      const response = await fetch("/api/auth/login/phone", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phone: formattedPhone,
          ...(fullName.trim() ? { full_name: fullName.trim() } : {}),
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        setError(data.error || "Sign in failed");
        return;
      }

      trackCompleteRegistration("phone");

      try {
        const meRes = await fetch("/api/auth/me");
        const meData = meRes.ok ? await meRes.json() : null;
        if (meData) {
          login(
            meData.phone,
            meData.email,
            meData.name || meData.full_name,
            meData.ordersCount,
            meData.addresses,
            meData.token || data.token,
            meData.id
          );
        } else {
          login(
            formattedPhone,
            data.user?.email,
            data.user?.name,
            undefined,
            undefined,
            data.token,
            data.user?.id
          );
        }
      } catch {
        login(
          formattedPhone,
          data.user?.email,
          data.user?.name,
          undefined,
          undefined,
          data.token,
          data.user?.id
        );
      }

      setLoginModalOpen(false);
      resetState();
    } catch {
      setError("Authentication service connection failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={handleClose}>
      <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
        <button
          className={styles.closeBtn}
          onClick={handleClose}
          aria-label="Close modal"
        >
          <X size={20} />
        </button>

        {/* Title and Logo */}
        <div className={styles.header}>
          {branding.logo_url ? (
            <div>
              <img
                src={branding.logo_url}
                alt={branding.logo_alt || branding.brand_name || "Logo"}
                width={100}
                height={25}
                style={{ objectFit: "contain" }}
              />
            </div>
          ) : branding.brand_name ? (
            <h3 className={styles.title}>{branding.brand_name}</h3>
          ) : null}
          <br />
          <p className={styles.subtitle}>
            Enter your mobile number to sign in or create an account
          </p>
        </div>

        {/* Errors banner */}
        {error && <div className={styles.errorBanner}>{error}</div>}

        <form onSubmit={handlePhoneLogin} className={styles.form}>
          <div className={styles.inputContainer}>
            <span className={styles.countryCode}>+91</span>
            <div className={styles.inputWrapper}>
              <Phone size={18} className={styles.inputIcon} />
              <input
                type="tel"
                placeholder="Phone number"
                className={styles.inputField}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                maxLength={14}
                autoFocus
              />
            </div>
          </div>

          <div className={styles.inputContainer}>
            <div className={styles.inputWrapper}>
              <User size={18} className={styles.inputIcon} />
              <input
                type="text"
                placeholder="Your name (optional)"
                className={styles.inputField}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={120}
              />
            </div>
          </div>

          <button
            type="submit"
            className={styles.submitBtn}
            disabled={isSubmitting}
          >
            <span>{isSubmitting ? "Signing in..." : "Continue"}</span>
            <ChevronRight size={16} />
          </button>
        </form>

        <p className={styles.policyLinks}>
          By continuing, you agree to our{" "}
          <Link href="/terms" className={styles.policyLink} onClick={handleClose}>
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className={styles.policyLink} onClick={handleClose}>
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
