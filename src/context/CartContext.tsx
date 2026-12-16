"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { useToast } from "@/context/ToastContext";
import type { UploadedPhoto } from "@/components/PhotoUploader";
import { trackAddToCart, trackAddToWishlist } from "@/utils/metaPixel";

const LOCAL_CART_KEY = "frameji_local_cart";

function saveLocalCart(items: CartItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(items));
  } catch {
    // If quota exceeded due to base64 photo data, store metadata only
    try {
      const stripped = items.map((item) => ({
        ...item,
        uploadedPhotos: item.uploadedPhotos?.map((p) => ({
          ...p,
          dataUrl: "",
        })),
      }));
      localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(stripped));
    } catch {
      // Ignore storage errors
    }
  }
}

function loadLocalCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export interface CartItem {
  id: string;
  itemId?: string;
  name: string;
  subtitle?: string;
  price: string;
  numericPrice: number;
  image: string;
  quantity: number;
  size: string;
  color: string;
  checkoutLineId?: string;
  variantId?: string;
  productId?: string;
  totalPriceMinor?: number;
  uploadedPhotos?: UploadedPhoto[];
  customerInputs?: Record<string, string>;
}

export interface Address {
  id: string;
  name: string;
  street: string;
  streetAddress1?: string;
  streetAddress2?: string;
  cityState: string;
  city?: string;
  cityArea?: string;
  state?: string;
  companyName?: string;
  postalCode?: string;
  country: string;
  phone: string;
  isDefault: boolean;
  isDefaultShippingAddress?: boolean;
  latitude?: number | null;
  longitude?: number | null;
}

export interface UserProfile {
  id?: string;
  name: string;
  email: string;
  phone: string;
  avatar: string;
  ordersCount?: number;
}

interface CartContextType {
  cartId: string | null;
  cartItems: CartItem[];
  addToCart: (item: Omit<CartItem, "quantity">) => void;
  removeFromCart: (id: string, size: string, color: string) => void;
  updateQuantity: (id: string, size: string, color: string, quantity: number) => void;
  clearCart: () => void;
  refreshCart: () => Promise<void>;
  isSidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  cartCount: number;
  subtotal: number;
  shippingCost: number;
  appliedCoupon: string | null;
  discountAmount: number;
  applyCoupon: (code: string) => Promise<boolean>;
  removeCoupon: () => Promise<void>;
  addresses: Address[];
  selectedAddressId: string | null;
  selectAddress: (id: string) => void;
  addAddress: (address: Omit<Address, "id" | "isDefault"> & { isDefault?: boolean }) => Promise<boolean>;
  editAddress: (id: string, address: Partial<Address>) => Promise<boolean>;
  deleteAddress: (id: string) => Promise<boolean>;
  setAddressAsDefault: (id: string) => Promise<boolean>;
  refreshAddresses: () => Promise<void>;

  // Favourites Integration
  favouriteProductIds: string[];
  isFavourite: (productId: string) => boolean;
  toggleFavourite: (productId: string, variantId?: string, productName?: string, desiredQuantity?: number) => Promise<boolean>;
  refreshFavourites: () => Promise<void>;
  favouritesCount: number;

