import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getValidToken, setDefaultCustomerAddress } from "@/services/saleor";

async function getAuthToken(request: Request): Promise<string | null> {
  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.substring(7).trim();
  }
  const cookieStore = await cookies();
  return getValidToken(cookieStore);
}

export async function POST(request: Request) {
  try {
    const token = await getAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const url = new URL(request.url);
    let id = url.searchParams.get("id");

    if (!id) {
      try {
        const body = await request.json();
        id = body?.id;
      } catch {
        // no json body
      }
    }

    if (!id) {
      return NextResponse.json({ error: "Address ID is required" }, { status: 400 });
    }

    const success = await setDefaultCustomerAddress(id, token);
    return NextResponse.json({ success });
  } catch (error: any) {
    console.error("API /api/addresses/default POST error:", error);
    return NextResponse.json({ error: error.message || "Failed to set default address" }, { status: 500 });
  }
}
