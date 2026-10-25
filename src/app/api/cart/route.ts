import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getValidToken,
  createCartREST,
  getCartREST,
  addItemToCartREST,
  updateCartItemQuantityREST,
  removeCartItemREST,
  clearCartREST,
  getProducts,
  getProductById,
  getProductDetailsREST,
} from "@/services/saleor";

async function getAuthAndSession(request: Request) {
  const cookieStore = await cookies();
  let token = null;

  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7).trim();
  } else {
    token = await getValidToken(cookieStore);
  }

  let cartId = request.headers.get("x-cart-id") || cookieStore.get("saleor_cart_id")?.value;
  let guestSessionId = cookieStore.get("saleor_guest_session_id")?.value;

  if (!guestSessionId) {
    guestSessionId = "gst_sess_" + Math.random().toString(36).substring(2) + Date.now().toString(36);
    cookieStore.set("saleor_guest_session_id", guestSessionId, {
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30 days
      httpOnly: false,
    });
  }

  return { token, cartId, guestSessionId, cookieStore };
}

async function getOrCreateCartId(
  requestedCartId: string | null | undefined,
  guestSessionId: string,
  token: string | null,
  cookieStore: any
): Promise<string> {
  if (requestedCartId) {
    const existing = await getCartREST(requestedCartId, token || undefined);
    if (existing && existing.id && existing.status === "active") {
      return existing.id;
    }
  }

  // Create new cart
  const newCart = await createCartREST(
    guestSessionId,
    undefined,
    "INR",
    token || undefined
  );

  if (newCart && newCart.id) {
    cookieStore.set("saleor_cart_id", newCart.id, {
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
      httpOnly: false,
    });
    return newCart.id;
  }

  throw new Error("Failed to create shopping cart");
}

