import { apiFetch, resolveApiFileUrl } from "@/services/apiClient";

export interface TenantBranding {
  logo_url: string;
  logo_alt: string;
  brand_description: string;
  favicon_ico_url: string;
  favicon_16_url: string;
  favicon_32_url: string;
  apple_touch_icon_url: string;
  android_chrome_192_url: string;
  android_chrome_512_url: string;
  webmanifest_url: string;
}

export interface TenantStoreInfo extends TenantBranding {
  brand_name: string;
  contact_email: string;
  contact_phone: string;
  address: string;
}

export const EMPTY_TENANT_INFO: TenantStoreInfo = {
  brand_name: "",
  contact_email: "",
  contact_phone: "",
  address: "",
  logo_url: "",
  logo_alt: "",
  brand_description: "",
  favicon_ico_url: "",
  favicon_16_url: "",
  favicon_32_url: "",
  apple_touch_icon_url: "",
  android_chrome_192_url: "",
  android_chrome_512_url: "",
  webmanifest_url: "",
};

function mapBrandingFields(b?: Partial<TenantBranding> | null): TenantBranding {
  return {
    logo_url: b?.logo_url ? resolveApiFileUrl(b.logo_url) : "",
    logo_alt: b?.logo_alt || "",
    brand_description: b?.brand_description || "",
    favicon_ico_url: b?.favicon_ico_url ? resolveApiFileUrl(b.favicon_ico_url) : "",
    favicon_16_url: b?.favicon_16_url ? resolveApiFileUrl(b.favicon_16_url) : "",
    favicon_32_url: b?.favicon_32_url ? resolveApiFileUrl(b.favicon_32_url) : "",
    apple_touch_icon_url: b?.apple_touch_icon_url
      ? resolveApiFileUrl(b.apple_touch_icon_url)
      : "",
    android_chrome_192_url: b?.android_chrome_192_url
      ? resolveApiFileUrl(b.android_chrome_192_url)
      : "",
    android_chrome_512_url: b?.android_chrome_512_url
      ? resolveApiFileUrl(b.android_chrome_512_url)
      : "",
    webmanifest_url: b?.webmanifest_url ? resolveApiFileUrl(b.webmanifest_url) : "",
  };
}

export async function getTenantInfo(): Promise<TenantStoreInfo> {
  const res = await apiFetch<any>("/api/v1/tenants/current");
  if (!res.ok || !res.data) {
    return EMPTY_TENANT_INFO;
  }

  const d = res.data;
  const branding = mapBrandingFields(d.branding);
  return {
    ...branding,
    brand_name: d.brand_name || d.name || "",
    contact_email: d.contact_email || "",
    contact_phone: d.contact_phone || "",
    address: d.address || "",
  };
}

export async function getTenantBranding(): Promise<TenantBranding> {
  const res = await apiFetch<Partial<TenantBranding>>("/api/v1/tenants/current/branding");
  if (!res.ok || !res.data) {
    return mapBrandingFields(null);
  }
  return mapBrandingFields(res.data);
}

export interface TenantBanner {
  mobile_url: string;
  tablet_url: string;
  desktop_url: string;
  title: string;
  subtitle: string;
  cta_text: string;
  cta_link: string;
  alt: string;
}

export async function getTenantBanner(): Promise<TenantBanner | null> {
  const res = await apiFetch<Partial<TenantBanner>>("/api/v1/tenants/current/banner");
  if (!res.ok || !res.data) {
    return null;
  }

  const d = res.data;
  const mobile_url = d.mobile_url ? resolveApiFileUrl(d.mobile_url) : "";
  const tablet_url = d.tablet_url ? resolveApiFileUrl(d.tablet_url) : "";
  const desktop_url = d.desktop_url ? resolveApiFileUrl(d.desktop_url) : "";

  if (!mobile_url && !tablet_url && !desktop_url && !d.title) {
    return null;
  }

  return {
    mobile_url,
    tablet_url,
    desktop_url,
    title: d.title || "",
    subtitle: d.subtitle || "",
    cta_text: d.cta_text || "",
    cta_link: d.cta_link || "/products",
    alt: d.alt || d.title || "Hero Banner",
  };
}
