import { NextResponse } from "next/server";
import { apiFetch } from "@/services/apiClient";
import { getServerAuthToken } from "@/services/serverAuth";
import { getProducts } from "@/services/saleor";

async function formatV1Cart(cart: any) {
  if (!cart) {
    return {
      success: true,
      cartId: null,
      currency: "INR",
      items: [],
      itemsCount: 0,
      subtotal: 0,
      shippingCost: 0,
      discountAmount: 0,
      totalAmount: 0,
      appliedCoupon: null,
    };
  }

  const productImageMap = new Map<string, string>();
  try {
    const products = await getProducts(100);
    for (const p of products) {
      if (p.id && p.image) {
        productImageMap.set(p.id, p.image);
      }
    }
  } catch {
    // Ignore product lookup errors
  }

  const currencySymbol = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || "₹";
  const items = (cart.items || []).map((item: any) => {
    const unitPrice = parseFloat(item.unit_price ?? "0") || 0;
    const lineTotal = parseFloat(item.line_total ?? "0") || unitPrice * (item.quantity || 1);
    const productId = item.product_id || item.id;
    return {
      id: productId,
      itemId: item.id,
      checkoutLineId: item.id,
      productId,
      variantId: productId,
      name: item.product_name || "Photo Frame",
      subtitle: item.sku ? `SKU: ${item.sku}` : "",
      price: `${currencySymbol}${unitPrice.toFixed(2)}`,
      numericPrice: unitPrice,
      image: productImageMap.get(productId) || "",
      quantity: Number(item.quantity || 1),
      size: "Standard",
      color: "",
      totalPriceMinor: Math.round(lineTotal * 100),
      customer_inputs: item.customer_inputs || {},
    };
  });

  const subtotal = parseFloat(cart.subtotal ?? "0") || 0;
  return {
    success: true,
    cartId: cart.id,
    currency: "INR",
    items,
    itemsCount: Number(cart.item_count ?? items.length),
    subtotal,
    shippingCost: 0,
    discountAmount: 0,
    totalAmount: subtotal,
    appliedCoupon: null,
  };
}

export async function GET(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ ...(await formatV1Cart(null)), guest: true });
    }

    const res = await apiFetch<any>("/api/v1/cart", { token });
    if (!res.ok) {
      return NextResponse.json(
        { error: res.error || "Failed to fetch cart" },
        { status: res.status || 400 }
      );
    }

    return NextResponse.json(await formatV1Cart(res.data));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch cart";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Guest mode", guest: true }, { status: 401 });
    }

    const body = await request.json();
    const productId = body.product_id || body.productId || body.id;
    if (!productId) {
      return NextResponse.json({ error: "product_id is required" }, { status: 400 });
    }

    const customerInputs: Record<string, any> = { ...(body.customer_inputs || {}) };
    if (Array.isArray(body.uploadedPhotos)) {
      body.uploadedPhotos.forEach((p: any, idx: number) => {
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
        quantity: Number(body.quantity || 1),
        ...(Object.keys(customerInputs).length > 0 ? { customer_inputs: customerInputs } : {}),
      }),
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: res.error || "Failed to add item to cart" },
        { status: res.status || 400 }
      );
    }

    return NextResponse.json(await formatV1Cart(res.data));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to add item to cart";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Guest mode", guest: true }, { status: 401 });
    }

    const body = await request.json();
    const itemId = body.itemId || body.item_id || body.id;
    if (!itemId) {
      return NextResponse.json({ error: "item_id is required" }, { status: 400 });
    }

    const res = await apiFetch<any>(`/api/v1/cart/items/${encodeURIComponent(itemId)}`, {
      method: "PATCH",
      token,
      body: JSON.stringify({ quantity: Number(body.quantity ?? 1) }),
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: res.error || "Failed to update cart item" },
        { status: res.status || 400 }
      );
    }

    return NextResponse.json(await formatV1Cart(res.data));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update cart item";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Guest mode", guest: true }, { status: 401 });
    }

    const url = new URL(request.url);
    const clear = url.searchParams.get("clear") === "true";
    const itemId = url.searchParams.get("itemId") || url.searchParams.get("item_id");

    if (clear) {
      const res = await apiFetch("/api/v1/cart", { method: "DELETE", token });
      if (!res.ok) {
        return NextResponse.json({ error: res.error || "Failed to clear cart" }, { status: res.status || 400 });
      }
      return NextResponse.json(await formatV1Cart(null));
    }

    if (!itemId) {
      return NextResponse.json({ error: "itemId is required" }, { status: 400 });
    }

    const res = await apiFetch<any>(`/api/v1/cart/items/${encodeURIComponent(itemId)}`, {
      method: "DELETE",
      token,
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: res.error || "Failed to remove cart item" },
        { status: res.status || 400 }
      );
    }

    return NextResponse.json(await formatV1Cart(res.data));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to remove cart item";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
