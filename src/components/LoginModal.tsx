"use client";

import React, { useState, useRef, useEffect } from "react";
import { useCart } from "@/context/CartContext";
import { X, Phone, KeyRound, ChevronRight, Check } from "lucide-react";
import Link from "next/link";
import styles from "./LoginModal.module.css";

export default function LoginModal() {
  const { isLoginModalOpen, setLoginModalOpen, login } = useCart();
  const [step, setStep] = useState<1 | 2>(1);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [error, setError] = useState("");
  const [countdown, setCountdown] = useState(59);

  const otpRefs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ];

  // Countdown timer for resending OTP
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (step === 2 && countdown > 0) {
      timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [step, countdown]);

  if (!isLoginModalOpen) return null;

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const cleaned = phoneNumber.replace(/\D/g, "");
    if (cleaned.length < 10) {
      setError("Please enter a valid 10-digit phone number");
      return;
    }

    try {
      const formattedPhone = `+91${cleaned}`;
      const response = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ phone: formattedPhone }),
      });
      const resData = await response.json();
      if (!response.ok) {
        setError(resData.error || "Failed to request verification code");
        return;
      }
      setStep(2);
      setCountdown(59);
    } catch (err) {
      setStep(2);
      setCountdown(59);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    setError("");
    const newVal = value.replace(/\D/g, "");
    const updated = [...otp];
    updated[index] = newVal.substring(newVal.length - 1);
    setOtp(updated);

    // Autofocus next input
    if (newVal && index < 5) {
      otpRefs[index + 1].current?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      otpRefs[index - 1].current?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const code = otp.join("");
    if (code.length < 6) {
      setError("Please enter all 6 digits of the OTP");
      return;
    }

    try {
      const cleaned = phoneNumber.replace(/\D/g, "");
      const formattedPhone = `+91${cleaned}`;
      const response = await fetch("/api/auth/otp/confirm", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ phone: formattedPhone, otp: code }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Verification failed");
        return;
      }

      // Fetch profile details immediately to hydrate the state completely!
      try {
        const meRes = await fetch("/api/auth/me");
        const meData = meRes.ok ? await meRes.json() : null;
        if (meData) {
          login(meData.phone, meData.email, meData.name, meData.ordersCount, meData.addresses, meData.token || data.token, meData.id);
        } else {
          login(formattedPhone, data.user?.email, undefined, undefined, undefined, data.token, data.user?.id);
        }
      } catch {
        login(formattedPhone, data.user?.email, undefined, undefined, undefined, data.token, data.user?.id);
      }

      setLoginModalOpen(false);
      resetState();
    } catch (err) {
      setError("Authentication service connection failed.");
    }
  };

  const resetState = () => {
    setStep(1);
    setPhoneNumber("");
    setOtp(["", "", "", "", "", ""]);
    setError("");
  };

  return (
    <div className={styles.overlay} onClick={() => setLoginModalOpen(false)}>
      <div
        className={styles.modalCard}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          className={styles.closeBtn}
          onClick={() => setLoginModalOpen(false)}
          aria-label="Close"
        >
          <X size={20} />
        </button>

        {/* Title and Logo */}
        <div className={styles.header}>
          <div >
            <img src="/logo/logo.png" alt="Frameji" width={100} height={25} style={{ objectFit: "contain" }} />
          </div>
          <br />
          <p className={styles.subtitle}>
            {step === 1 ? "Enter your phone number to sign in or register" : "Verify code sent to your phone"}
          </p>
        </div>

        {/* Errors banner */}
        {error && <div className={styles.errorBanner}>{error}</div>}

        {step === 1 ? (
          <form onSubmit={handleSendOtp} className={styles.form}>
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

            <button type="submit" className={styles.submitBtn}>
              <span>Get Verification Code</span>
              <ChevronRight size={16} />
            </button>

            {/* <p className={styles.testHint}>
              Hint: Enter any 10-digit number & check backend console logs for OTP code.
            </p> */}
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className={styles.form}>
            <div className={styles.otpGrid}>
              {otp.map((digit, index) => (
                <input
                  key={index}
                  ref={otpRefs[index]}
                  type="text"
                  pattern="[0-9]*"
                  inputMode="numeric"
                  maxLength={1}
                  className={styles.otpInput}
                  value={digit}
                  onChange={(e) => handleOtpChange(index, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                  autoFocus={index === 0}
                />
              ))}
            </div>

            <div className={styles.timerRow}>
              {countdown > 0 ? (
                <span className={styles.timerText}>Resend code in {countdown}s</span>
              ) : (
                <button
                  type="button"
                  className={styles.resendBtn}
                  onClick={async () => {
                    setError("");
                    const cleaned = phoneNumber.replace(/\D/g, "");
                    const formattedPhone = `+91${cleaned}`;
                    try {
                      const graphqlUrl = process.env.NEXT_PUBLIC_GRAPHQL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/graphql";
                      const tenantId = process.env.NEXT_PUBLIC_TENANT_ID || "8b195902-5805-41dc-9525-0fd490c0c4f7";
                      const query = `
                        mutation OtpRequest($phone: String!) {
                          otpRequest(phone: $phone) {
                            success
                            accountErrors {
                              field
                              message
                            }
                          }
                        }
                      `;
                      const response = await fetch(graphqlUrl, {
                        method: "POST",
                        headers: {
                          "Content-Type": "application/json",
                          "X-Tenant-ID": tenantId,
                        },
                        body: JSON.stringify({
                          query,
                          variables: { phone: formattedPhone }
                        })
                      });
                      const resData = await response.json();
                      if (resData.errors && resData.errors.length > 0) {
                        const firstError = resData.errors[0].message;
                        if (firstError.includes("OTP_NOT_CONFIGURED")) {
                          setError("OTP verification is not configured on the server.");
                        } else {
                          setError(firstError);
                        }
                        return;
                      }
                      const result = resData?.data?.otpRequest;
                      if (result && result.success) {
                        setCountdown(59);
                        setError("Verification code resent to your phone.");
                      } else {
                        const errorMsg = result?.accountErrors?.[0]?.message || "Failed to resend code";
                        setError(errorMsg);
                      }
                    } catch (err) {
                      setError("Could not connect to service.");
                    }
                  }}
                >
                  Resend verification code
                </button>
              )}
            </div>

            <button type="submit" className={styles.submitBtn}>
              <Check size={16} />
              <span>Verify & Sign In</span>
            </button>

            <button
              type="button"
              className={styles.backBtn}
              onClick={() => setStep(1)}
            >
              Change phone number
            </button>
          </form>
        )}

        {/* Policy Links */}
        <div className={styles.policyLinks}>
          By continuing, you agree to our{" "}
          <Link
            href="/terms"
            className={styles.policyLink}
            onClick={() => setLoginModalOpen(false)}
          >
            Terms & Conditions
          </Link>{" "}
          and{" "}
          <Link
            href="/privacy"
            className={styles.policyLink}
            onClick={() => setLoginModalOpen(false)}
          >
            Privacy Policy
          </Link>.
        </div>
      </div>
    </div>
  );
}
