import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { apiFetch } from "@/services/apiClient";
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  getServerAuthToken,
} from "@/services/serverAuth";

export async function GET(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Not logged in" }, { status: 401 });
    }

    const meRes = await apiFetch<any>("/api/v1/users/me", { token });
    if (!meRes.ok || !meRes.data) {
      const cookieStore = await cookies();
      cookieStore.delete(ACCESS_TOKEN_COOKIE);
      cookieStore.delete(REFRESH_TOKEN_COOKIE);
      return NextResponse.json({ error: meRes.error || "Session expired" }, { status: 401 });
    }

    const u = meRes.data;
    return NextResponse.json({
      id: u.id,
      name: u.full_name || "Customer",
      full_name: u.full_name,
      email: u.email || "",
      phone: u.phone || "",
      role: u.role,
      is_verified: u.is_verified,
      token,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to retrieve profile";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Not logged in" }, { status: 401 });
    }

    const body = await request.json();
    const res = await apiFetch<any>("/api/v1/users/me", {
      method: "PATCH",
      token,
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.error || "Failed to update profile" }, { status: res.status || 400 });
    }

    return NextResponse.json(res.data);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update profile";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
