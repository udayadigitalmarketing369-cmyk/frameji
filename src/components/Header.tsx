"use client";

import React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ShoppingBag, Bell } from "lucide-react";
import { useCart } from "@/context/CartContext";
import styles from "./Header.module.css";

export default function Header() {
  const router = useRouter();
  const { cartCount, setSidebarOpen, isLoggedIn, user, setLoginModalOpen } = useCart();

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
      <div 
        className={styles.profileContainer} 
        onClick={handleProfileClick}
        style={{ cursor: "pointer" }}
      >
        <Image
          src={isLoggedIn && user ? user.avatar : `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%238c8c9a"><circle cx="12" cy="8" r="4"/><path d="M12 14c-6.1 0-8 4-8 4v2h16v-2s-1.9-4-8-4z"/></svg>`}
          alt="Profile Avatar"
          width={44}
          height={44}
          className={styles.profilePic}
          style={{ opacity: isLoggedIn ? 1 : 0.65 }}
          priority
        />
      </div>
      <div className={styles.actionsContainer}>
        <button 
          className={styles.iconButton} 
          aria-label="Shopping Cart"
          onClick={handleCartClick}
        >
          <ShoppingBag size={22} strokeWidth={1.8} className={styles.icon} />
          {cartCount > 0 && <span className={styles.cartBadge}>{cartCount}</span>}
        </button>
        <button className={styles.iconButton} aria-label="Notifications">
          <Bell size={22} strokeWidth={1.8} className={styles.icon} />
          <span className={styles.notificationBadge} />
        </button>
      </div>
    </header>
  );
}
