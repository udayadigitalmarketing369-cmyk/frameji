import type { Metadata } from "next";
import localFont from "next/font/local";
import { ToastProvider } from "@/context/ToastContext";
import { CartProvider } from "@/context/CartContext";
import { BrandingProvider } from "@/context/BrandingContext";
import { getTenantInfo } from "@/services/branding";
import CartSidebar from "@/components/CartSidebar";
import LoginModal from "@/components/LoginModal";
import Footer from "@/components/Footer";
import MetaPixelProvider from "@/components/MetaPixelProvider";
import CookieConsent from "@/components/CookieConsent";
import WhatsAppButton from "@/components/WhatsAppButton";
import "./globals.css";

const fellix = localFont({
  src: [
    {
      path: "../../public/font/Fellix-TRIAL-Thin.otf",
      weight: "100",
      style: "normal",
    },
    {
      path: "../../public/font/Fellix-TRIAL-Light.otf",
      weight: "300",
      style: "normal",
    },
    {
      path: "../../public/font/Fellix-TRIAL-Regular.otf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../public/font/Fellix-TRIAL-Medium.otf",
      weight: "500",
      style: "normal",
    },
    {
      path: "../../public/font/Fellix-TRIAL-SemiBold.otf",
      weight: "600",
      style: "normal",
    },
    {
      path: "../../public/font/Fellix-TRIAL-Bold.otf",
      weight: "700",
      style: "normal",
    },
    {
      path: "../../public/font/Fellix-TRIAL-ExtraBold.otf",
      weight: "800",
      style: "normal",
    },
    {
      path: "../../public/font/Fellix-TRIAL-Black.otf",
      weight: "900",
      style: "normal",
    },
  ],
  variable: "--font-fellix",
});

export async function generateMetadata(): Promise<Metadata> {
  const info = await getTenantInfo();
  const iconList = [
    ...(info.favicon_32_url ? [{ url: info.favicon_32_url, sizes: "32x32", type: "image/png" }] : []),
    ...(info.favicon_16_url ? [{ url: info.favicon_16_url, sizes: "16x16", type: "image/png" }] : []),
  ];

  return {
    title: info.logo_alt || info.brand_name || undefined,
    description: info.brand_description || undefined,
    icons: {
      ...(iconList.length > 0 ? { icon: iconList } : {}),
      ...(info.favicon_ico_url ? { shortcut: [{ url: info.favicon_ico_url }] } : {}),
      ...(info.apple_touch_icon_url
        ? { apple: [{ url: info.apple_touch_icon_url, sizes: "180x180", type: "image/png" }] }
        : {}),
    },
    manifest: info.webmanifest_url || undefined,
    ...(info.meta_domain_verification
      ? {
          other: {
            "facebook-domain-verification": info.meta_domain_verification,
          },
        }
      : {}),
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const tenantInfo = await getTenantInfo();

  return (
    <html lang="en" className={fellix.variable}>
      <body>
        <BrandingProvider initialBranding={tenantInfo}>
          <ToastProvider>
            <CartProvider>
              {children}
              <CartSidebar />
              <LoginModal />
              <Footer />
              <MetaPixelProvider />
              <CookieConsent />
              <WhatsAppButton />
            </CartProvider>
          </ToastProvider>
        </BrandingProvider>
      </body>
    </html>
  );
}
