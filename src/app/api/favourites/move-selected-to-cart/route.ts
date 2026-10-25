import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getValidToken,
  moveSelectedFavouritesToCartREST,
  addItemToCartREST,
  createCartREST,
} from "@/services/saleor";
import { getFallbackFavourites, saveFallbackFavourites } from "../store";

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    let token = null;

    const authHeader = request.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7).trim();
    } else {
      token = await getValidToken(cookieStore);
    }

    const body = await request.json().catch(() => ({}));
    const customerId = body.customer_id;
    let guestSessionId = cookieStore.get("saleor_guest_session_id")?.value;
    if (!guestSessionId) {
      guestSessionId = "gst_sess_" + Math.random().toString(36).substring(2) + Date.now().toString(36);
      cookieStore.set("saleor_guest_session_id", guestSessionId, {
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
        httpOnly: false,
      });
    }

    const sessionId = body.session_id || (!customerId ? guestSessionId : undefined);
    let cartId = body.cart_id || cookieStore.get("saleor_cart_id")?.value;
    const favouriteIds: string[] = body.favourite_ids || [];
    const variantIds: string[] = body.variant_ids || [];
    const productIds: string[] = body.product_ids || [];
    const deleteAfterMove = body.delete_after_move !== false;

    // 1. Try real backend
    try {
      const res = await moveSelectedFavouritesToCartREST(
        {
          customer_id: customerId,
          session_id: sessionId,
          cart_id: cartId || "",
          favourite_ids: favouriteIds,
          variant_ids: variantIds,
          product_ids: productIds,
          delete_after_move: deleteAfterMove,
        },
        token || undefined
      );
      if (res && res.success) {
        return NextResponse.json(res);
      }
    } catch (e) {
      console.warn("Backend moveSelectedFavouritesToCartREST failed, using fallback:", e);
    }

    // 2. Fallback
    const storeKey = customerId || sessionId || "guest";
    const current = getFallbackFavourites(storeKey);

    if (!cartId) {
      try {
        const newCart = await createCartREST(guestSessionId, undefined, "INR", token || undefined);
        if (newCart && newCart.id) {
          cartId = newCart.id;
          cookieStore.set("saleor_cart_id", cartId, { path: "/", maxAge: 60 * 60 * 24 * 30 });
        }
      } catch (_) { }
      if (!cartId) {
        cartId = `cart_${Math.random().toString(36).substring(2, 12)}`;
      }
    }

    const movedItems: any[] = [];
    const skippedItems: any[] = [];
    const remainingItems: any[] = [];

    for (const item of current) {
      const isSelected =
        favouriteIds.includes(item.id) ||
        (item.variant_id && variantIds.includes(item.variant_id)) ||
        productIds.includes(item.product_id);

      if (!isSelected) {
        remainingItems.push(item);
        continue;
      }

      if (item.is_in_stock) {
        movedItems.push({
          favourite_id: item.id,
          product_id: item.product_id,
          variant_id: item.variant_id,
          product_name: item.product_name,
          quantity: item.desired_quantity || 1,
          unit_price_minor: item.unit_price_minor,
        });

        if (cartId && item.variant_id) {
          try {
            await addItemToCartREST(cartId, item.product_id, item.variant_id, item.desired_quantity || 1, token || undefined);
          } catch (_) { }
        }

        if (!deleteAfterMove) {
          remainingItems.push(item);
        }
      } else {
        skippedItems.push({
          favourite_id: item.id,
          product_id: item.product_id,
          product_name: item.product_name,
          reason: "OUT_OF_STOCK",
          message: "Product is currently out of stock.",
        });
        remainingItems.push(item);
      }
    }

    if (deleteAfterMove) {
      saveFallbackFavourites(storeKey, remainingItems);
    }

    const movedSubtotalMinor = movedItems.reduce((acc, it) => acc + it.unit_price_minor * it.quantity, 0);

    return NextResponse.json({
      success: true,
      cart_id: cartId,
      moved_count: movedItems.length,
      skipped_count: skippedItems.length,
      moved_items: movedItems,
      skipped_items: skippedItems,
      cart_summary: {
        items_count: movedItems.length,
        subtotal: +(movedSubtotalMinor / 100).toFixed(2),
        subtotal_minor: movedSubtotalMinor,
        total_amount: +(movedSubtotalMinor / 100).toFixed(2),
        total_minor: movedSubtotalMinor,
        currency: "INR",
      },
    });
  } catch (error: any) {
    console.error("POST /api/favourites/move-selected-to-cart error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
