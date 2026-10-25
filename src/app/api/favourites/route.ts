import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getValidToken,
  listFavouritesREST,
  addFavouriteREST,
  getProductById,
} from "@/services/saleor";
import { getFallbackFavourites, saveFallbackFavourites, FallbackFavourite } from "./store";

async function getAuthAndSession(request: Request) {
  const cookieStore = await cookies();
  let token = null;

  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7).trim();
  } else {
    token = await getValidToken(cookieStore);
  }

  let guestSessionId = cookieStore.get("saleor_guest_session_id")?.value;
  if (!guestSessionId) {
    guestSessionId = "gst_sess_" + Math.random().toString(36).substring(2) + Date.now().toString(36);
    cookieStore.set("saleor_guest_session_id", guestSessionId, {
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
      httpOnly: false,
    });
  }

  return { token, guestSessionId, cookieStore };
}

export async function GET(request: Request) {
  try {
    const { token, guestSessionId } = await getAuthAndSession(request);
    const { searchParams } = new URL(request.url);

    const customerId = searchParams.get("customer_id") || undefined;
    const sessionId = searchParams.get("session_id") || (!customerId ? guestSessionId : undefined);

    // 1. Try real REST API from backend
    try {
      const data = await listFavouritesREST(
        { customer_id: customerId, session_id: sessionId },
        token || undefined
      );
      if (data && data.success && Array.isArray(data.items)) {
        return NextResponse.json(data);
      }
    } catch (e) {
      console.warn("Backend listFavouritesREST failed, using fallback:", e);
    }

    // 2. Fallback store
    const storeKey = customerId || sessionId || "guest";
    let items = getFallbackFavourites(storeKey);
    if (customerId && items.length === 0 && sessionId && sessionId !== customerId) {
      const guestItems = getFallbackFavourites(sessionId);
      if (guestItems.length > 0) {
        items = guestItems;
        saveFallbackFavourites(customerId, items);
      }
    }

    // Ensure all items show actual product/variant image from API rather than old mock images
    let needsSave = false;
    items = await Promise.all(
      items.map(async (item) => {
        if (!item.image_url || item.image_url.includes("1523275335684-37898b6baf30")) {
          try {
            const details = await getProductById(item.product_id);
            if (details) {
              const matchedVariant = details.variants?.find(
                (v) => v.id === item.variant_id || (v.sku && v.sku === item.variant_id)
              );
              item.image_url = matchedVariant?.image || details.image || "";
              item.product_name = details.name || item.product_name;
              if (matchedVariant?.sizes?.[0]) {
                item.variant_title = matchedVariant.sizes[0];
              }
              if (typeof details.numericPrice === "number" && (!item.unit_price || item.unit_price === 29.99)) {
                item.unit_price = matchedVariant?.numericPrice || details.numericPrice;
                item.unit_price_minor = Math.round(item.unit_price * 100);
              }
              needsSave = true;
            }
          } catch (_) {}
        }
        return item;
      })
    );

    if (needsSave) {
      saveFallbackFavourites(storeKey, items);
    }

    return NextResponse.json({
      success: true,
      total_count: items.length,
      items,
    });
  } catch (error: any) {
    console.error("GET /api/favourites error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { token, guestSessionId } = await getAuthAndSession(request);
    const body = await request.json().catch(() => ({}));

    const customerId = body.customer_id;
    const sessionId = body.session_id || (!customerId ? guestSessionId : undefined);
    const productId = body.product_id;
    const variantId = body.variant_id;
    const desiredQuantity = Number(body.desired_quantity) || 1;

    if (!productId) {
      return NextResponse.json({ error: "product_id is required" }, { status: 400 });
    }

    // 1. Try real backend
    try {
      const res = await addFavouriteREST(
        {
          customer_id: customerId,
          session_id: sessionId,
          product_id: productId,
          variant_id: variantId,
          desired_quantity: desiredQuantity,
        },
        token || undefined
      );
      if (res && res.success) {
        return NextResponse.json(res, { status: 201 });
      }
    } catch (e) {
      console.warn("Backend addFavouriteREST failed, using fallback:", e);
    }

    // 2. Fallback
    const storeKey = customerId || sessionId || "guest";
    const current = getFallbackFavourites(storeKey);

    // Look up exact product info & images from catalog API
    let productName = "Favourite Product";
    let variantTitle = "Standard";
    let unitPrice = 0;
    let unitPriceMinor = 0;
    let imageUrl = "";
    let inStock = true;
    let stockQty = 50;

    try {
      const details = await getProductById(productId);
      if (details) {
        productName = details.name || productName;
        const matchedVariant = details.variants?.find(
          (v) => v.id === variantId || (v.sku && v.sku === variantId)
        );
        // Priority: Variant image -> Product image -> empty
        imageUrl = matchedVariant?.image || details.image || "";
        if (matchedVariant) {
          variantTitle = matchedVariant.sizes?.[0] || matchedVariant.name || variantTitle;
          unitPrice = matchedVariant.numericPrice || details.numericPrice || unitPrice;
          unitPriceMinor = Math.round(unitPrice * 100);
        } else {
          unitPrice = details.numericPrice || unitPrice;
          unitPriceMinor = Math.round(unitPrice * 100);
        }
      }
    } catch (err) {
      console.warn("Could not load product details for favourite:", err);
    }

    const existingIndex = current.findIndex(
      (it) => it.product_id === productId && (!variantId || it.variant_id === variantId)
    );

    let favouriteItem: FallbackFavourite;

    if (existingIndex >= 0) {
      current[existingIndex].desired_quantity = desiredQuantity;
      current[existingIndex].created_at = new Date().toISOString();
      if (imageUrl && (!current[existingIndex].image_url || current[existingIndex].image_url.includes("1523275335684-37898b6baf30"))) {
        current[existingIndex].image_url = imageUrl;
      }
      favouriteItem = current[existingIndex];
    } else {
      favouriteItem = {
        id: `fav_${Math.random().toString(36).substring(2, 10)}`,
        tenant_id: process.env.NEXT_PUBLIC_TENANT_ID || "8b195902-5805-41dc-9525-0fd490c0c4f7",
        customer_id: customerId,
        session_id: sessionId,
        product_id: productId,
        variant_id: variantId || undefined,
        product_name: productName,
        variant_title: variantTitle,
        unit_price_minor: unitPriceMinor,
        unit_price: unitPrice,
        currency: "INR",
        image_url: imageUrl,
        is_in_stock: inStock,
        stock_quantity: stockQty,
        desired_quantity: desiredQuantity,
        created_at: new Date().toISOString(),
      };
      current.push(favouriteItem);
    }

    saveFallbackFavourites(storeKey, current);
    if (customerId && sessionId && customerId !== sessionId) {
      const otherKey = storeKey === customerId ? sessionId : customerId;
      const other = getFallbackFavourites(otherKey);
      if (!other.some((it) => it.product_id === productId && (!variantId || it.variant_id === variantId))) {
        other.push(favouriteItem);
        saveFallbackFavourites(otherKey, other);
      }
    }

    return NextResponse.json(
      {
        success: true,
        favourite: favouriteItem,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("POST /api/favourites error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
