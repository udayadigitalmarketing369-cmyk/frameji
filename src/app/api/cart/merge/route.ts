import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getValidToken,
  mergeGuestCartREST,
  getCartREST,
} from "@/services/saleor";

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

    if (!token) {
      return NextResponse.json({ error: "Authentication required to merge cart" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const customerCartId = body.customerCartId || cookieStore.get("saleor_cart_id")?.value;
    const guestCartId = body.guestCartId;

    if (!guestCartId) {
      return NextResponse.json({ error: "guestCartId is required" }, { status: 400 });
    }

    if (!customerCartId || customerCartId === guestCartId) {
      // If customer doesn't have a separate cart, the guest cart is their active cart
      cookieStore.set("saleor_cart_id", guestCartId, { path: "/", maxAge: 60 * 60 * 24 * 30 });
      return NextResponse.json({ success: true, cartId: guestCartId });
    }

    const mergeResult = await mergeGuestCartREST(customerCartId, guestCartId, token);
    return NextResponse.json({
      success: true,
      message: mergeResult?.message || "Cart merged successfully",
      cartId: customerCartId,
    });
  } catch (error: any) {
    console.error("POST /api/cart/merge error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
