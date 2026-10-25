import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getValidToken, initiateCheckoutREST } from "@/services/saleor";

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    let token: string | null = null;

    const authHeader = request.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7).trim();
    } else {
      token = await getValidToken(cookieStore);
    }

    const body = await request.json().catch(() => ({}));
    const tenantId = body.tenant_id || process.env.NEXT_PUBLIC_TENANT_ID || "8b195902-5805-41dc-9525-0fd490c0c4f7";
    const userId = body.user_id || body.userId || "bea5bb32-5ce6-4d0f-a2f5-977fede3225e";
    const cartId = body.cart_id || body.cartId || cookieStore.get("saleor_cart_id")?.value;
    const selectedAddressId = body.selected_address_id || body.selectedAddressId;
    const couponCode = body.coupon_code || body.couponCode;
    const shippingCostMinor = body.shipping_cost_minor ?? body.shippingCostMinor;

    const data = await initiateCheckoutREST(
      {
        user_id: userId,
        tenant_id: tenantId,
        cart_id: cartId,
        selected_address_id: selectedAddressId,
        coupon_code: couponCode,
        shipping_cost_minor: shippingCostMinor,
      },
      token || undefined
    );

    return NextResponse.json({
      success: true,
      ...data,
      order_id: data.order_id,
      orderId: data.order_id,
      amount: data.amount,
      currency: data.currency,
      key_id: data.key_id,
      keyId: data.key_id,
    });
  } catch (error: any) {
    console.error("POST /api/checkout/initiate error:", error);
    return NextResponse.json({ error: error.message || "Failed to initiate checkout" }, { status: 500 });
  }
}
