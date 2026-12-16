import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { apiFetch } from "@/services/apiClient";
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from "@/services/serverAuth";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const payload = {
      phone: body.phone,
      full_name: body.full_name || body.shipping_address?.recipient_name || undefined,
      shipping_address: body.shipping_address,
      items: body.items,
      provider: body.provider || "razorpay",
      idempotency_key:
        body.idempotency_key ||
        `express_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      tax_amount: body.tax_amount ?? "0.00",
      shipping_amount: body.shipping_amount ?? "0.00",
      discount_amount: body.discount_amount ?? "0.00",
      notes: body.notes ?? null,
      ...(body.extra_data ? { extra_data: body.extra_data } : {}),
    };

    const res = await apiFetch<{
      order: any;
      payment: any;
      tokens?: {
        access_token?: string;
        refresh_token?: string;
        token_type?: string;
        expires_in?: number;
      };
    }>("/api/v1/payments/express-checkout", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    if (!res.ok || !res.data?.order || !res.data?.payment) {
      return NextResponse.json(
        { error: res.error || "Express checkout failed" },
        { status: res.status || 400 }
      );
    }

    const { order, payment, tokens } = res.data;

    // Persist issued session tokens in HttpOnly cookies for payment confirmation & order viewing
    if (tokens?.access_token) {
      const cookieStore = await cookies();
      cookieStore.set(ACCESS_TOKEN_COOKIE, tokens.access_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 7,
        path: "/",
      });
      if (tokens.refresh_token) {
        cookieStore.set(REFRESH_TOKEN_COOKIE, tokens.refresh_token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          maxAge: 60 * 60 * 24 * 30,
          path: "/",
        });
      }
    }

    const amountNum = parseFloat(payment.amount ?? order.total_amount ?? "0") || 0;

    return NextResponse.json(
      {
        success: true,
        internal_order_id: order.id,
        order_number: order.order_number,
        order_id: payment.provider_payment_id || order.id,
        payment_id: payment.id,
        provider: payment.provider,
        amount: Math.round(amountNum * 100),
        currency: payment.currency || order.currency || "INR",
        key_id:
          payment.extra_data?.gateway_key_id ||
          payment.extra_data?.key_id ||
          process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
          "",
        shipping_address: order.shipping_address,
        access_token: tokens?.access_token,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Express checkout failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

