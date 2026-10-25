import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getValidToken,
  applyCartCouponREST,
  removeCartCouponREST,
  getCartREST,
} from "@/services/saleor";

async function getAuthAndCart(request: Request) {
  const cookieStore = await cookies();
  let token = null;

  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7).trim();
  } else {
    token = await getValidToken(cookieStore);
  }

  const cartId = request.headers.get("x-cart-id") || cookieStore.get("saleor_cart_id")?.value;
  return { token, cartId };
}

// POST: Apply coupon code to cart
export async function POST(request: Request) {
  try {
    const { token, cartId: cookieCartId } = await getAuthAndCart(request);
    const body = await request.json().catch(() => ({}));
    const code = body.code;
    const cartId = body.cartId || cookieCartId;

    if (!code) {
      return NextResponse.json({ error: "Coupon code is required" }, { status: 400 });
    }

    if (!cartId) {
      return NextResponse.json({ error: "No active cart found to apply coupon" }, { status: 400 });
    }

    const result = await applyCartCouponREST(cartId, code, token || undefined);
    if (!result) {
      return NextResponse.json({ error: "Failed to apply coupon" }, { status: 400 });
    }

    const cart = await getCartREST(cartId, token || undefined);
    const subtotal = (cart?.subtotal_minor || 0) / 100;
    const discountAmount = (cart?.discount_amount_minor ?? result.discount_amount_minor ?? 0) / 100;
    const appliedCoupon = cart?.coupon_code || result.coupon_code || code;
    const shippingCost = (cart?.items && cart.items.length > 0) ? (appliedCoupon === "FREESHIP" ? 0 : 5.00) : 0;
    const totalAmount = Math.max(0, subtotal - discountAmount + shippingCost);

    return NextResponse.json({
      success: true,
      cartId,
      appliedCoupon,
      discountAmount,
      subtotal,
      shippingCost,
      totalAmount,
    });
  } catch (error: any) {
    console.error("POST /api/cart/coupon error:", error);
    return NextResponse.json({ error: error.message || "Failed to apply coupon" }, { status: 500 });
  }
}

// DELETE: Remove coupon code from cart
export async function DELETE(request: Request) {
  try {
    const { token, cartId: cookieCartId } = await getAuthAndCart(request);
    const { searchParams } = new URL(request.url);
    const cartId = searchParams.get("cartId") || cookieCartId;

    if (!cartId) {
      return NextResponse.json({ error: "No active cart found to remove coupon" }, { status: 400 });
    }

    await removeCartCouponREST(cartId, token || undefined);

    const cart = await getCartREST(cartId, token || undefined);
    const subtotal = (cart?.subtotal_minor || 0) / 100;
    const shippingCost = (cart?.items && cart.items.length > 0) ? 5.00 : 0;
    const totalAmount = Math.max(0, subtotal + shippingCost);

    return NextResponse.json({
      success: true,
      cartId,
      appliedCoupon: null,
      discountAmount: 0,
      subtotal,
      shippingCost,
      totalAmount,
    });
  } catch (error: any) {
    console.error("DELETE /api/cart/coupon error:", error);
    return NextResponse.json({ error: error.message || "Failed to remove coupon" }, { status: 500 });
  }
}
