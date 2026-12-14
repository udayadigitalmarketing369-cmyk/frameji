import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProductById } from "@/services/saleor";
import BuyNowLanding from "@/components/BuyNowLanding";

interface BuyNowProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: BuyNowProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductById(decodeURIComponent(slug));

  if (!product) {
    return {
      title: "Buy Photo Frame | Frameji.in",
    };
  }

  const description =
    product.description ||
    `Order ${product.name} online from Frameji.in with fast express checkout and custom photo framing.`;

  return {
    title: `Buy ${product.name} | Frameji.in`,
    description,
    openGraph: {
      title: `Buy ${product.name} — ${product.price} | Frameji.in`,
      description,
      images: product.image ? [{ url: product.image, alt: product.name }] : [],
    },
  };
}

export default async function BuyNowProductPage({ params }: BuyNowProductPageProps) {
  const { slug } = await params;
  const product = await getProductById(decodeURIComponent(slug));

  if (!product) {
    notFound();
  }

  return <BuyNowLanding product={product} />;
}

