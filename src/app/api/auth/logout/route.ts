import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { logoutUser } from "@/services/saleor";

export async function POST() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("saleor_auth_access_token")?.value;

    if (token) {
      await logoutUser(token);
    }

    cookieStore.set("saleor_auth_access_token", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 0,
      path: "/",
    });
    cookieStore.set("saleor_auth_refresh_token", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 0,
      path: "/",
    });
    cookieStore.delete("saleor_auth_access_token");
    cookieStore.delete("saleor_auth_refresh_token");

    return NextResponse.json({ success: true, message: "Logged out successfully" });
  } catch (error: any) {
    console.error("API /api/auth/logout error:", error);
    return NextResponse.json({ error: error.message || "Failed to log out" }, { status: 500 });
  }
}
