import React from "react";
import type { Metadata } from "next";
import { getProducts } from "@/services/saleor";
import { Product } from "@/data/products";
import MetaCheckoutClient from "@/components/MetaCheckoutClient";

export const metadata: Metadata = {
  title: "Checkout | Frameji.in",
  description: "Complete your Frameji.in order securely with Express Checkout.",
};

export interface ParsedMetaItem {
  product: Product;
  quantity: number;
  metadata?: Record<string, any>;
}

function parseProductsParam(rawProducts?: string | string[]): Array<{ id: string; quantity: number }> {
  const value = Array.isArray(rawProducts) ? rawProducts[0] : rawProducts;
  if (!value) return [];

  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    decoded = value;
  }

  return decoded
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [rawId, rawQty] = entry.split(":");
      const id = (rawId || "").trim();
      const qty = Math.max(1, parseInt(rawQty || "1", 10) || 1);
      return { id, quantity: qty };
    })
    .filter((item) => Boolean(item.id));
}

function parseProductsJsonParam(
  rawJson?: string | string[]
): Record<string, Record<string, any>> {
  const value = Array.isArray(rawJson) ? rawJson[0] : rawJson;
  if (!value) return {};
  try {
    let decoded = decodeURIComponent(value);
    if (decoded.startsWith("%7B") || decoded.startsWith("%7b")) {
      decoded = decodeURIComponent(decoded);
    }
    const parsed = JSON.parse(decoded);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

interface CheckoutPageProps {
  searchParams: Promise<{
    products?: string | string[];
    coupon?: string | string[];
    products_json?: string | string[];
  }>;
}

export default async function CheckoutPage({ searchParams }: CheckoutPageProps) {
  const params = await searchParams;
  const requested = parseProductsParam(params.products);
  const productsJson = parseProductsJsonParam(params.products_json);
  const rawCoupon = Array.isArray(params.coupon) ? params.coupon[0] : params.coupon;
  const couponCode = rawCoupon ? decodeURIComponent(rawCoupon).trim() : "";

  const catalog = await getProducts(100);
  const resolvedItems: ParsedMetaItem[] = [];
  const unresolvedIds: string[] = [];

  for (const req of requested) {
    const norm = req.id.toLowerCase();
    const match = catalog.find(
      (p) =>
        p.id.toLowerCase() === norm ||
        (p.code && p.code.toLowerCase() === norm) ||
        (p.slug && p.slug.toLowerCase() === norm)
    );

    if (match) {
      resolvedItems.push({
        product: match,
        quantity: req.quantity,
        metadata: productsJson[req.id] || productsJson[match.id],
      });
    } else {
      unresolvedIds.push(req.id);
    }
  }

  return (
    <MetaCheckoutClient
      initialItems={resolvedItems}
      couponCode={couponCode}
      unresolvedIds={unresolvedIds}
      hasProductsParam={requested.length > 0}
    />
  );
}