async function formatCartResponse(cart: any) {
  if (!cart) {
    return {
      success: true,
      cartId: null,
      currency: "INR",
      items: [],
      itemsCount: 0,
      subtotal: 0,
      shippingCost: 0,
      discountAmount: 0,
      totalAmount: 0,
      appliedCoupon: null,
    };
  }

  const productsMap = new Map<string, any>();
  try {
    const catalog = await getProducts(100);
    for (const p of catalog) {
      if (p.id) {
        productsMap.set(p.id, p);
        productsMap.set(p.id.toLowerCase(), p);
      }
      if (p.code) {
        productsMap.set(p.code, p);
        productsMap.set(p.code.toLowerCase(), p);
      }
      if (p.slug) {
        productsMap.set(p.slug, p);
        productsMap.set(p.slug.toLowerCase(), p);
      }
      if (p.variants) {
        for (const v of p.variants) {
          const varObj = { ...v, productName: p.name, productImage: p.image };
          if (v.id) {
            productsMap.set(v.id, varObj);
            productsMap.set(v.id.toLowerCase(), varObj);
          }
          if (v.sku) {
            productsMap.set(v.sku, varObj);
            productsMap.set(v.sku.toLowerCase(), varObj);
          }
        }
      }
    }
  } catch (err) {
    console.warn("Could not load catalog for cart mapping:", err);
  }

  const items = await Promise.all(
    (cart.items || []).map(async (item: any) => {
      let vMatch = item.variant_id
        ? productsMap.get(item.variant_id) || productsMap.get(String(item.variant_id).toLowerCase())
        : null;
      let pMatch = item.product_id
        ? productsMap.get(item.product_id) || productsMap.get(String(item.product_id).toLowerCase())
        : null;

      // If missing from cached map, resolve directly via catalog product query
      if (!pMatch && item.product_id) {
        try {
          const fetchedProd = await getProductById(item.product_id);
          if (fetchedProd) {
            pMatch = fetchedProd;
            const fVar = fetchedProd.variants?.find(
              (v) => v.id === item.variant_id || (v.sku && v.sku === item.variant_id)
            );
            if (fVar) {
              vMatch = { ...fVar, productName: fetchedProd.name, productImage: fetchedProd.image };
            }
          }
        } catch (_) {}
      }

      if (!vMatch && item.variant_id && !pMatch) {
        try {
          const fetchedProd = await getProductById(item.variant_id);
          if (fetchedProd) {
            pMatch = fetchedProd;
            const fVar = fetchedProd.variants?.find(
              (v) => v.id === item.variant_id || (v.sku && v.sku === item.variant_id)
            );
            if (fVar) {
              vMatch = { ...fVar, productName: fetchedProd.name, productImage: fetchedProd.image };
            }
          }
        } catch (_) {}
      }

      // If variant was not matched directly but product has variants, match inside product
      if (!vMatch && pMatch?.variants && item.variant_id) {
        const found = pMatch.variants.find(
          (v: any) => v.id === item.variant_id || (v.sku && v.sku === item.variant_id)
        );
        if (found) {
          vMatch = { ...found, productName: pMatch.name, productImage: pMatch.image };
        }
      }

      const name = vMatch?.productName || pMatch?.name || vMatch?.name || "Product Item";
      // Priority: 1. Variant image from API, 2. Product primary image from API, 3. Empty string
      const image = vMatch?.image || pMatch?.image || "";
      const numericPrice = (item.unit_price_minor || 0) / 100;
      const size = vMatch?.sizes?.[0] || vMatch?.name || "Single";
      const color = vMatch?.colors?.[0] || "";

      return {
        id: item.variant_id || item.id,
        itemId: item.id,
        productId: item.product_id || pMatch?.id,
        variantId: item.variant_id || vMatch?.id,
        name,
        price: `${process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || "₹"}${numericPrice.toFixed(2)}`,
        numericPrice,
        image,
        quantity: Number(item.quantity || 1),
        size,
        color,
        totalPriceMinor: item.total_price_minor || (item.quantity * item.unit_price_minor),
      };
    })
  );

  const subtotal = (cart.subtotal_minor || 0) / 100;
  const discountAmount = (cart.discount_amount_minor || 0) / 100;
  const appliedCoupon = cart.coupon_code || null;
  const shippingCost = items.length > 0 ? (appliedCoupon === "FREESHIP" ? 0 : 5.00) : 0;
  const totalAmount = Math.max(0, subtotal - discountAmount + shippingCost);

  return {
    success: true,
    cartId: cart.id,
    currency: cart.currency || "INR",
    items,
    itemsCount: items.reduce((acc: number, it: any) => acc + it.quantity, 0),
    subtotal,
    shippingCost,
    discountAmount,
    totalAmount,
    appliedCoupon,
    discountType: cart.discount_type || null,
    discountPercentage: cart.discount_percentage || 0,
  };
}

async function resolveProductAndVariant(
  productId?: string,
  variantId?: string,
  token?: string
): Promise<{ resolvedProductId: string; resolvedVariantId: string } | null> {
  // If variantId is given and distinct from productId, we already have both
  if (variantId && productId && variantId !== productId) {
    return { resolvedProductId: productId, resolvedVariantId: variantId };
  }

  // If productId is given (or variantId equals productId), look up variants for this product
  const targetProdId = productId || variantId;
  if (targetProdId) {
    try {
      const prodDetails = await getProductDetailsREST(targetProdId, token);
      if (prodDetails && prodDetails.id) {
        const firstVariantId = prodDetails.variants?.[0]?.id;
        return {
          resolvedProductId: prodDetails.id,
          resolvedVariantId: firstVariantId || prodDetails.id,
        };
      }
    } catch (err) {
      console.warn("Could not fetch product details to resolve variant:", err);
    }

    try {
      const prod = await getProductById(targetProdId);
      if (prod && prod.id) {
        const firstVarId = prod.variants?.[0]?.id;
        return {
          resolvedProductId: prod.id,
          resolvedVariantId: firstVarId || prod.id,
        };
      }
    } catch (_) {}
  }

  if (targetProdId) {
    return { resolvedProductId: targetProdId, resolvedVariantId: targetProdId };
  }

  return null;
}

