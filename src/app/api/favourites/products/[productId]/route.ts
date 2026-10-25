import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getValidToken, removeFavouriteByProductIdREST } from "@/services/saleor";
import {
  getFallbackFavourites,
  saveFallbackFavourites,
  removeFallbackFavouriteByProductId,
} from "../../store";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ productId: string }> }
) {
  try {
    const { productId } = await params;
    const cookieStore = await cookies();
    let token = null;

    const authHeader = request.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7).trim();
    } else {
      token = await getValidToken(cookieStore);
    }

    const { searchParams } = new URL(request.url);
    const customerId = searchParams.get("customer_id") || undefined;
    const guestSessionId = cookieStore.get("saleor_guest_session_id")?.value;
    const sessionId = searchParams.get("session_id") || (!customerId ? guestSessionId : undefined);

    // 1. Try real backend
    try {
      const res = await removeFavouriteByProductIdREST(
        productId,
        { customer_id: customerId, session_id: sessionId },
        token || undefined
      );
      if (res && res.success) {
        removeFallbackFavouriteByProductId(productId);
        return NextResponse.json({ success: true });
      }
    } catch (e) {
      console.warn("Backend removeFavouriteByProductIdREST failed, using fallback:", e);
    }

    // 2. Fallback removal
    const storeKey = customerId || sessionId || "guest";
    const current = getFallbackFavourites(storeKey);
    const updated = current.filter((item) => item.product_id !== productId);
    saveFallbackFavourites(storeKey, updated);

    // Also remove from any other keys
    removeFallbackFavouriteByProductId(productId);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("DELETE /api/favourites/products/[productId] error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
