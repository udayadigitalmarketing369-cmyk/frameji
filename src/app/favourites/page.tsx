"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  Heart,
  ShoppingCart,
  Trash2,
  Check,
  Plus,
  Minus,
  ArrowRight,
  AlertCircle,
  Share2,
} from "lucide-react";
import MobileContainer from "@/components/MobileContainer";
import BottomNav from "@/components/BottomNav";
import { useCart } from "@/context/CartContext";
import { useToast } from "@/context/ToastContext";
import { FavouriteItem } from "@/services/saleor";
import { CURRENCY_SYMBOL } from "@/utils/currency";
import styles from "./page.module.css";

export default function FavouritesPage() {
  const router = useRouter();
  const { user, isLoggedIn, setLoginModalOpen, cartId, refreshCart } = useCart();
  const { showToast, showDialog } = useToast();

  const [items, setItems] = useState<FavouriteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeFilter, setActiveFilter] = useState<"all" | "in_stock" | "out_of_stock">("all");
  const [isProcessing, setIsProcessing] = useState(false);

  // Fetch favourites list
  const fetchFavourites = useCallback(async () => {
    try {
      setLoading(true);
      const customerId = user?.id;
      const url = customerId
        ? `/api/favourites?customer_id=${encodeURIComponent(customerId)}`
        : "/api/favourites";

      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.items)) {
          setItems(data.items);
        }
      }
    } catch (err) {
      console.error("Failed to load favourites:", err);
      showToast({
        title: "Error",
        message: "Could not load favourites. Please try again.",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [user?.id, showToast]);

  useEffect(() => {
    fetchFavourites();
    const handleUpdate = () => {
      fetchFavourites();
    };
    window.addEventListener("favourites_updated", handleUpdate);
    return () => {
      window.removeEventListener("favourites_updated", handleUpdate);
    };
  }, [fetchFavourites]);

  // Filter items
  const filteredItems = useMemo(() => {
    if (activeFilter === "in_stock") return items.filter((i) => i.is_in_stock);
    if (activeFilter === "out_of_stock") return items.filter((i) => !i.is_in_stock);
    return items;
  }, [items, activeFilter]);

  // Counts
  const inStockCount = useMemo(() => items.filter((i) => i.is_in_stock).length, [items]);
  const outOfStockCount = useMemo(() => items.filter((i) => !i.is_in_stock).length, [items]);

  // Selection toggles
  const isAllSelected = filteredItems.length > 0 && filteredItems.every((i) => selectedIds.includes(i.id));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredItems.map((i) => i.id));
    }
  };

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Quantity modification
  const handleUpdateQuantity = async (id: string, delta: number) => {
    const target = items.find((i) => i.id === id);
    if (!target) return;
    const newQty = Math.max(1, (target.desired_quantity || 1) + delta);

    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, desired_quantity: newQty } : it))
    );

    // Persist to backend /api/favourites
    try {
      await fetch("/api/favourites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: user?.id,
          product_id: target.product_id,
          variant_id: target.variant_id,
          desired_quantity: newQty,
        }),
      });
    } catch (_) {}
  };

  // Move single item to cart
  const handleMoveSingleToCart = async (item: FavouriteItem) => {
    if (!item.is_in_stock) {
      showToast({
        title: "Out of Stock",
        message: `${item.product_name} is currently out of stock.`,
        type: "warning",
      });
      return;
    }

    try {
      setIsProcessing(true);
      const res = await fetch("/api/favourites/move-selected-to-cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: user?.id,
          cart_id: cartId,
          favourite_ids: [item.id],
          delete_after_move: true,
        }),
      });

      const data = await res.json();
      if (data.success) {
        await refreshCart();
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        setSelectedIds((prev) => prev.filter((id) => id !== item.id));

        showToast({
          title: "Added to Cart",
          message: `${item.product_name} moved to your cart!`,
          type: "success",
        });
      } else {
        throw new Error(data.error || "Failed to move item to cart");
      }
    } catch (err: any) {
      showToast({
        title: "Error",
        message: err.message || "Failed to move to cart",
        type: "error",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Move selected to cart
  const handleMoveSelectedToCart = async () => {
    if (selectedIds.length === 0) return;

    try {
      setIsProcessing(true);
      const res = await fetch("/api/favourites/move-selected-to-cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: user?.id,
          cart_id: cartId,
          favourite_ids: selectedIds,
          delete_after_move: true,
        }),
      });

      const data = await res.json();
      if (data.success) {
        await refreshCart();
        const movedFavIds = (data.moved_items || []).map((m: any) => m.favourite_id);
        setItems((prev) => prev.filter((i) => !movedFavIds.includes(i.id)));
        setSelectedIds([]);

        if (data.moved_count > 0 && data.skipped_count > 0) {
          showToast({
            title: "Cart Updated",
            message: `Moved ${data.moved_count} item(s) to cart. ${data.skipped_count} out-of-stock item(s) kept in favourites.`,
            type: "warning",
          });
        } else if (data.moved_count > 0) {
          showToast({
            title: "Success",
            message: `Moved ${data.moved_count} item(s) to your cart!`,
            type: "success",
          });
        } else if (data.skipped_count > 0) {
          showToast({
            title: "Out of Stock",
            message: "Selected items are currently out of stock.",
            type: "warning",
          });
        }
      } else {
        throw new Error(data.error || "Failed to move items to cart");
      }
    } catch (err: any) {
      showToast({
        title: "Error",
        message: err.message || "Could not move selected items",
        type: "error",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Move all to cart
  const handleMoveAllToCart = async () => {
    if (items.length === 0) return;

    showDialog({
      title: "Move All to Cart?",
      message: `Do you want to transfer all available items from your favourites into your shopping cart?`,
      confirmLabel: "Move All",
      cancelLabel: "Cancel",
      onConfirm: async () => {
        try {
          setIsProcessing(true);
          const res = await fetch("/api/favourites/move-to-cart", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              customer_id: user?.id,
              cart_id: cartId,
              delete_after_move: true,
            }),
          });

          const data = await res.json();
          if (data.success) {
            await refreshCart();
            const movedFavIds = (data.moved_items || []).map((m: any) => m.favourite_id);
            setItems((prev) => prev.filter((i) => !movedFavIds.includes(i.id)));
            setSelectedIds([]);

            if (data.moved_count > 0 && data.skipped_count > 0) {
              showToast({
                title: "Cart Updated",
                message: `Moved ${data.moved_count} item(s) to cart. ${data.skipped_count} out-of-stock item(s) retained.`,
                type: "warning",
              });
            } else if (data.moved_count > 0) {
              showToast({
                title: "Moved All to Cart",
                message: `Transferred ${data.moved_count} item(s) to your shopping cart!`,
                type: "success",
              });
            } else {
              showToast({
                title: "No Available Items",
                message: "Items in your favourites are currently out of stock.",
                type: "warning",
              });
            }
          }
        } catch (err: any) {
          showToast({
            title: "Error",
            message: err.message || "Could not move all items",
            type: "error",
          });
        } finally {
          setIsProcessing(false);
        }
      },
    });
  };

  // Remove single item with dialog
  const handleRemoveItem = (item: FavouriteItem) => {
    showDialog({
      title: "Remove from Favourites",
      message: `Are you sure you want to remove "${item.product_name}" from your favourites?`,
      confirmLabel: "Remove",
      cancelLabel: "Keep",
      isDestructive: true,
      onConfirm: async () => {
        try {
          const customerId = user?.id;
          const url = customerId
            ? `/api/favourites/${encodeURIComponent(item.id)}?customer_id=${encodeURIComponent(customerId)}`
            : `/api/favourites/${encodeURIComponent(item.id)}`;
          const res = await fetch(url, { method: "DELETE" });
          if (res.ok) {
            setItems((prev) => prev.filter((i) => i.id !== item.id));
            setSelectedIds((prev) => prev.filter((id) => id !== item.id));
            window.dispatchEvent(new CustomEvent("favourites_updated"));
            showToast({
              title: "Removed",
              message: "Item removed from your favourites.",
              type: "info",
            });
          }
        } catch (err) {
          showToast({
            title: "Error",
            message: "Failed to remove item.",
            type: "error",
          });
        }
      },
    });
  };

  // Remove selected items
  const handleRemoveSelected = () => {
    if (selectedIds.length === 0) return;

    showDialog({
      title: "Remove Selected Items",
      message: `Are you sure you want to remove ${selectedIds.length} item(s) from your favourites?`,
      confirmLabel: "Remove All Selected",
      cancelLabel: "Cancel",
      isDestructive: true,
      onConfirm: async () => {
        try {
          const customerId = user?.id;
          await Promise.all(
            selectedIds.map((id) => {
              const url = customerId
                ? `/api/favourites/${encodeURIComponent(id)}?customer_id=${encodeURIComponent(customerId)}`
                : `/api/favourites/${encodeURIComponent(id)}`;
              return fetch(url, { method: "DELETE" });
            })
          );
          setItems((prev) => prev.filter((i) => !selectedIds.includes(i.id)));
          setSelectedIds([]);
          window.dispatchEvent(new CustomEvent("favourites_updated"));
          showToast({
            title: "Removed",
            message: "Selected items removed from your favourites.",
            type: "info",
          });
        } catch (err) {
          showToast({
            title: "Error",
            message: "Failed to remove some items.",
            type: "error",
          });
        }
      },
    });
  };

  // Calculate total price of selected items
  const selectedTotal = useMemo(() => {
    return items
      .filter((i) => selectedIds.includes(i.id))
      .reduce((sum, item) => sum + item.unit_price * (item.desired_quantity || 1), 0);
  }, [items, selectedIds]);

  return (
    <MobileContainer>
      {/* Top Header */}
      <header className={styles.header}>
        <button
          onClick={() => router.back()}
          className={styles.iconButton}
          aria-label="Go back"
        >
          <ChevronLeft size={22} strokeWidth={1.8} className={styles.icon} />
        </button>

        <div className={styles.titleContainer}>
          <span className={styles.title}>Favourites</span>
          {items.length > 0 && (
            <span className={styles.countBadge}>{items.length}</span>
          )}
        </div>

        <button
          onClick={() => {
            if (navigator.share) {
              navigator.share({
                title: "My Favourites",
                url: window.location.href,
              }).catch(() => {});
            } else {
              showToast({
                title: "Favourites Link",
                message: "Link copied to clipboard!",
                type: "info",
              });
            }
          }}
          className={styles.iconButton}
          aria-label="Share favourites"
        >
          <Share2 size={18} strokeWidth={1.8} className={styles.icon} />
        </button>
      </header>

      {/* Main Content Area */}
      <div className={styles.mainContent}>
        {/* Guest Information Hint */}
        {!isLoggedIn && (
          <div className={styles.guestBanner}>
            <span className={styles.guestText}>
              Browsing as guest. Sign in to sync your wishlist.
            </span>
            <button
              onClick={() => setLoginModalOpen(true)}
              className={styles.guestLoginBtn}
            >
              Sign In
            </button>
          </div>
        )}

        {loading ? (
          <div style={{ textAlign: "center", padding: "60px 0", color: "var(--text-secondary)" }}>
            Loading your favourites...
          </div>
        ) : items.length === 0 ? (
          /* Empty State */
          <div className={styles.emptyState}>
            <div className={styles.emptyIconCircle}>
              <Heart size={36} strokeWidth={1.5} color="var(--text-muted)" />
            </div>
            <h2 className={styles.emptyTitle}>Your favourites list is empty</h2>
            <p className={styles.emptySubtitle}>
              Tap the heart icon on products you love to save them here and shop anytime.
            </p>
            <button
              onClick={() => router.push("/products-v2")}
              className={styles.startShoppingBtn}
            >
              <span>Explore Products</span>
              <ArrowRight size={16} />
            </button>
          </div>
        ) : (
          <>
            {/* Filter Pills */}
            <div className={styles.filterRow}>
              <div className={styles.filterTabs}>
                <button
                  className={`${styles.filterTab} ${activeFilter === "all" ? styles.activeTab : ""}`}
                  onClick={() => setActiveFilter("all")}
                >
                  All ({items.length})
                </button>
                <button
                  className={`${styles.filterTab} ${activeFilter === "in_stock" ? styles.activeTab : ""}`}
                  onClick={() => setActiveFilter("in_stock")}
                >
                  In Stock ({inStockCount})
                </button>
                <button
                  className={`${styles.filterTab} ${activeFilter === "out_of_stock" ? styles.activeTab : ""}`}
                  onClick={() => setActiveFilter("out_of_stock")}
                >
                  Out of Stock ({outOfStockCount})
                </button>
              </div>
            </div>

            {/* Select All and Quick Action Bar */}
            <div className={styles.selectionBar}>
              <div className={styles.selectAllGroup} onClick={toggleSelectAll}>
                <div
                  className={`${styles.checkbox} ${isAllSelected ? styles.checkboxChecked : ""}`}
                >
                  {isAllSelected && <Check size={14} strokeWidth={3} />}
                </div>
                <span className={styles.selectAllLabel}>
                  {isAllSelected ? "Deselect All" : "Select All"}
                </span>
              </div>

              {inStockCount > 0 && (
                <button
                  onClick={handleMoveAllToCart}
                  className={styles.moveAllHeaderBtn}
                  disabled={isProcessing}
                >
                  Move all to cart
                </button>
              )}
            </div>

            {/* Favourites Item List */}
            <div className={styles.itemsList}>
              {filteredItems.map((item) => {
                const isSelected = selectedIds.includes(item.id);
                const quantity = item.desired_quantity || 1;

                return (
                  <div
                    key={item.id}
                    className={`${styles.itemCard} ${isSelected ? styles.itemCardSelected : ""}`}
                  >
                    <div className={styles.itemMainRow}>
                      {/* Checkbox */}
                      <div
                        className={styles.cardSelectArea}
                        onClick={() => toggleSelectItem(item.id)}
                      >
                        <div
                          className={`${styles.checkbox} ${isSelected ? styles.checkboxChecked : ""}`}
                        >
                          {isSelected && <Check size={14} strokeWidth={3} />}
                        </div>
                      </div>

                      {/* Image */}
                      <div
                        className={styles.imageWrapper}
                        onClick={() => router.push(`/product/${encodeURIComponent(item.product_id)}`)}
                        style={{ cursor: "pointer" }}
                      >
                        {item.image_url ? (
                          <Image
                            src={item.image_url}
                            alt={item.product_name}
                            fill
                            className={styles.itemImage}
                            unoptimized
                          />
                        ) : (
                          <div
                            style={{
                              width: "100%",
                              height: "100%",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: "22px",
                              fontWeight: 700,
                              color: "var(--text-secondary)",
                              backgroundColor: "var(--input-bg)",
                              userSelect: "none",
                            }}
                          >
                            !
                          </div>
                        )}
                      </div>

                      {/* Info */}
                      <div className={styles.itemInfo}>
                        <div className={styles.titleRow}>
                          <h3
                            className={styles.productName}
                            onClick={() => router.push(`/product/${encodeURIComponent(item.product_id)}`)}
                            style={{ cursor: "pointer" }}
                          >
                            {item.product_name}
                          </h3>
                          <button
                            onClick={() => handleRemoveItem(item)}
                            className={styles.deleteItemBtn}
                            aria-label="Remove item"
                          >
                            <Trash2 size={16} strokeWidth={1.8} />
                          </button>
                        </div>

                        {item.variant_title && (
                          <p className={styles.variantTitle}>{item.variant_title}</p>
                        )}

                        {/* Stock Badge */}
                        <div
                          className={`${styles.stockBadge} ${
                            item.is_in_stock ? styles.inStockBadge : styles.outOfStockBadge
                          }`}
                        >
                          <span className={styles.stockDot} />
                          {item.is_in_stock
                            ? `In Stock${item.stock_quantity ? ` (${item.stock_quantity} left)` : ""}`
                            : "Out of Stock"}
                        </div>
                      </div>
                    </div>

                    {/* Bottom Row: Price, Quantity Stepper, Move to Cart */}
                    <div className={styles.itemBottomRow}>
                      <div className={styles.priceGroup}>
                        <span className={styles.unitPrice}>
                          {CURRENCY_SYMBOL}{item.unit_price.toFixed(2)}
                        </span>
                      </div>

                      <div className={styles.quantityStepper}>
                        <button
                          className={styles.stepperBtn}
                          onClick={() => handleUpdateQuantity(item.id, -1)}
                          disabled={quantity <= 1}
                          aria-label="Decrease quantity"
                        >
                          <Minus size={12} strokeWidth={2.5} />
                        </button>
                        <span className={styles.stepperQty}>{quantity}</span>
                        <button
                          className={styles.stepperBtn}
                          onClick={() => handleUpdateQuantity(item.id, 1)}
                          disabled={item.is_in_stock && item.stock_quantity ? quantity >= item.stock_quantity : false}
                          aria-label="Increase quantity"
                        >
                          <Plus size={12} strokeWidth={2.5} />
                        </button>
                      </div>

                      <button
                        onClick={() => handleMoveSingleToCart(item)}
                        disabled={!item.is_in_stock || isProcessing}
                        className={styles.moveToCartItemBtn}
                      >
                        <ShoppingCart size={14} strokeWidth={2.2} />
                        <span>Move to Cart</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Floating Bottom Bar for Selected Items */}
      {selectedIds.length > 0 && (
        <div className={styles.stickyBarContainer}>
          <div className={styles.stickyBar}>
            <div className={styles.stickyInfo}>
              <span className={styles.stickySelectedCount}>
                {selectedIds.length} {selectedIds.length === 1 ? "item" : "items"} selected
              </span>
              <span className={styles.stickyTotalAmount}>
                Total: {CURRENCY_SYMBOL}{selectedTotal.toFixed(2)}
              </span>
            </div>

            <div className={styles.stickyActions}>
              <button
                onClick={handleRemoveSelected}
                className={styles.stickyDeleteBtn}
                title="Remove selected"
                aria-label="Remove selected"
              >
                <Trash2 size={16} />
              </button>
              <button
                onClick={handleMoveSelectedToCart}
                disabled={isProcessing}
                className={styles.stickyMoveBtn}
              >
                <ShoppingCart size={15} strokeWidth={2.2} />
                <span>Move to Cart</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Bottom Navigation */}
      <BottomNav />
    </MobileContainer>
  );
}
