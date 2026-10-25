import type { Metadata } from "next";
import localFont from "next/font/local";
import { ToastProvider } from "@/context/ToastContext";
import { CartProvider } from "@/context/CartContext";
import CartSidebar from "@/components/CartSidebar";
import LoginModal from "@/components/LoginModal";
import Footer from "@/components/Footer";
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

export const metadata: Metadata = {
  title: "Gubera Traditional Foods Storefront",
  description: "Explore premium wild honey, sun-dried fish varieties, uppukandam meats, and organic sweeteners.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={fellix.variable}>
      <body>
        <ToastProvider>
          <CartProvider>
            {children}
            <CartSidebar />
            <LoginModal />
            <Footer />
          </CartProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
