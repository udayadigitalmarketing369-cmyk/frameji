import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getValidToken, validateCouponREST } from "@/services/saleor";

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
    const code = body.code;
    const cartSubtotalMinor = Number(body.cart_subtotal_minor ?? body.cartSubtotalMinor ?? 0);

    if (!code) {
      return NextResponse.json({ valid: false, message: "Coupon code is required" }, { status: 400 });
    }

    const result = await validateCouponREST(code, cartSubtotalMinor, token || undefined);
    return NextResponse.json(result);
  } catch (error: any) {
    console.error("POST /api/coupons/validate error:", error);
    return NextResponse.json({ valid: false, message: error.message }, { status: 500 });
  }
}
