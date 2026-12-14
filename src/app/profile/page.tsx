"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import MobileContainer from "@/components/MobileContainer";
import BottomNav from "@/components/BottomNav";
import { useCart } from "@/context/CartContext";
import {
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  MapPin,
  CreditCard,
  Tag,
  Settings,
  LogOut,
  User,
  Heart,
} from "lucide-react";
import styles from "./page.module.css";

interface MenuItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: string;
  isRed?: boolean;
}

export default function ProfilePage() {
  const router = useRouter();
  const { isLoggedIn, user, logout, setLoginModalOpen, favouritesCount, addresses, cartCount, setSidebarOpen } = useCart();

  const handleCartClick = () => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      router.push("/cart");
    } else {
      setSidebarOpen(true);
    }
  };

  const [ordersCount, setOrdersCount] = useState<number>(user?.ordersCount ?? 0);
  const [couponsCount, setCouponsCount] = useState<number>(0);
  const [favCount, setFavCount] = useState<number>(favouritesCount);
  const [addressCount, setAddressCount] = useState<number>(addresses?.length ?? 0);

  useEffect(() => {
    // 1. Fetch Coupons count from API
    async function loadCoupons() {
      try {
        const res = await fetch("/api/coupons");
        if (res.ok) {
          const data = await res.json();
          const activeCoupons = Array.isArray(data.coupons)
            ? data.coupons.filter((c: any) => c.is_active !== false)
            : [];
          setCouponsCount(activeCoupons.length || data.total || 0);
        }
      } catch (err) {
        console.warn("Error fetching coupons count:", err);
      }
    }

    // 2. Fetch Favourites count from API
    async function loadFavourites() {
      try {
        const customerId = user?.id;
        const url = customerId
          ? `/api/favourites?customer_id=${encodeURIComponent(customerId)}`
          : "/api/favourites";
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          const count = data.total_count ?? (Array.isArray(data.items) ? data.items.length : 0);
          setFavCount(count);
        }
      } catch (err) {
        console.warn("Error fetching favourites count:", err);
      }
    }

    // 3. Fetch Orders count from API
    async function loadOrders() {
      try {
        const token = typeof window !== "undefined" ? localStorage.getItem("saleor_auth_access_token") : null;
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;

        const res = await fetch("/api/orders", { headers });
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data.total === "number") {
            setOrdersCount(data.total);
            return;
          }
        }
      } catch (err) {
        console.warn("Error fetching orders count:", err);
      }
      if (user?.ordersCount !== undefined) {
        setOrdersCount(user.ordersCount);
      }
    }

    // 4. Fetch Addresses count from API
    async function loadAddresses() {
      try {
        const token = typeof window !== "undefined" ? localStorage.getItem("saleor_auth_access_token") : null;
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;

        const res = await fetch("/api/addresses", { headers });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.addresses)) {
            setAddressCount(data.addresses.length);
            return;
          }
        }
      } catch (err) {
        console.warn("Error fetching addresses count:", err);
      }
      if (addresses && addresses.length > 0) {
        setAddressCount(addresses.length);
      }
    }

    loadCoupons();
    loadFavourites();
    if (isLoggedIn) {
      loadOrders();
      loadAddresses();
    }

    const handleFavUpdate = () => {
      loadFavourites();
    };
    window.addEventListener("favourites_updated", handleFavUpdate);

    return () => {
      window.removeEventListener("favourites_updated", handleFavUpdate);
    };
  }, [isLoggedIn, user?.id, user?.ordersCount, addresses?.length]);

  // Keep synced with CartContext if updated
  useEffect(() => {
    if (favouritesCount !== undefined && favouritesCount !== favCount) {
      setFavCount(favouritesCount);
    }
  }, [favouritesCount]);

  useEffect(() => {
    if (addresses?.length !== undefined && addresses.length !== addressCount) {
      setAddressCount(addresses.length);
    }
  }, [addresses?.length]);

  const menuItems: MenuItem[] = [
    {
      id: "orders",
      label: "My Orders",
      icon: <ShoppingBag size={20} strokeWidth={1.8} />,
      badge: ordersCount > 0 ? `${ordersCount} ${ordersCount === 1 ? "Order" : "Orders"}` : undefined,
    },
    {
      id: "favourites",
      label: "My Favourites",
      icon: <Heart size={20} strokeWidth={1.8} />,
      badge: favCount > 0 ? `${favCount} ${favCount === 1 ? "Item" : "Items"}` : undefined,
    },
    // {
    //   id: "payment",
    //   label: "Payment Methods",
    //   icon: <CreditCard size={20} strokeWidth={1.8} />,
    // },
    // {
    //   id: "promos",
    //   label: "Promo Codes",
    //   icon: <Tag size={20} strokeWidth={1.8} />,
    //   badge: couponsCount > 0 ? `${couponsCount} Active` : undefined,
    // },
    // {
    //   id: "settings",
    //   label: "Settings",
    //   icon: <Settings size={20} strokeWidth={1.8} />,
    // },
    {
      id: "logout",
      label: "Log Out",
      icon: <LogOut size={20} strokeWidth={1.8} />,
      isRed: true,
    },
  ];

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
        <h2 className={styles.title}>My Profile</h2>
        <button
          className={styles.iconButton}
          aria-label="Shopping Cart"
          onClick={handleCartClick}
          style={{ position: "relative" }}
        >
          <ShoppingBag size={22} strokeWidth={1.8} className={styles.icon} />
          {cartCount > 0 && (
            <span
              style={{
                position: "absolute",
                top: -4,
                right: -4,
                minWidth: 16,
                height: 16,
                padding: "0 4px",
                backgroundColor: "var(--like-active)",
                color: "#ffffff",
                borderRadius: 8,
                fontSize: 9,
                fontWeight: 800,
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                border: "1.5px solid var(--background)",
              }}
            >
              {cartCount}
            </span>
          )}
        </button>
        
      </header>

      <main className={styles.mainContent}>
        {!isLoggedIn || !user ? (
          /* Logged out state */
          <div className={styles.loggedOutCard}>
            <div className={styles.loggedOutIconCircle}>
              <User size={36} />
            </div>
            <h3 className={styles.loggedOutTitle}>Sign in to your account</h3>
            <p className={styles.loggedOutText}>
              Track your orders, manage shipping addresses, and use exclusive coupons.
            </p>
            <button
              type="button"
              className={styles.loginBtn}
              onClick={() => setLoginModalOpen(true)}
            >
              Sign In / Register
            </button>
          </div>
        ) : (
          /* Split grid wrapper for responsive layouts */
          <div className={styles.responsiveWrapper}>
            {/* Left Column - Details */}
            <div className={styles.detailsBlock}>
              {/* User Avatar Card */}
              <div className={styles.userCard}>
                <div className={styles.avatarContainer}>
                  <Image
                    src={user.avatar}
                    alt={`${user.name} Profile`}
                    width={96}
                    height={96}
                    className={styles.avatar}
                    priority
                  />
                </div>
                <h3 className={styles.userName}>{user.name}</h3>
                <p className={styles.userEmail}>{user.email}</p>
                <p className={styles.userPhone}>{user.phone}</p>
              </div>

              {/* Statistics */}
              <div className={styles.statsRow}>
                <div
                  className={styles.statBox}
                  onClick={() => router.push("/orders")}
                  style={{ cursor: "pointer" }}
                >
                  <span className={styles.statValue}>{ordersCount}</span>
                  <span className={styles.statLabel}>Orders</span>
                </div>
                <div
                  className={styles.statBox}
                  onClick={() => router.push("/favourites")}
                  style={{ cursor: "pointer" }}
                >
                  <span className={styles.statValue}>{favCount}</span>
                  <span className={styles.statLabel}>Favorites</span>
                </div>
                <div
                  className={styles.statBox}
                  onClick={() => router.push("/coupons")}
                  style={{ cursor: "pointer" }}
                >
                  <span className={styles.statValue}>{couponsCount}</span>
                  <span className={styles.statLabel}>Coupons</span>
                </div>
              </div>
            </div>

            {/* Right Column - Options List */}
            <div className={styles.menuBlock}>
              <div className={styles.menuList}>
                {menuItems.map((item) => (
                  <button
                    key={item.id}
                    className={`${styles.menuItem} ${item.isRed ? styles.menuItemRed : ""}`}
                    onClick={() => {
                      if (item.id === "orders") {
                        router.push("/orders");
                      } else if (item.id === "favourites") {
                        router.push("/favourites");
                      } else if (item.id === "shipping") {
                        router.push("/cart");
                      } else if (item.id === "promos") {
                        router.push("/coupons");
                      } else if (item.id === "logout") {
                        logout();
                      }
                    }}
                    type="button"
                  >
                    <div className={styles.itemLeft}>
                      <div className={styles.iconWrapper}>{item.icon}</div>
                      <span className={styles.itemLabel}>{item.label}</span>
                    </div>
                    <div className={styles.itemRight}>
                      {item.badge && <span className={styles.itemBadge}>{item.badge}</span>}
                      <ChevronRight size={18} strokeWidth={1.8} className={styles.chevron} />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      <BottomNav />
    </MobileContainer>
  );
}
