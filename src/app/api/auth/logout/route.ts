import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { apiFetch } from "@/services/apiClient";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "@/services/serverAuth";

export async function POST() {
  try {
    const cookieStore = await cookies();
    const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;

    if (refreshToken) {
      await apiFetch("/api/v1/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
    }

    cookieStore.delete(ACCESS_TOKEN_COOKIE);
    cookieStore.delete(REFRESH_TOKEN_COOKIE);

    return NextResponse.json({ success: true, message: "Logged out successfully" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to log out";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
