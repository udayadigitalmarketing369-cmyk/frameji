import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getValidToken, listCouponsREST, listPromotionsREST, createCouponREST } from "@/services/saleor";

export async function GET(request: Request) {
  try {
    const cookieStore = await cookies();
    let token = null;

    const authHeader = request.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7).trim();
    } else {
      token = await getValidToken(cookieStore);
    }

    const [couponsData, promoData] = await Promise.all([
      listCouponsREST(token || undefined),
      listPromotionsREST(token || undefined),
    ]);

    const promoMap = new Map<string, any>();
    for (const p of promoData?.promotions || []) {
      if (p.id) promoMap.set(p.id, p);
      if (p.code) promoMap.set(p.code, p);
    }

    const mergedCoupons = (couponsData?.coupons || []).map((c: any) => {
      const promo = promoMap.get(c.promotion_id) || promoMap.get(c.code);
      return {
        ...c,
        name: promo?.name || c.name || c.code,
        description: promo?.description || c.description || "",
        promotion_type: promo?.promotion_type || c.promotion_type || "percentage",
        percentage: Number(promo?.percentage ?? c.percentage ?? 0),
        amount_minor: Number(promo?.amount_minor ?? c.amount_minor ?? 0),
        min_cart_amount_minor: Number(promo?.min_cart_amount_minor ?? c.min_cart_amount_minor ?? 0),
        starts_at: promo?.starts_at || c.created_at,
        expires_at: c.expires_at || promo?.ends_at || null,
      };
    });

    return NextResponse.json({
      coupons: mergedCoupons,
      total: mergedCoupons.length,
    });
  } catch (error: any) {
    console.error("GET /api/coupons error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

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
    const newCoupon = await createCouponREST(body, token || undefined);
    if (!newCoupon) {
      return NextResponse.json({ error: "Failed to create coupon" }, { status: 400 });
    }
    return NextResponse.json(newCoupon, { status: 201 });
  } catch (error: any) {
    console.error("POST /api/coupons error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
