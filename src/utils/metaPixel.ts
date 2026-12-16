"use client";

declare global {
  interface Window {
    fbq?: (...args: any[]) => void;
    _fbq?: any;
  }
}

export interface MetaContentItem {
  id: string;
  quantity: number;
  item_price?: number;
}

export interface MetaAttribution {
  fbp?: string;
  fbc?: string;
  fbclid?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  tracking_consent: boolean;
}

const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
] as const;

function getCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split("=").slice(1).join("=")) : undefined;
}

export function captureFbclidFromUrl(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const params = new URLSearchParams(window.location.search);
    for (const key of UTM_KEYS) {
      const val = params.get(key);
      if (val) sessionStorage.setItem(`meta_${key}`, val);
    }

    const fbclid = params.get("fbclid");
    if (fbclid) {
      sessionStorage.setItem("meta_fbclid", fbclid);
      const fbc = `fb.1.${Date.now()}.${fbclid}`;
      document.cookie = `_fbc=${encodeURIComponent(fbc)}; path=/; max-age=${60 * 60 * 24 * 90}; SameSite=Lax`;
      return fbclid;
    }
    return sessionStorage.getItem("meta_fbclid") || undefined;
  } catch {
    return undefined;
  }
}

export function hasTrackingConsent(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem("frameji_cookie_consent") !== "declined";
  } catch {
    return true;
  }
}

export function getMetaAttribution(): MetaAttribution {
  const consent = hasTrackingConsent();
  if (typeof window === "undefined") return { tracking_consent: consent };
  const fbp = getCookie("_fbp");
  const fbc = getCookie("_fbc");
  const fbclid = captureFbclidFromUrl();

  const utms: Record<string, string> = {};
  try {
    for (const key of UTM_KEYS) {
      const val = sessionStorage.getItem(`meta_${key}`);
      if (val) utms[key] = val;
    }
  } catch {
    // Ignore storage error
  }

  return {
    ...(fbp ? { fbp } : {}),
    ...(fbc ? { fbc } : {}),
    ...(fbclid ? { fbclid } : {}),
    ...utms,
    tracking_consent: consent,
  };
}

export function generateEventId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function sendCapiEvent(
  eventName: string,
  params: Record<string, any>,
  eventID: string
) {
  if (typeof window === "undefined") return;
  const attribution = getMetaAttribution();

  try {
    fetch("/api/meta/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        event_name: eventName,
        event_id: eventID,
        event_source_url: window.location.href,
        custom_data: params,
        ...attribution,
      }),
    }).catch(() => {});
  } catch {
    // Non-blocking CAPI forward
  }
}

export function trackMetaEvent(
  eventName: string,
  params: Record<string, any> = {},
  eventID?: string
) {
  if (typeof window === "undefined") return;
  const eid = eventID || generateEventId(eventName.toLowerCase());
  const consent = hasTrackingConsent();

  if (consent && typeof window.fbq === "function") {
    window.fbq("track", eventName, params, { eventID: eid });
  }

  sendCapiEvent(eventName, params, eid);
}

export function trackPageView(eventID?: string) {
  trackMetaEvent("PageView", {}, eventID || generateEventId("pageview"));
}

export function trackViewContent(opts: {
  id: string;
  name: string;
  category?: string;
  price: number;
  currency?: string;
}) {
  trackMetaEvent(
    "ViewContent",
    {
      content_ids: [opts.id],
      content_name: opts.name,
      content_type: "product",
      ...(opts.category ? { content_category: opts.category } : {}),
      value: Number(opts.price.toFixed(2)),
      currency: opts.currency || "INR",
    },
    generateEventId(`view_${opts.id}`)
  );
}

export function trackAddToCart(opts: {
  id: string;
  name: string;
  category?: string;
  price: number;
  quantity?: number;
  currency?: string;
}) {
  const qty = opts.quantity || 1;
  trackMetaEvent(
    "AddToCart",
    {
      content_ids: [opts.id],
      content_name: opts.name,
      content_type: "product",
      ...(opts.category ? { content_category: opts.category } : {}),
      contents: [{ id: opts.id, quantity: qty, item_price: opts.price }],
      value: Number((opts.price * qty).toFixed(2)),
      currency: opts.currency || "INR",
      num_items: qty,
    },
    generateEventId(`atc_${opts.id}`)
  );
}

export function trackAddToWishlist(opts: {
  id: string;
  name: string;
  price: number;
  currency?: string;
}) {
  trackMetaEvent(
    "AddToWishlist",
    {
      content_ids: [opts.id],
      content_name: opts.name,
      content_type: "product",
      value: Number(opts.price.toFixed(2)),
      currency: opts.currency || "INR",
    },
    generateEventId(`wishlist_${opts.id}`)
  );
}

export function trackSearch(searchString: string) {
  const q = searchString.trim();
  if (!q) return;
  trackMetaEvent("Search", { search_string: q }, generateEventId("search"));
}

export function trackInitiateCheckout(opts: {
  items: MetaContentItem[];
  value: number;
  currency?: string;
  eventID?: string;
}) {
  const numItems = opts.items.reduce((sum, i) => sum + i.quantity, 0);
  trackMetaEvent(
    "InitiateCheckout",
    {
      content_ids: opts.items.map((i) => i.id),
      content_type: "product",
      contents: opts.items,
      value: Number(opts.value.toFixed(2)),
      currency: opts.currency || "INR",
      num_items: numItems,
    },
    opts.eventID || generateEventId("ic")
  );
}

export function trackAddPaymentInfo(opts: {
  items: MetaContentItem[];
  value: number;
  currency?: string;
  eventID?: string;
}) {
  trackMetaEvent(
    "AddPaymentInfo",
    {
      content_ids: opts.items.map((i) => i.id),
      content_type: "product",
      contents: opts.items,
      value: Number(opts.value.toFixed(2)),
      currency: opts.currency || "INR",
    },
    opts.eventID || generateEventId("api")
  );
}

export function trackPurchase(opts: {
  orderId: string;
  items: MetaContentItem[];
  value: number;
  currency?: string;
  eventID?: string;
}) {
  const numItems = opts.items.reduce((sum, i) => sum + i.quantity, 0);
  trackMetaEvent(
    "Purchase",
    {
      content_ids: opts.items.map((i) => i.id),
      content_type: "product",
      contents: opts.items,
      value: Number(opts.value.toFixed(2)),
      currency: opts.currency || "INR",
      num_items: numItems,
    },
    opts.eventID || `purchase_${opts.orderId}`
  );
}

export function trackCompleteRegistration(method = "phone") {
  trackMetaEvent(
    "CompleteRegistration",
    { content_name: method, status: true },
    generateEventId("reg")
  );
}

export function trackLead(source = "enquiry") {
  trackMetaEvent("Lead", { content_name: source }, generateEventId("lead"));
}
