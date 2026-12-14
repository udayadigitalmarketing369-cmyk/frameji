import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { apiFetch } from "@/services/apiClient";
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  V1TokenResponse,
} from "@/services/serverAuth";

export async function POST(request: Request) {
  try {
    const { phone, otp, code, full_name } = await request.json();
    const otpCode = code || otp;
    if (!phone || !otpCode) {
      return NextResponse.json({ error: "Phone and OTP code are required" }, { status: 400 });
    }

    const res = await apiFetch<V1TokenResponse>("/api/v1/auth/otp/verify", {
      method: "POST",
      body: JSON.stringify({
        phone,
        code: otpCode,
        ...(full_name ? { full_name } : {}),
      }),
    });

    if (!res.ok || !res.data?.access_token) {
      return NextResponse.json(
        { error: res.error || "Failed to verify OTP" },
        { status: res.status || 400 }
      );
    }

    const cookieStore = await cookies();
    cookieStore.set(ACCESS_TOKEN_COOKIE, res.data.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });

    if (res.data.refresh_token) {
      cookieStore.set(REFRESH_TOKEN_COOKIE, res.data.refresh_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 30,
        path: "/",
      });
    }

    const meRes = await apiFetch<any>("/api/v1/users/me", {
      token: res.data.access_token,
    });

    const user = meRes.ok && meRes.data
      ? {
          id: meRes.data.id,
          name: meRes.data.full_name || "Customer",
          email: meRes.data.email || "",
          phone: meRes.data.phone || phone,
        }
      : { phone };

    return NextResponse.json({
      success: true,
      user,
      token: res.data.access_token,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to verify OTP";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
