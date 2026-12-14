import { NextResponse } from "next/server";
import { apiFetch } from "@/services/apiClient";
import { getServerAuthToken } from "@/services/serverAuth";

export async function POST(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const body = await request.json();
    const items: any[] = Array.isArray(body.items) ? body.items : [];

    let latestCart: any = null;
    for (const item of items) {
      const productId = item.productId || item.product_id || item.id;
      if (!productId) continue;

      const customerInputs: Record<string, any> = {};
      if (Array.isArray(item.uploadedPhotos)) {
        item.uploadedPhotos.forEach((p: any, idx: number) => {
          const key = p.fieldKey || `item_${idx + 1}`;
          const val = p.fileUrl || p.name;
          if (val) customerInputs[key] = val;
        });
      }

      const res = await apiFetch<any>("/api/v1/cart/items", {
        method: "POST",
        token,
        body: JSON.stringify({
          product_id: productId,
          quantity: Number(item.quantity || 1),
          ...(Object.keys(customerInputs).length > 0 ? { customer_inputs: customerInputs } : {}),
        }),
      });

      if (res.ok && res.data) {
        latestCart = res.data;
      }
    }

    return NextResponse.json({ success: true, cart: latestCart });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to merge guest cart";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
