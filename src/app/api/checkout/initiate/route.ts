import { NextResponse } from "next/server";
import { apiFetch } from "@/services/apiClient";
import { getServerAuthToken } from "@/services/serverAuth";

export async function POST(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json(
        { error: "Please sign in to place your order." },
        { status: 401 }
      );
    }

    const body = await request.json();

    // 1. Create Order from active cart via POST /api/v1/orders
    const orderPayload: Record<string, any> = {
      tax_amount: body.tax_amount ?? "0.00",
      shipping_amount: body.shipping_amount ?? "0.00",
      discount_amount: body.discount_amount ?? "0.00",
      ...(body.notes ? { notes: body.notes } : {}),
    };

    if (body.address_id) {
      orderPayload.address_id = body.address_id;
    } else if (body.shipping_address) {
      orderPayload.shipping_address = body.shipping_address;
    }

    const orderRes = await apiFetch<any>("/api/v1/orders", {
      method: "POST",
      token,
      body: JSON.stringify(orderPayload),
    });

    if (!orderRes.ok || !orderRes.data?.id) {
      return NextResponse.json(
        { error: orderRes.error || "Failed to create order from cart" },
        { status: orderRes.status || 400 }
      );
    }

    const order = orderRes.data;

    // 2. Initiate Payment via POST /api/v1/payments/initiate
    const idempotencyKey =
      body.idempotency_key || `idem_${order.id}_${Date.now()}`;

    const paymentRes = await apiFetch<any>("/api/v1/payments/initiate", {
      method: "POST",
      token,
      body: JSON.stringify({
        order_id: order.id,
        provider: body.provider || "razorpay",
        idempotency_key: idempotencyKey,
        extra_data: body.extra_data || {},
      }),
    });

    if (!paymentRes.ok || !paymentRes.data) {
      return NextResponse.json(
        { error: paymentRes.error || "Failed to initiate payment" },
        { status: paymentRes.status || 400 }
      );
    }

    const payment = paymentRes.data;
    const amountNum = parseFloat(payment.amount ?? order.total_amount ?? "0") || 0;

    return NextResponse.json({
      success: true,
      internal_order_id: order.id,
      order_number: order.order_number,
      order_id: payment.provider_payment_id || order.id,
      payment_id: payment.id,
      provider: payment.provider,
      amount: Math.round(amountNum * 100),
      currency: payment.currency || order.currency || "INR",
      key_id: payment.extra_data?.key_id || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "",
      shipping_address: order.shipping_address,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to initiate checkout";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
