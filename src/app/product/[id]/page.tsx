import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ProductDetailsHeader from "@/components/ProductDetailsHeader";
import ProductInteractiveSection from "@/components/ProductInteractiveSection";
import { getProductById } from "@/services/saleor";
import styles from "./page.module.css";

interface ProductPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { id } = await params;
  const product = await getProductById(decodeURIComponent(id));
  if (!product) {
    return { title: "Product Not Found" };
  }

  const description =
    product.description || `${product.name} — ${product.price}`;

  return {
    title: `${product.name} | Frameji.in`,
    description,
    openGraph: {
      title: `${product.name} — ${product.price}`,
      description,
      type: "website",
      images: product.image ? [{ url: product.image, alt: product.name }] : [],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} — ${product.price}`,
      description,
      images: product.image ? [product.image] : [],
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { id } = await params;
  const product = await getProductById(decodeURIComponent(id));

  if (!product) {
    notFound();
  }

  return (
    <div className={styles.pageWrapper}>
      <ProductDetailsHeader />
      <ProductInteractiveSection product={product} />
    </div>
  );
}
