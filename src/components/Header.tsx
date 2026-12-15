"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBag, Bell, User } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useBranding } from "@/context/BrandingContext";
import styles from "./Header.module.css";

export default function Header() {
  const router = useRouter();
  const { cartCount, setSidebarOpen, isLoggedIn, setLoginModalOpen } = useCart();
  const branding = useBranding();

  const handleCartClick = () => {
    if (window.innerWidth < 768) {
      router.push("/cart");
    } else {
      setSidebarOpen(true);
    }
  };

  const handleProfileClick = () => {
    if (isLoggedIn) {
      router.push("/profile");
    } else {
      setLoginModalOpen(true);
    }
  };

  return (
    <header className={styles.header}>
      <div className={styles.leftGroup}>
        <Link href="/" className={styles.brandLink} aria-label={branding.logo_alt || branding.brand_name || "Home"}>
          {branding.logo_url ? (
            <Image
              src={branding.logo_url}
              alt={branding.logo_alt || branding.brand_name || "Logo"}
              width={120}
              height={36}
              className={styles.brandLogo}
              priority
            />
          ) : (
            <span className={styles.brandName}>{branding.brand_name || branding.logo_alt}</span>
          )}
        </Link>
      </div>
      <div className={styles.actionsContainer}>
        {/* <div
          className={styles.profileContainer}
          onClick={handleProfileClick}
          style={{ cursor: "pointer" }}
          title={isLoggedIn ? "Profile" : "Sign in"}
        >
          <Image
            src={isLoggedIn && user ? user.avatar : `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%238c8c9a"><circle cx="12" cy="8" r="4"/><path d="M12 14c-6.1 0-8 4-8 4v2h16v-2s-1.9-4-8-4z"/></svg>`}
            alt="Profile Avatar"
            width={38}
            height={38}
            className={styles.profilePic}
            style={{ opacity: isLoggedIn ? 1 : 0.65 }}
            priority
          />
        </div> */}
        <button
          className={styles.iconButton}
          aria-label="User Profile"
          onClick={handleProfileClick}
        >
          <User size={22} strokeWidth={1.8} className={styles.icon} />
        </button>
        <button
          className={styles.iconButton}
          aria-label="Shopping Cart"
          onClick={handleCartClick}
        >
          <ShoppingBag size={22} strokeWidth={1.8} className={styles.icon} />
          {cartCount > 0 && <span className={styles.cartBadge}>{cartCount}</span>}
        </button>
        {/* <button className={styles.iconButton} aria-label="Notifications">
          <Bell size={22} strokeWidth={1.8} className={styles.icon} />
          <span className={styles.notificationBadge} />
        </button> */}
      </div>
    </header>
  );
}
