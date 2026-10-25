import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const orderId = body.razorpay_order_id || body.order_id;
    const paymentId = body.razorpay_payment_id || body.payment_id;
    const signature = body.razorpay_signature || body.signature;

    if (!orderId) {
      return NextResponse.json(
        { success: false, error: "Missing required field: razorpay_order_id is required" },
        { status: 400 }
      );
    }

    const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
    const tenantId = process.env.NEXT_PUBLIC_TENANT_ID || "8b195902-5805-41dc-9525-0fd490c0c4f7";

    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/verify-payment`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Tenant-ID": tenantId,
      },
      body: JSON.stringify({
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: signature,
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return NextResponse.json(
        { success: false, error: data.error || "Order verification from DB records failed" },
        { status: res.status || 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Payment verified successfully from DB records",
      order_id: orderId,
      payment_id: data.payment_id || paymentId,
      internal_order_id: data.internal_order_id,
      order_number: data.order_number,
      status: data.status || "paid",
    });
  } catch (error: any) {
    console.error("POST /api/verify-payment error:", error);
    return NextResponse.json({ success: false, error: error.message || "Verification failed" }, { status: 500 });
  }
}
