"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import styles from "./Footer.module.css";

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        {/* Brand Column */}
        <div className={styles.brandCol}>
          <div >
            <Image src="/logo/logo.png" alt="Frameji Logo" width={100} height={25} />
          </div>
          {/* <h4 className={styles.brandTitle}>Frameji</h4> */}
          <p className={styles.tagline}>
            Custom handcrafted single and collage photo frames in curated sizes. Upload your memories and let us frame them beautifully.
          </p>
        </div>

        {/* Link Column 1: Shop */}
        <div className={styles.linkCol}>
          <span className={styles.colTitle}>Shop</span>
          <ul className={styles.linkList}>
            <li>
              <Link href="/" className={styles.link}>
                Home Catalog
              </Link>
            </li>
            <li>
              <Link href="/products-v2" className={styles.link}>
                Explore Products
              </Link>
            </li>
            <li>
              <Link href="/categories-v2" className={styles.link}>
                Categories V2
              </Link>
            </li>
            <li>
              <Link href="/coupons" className={styles.link}>
                Promo Tickets
              </Link>
            </li>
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
            <li>
              <Link href="/addresses" className={styles.link}>
                Shipping Addresses
              </Link>
            </li>
          </ul>
        </div>

        {/* Link Column 3: Contact Info */}
        <div className={styles.linkCol}>
          <span className={styles.colTitle}>Contact Us</span>
          <ul className={styles.contactList}>
            <li>
              <span className={styles.contactLabel}>Email:</span>
              <a href="mailto:hello@frameji.com" className={styles.contactValue}>
                hello@frameji.com
              </a>
            </li>
            <li>
              <span className={styles.contactLabel}>Phone:</span>
              <a href="tel:+919876543210" className={styles.contactValue}>
                +91 98765 43210
              </a>
            </li>
            <li>
              <span className={styles.contactLabel}>Store Address:</span>
              <span className={styles.contactValue}>
                42 Gallery Lane, Indiranagar, Bengaluru, India
              </span>
            </li>
          </ul>
        </div>
      </div>

      <div className={styles.bottomRow}>
        <span className={styles.copyright}>
          © {new Date().getFullYear()} Frameji. All rights reserved.
        </span>
      </div>
    </footer>
  );
}
