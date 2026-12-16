"use client";

import React, { useEffect, useRef } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { useBranding } from "@/context/BrandingContext";
import { useCart } from "@/context/CartContext";
import {
  captureFbclidFromUrl,
  hasTrackingConsent,
  trackPageView,
} from "@/utils/metaPixel";

export default function MetaPixelProvider() {
  const pathname = usePathname();
  const { meta_pixel } = useBranding();
  const { isLoggedIn, user } = useCart();
  const isFirstRouteRef = useRef(true);

  const pixelId = meta_pixel?.enabled ? meta_pixel.pixel_id : "";

  useEffect(() => {
    captureFbclidFromUrl();
  }, [pathname]);

  // Track PageView on client-side route navigation
  useEffect(() => {
    if (!pixelId) return;
    if (isFirstRouteRef.current) {
      isFirstRouteRef.current = false;
      return;
    }
    trackPageView();
  }, [pathname, pixelId]);

  // Apply Meta Advanced Matching when user logs in
  useEffect(() => {
    if (!pixelId || !isLoggedIn || !user) return;
    if (typeof window === "undefined" || typeof window.fbq !== "function") return;
    if (!hasTrackingConsent()) return;

    const advancedData: Record<string, string> = {};
    if (user.email) advancedData.em = user.email.trim().toLowerCase();
    if (user.phone) advancedData.ph = user.phone.replace(/\D/g, "");
    if (user.name) advancedData.fn = user.name.trim().toLowerCase();

    if (Object.keys(advancedData).length > 0) {
      window.fbq("init", pixelId, advancedData);
    }
  }, [pixelId, isLoggedIn, user]);

  if (!pixelId) return null;

  const consentInit = hasTrackingConsent()
    ? "fbq('consent', 'grant');"
    : "fbq('consent', 'revoke');";

  return (
    <>
      <Script
        id="meta-pixel-base"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            ${consentInit}
            fbq('init', '${pixelId}');
            fbq('track', 'PageView');
          `,
        }}
      />
      <noscript>
        <img
          height="1"
          width="1"
          style={{ display: "none" }}
          src={`https://www.facebook.com/tr?id=${encodeURIComponent(pixelId)}&ev=PageView&noscript=1`}
          alt=""
        />
      </noscript>
    </>
  );
}

