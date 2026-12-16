"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./CookieConsent.module.css";

const CONSENT_KEY = "frameji_cookie_consent";

export default function CookieConsent() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CONSENT_KEY);
      if (!saved) {
        setVisible(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleChoice = (choice: "accepted" | "declined") => {
    try {
      localStorage.setItem(CONSENT_KEY, choice);
    } catch {
      // Ignore storage errors
    }
    if (typeof window !== "undefined" && typeof window.fbq === "function") {
      window.fbq("consent", choice === "accepted" ? "grant" : "revoke");
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className={styles.banner} role="dialog" aria-label="Cookie consent">
      <p className={styles.text}>
        We use cookies to improve your shopping experience and measure ad performance. See our{" "}
        <Link href="/privacy" style={{ textDecoration: "underline", fontWeight: 600 }}>
          Privacy Policy
        </Link>
        .
      </p>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.declineBtn}
          onClick={() => handleChoice("declined")}
        >
          Decline
        </button>
        <button
          type="button"
          className={styles.acceptBtn}
          onClick={() => handleChoice("accepted")}
        >
          Accept
        </button>
      </div>
    </div>
  );
}

