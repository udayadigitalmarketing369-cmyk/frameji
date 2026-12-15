"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { useBranding } from "@/context/BrandingContext";
import styles from "./Footer.module.css";

export default function Footer() {
  const branding = useBranding();
  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        {/* Brand Column */}
        <div className={styles.brandCol}>
          {branding.logo_url ? (
            <div>
              <Image
                src={branding.logo_url}
                alt={branding.logo_alt || branding.brand_name || "Store Logo"}
                width={100}
                height={25}
              />
            </div>
          ) : branding.brand_name ? (
            <h4 className={styles.brandTitle}>{branding.brand_name}</h4>
          ) : null}
          {branding.brand_description && (
            <p className={styles.tagline}>{branding.brand_description}</p>
          )}
        </div>

        {/* Link Column 1: Shop */}
        <div className={styles.linkCol}>
          <span className={styles.colTitle}>Shop</span>
          <ul className={styles.linkList}>
            <li>
              <Link href="/" className={styles.link}>
                Home
              </Link>
            </li>
            <li>
              <Link href="/products" className={styles.link}>
                Explore Products
              </Link>
            </li>
            <li>
              <Link href="/categories" className={styles.link}>
                Categories
              </Link>
            </li>
            {/* <li>
              <Link href="/coupons" className={styles.link}>
                Promo Tickets
              </Link>
            </li> */}
          </ul>
        </div>

        {/* Link Column 2: Legal Policies */}
        <div className={styles.linkCol}>
          <span className={styles.colTitle}>Policies</span>
          <ul className={styles.linkList}>
            <li>
              <Link href="/terms" className={styles.link}>
                Terms & Conditions
              </Link>
            </li>
            <li>
              <Link href="/privacy" className={styles.link}>
                Privacy Policy
              </Link>
            </li>
          </ul>
        </div>

        {/* Link Column 3: Contact Info */}
        <div className={styles.linkCol}>
          <span className={styles.colTitle}>Contact Us</span>
          <ul className={styles.contactList}>
            {branding.contact_email && (
              <li>
                <span className={styles.contactLabel}>Email:</span>
                <a href={`mailto:${branding.contact_email}`} className={styles.contactValue}>
                  {branding.contact_email}
                </a>
              </li>
            )}
            {branding.contact_phone && (
              <li>
                <span className={styles.contactLabel}>Phone:</span>
                <a href={`tel:${branding.contact_phone}`} className={styles.contactValue}>
                  {branding.contact_phone}
                </a>
              </li>
            )}
            {branding.address && (
              <li>
                <span className={styles.contactLabel}>Store Address:</span>
                <span className={styles.contactValue}>{branding.address}</span>
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className={styles.bottomRow}>
        <span className={styles.copyright}>
          © {new Date().getFullYear()} {branding.brand_name || branding.logo_alt}. All rights reserved.
        </span>
      </div>
    </footer>
  );
}
