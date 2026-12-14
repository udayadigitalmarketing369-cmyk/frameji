import { NextResponse } from "next/server";
import { apiFetch } from "@/services/apiClient";

export async function POST(request: Request) {
  try {
    const { phone, purpose = "login" } = await request.json();
    if (!phone) {
      return NextResponse.json({ error: "Phone number is required" }, { status: 400 });
    }

    const res = await apiFetch<{ message: string; expires_in_seconds: number; debug_otp?: string | null }>(
      "/api/v1/auth/otp/request",
      {
        method: "POST",
        body: JSON.stringify({ phone, purpose }),
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { error: res.error || "Failed to request OTP" },
        { status: res.status || 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: res.data?.message || "OTP sent successfully",
      expires_in_seconds: res.data?.expires_in_seconds,
      debug_otp: res.data?.debug_otp ?? undefined,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to request OTP";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
