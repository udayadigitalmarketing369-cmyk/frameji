import { NextResponse } from "next/server";
import { apiFetch } from "@/services/apiClient";
import { getServerAuthToken } from "@/services/serverAuth";

export async function POST(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    const body = await request.json();

    const res = await apiFetch("/api/v1/meta/events", {
      method: "POST",
      token,
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      return NextResponse.json(
        { success: false, error: res.error || "Failed to forward Meta event" },
        { status: res.status || 400 }
      );
    }

    return NextResponse.json({ success: true, data: res.data });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to forward Meta event";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

