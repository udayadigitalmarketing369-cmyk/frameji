import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getValidToken, mergeFavouritesREST } from "@/services/saleor";
import { getFallbackFavourites, saveFallbackFavourites } from "../store";

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    let token = null;

    const authHeader = request.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7).trim();
    } else {
      token = await getValidToken(cookieStore);
    }

    const body = await request.json().catch(() => ({}));
    const sessionId = body.session_id || cookieStore.get("saleor_guest_session_id")?.value;
    const customerId = body.customer_id;

    if (!sessionId || !customerId) {
      return NextResponse.json(
        { error: "session_id and customer_id are required" },
        { status: 400 }
      );
    }

    // 1. Try real backend
    try {
      const res = await mergeFavouritesREST(sessionId, customerId, token || undefined);
      if (res && res.success) {
        return NextResponse.json(res);
      }
    } catch (e) {
      console.warn("Backend mergeFavouritesREST failed, using fallback:", e);
    }

    // 2. Fallback
    const guestItems = getFallbackFavourites(sessionId);
    const customerItems = getFallbackFavourites(customerId);

    let mergedCount = 0;
    for (const gItem of guestItems) {
      const exists = customerItems.some(
        (c) => c.product_id === gItem.product_id && c.variant_id === gItem.variant_id
      );
      if (!exists) {
        customerItems.push({
          ...gItem,
          customer_id: customerId,
          session_id: undefined,
        });
        mergedCount++;
      }
    }

    saveFallbackFavourites(customerId, customerItems);
    saveFallbackFavourites(sessionId, []); // Cleared after merge

    return NextResponse.json({
      success: true,
      merged_count: mergedCount,
    });
  } catch (error: any) {
    console.error("POST /api/favourites/merge error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