export async function GET(request: Request) {
  try {
    const { token, cartId: cookieCartId, guestSessionId, cookieStore } = await getAuthAndSession(request);
    const { searchParams } = new URL(request.url);
    const paramCartId = searchParams.get("cartId");
    const activeCartId = paramCartId || cookieCartId;

    if (!activeCartId) {
      return NextResponse.json(await formatCartResponse(null));
    }

    const cart = await getCartREST(activeCartId, token || undefined);
    return NextResponse.json(await formatCartResponse(cart));
  } catch (error: any) {
    console.error("GET /api/cart error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { token, cartId: cookieCartId, guestSessionId, cookieStore } = await getAuthAndSession(request);
    const body = await request.json().catch(() => ({}));
    const paramCartId = body.cartId;

    const cartId = await getOrCreateCartId(paramCartId || cookieCartId, guestSessionId, token, cookieStore);

    const rawProductId = body.productId || body.id;
    const rawVariantId = body.variantId || body.id;
    const quantity = Number(body.quantity || 1);

    const resolved = await resolveProductAndVariant(rawProductId, rawVariantId, token || undefined);

    if (resolved) {
      await addItemToCartREST(
        cartId,
        resolved.resolvedProductId,
        resolved.resolvedVariantId,
        quantity,
        token || undefined
      );
    }

    const updatedCart = await getCartREST(cartId, token || undefined);
    return NextResponse.json(await formatCartResponse(updatedCart));
  } catch (error: any) {
    console.error("POST /api/cart error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const { token, cartId: cookieCartId } = await getAuthAndSession(request);
    const body = await request.json();
    const cartId = body.cartId || cookieCartId;
    const quantity = Number(body.quantity);

    if (!cartId) {
      return NextResponse.json({ error: "cartId is required" }, { status: 400 });
    }

    let targetItemId = body.itemId;
    if (!targetItemId) {
      const currentCart = await getCartREST(cartId, token || undefined);
      const match = (currentCart?.items || []).find(
        (i: any) => i.id === body.id || i.variant_id === body.id || i.variant_id === body.variantId
      );
      if (match) {
        targetItemId = match.id;
      } else {
        targetItemId = body.id;
      }
    }

    if (!targetItemId) {
      return NextResponse.json({ error: "itemId is required" }, { status: 400 });
    }

    if (quantity <= 0) {
      await removeCartItemREST(cartId, targetItemId, token || undefined);
    } else {
      await updateCartItemQuantityREST(cartId, targetItemId, quantity, token || undefined);
    }

    const updatedCart = await getCartREST(cartId, token || undefined);
    return NextResponse.json(await formatCartResponse(updatedCart));
  } catch (error: any) {
    console.error("PUT /api/cart error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { token, cartId: cookieCartId } = await getAuthAndSession(request);
    const { searchParams } = new URL(request.url);
    const paramCartId = searchParams.get("cartId");
    let itemId = searchParams.get("itemId");
    const variantId = searchParams.get("variantId") || searchParams.get("id");
    const isClearAll = searchParams.get("clear") === "true" || searchParams.get("all") === "true";
    const cartId = paramCartId || cookieCartId;

    if (!cartId) {
      return NextResponse.json({ error: "cartId is required" }, { status: 400 });
    }

    if (!itemId && variantId && !isClearAll) {
      const currentCart = await getCartREST(cartId, token || undefined);
      const match = (currentCart?.items || []).find(
        (i: any) => i.id === variantId || i.variant_id === variantId
      );
      if (match) {
        itemId = match.id;
      }
    }

    if (itemId && !isClearAll) {
      await removeCartItemREST(cartId, itemId, token || undefined);
    } else {
      await clearCartREST(cartId, token || undefined);
    }

    const updatedCart = await getCartREST(cartId, token || undefined);
    return NextResponse.json(await formatCartResponse(updatedCart));
  } catch (error: any) {
    console.error("DELETE /api/cart error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