  // Auth Integration
  isLoggedIn: boolean;
  user: UserProfile | null;
  login: (phone: string, email?: string, name?: string, ordersCount?: number, addresses?: any[], token?: string, id?: string) => Promise<void> | void;
  logout: () => Promise<void>;
  isLoginModalOpen: boolean;
  setLoginModalOpen: (open: boolean) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const INITIAL_CART: CartItem[] = [];

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const [cartId, setCartId] = useState<string | null>(null);
  const [cartItems, setCartItems] = useState<CartItem[]>(INITIAL_CART);
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoginModalOpen, setLoginModalOpen] = useState(false);

  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [backendSubtotal, setBackendSubtotal] = useState<number>(0);
  const [backendShippingCost, setBackendShippingCost] = useState<number>(0);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);

  // Centralized Favourites state
  const [favouriteProductIds, setFavouriteProductIds] = useState<string[]>([]);

  // Deduping / Coalescing refs
  const activeCartPromiseRef = useRef<Promise<void> | null>(null);
  const activeFavsPromiseRef = useRef<Promise<void> | null>(null);
  const hasCheckedAuthRef = useRef<boolean>(false);
  const hasMergedGuestCartRef = useRef<boolean>(false);
  const hasMergedGuestFavsRef = useRef<boolean>(false);
  const cartIdRef = useRef<string | null>(cartId);
  const userRef = useRef<UserProfile | null>(user);

  useEffect(() => {
    cartIdRef.current = cartId;
  }, [cartId]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // Sync state from API response
  const applyCartData = useCallback((data: any) => {
    if (!data) return;
    if (data.cartId) {
      setCartId(data.cartId);
      cartIdRef.current = data.cartId;
      if (typeof window !== "undefined") {
        localStorage.setItem("saleor_cart_id", data.cartId);
        localStorage.setItem("saleor_checkout_id", data.cartId);
      }
    }
    if (Array.isArray(data.items)) {
      setCartItems((prev) => {
        const mappedItems: CartItem[] = data.items.map((i: any) => {
          const prodId = i.productId || i.product_id || i.variantId || i.variant_id || i.id;
          const existing = prev.find(
            (p) =>
              p.id === prodId ||
              p.productId === prodId ||
              p.variantId === prodId ||
              (i.itemId && p.itemId === i.itemId)
          );
          return {
            id: prodId,
            itemId: i.itemId || existing?.itemId || i.id,
            checkoutLineId: i.itemId || existing?.checkoutLineId || i.id,
            variantId: i.variantId || i.variant_id || prodId,
            productId: prodId,
            name: i.name || existing?.name || "Product Item",
            subtitle: i.subtitle || existing?.subtitle,
            price: i.price || `${process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || "₹"}${((i.unit_price_minor || 0) / 100).toFixed(2)}`,
            numericPrice: typeof i.numericPrice === "number" ? i.numericPrice : ((i.unit_price_minor || 0) / 100),
            image: i.image || existing?.image || "",
            quantity: Number(i.quantity || 1),
            size: i.size || existing?.size || "Standard",
            color: i.color || existing?.color || "",
            totalPriceMinor: i.totalPriceMinor || i.total_price_minor,
            uploadedPhotos: existing?.uploadedPhotos,
            customerInputs: i.customer_inputs || existing?.customerInputs,
          };
        });
        saveLocalCart(mappedItems);
        return mappedItems;
      });
    }
    if (typeof data.subtotal === "number") setBackendSubtotal(data.subtotal);
    if (typeof data.shippingCost === "number") setBackendShippingCost(data.shippingCost);
    if (typeof data.discountAmount === "number") setDiscountAmount(data.discountAmount);
    setAppliedCoupon(data.appliedCoupon || null);
  }, []);

  // Fetch Cart with inflight deduplication and stable callback
  const refreshCart = useCallback(async () => {
    if (activeCartPromiseRef.current) {
      return activeCartPromiseRef.current;
    }

    const p = (async () => {
      try {
        let activeId = cartIdRef.current;
        if (!activeId && typeof window !== "undefined") {
          activeId = localStorage.getItem("saleor_cart_id") || localStorage.getItem("saleor_checkout_id");
        }
        const url = activeId ? `/api/cart?cartId=${encodeURIComponent(activeId)}` : "/api/cart";
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          if (data && data.success && Array.isArray(data.items) && data.items.length > 0) {
            applyCartData(data);
            return;
          }
        }
        // Fallback to local cart if backend cart is empty or unavailable
        const localItems = loadLocalCart();
        if (localItems.length > 0) {
          setCartItems(localItems);
          setBackendSubtotal(
            localItems.reduce((sum, i) => sum + i.numericPrice * i.quantity, 0)
          );
        }
      } catch (err) {
        const localItems = loadLocalCart();
        if (localItems.length > 0) {
          setCartItems(localItems);
          setBackendSubtotal(
            localItems.reduce((sum, i) => sum + i.numericPrice * i.quantity, 0)
          );
        }
        console.warn("Failed to refresh cart, using local cart:", err);
      } finally {
        activeCartPromiseRef.current = null;
      }
    })();

    activeCartPromiseRef.current = p;
    return p;
  }, [applyCartData]);

  // Centralized Fetch Favourites with inflight deduplication
  const refreshFavourites = useCallback(async () => {
    if (activeFavsPromiseRef.current) {
      return activeFavsPromiseRef.current;
    }

    const p = (async () => {
      try {
        const customerId = userRef.current?.id;
        const url = customerId
          ? `/api/favourites?customer_id=${encodeURIComponent(customerId)}`
          : "/api/favourites";
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.items)) {
            const ids = data.items.map((it: any) => it.product_id).filter(Boolean);
            setFavouriteProductIds(ids);
          }
        }
      } catch (err) {
        console.warn("Failed to refresh favourites:", err);
      } finally {
        activeFavsPromiseRef.current = null;
      }
    })();

    activeFavsPromiseRef.current = p;
    return p;
  }, []);

  // Check if product is in favourites
  const isFavourite = useCallback((productId: string) => {
    if (!productId) return false;
    return favouriteProductIds.includes(productId);
  }, [favouriteProductIds]);

  // Centralized Toggle Favourite
  const toggleFavourite = useCallback(
    async (
      productId: string,
      variantId?: string,
      productName?: string,
      desiredQuantity = 1
    ) => {
      if (!productId) return false;
      const wasLiked = favouriteProductIds.includes(productId);
      const nextLiked = !wasLiked;

      // Optimistic update
      setFavouriteProductIds((prev) =>
        nextLiked ? [...prev, productId] : prev.filter((id) => id !== productId)
      );

      try {
        if (nextLiked) {
          const res = await fetch("/api/favourites", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              customer_id: userRef.current?.id,
              product_id: productId,
              variant_id: variantId,
              desired_quantity: desiredQuantity,
            }),
          });
          if (res.ok) {
            trackAddToWishlist({
              id: productId,
              name: productName || "Product",
              price: 0,
            });
            showToast({
              title: "Saved to Favourites",
              message: `${productName || "Product"} added to your wishlist.`,
              type: "success",
            });
          }
        } else {
          const customerId = userRef.current?.id;
          const url = customerId
            ? `/api/favourites/products/${encodeURIComponent(productId)}?customer_id=${encodeURIComponent(customerId)}`
            : `/api/favourites/products/${encodeURIComponent(productId)}`;
          const res = await fetch(url, { method: "DELETE" });
          if (res.ok) {
            trackAddToWishlist({
              id: productId,
              name: productName || "Product",
              price: 0,
            });
            showToast({
              title: "Removed",
              message: `${productName || "Product"} removed from favourites.`,
              type: "info",
            });
          }
        }
        return nextLiked;
      } catch (err) {
        console.warn("Failed to toggle favourite:", err);
        // Revert on error
        setFavouriteProductIds((prev) =>
          wasLiked ? [...prev, productId] : prev.filter((id) => id !== productId)
        );
        return wasLiked;
      }
    },
    [favouriteProductIds, showToast]
  );

  // Initial hydration on mount - runs once
  useEffect(() => {
    refreshCart();
    refreshFavourites();
  }, [refreshCart, refreshFavourites]);

  // Fetch Current User on mount - strictly runs once
  useEffect(() => {
    if (hasCheckedAuthRef.current) return;
    hasCheckedAuthRef.current = true;

    fetch("/api/auth/me")
      .then((res) => {
        if (!res.ok) throw new Error("Invalid token");
        return res.json();
      })
      .then((data) => {
        login(data.phone, data.email, data.name, data.ordersCount, data.addresses, data.token, data.id);
      })
      .catch(() => {
        setIsLoggedIn(false);
        setUser(null);
        if (typeof window !== "undefined") {
          localStorage.removeItem("saleor_auth_access_token");
        }
      });
  }, []);

  // Login handler with automatic guest cart merging
  const login = async (
    phone: string,
    email?: string,
    name?: string,
    ordersCount?: number,
    userAddresses?: any[],
    token?: string,
    id?: string
  ) => {
    setIsLoggedIn(true);
    const profile = {
      id: id || "bea5bb32-5ce6-4d0f-a2f5-977fede3225e",
      name: name || "Saleor User",
      email: email || "",
      phone: phone,
      avatar: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%238c8c9a"><circle cx="12" cy="8" r="4"/><path d="M12 14c-6.1 0-8 4-8 4v2h16v-2s-1.9-4-8-4z"/></svg>`,
      ordersCount: ordersCount || 0,
    };
    setUser(profile);
    userRef.current = profile;

    if (token && typeof window !== "undefined") {
      localStorage.setItem("saleor_auth_access_token", token);
    }

    if (userAddresses && userAddresses.length > 0) {
      const mapped = userAddresses.map((addr: any) => ({
        id: addr.id,
        name: addr.name || [addr.firstName, addr.lastName].filter(Boolean).join(" ") || name || "User",
        street: addr.streetAddress1 || addr.street || addr.addressLine1 || "",
        streetAddress1: addr.streetAddress1 || addr.street || addr.addressLine1 || "",
        streetAddress2: addr.streetAddress2 || addr.addressLine2 || "",
        cityState: [addr.city, addr.state || addr.countryArea, addr.postalCode].filter(Boolean).join(", ") || addr.city || "",
        city: addr.city || "",
        cityArea: addr.cityArea || "",
        state: addr.state || addr.countryArea || "",
        companyName: addr.companyName || "",
        postalCode: addr.postalCode || "",
        country: (typeof addr.country === "object" ? (addr.country?.country || addr.country?.code) : addr.country) || addr.countryCode || "India",
        phone: addr.phone || phone,
        isDefault: Boolean(addr.isDefault || addr.isDefaultShippingAddress),
        isDefaultShippingAddress: Boolean(addr.isDefault || addr.isDefaultShippingAddress),
        latitude: addr.latitude ?? addr.lat ?? null,
        longitude: addr.longitude ?? addr.lng ?? null,
      }));
      setAddresses(mapped);
      const defaultAddr = mapped.find((a: any) => a.isDefault);
      setSelectedAddressId(defaultAddr ? defaultAddr.id : (mapped[0]?.id || null));
    } else {
      setAddresses([]);
      setSelectedAddressId(null);
    }

    // Merge Guest Cart if active prior to authentication and hasn't been merged
    const guestCartId = typeof window !== "undefined" ? localStorage.getItem("saleor_cart_id") : cartIdRef.current;
    if (guestCartId && !hasMergedGuestCartRef.current) {
      hasMergedGuestCartRef.current = true;
      try {
        const mergeRes = await fetch("/api/cart/merge", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ guestCartId }),
        });
        if (mergeRes.ok) {
          const mergeData = await mergeRes.json();
          if (mergeData.cartId) {
            setCartId(mergeData.cartId);
            cartIdRef.current = mergeData.cartId;
            if (typeof window !== "undefined") {
              localStorage.setItem("saleor_cart_id", mergeData.cartId);
              localStorage.setItem("saleor_checkout_id", mergeData.cartId);
            }
          }
        }
      } catch (err) {
        console.warn("Cart merging on login failed:", err);
      }
    }

    // Automatically merge guest favourites into customer account on login
    const customerId = id || "bea5bb32-5ce6-4d0f-a2f5-977fede3225e";
    if (!hasMergedGuestFavsRef.current) {
      hasMergedGuestFavsRef.current = true;
      try {
        await fetch("/api/favourites/merge", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ customer_id: customerId }),
        });
      } catch (err) {
        console.warn("Favourites merging on login failed:", err);
      }
    }

    // Refresh cart & favourites once after authentication/merge
    await Promise.all([refreshCart(), refreshFavourites()]);
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (err) {
      console.warn("Logout request error:", err);
    }
    setIsLoggedIn(false);
    setUser(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem("saleor_auth_access_token");
      localStorage.removeItem("auth_token");
      localStorage.removeItem("saleor_checkout_id");
      localStorage.removeItem("saleor_cart_id");
    }
    setCartId(null);
    setCartItems([]);
    setAppliedCoupon(null);
    setDiscountAmount(0);
    setBackendSubtotal(0);
    setBackendShippingCost(0);
    setAddresses([]);
    setSelectedAddressId(null);

    // Initialize clean guest cart
    await refreshCart();
  };

  // Add to cart with optimistic UI update and stock resilience
  const addToCart = async (item: Omit<CartItem, "quantity">) => {
    const previousItems = [...cartItems];
    const previousSubtotal = backendSubtotal;

    // Optimistic update
    const existingIndex = cartItems.findIndex(
      (i) => (i.variantId || i.id) === (item.variantId || item.id) && i.size === item.size && i.color === item.color
    );

    let nextItems: CartItem[];
    if (existingIndex > -1) {
      nextItems = [...cartItems];
      nextItems[existingIndex] = {
        ...nextItems[existingIndex],
        quantity: nextItems[existingIndex].quantity + 1,
        uploadedPhotos: item.uploadedPhotos ?? nextItems[existingIndex].uploadedPhotos,
      };
    } else {
      nextItems = [
        ...cartItems,
        {
          ...item,
          quantity: 1,
        },
      ];
    }
    setCartItems(nextItems);
    setBackendSubtotal(previousSubtotal + item.numericPrice);
    saveLocalCart(nextItems);
    trackAddToCart({
      id: item.productId || item.id,
      name: item.name,
      price: item.numericPrice,
      quantity: 1,
    });

    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cartId: cartId || undefined,
          productId: item.productId || item.id,
          variantId: item.variantId || item.id,
          id: item.id,
          quantity: 1,
          uploadedPhotos: item.uploadedPhotos || [],
          customer_inputs: item.customerInputs || {},
        }),
      });

      const data = await res.json();
      if (res.ok && !data.error) {
        applyCartData(data);
        if (item.uploadedPhotos && item.uploadedPhotos.length > 0) {
          setCartItems((prev) =>
            prev.map((ci) =>
              (ci.variantId || ci.id) === (item.variantId || item.id) && ci.size === item.size && ci.color === item.color
                ? { ...ci, uploadedPhotos: item.uploadedPhotos }
                : ci
            )
          );
        }
      }
    } catch {
      // Local cart already updated and persisted
    }
  };

  // Update item quantity with optimistic UI update
  const updateQuantity = async (id: string, size: string, color: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(id, size, color);
      return;
    }

    const previousItems = [...cartItems];
    const previousSubtotal = backendSubtotal;

    const matchesId = (i: CartItem) =>
      i.id === id || i.itemId === id || i.variantId === id || i.productId === id;

    const targetItem =
      cartItems.find((i) => matchesId(i) && i.size === size && i.color === color) ||
      cartItems.find((i) => matchesId(i));

    if (!targetItem) return;

    const diff = quantity - targetItem.quantity;

    // Optimistic update
    const nextItems = cartItems.map((i) =>
      i === targetItem ? { ...i, quantity } : i
    );
    setCartItems(nextItems);
    setBackendSubtotal((prev) => Math.max(0, prev + diff * targetItem.numericPrice));
    saveLocalCart(nextItems);

    try {
      const res = await fetch("/api/cart", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cartId: cartId || undefined,
          itemId: targetItem.itemId || targetItem.checkoutLineId,
          id: targetItem.variantId || targetItem.id,
          quantity,
        }),
      });

      const data = await res.json();
      if (res.ok && !data.error) {
        applyCartData(data);
      }
    } catch {
      // Local cart already updated
    }
  };

  // Remove item from cart with optimistic UI update
  const removeFromCart = async (id: string, size: string, color: string) => {
    const previousItems = [...cartItems];
    const previousSubtotal = backendSubtotal;

    const matchesId = (i: CartItem) =>
      i.id === id || i.itemId === id || i.variantId === id || i.productId === id;

    const targetItem =
      cartItems.find((i) => matchesId(i) && i.size === size && i.color === color) ||
      cartItems.find((i) => matchesId(i));

    if (!targetItem) return;

    // Optimistic remove
    const nextItems = cartItems.filter((i) => i !== targetItem);
    setCartItems(nextItems);
    setBackendSubtotal((prev) => Math.max(0, prev - targetItem.numericPrice * targetItem.quantity));
    saveLocalCart(nextItems);

    try {
      const itemId = targetItem.itemId || targetItem.checkoutLineId;
      const queryParams = new URLSearchParams();
      if (cartId) queryParams.set("cartId", cartId);
      if (itemId) queryParams.set("itemId", itemId);
      queryParams.set("variantId", targetItem.variantId || targetItem.id);

      const res = await fetch(`/api/cart?${queryParams.toString()}`, {
        method: "DELETE",
      });

      const data = await res.json();
      if (res.ok && !data.error) {
        applyCartData(data);
      }
    } catch {
      // Local cart already updated
    }
  };

  // Clear all items from cart
  const clearCart = async () => {
    const previousItems = [...cartItems];
    const previousSubtotal = backendSubtotal;

    setCartItems([]);
    setBackendSubtotal(0);
    saveLocalCart([]);

    try {
      const queryParams = new URLSearchParams();
      if (cartId) queryParams.set("cartId", cartId);
      queryParams.set("clear", "true");

      const res = await fetch(`/api/cart?${queryParams.toString()}`, {
        method: "DELETE",
      });

      const data = await res.json();
      if (res.ok && !data.error) {
        applyCartData(data);
      }
    } catch {
      // Local cart already cleared
    }
  };

  // Apply Coupon / Promo Code
  const applyCoupon = async (code: string): Promise<boolean> => {
    if (!code || !code.trim()) {
      showToast("Please enter a valid coupon code.", "warning");
      return false;
    }

    try {
      let activeCartId = cartId;
      if (!activeCartId && typeof window !== "undefined") {
        activeCartId = localStorage.getItem("saleor_cart_id") || localStorage.getItem("saleor_checkout_id");
      }

      const res = await fetch("/api/cart/coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cartId: activeCartId || undefined,
          code: code.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        showToast(data.error || "Failed to apply coupon.", "error");
        return false;
      }

      setAppliedCoupon(data.appliedCoupon || code.trim().toUpperCase());
      if (typeof data.discountAmount === "number") setDiscountAmount(data.discountAmount);
      if (typeof data.subtotal === "number") setBackendSubtotal(data.subtotal);
      if (typeof data.shippingCost === "number") setBackendShippingCost(data.shippingCost);
      if (data.cartId && data.cartId !== cartId) {
        setCartId(data.cartId);
      }
      await refreshCart();
      return true;
    } catch (err: any) {
      showToast(err.message || "Error applying coupon.", "error");
      return false;
    }
  };

  // Remove Coupon
  const removeCoupon = async () => {
    try {
      let activeCartId = cartId;
      if (!activeCartId && typeof window !== "undefined") {
        activeCartId = localStorage.getItem("saleor_cart_id") || localStorage.getItem("saleor_checkout_id");
      }
      const queryParams = new URLSearchParams();
      if (activeCartId) queryParams.set("cartId", activeCartId);

      const res = await fetch(`/api/cart/coupon?${queryParams.toString()}`, {
        method: "DELETE",
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setAppliedCoupon(null);
        setDiscountAmount(0);
        if (typeof data.subtotal === "number") setBackendSubtotal(data.subtotal);
        if (typeof data.shippingCost === "number") setBackendShippingCost(data.shippingCost);
        await refreshCart();
      }
    } catch (err) {
      console.error("Remove coupon failed:", err);
    }
  };

  // Address Selection and Hydration
  const selectAddress = (id: string) => {
    setSelectedAddressId(id);
  };

  const refreshAddresses = async () => {
    try {
      const res = await fetch("/api/addresses");
      if (res.ok) {
        const data = await res.json();
        if (data.addresses && Array.isArray(data.addresses)) {
          const mapped: Address[] = data.addresses.map((addr: any) => ({
            id: addr.id,
            name: addr.name || [addr.firstName, addr.lastName].filter(Boolean).join(" ") || "Address",
            street: addr.streetAddress1 || addr.street || addr.addressLine1 || "",
            streetAddress1: addr.streetAddress1 || addr.street || addr.addressLine1 || "",
            streetAddress2: addr.streetAddress2 || addr.addressLine2 || "",
            cityState: [addr.city, addr.state || addr.countryArea, addr.postalCode].filter(Boolean).join(", ") || addr.city || "",
            city: addr.city || "",
            cityArea: addr.cityArea || "",
            state: addr.state || addr.countryArea || "",
            companyName: addr.companyName || "",
            postalCode: addr.postalCode || "",
            country: (typeof addr.country === "object" ? (addr.country?.country || addr.country?.code) : addr.country) || addr.countryCode || "India",
            phone: addr.phone || "",
            isDefault: Boolean(addr.isDefault || addr.isDefaultShippingAddress),
            isDefaultShippingAddress: Boolean(addr.isDefault || addr.isDefaultShippingAddress),
            latitude: addr.latitude ?? addr.lat ?? null,
            longitude: addr.longitude ?? addr.lng ?? null,
          }));
          setAddresses(mapped);
          setSelectedAddressId((prev) => {
            if (prev && mapped.some((a) => a.id === prev)) return prev;
            const def = mapped.find((a) => a.isDefault);
            return def ? def.id : (mapped[0]?.id || null);
          });
        }
      }
    } catch (err) {
      console.warn("Failed to refresh addresses:", err);
    }
  };

  const addAddress = async (newAddrData: Omit<Address, "id" | "isDefault"> & { isDefault?: boolean }): Promise<boolean> => {
    if (!isLoggedIn) {
      const isDefault = Boolean(newAddrData.isDefault || addresses.length === 0);
      const newAddr: Address = {
        ...newAddrData,
        id: "addr-" + Date.now().toString(),
        isDefault,
      };
      setAddresses((prev) => {
        let updated = [...prev];
        if (newAddr.isDefault) {
          updated = updated.map((addr) => ({ ...addr, isDefault: false }));
          setSelectedAddressId(newAddr.id);
        }
        return [...updated, newAddr];
      });
      return true;
    }

    try {
      const res = await fetch("/api/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newAddrData),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to create address", "error");
        return false;
      }

      if (newAddrData.isDefault && data.address?.id) {
        await fetch(`/api/addresses/default?id=${encodeURIComponent(data.address.id)}`, { method: "POST" });
      }

      await refreshAddresses();
      return true;
    } catch (err) {
      console.error(err);
      showToast("Error adding address.", "error");
      return false;
    }
  };

  const editAddress = async (id: string, updatedFields: Partial<Address>): Promise<boolean> => {
    if (!isLoggedIn) {
      setAddresses((prev) =>
        prev.map((addr) => {
          if (addr.id === id) {
            const updated = { ...addr, ...updatedFields };
            if (updatedFields.isDefault) {
              setSelectedAddressId(id);
            }
            return updated;
          }
          if (updatedFields.isDefault) {
            return { ...addr, isDefault: false };
          }
          return addr;
        })
      );
      return true;
    }

    try {
      const res = await fetch("/api/addresses", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...updatedFields }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to update address", "error");
        return false;
      }

      if (updatedFields.isDefault) {
        await fetch(`/api/addresses/default?id=${encodeURIComponent(id)}`, { method: "POST" });
      }

      await refreshAddresses();
      return true;
    } catch (err) {
      console.error(err);
      showToast("Error updating address.", "error");
      return false;
    }
  };

  const deleteAddress = async (id: string): Promise<boolean> => {
    if (!isLoggedIn) {
      setAddresses((prev) => {
        const filtered = prev.filter((addr) => addr.id !== id);
        if (filtered.length > 0 && prev.find((a) => a.id === id)?.isDefault) {
          filtered[0].isDefault = true;
          if (selectedAddressId === id) {
            setSelectedAddressId(filtered[0].id);
          }
        } else if (selectedAddressId === id) {
          setSelectedAddressId(filtered.length > 0 ? filtered[0].id : null);
        }
        return filtered;
      });
      return true;
    }

    try {
      const res = await fetch(`/api/addresses?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json();
        showToast(data.error || "Failed to delete address", "error");
        return false;
      }

      await refreshAddresses();
      return true;
    } catch (err) {
      console.error(err);
      showToast("Error deleting address.", "error");
      return false;
    }
  };

  const setAddressAsDefault = async (id: string): Promise<boolean> => {
    if (!isLoggedIn) {
      setAddresses((prev) =>
        prev.map((addr) => ({
          ...addr,
          isDefault: addr.id === id,
        }))
      );
      setSelectedAddressId(id);
      return true;
    }

    try {
      const res = await fetch(`/api/addresses/default?id=${encodeURIComponent(id)}`, {
        method: "POST",
      });
      if (!res.ok) {
        const data = await res.json();
        showToast(data.error || "Failed to set default address", "error");
        return false;
      }

      await refreshAddresses();
      setSelectedAddressId(id);
      return true;
    } catch (err) {
      console.error(err);
      showToast("Error setting default address.", "error");
      return false;
    }
  };

  const cartCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = backendSubtotal > 0
    ? backendSubtotal
    : cartItems.reduce((acc, item) => acc + item.numericPrice * item.quantity, 0);
  const shippingCost = cartItems.length > 0 ? backendShippingCost : 0;

  return (
    <CartContext.Provider
      value={{
        cartId,
        cartItems,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        refreshCart,
        isSidebarOpen,
        setSidebarOpen,
        cartCount,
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
        deleteAddress,
        setAddressAsDefault,
        refreshAddresses,

        // Favourites Integration
        favouriteProductIds,
        isFavourite,
        toggleFavourite,
        refreshFavourites,
        favouritesCount: favouriteProductIds.length,

        // Auth context value
        isLoggedIn,
        user,
        login,
        logout,
        isLoginModalOpen,
        setLoginModalOpen,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
