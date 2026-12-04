import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import styles from "./Banner.module.css";

export default function Banner() {
  return (
    <div className={styles.banner}>
      <picture className={styles.pictureBg}>
        <source media="(min-width: 1024px)" srcSet="/images/banner/banner-desktop.jpg" />
        <source media="(min-width: 768px)" srcSet="/images/banner/banner-tablet.jpg" />
        <img
          src="/images/banner/banner-mobile.jpg"
          alt="Frameji Custom Photo Frames"
          className={styles.bannerImage}
        />
      </picture>
      <div className={styles.overlay} aria-hidden="true" />
      <div className={styles.content}>
        <h2 className={styles.title}>
          Single &amp; Collage Frames,<br />
          crafted in <span className={styles.highlight}>Custom Sizes</span>
        </h2>
        <Link href="/products-v2" className={styles.shopButton}>
          <span>Shop frames</span>
          <ArrowRight size={14} className={styles.arrowIcon} strokeWidth={2.5} />
        </Link>
      </div>
    </div>
  );
}
