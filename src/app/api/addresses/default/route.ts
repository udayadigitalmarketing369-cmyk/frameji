import { NextResponse } from "next/server";
import { apiFetch } from "@/services/apiClient";
import { getServerAuthToken } from "@/services/serverAuth";

export async function POST(request: Request) {
  try {
    const token = await getServerAuthToken(request);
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

    const res = await apiFetch(`/api/v1/users/me/addresses/${encodeURIComponent(id)}`, {
      method: "PATCH",
      token,
      body: JSON.stringify({ is_default: true }),
    });

    return NextResponse.json({ success: res.ok });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to set default address";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
