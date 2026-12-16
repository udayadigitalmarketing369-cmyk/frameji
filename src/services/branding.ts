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

export interface MetaPixelConfig {
  pixel_id: string;
  enabled: boolean;
  script_snippet?: string;
}

export interface FloatingWidgetConfig {
  enabled: boolean;
  number: string;
  text?: string;
  position?: "bottom_right" | "bottom_left";
}

export interface TenantWidgets {
  whatsapp: FloatingWidgetConfig;
  call: FloatingWidgetConfig;
  position: "bottom_right" | "bottom_left";
}

export interface TenantStoreInfo extends TenantBranding {
  brand_name: string;
  contact_email: string;
  contact_phone: string;
  address: string;
  currency: string;
  meta_pixel: MetaPixelConfig;
  meta_domain_verification: string;
  widgets: TenantWidgets;
}

export const EMPTY_TENANT_INFO: TenantStoreInfo = {
  brand_name: "",
  contact_email: "",
  contact_phone: "",
  address: "",
  currency: "INR",
  meta_pixel: { pixel_id: "", enabled: false },
  meta_domain_verification: "",
  widgets: {
    whatsapp: { enabled: false, number: "", position: "bottom_right" },
    call: { enabled: false, number: "", position: "bottom_right" },
    position: "bottom_right",
  },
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

export async function getTenantMetaPixel(): Promise<MetaPixelConfig | null> {
  const res = await apiFetch<Partial<MetaPixelConfig>>("/api/v1/tenants/current/meta-pixel");
  if (!res.ok || !res.data) return null;
  const pixelId = String(res.data.pixel_id || "").trim();
  return {
    pixel_id: pixelId,
    enabled: Boolean(res.data.enabled && pixelId),
    script_snippet: res.data.script_snippet || undefined,
  };
}

export async function getTenantWidgets(fallbackPhone = ""): Promise<TenantWidgets> {
  const res = await apiFetch<any>("/api/v1/tenants/current/widgets");
  if (res.ok && res.data) {
    const w = res.data;
    const pos: "bottom_right" | "bottom_left" =
      w.position === "bottom_left" ? "bottom_left" : "bottom_right";
    return {
      position: pos,
      whatsapp: {
        enabled: Boolean(w.whatsapp?.enabled ?? w.whatsapp_enabled),
        number: String(w.whatsapp?.number || w.whatsapp_number || fallbackPhone || ""),
        text: w.whatsapp?.text || w.whatsapp_text || undefined,
        position: w.whatsapp?.position === "bottom_left" ? "bottom_left" : pos,
      },
      call: {
        enabled: Boolean(w.call?.enabled ?? w.call_enabled),
        number: String(w.call?.number || w.call_number || fallbackPhone || ""),
        position: w.call?.position === "bottom_left" ? "bottom_left" : pos,
      },
    };
  }

  return {
    position: "bottom_right",
    whatsapp: {
      enabled: Boolean(fallbackPhone),
      number: fallbackPhone,
      position: "bottom_right",
    },
    call: {
      enabled: Boolean(fallbackPhone),
      number: fallbackPhone,
      position: "bottom_right",
    },
  };
}

export async function getTenantInfo(): Promise<TenantStoreInfo> {
  const [tenantRes, pixelRes] = await Promise.all([
    apiFetch<any>("/api/v1/tenants/current"),
    getTenantMetaPixel(),
  ]);
  if (!tenantRes.ok || !tenantRes.data) {
    return {
      ...EMPTY_TENANT_INFO,
      ...(pixelRes ? { meta_pixel: pixelRes } : {}),
    };
  }

  const d = tenantRes.data;
  const branding = mapBrandingFields(d.branding);
  const contactPhone = d.contact_phone || "";
  const widgets = await getTenantWidgets(contactPhone);
  const fallbackPixel = d.settings?.meta_pixel || {};

  return {
    ...branding,
    brand_name: d.brand_name || d.name || "",
    contact_email: d.contact_email || "",
    contact_phone: contactPhone,
    address: d.address || "",
    currency: d.settings?.currency || "INR",
    meta_pixel: pixelRes || {
      pixel_id: String(fallbackPixel.pixel_id || "").trim(),
      enabled: Boolean(fallbackPixel.enabled && fallbackPixel.pixel_id),
    },
    meta_domain_verification:
      d.settings?.meta_domain_verification ||
      process.env.NEXT_PUBLIC_META_DOMAIN_VERIFICATION ||
      "",
    widgets,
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
