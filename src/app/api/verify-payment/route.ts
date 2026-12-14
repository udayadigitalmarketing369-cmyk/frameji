import { NextResponse } from "next/server";
import { apiFetch } from "@/services/apiClient";
import { getServerAuthToken } from "@/services/serverAuth";

export async function POST(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const body = await request.json();
    const paymentId = body.payment_id || body.paymentId;
    const providerPaymentId =
      body.razorpay_payment_id || body.provider_payment_id || "";
    const succeed = body.succeed !== undefined ? Boolean(body.succeed) : Boolean(providerPaymentId);

    if (!paymentId) {
      return NextResponse.json({ error: "payment_id is required" }, { status: 400 });
    }

    const res = await apiFetch<any>(
      `/api/v1/payments/${encodeURIComponent(paymentId)}/confirm`,
      {
        method: "POST",
        token,
        body: JSON.stringify({
          provider_payment_id: providerPaymentId,
          succeed,
        }),
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { error: res.error || "Payment confirmation failed" },
        { status: res.status || 400 }
      );
    }

    return NextResponse.json({ success: true, payment: res.data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Payment verification failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
