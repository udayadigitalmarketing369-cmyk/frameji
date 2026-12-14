import { NextResponse } from "next/server";
import { apiFetch } from "@/services/apiClient";
import { getServerAuthToken } from "@/services/serverAuth";

export async function GET(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const url = new URL(request.url);
    const id = url.searchParams.get("id");

    if (id) {
      const res = await apiFetch<any>(`/api/v1/orders/${encodeURIComponent(id)}`, { token });
      if (!res.ok) {
        return NextResponse.json({ error: res.error || "Order not found" }, { status: res.status || 404 });
      }
      return NextResponse.json({ success: true, order: res.data });
    }

    const page = url.searchParams.get("page") || "1";
    const pageSize = url.searchParams.get("page_size") || "20";
    const status = url.searchParams.get("status");
    const qs = new URLSearchParams({ page, page_size: pageSize });
    if (status) qs.set("status", status);

    const res = await apiFetch<any>(`/api/v1/orders?${qs.toString()}`, { token });
    if (!res.ok) {
      return NextResponse.json({ error: res.error || "Failed to fetch orders" }, { status: res.status || 400 });
    }

    const rawOrders = Array.isArray(res.data) ? res.data : res.data?.items || [];
    const orders = status
      ? rawOrders
      : rawOrders.filter(
          (o: any) => String(o?.status || "").toLowerCase() !== "pending"
        );
    return NextResponse.json({ success: true, orders, total: orders.length });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch orders";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const body = await request.json();
    if (body.action === "cancel" && body.order_id) {
      const res = await apiFetch<any>(
        `/api/v1/orders/${encodeURIComponent(body.order_id)}/cancel`,
        { method: "POST", token }
      );
      if (!res.ok) {
        return NextResponse.json({ error: res.error || "Failed to cancel order" }, { status: res.status || 400 });
      }
      return NextResponse.json({ success: true, order: res.data });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Order action failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
