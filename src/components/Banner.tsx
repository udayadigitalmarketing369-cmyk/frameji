import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { TenantBanner } from "@/services/branding";
import styles from "./Banner.module.css";

interface BannerProps {
  banner: TenantBanner | null;
}

export default function Banner({ banner }: BannerProps) {
  if (!banner) return null;

  const fallbackImg = banner.mobile_url || banner.tablet_url || banner.desktop_url;

  return (
    <div className={styles.banner}>
      {fallbackImg && (
        <picture className={styles.pictureBg}>
          {banner.desktop_url && (
            <source media="(min-width: 1024px)" srcSet={banner.desktop_url} />
          )}
          {banner.tablet_url && (
            <source media="(min-width: 768px)" srcSet={banner.tablet_url} />
          )}
          <img
            src={fallbackImg}
            alt={banner.alt || banner.title || "Hero Banner"}
            className={styles.bannerImage}
          />
        </picture>
      )}
      <div className={styles.overlay} aria-hidden="true" />
      <div className={styles.content}>
        {banner.title && <h2 className={styles.title}>{banner.title}</h2>}
        {banner.subtitle && (
          <p
            style={{
              fontSize: 13,
              lineHeight: 1.45,
              color: "rgba(255, 255, 255, 0.9)",
              margin: "-8px 0 14px 0",
            }}
          >
            {banner.subtitle}
          </p>
        )}
        {banner.cta_text && (
          <Link href={banner.cta_link || "/products"} className={styles.shopButton}>
            <span>{banner.cta_text}</span>
            <ArrowRight size={14} className={styles.arrowIcon} strokeWidth={2.5} />
          </Link>
        )}
      </div>
    </div>
  );
}
