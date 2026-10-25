import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getValidToken, fetchSaleorGraphQL } from "@/services/saleor";

export async function GET(request: Request) {
  try {
    let token: string | null = null;
    const authHeader = request.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7).trim();
    } else {
      const cookieStore = await cookies();
      token = await getValidToken(cookieStore);
    }

    if (!token) {
      return NextResponse.json({ success: true, orders: [], total: 0 });
    }

    const query = `
      query GetUserOrders {
        me {
          orders(first: 50) {
            edges {
              node {
                id
                number
                created
                status
                total {
                  gross {
                    amount
                    currency
                  }
                }
                lines {
                  id
                  productName
                  variantName
                  quantity
                  thumbnail {
                    url
                  }
                  unitPrice {
                    gross {
                      amount
                      currency
                    }
                  }
                }
              }
            }
          }
        }
      }
    `;

    const data = await fetchSaleorGraphQL(query, {}, token);
    const edges = data?.me?.orders?.edges || [];
    const orders = edges.map((e: any) => e.node);

    return NextResponse.json({
      success: true,
      orders,
      total: orders.length,
    });
  } catch (error: any) {
    console.error("API /api/orders error:", error);
    return NextResponse.json({ success: false, error: error.message, orders: [], total: 0 }, { status: 500 });
  }
}
