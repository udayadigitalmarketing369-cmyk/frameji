import { Product, PhotoRequirement } from "@/data/products";
import { apiFetch, resolveApiFileUrl } from "@/services/apiClient";
import { Console } from "console";

const API_URL = process.env.NEXT_PUBLIC_GRAPHQL_API_URL || process.env.NEXT_PUBLIC_SALEOR_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/graphql";
const TENANT_ID = process.env.NEXT_PUBLIC_TENANT_ID || "8b195902-5805-41dc-9525-0fd490c0c4f7";


const BEAUTIFUL_COLORS = [
  "#e5a63c", // honey amber
  "#5d3c26", // deep brown
  "#4a2f1b", // dark wood
  "#c5cdd8", // ribbon fish silver
  "#3d2719", // masi dark
  "#9d9284", // slate grey
  "#7d8c99", // ocean blue
  "#99b350", // gooseberry green
];

// Simple helper to hash a string to a positive integer
function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash);
}

// Parses Saleor's Editor.js JSON description to plain text
function parseSaleorDescription(descriptionJson: string | null | undefined): string {
  if (!descriptionJson) return "";
  try {
    const data = JSON.parse(descriptionJson);
    if (data && data.blocks && Array.isArray(data.blocks)) {
      return data.blocks
        .map((block: any) => block.data?.text || "")
        .join(" ")
        .replace(/<[^>]*>/g, ""); // Strip any HTML tags
    }
  } catch (e) {
    // Return as-is if it's not a JSON string
  }
  return descriptionJson;
}

export interface SaleorProductNode {
  id: string;
  name: string;
  description?: string;
  category?: {
    id: string;
    name: string;
    slug: string;
  } | null;
  pricing?: {
    priceRange?: {
      start?: {
        gross?: {
          amount: number;
          currency: string;
        } | null;
      } | null;
    } | null;
  } | null;
  thumbnail?: {
    url: string;
    alt?: string | null;
  } | null;
  media?: Array<{
    url: string;
    alt?: string | null;
  }> | null;
  variants?: Array<{
    id: string;
    name: string;
    pricing?: {
      price?: {
        gross?: {
          amount: number;
          currency: string;
        } | null;
      } | null;
    } | null;
    media?: Array<{
      url: string;
      alt?: string | null;
    }> | null;
    attributes: Array<{
      attribute: {
        name: string;
      };
      values: Array<{
        name: string;
      }>;
    }>;
  }> | null;
}

// Maps a backend GraphQL/REST product node to the frontend Product UI interface
export function mapSaleorProductToProduct(node: any): Product {
  const id = node.id || node.code || "prd-unknown";

  // Parse Description from Editor.js JSON or plain string
  const description = parseSaleorDescription(node.description) || node.description || "";

  // Parse Pricing from variants[0].prices[0].amountMinor or prices array or pricing
  let priceAmount = 0;
  let currency = "INR";

  if (node.variants && node.variants.length > 0) {
    const firstVar = node.variants[0];
    if (firstVar.prices && firstVar.prices.length > 0) {
      const p = firstVar.prices[0];
      if (typeof p.amountMinor === "number") {
        priceAmount = p.amountMinor / 100;
      } else if (typeof p.amount === "number") {
        priceAmount = p.amount;
      }
      if (p.currency) currency = p.currency;
    } else if (firstVar.pricing?.price?.gross?.amount) {
      priceAmount = firstVar.pricing.price.gross.amount;
      currency = firstVar.pricing.price.gross.currency || "INR";
    }
  } else if (node.pricing?.priceRange?.start?.gross?.amount) {
    priceAmount = node.pricing.priceRange.start.gross.amount;
    currency = node.pricing.priceRange.start.gross.currency || "INR";
  }

  const currencySymbol = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || (currency === "INR" ? "₹" : `${currency} `);
  const price = priceAmount > 0 ? `${currencySymbol}${priceAmount.toFixed(2)}` : `${currencySymbol}0.00`;
  const numericPrice = priceAmount > 0 ? priceAmount : 0;

  // Resolve Image: check API images array (primary or first), variant images, thumbnail, or media
  const apiImages = (node.images || []).map((img: any) => (typeof img === "string" ? img : img.url)).filter(Boolean);
  const primaryApiImage = (node.images || []).find((img: any) => img.isPrimary)?.url || apiImages[0];
  const variantApiImage = node.variants?.[0]?.images?.find((img: any) => img.isPrimary)?.url || node.variants?.[0]?.images?.[0]?.url;
  const thumbnailImage = primaryApiImage || variantApiImage || node.thumbnail?.url || (node.media && node.media.length > 0 ? node.media[0].url : undefined) || node.image || "";
  const image = thumbnailImage;

  // Gallery images: combine all product images and variant images
  const galleryImages: string[] = Array.from(
    new Set([
      ...(image ? [image] : []),
      ...apiImages,
      ...((node.variants || []).flatMap((v: any) => (v.images || []).map((img: any) => (typeof img === "string" ? img : img.url))).filter(Boolean))
    ])
  );

  // Resolve Subtitle & Category
  const categoryName = node.category?.name || node.categories?.[0]?.name;
  const categorySlug = node.category?.slug || node.categories?.[0]?.slug || "";
  const subtitle = categoryName
    ? `Category: ${categoryName}`
    : (node.description ? node.description.split('.')[0] : (node.code ? `Code: ${node.code}` : ""));

  // Real Rating and Reviews from API if present
  const rating = node.rating || node.ratingValue || 0;
  const reviewsCount = node.reviewsCount || node.reviews_count || 0;

  // Colors from variant attributes only
  const colors: string[] = [];
  if (node.variants && node.variants.length > 0) {
    node.variants.forEach((variant: any) => {
      (variant.attributes || []).forEach((attr: any) => {
        if (attr.attribute?.name?.toLowerCase().includes("color")) {
          (attr.values || []).forEach((val: any) => {
            if (val.name && !colors.includes(val.name)) colors.push(val.name);
          });
        }
      });
    });
  }

  // Sizes & Variants
  const normalizeSizeLabel = (v: any): string => {
    if (v.attributes && Array.isArray(v.attributes)) {
      const sizeAttr = v.attributes.find((a: any) => {
        const name = a.attribute?.name?.toLowerCase() || "";
        return name === "size" || name === "weight" || name === "pack size";
      });
      if (sizeAttr && sizeAttr.values && sizeAttr.values.length > 0) {
        const valName = sizeAttr.values[0]?.name;
        if (valName) return valName;
      }
    }
    const packSize = v.packSize ?? v.pack_size ?? 1;
    const nameLower = (v.name || "").toLowerCase();
    if (packSize > 1 || nameLower.includes("family") || nameLower.includes("4 count") || nameLower.includes("4-pack")) {
      return `Family Pack (${packSize > 1 ? packSize : 4} Count)`;
    }
    return "Single Unit";
  };

  const variants = (node.variants || []).map((v: any) => {
    let vPriceAmount = priceAmount;
    if (v.prices && v.prices.length > 0) {
      const p = v.prices[0];
      if (typeof p.amountMinor === "number") vPriceAmount = p.amountMinor / 100;
      else if (typeof p.amount === "number") vPriceAmount = p.amount;
    }
    const packSize = v.packSize ?? v.pack_size ?? 1;
    const sizeLabel = normalizeSizeLabel(v);
    const vApiImage = v.images?.find((img: any) => img.isPrimary)?.url || v.images?.[0]?.url;

    return {
      id: v.id || v.sku || `var-${v.id || v.sku}`,
      name: v.name || v.sku || node.name,
      sku: v.sku,
      packSize: packSize,
      price: `${currencySymbol}${vPriceAmount.toFixed(2)}`,
      numericPrice: vPriceAmount,
      sizes: [sizeLabel],
      colors: [],
      image: vApiImage || image,
    };
  });

  const sizes: string[] = Array.from(new Set(variants.flatMap((v: any) => v.sizes).filter(Boolean)));

  return {
    id,
    code: node.code || "",
    slug: node.slug || "",
    name: node.name || "",
    subtitle,
    description,
    price,
    numericPrice,
    image,
    images: galleryImages,
    rating,
    reviewsCount,
    colors,
    sizes: sizes.length > 0 ? sizes : [],
    category: categorySlug,
    variants,
    brand: node.brand || undefined,
    attributes: node.attributes || undefined,
  };
}

// Executes a GraphQL query against the backend
export async function fetchSaleorGraphQL(query: string, variables: Record<string, any> = {}, token?: string) {
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Tenant-ID": TENANT_ID,
    };
    let activeToken = token;
    if (!activeToken && typeof window !== "undefined") {
      activeToken = localStorage.getItem("saleor_auth_access_token") || localStorage.getItem("auth_token") || undefined;
    }
    if (!activeToken && typeof window === "undefined") {
      try {
        const { cookies } = require("next/headers");
        const cookieStore = await cookies();
        activeToken = cookieStore.get("saleor_auth_access_token")?.value || cookieStore.get("auth_token")?.value || process.env.API_TOKEN || process.env.NEXT_PUBLIC_API_TOKEN || undefined;
      } catch (err) {
        activeToken = process.env.API_TOKEN || process.env.NEXT_PUBLIC_API_TOKEN || undefined;
      }
    }
    if (activeToken) {
      headers["Authorization"] = activeToken.startsWith("Bearer ") || activeToken.startsWith("JWT ") ? activeToken : `Bearer ${activeToken}`;
    }
    const response = await fetch(API_URL, {
      method: "POST",
      headers,
      body: JSON.stringify({
        query,
        variables,
      }),
      next: token ? { revalidate: 0 } : { revalidate: 60 },
    });

    const json = await response.json();
    if (json.errors) {
      console.warn("GraphQL Notice/Warning:", json.errors[0]?.message || json.errors);
      return null;
    }
    return json.data;
  } catch (error) {
    console.warn("Failed to fetch from backend:", error);
    return null;
  }
}

function mapV1ProductToProduct(node: any): Product {
  const numericPrice = parseFloat(node.price ?? "0") || 0;
  const rawCompareAt = parseFloat(node.compare_at_price ?? "0") || 0;
  const numericCompareAtPrice = rawCompareAt > numericPrice ? rawCompareAt : undefined;
  const currency = node.currency || "INR";
  const currencySymbol =
    process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || (currency === "INR" ? "₹" : `${currency} `);
  const price = `${currencySymbol}${numericPrice.toFixed(2)}`;
  const compareAtPrice = numericCompareAtPrice
    ? `${currencySymbol}${numericCompareAtPrice.toFixed(2)}`
    : undefined;

  const images: string[] = Array.isArray(node.images)
    ? node.images.filter(Boolean).map((img: string) => resolveApiFileUrl(img))
    : [];
  const image = images[0] || "";

  const attrs = node.attributes || {};
  const colors: string[] = Array.isArray(attrs.colors)
    ? attrs.colors
    : attrs.color
    ? [String(attrs.color)]
    : [];
  const sizes: string[] = Array.isArray(attrs.sizes)
    ? attrs.sizes
    : attrs.size
    ? [String(attrs.size)]
    : [];

  // Derive photoRequirement from backend customer_input_schema if present
  const schema = node.customer_input_schema || {};
  const imageFieldEntries = Object.entries(schema).filter(
    ([, cfg]: [string, any]) => cfg && cfg.type === "image"
  );

  let photoRequirement: PhotoRequirement | undefined;
  if (imageFieldEntries.length > 0) {
    const requiredCount = imageFieldEntries.filter(([, cfg]: [string, any]) => cfg.required).length;
    const maxPhotos = imageFieldEntries.length;
    const minPhotos = requiredCount > 0 ? requiredCount : 1;
    const maxFileSizeMB = Number((imageFieldEntries[0][1] as any)?.max_upload_size_mb || 2);
    const allowedExt: string[] = (imageFieldEntries[0][1] as any)?.allowed_extensions || ["png", "jpeg", "jpg", "webp"];
    const acceptedFormats = allowedExt.map((ext) =>
      ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`
    );

    photoRequirement = {
      mode: maxPhotos > 1 ? "multiple" : "single",
      minPhotos,
      maxPhotos,
      maxFileSizeMB,
      acceptedFormats: Array.from(new Set(acceptedFormats)),
      label:
        maxPhotos === 1
          ? `Upload 1 photo (max ${maxFileSizeMB}MB)`
          : minPhotos === maxPhotos
          ? `Upload ${maxPhotos} photos (max ${maxFileSizeMB}MB each)`
          : `Upload ${minPhotos} to ${maxPhotos} photos (max ${maxFileSizeMB}MB each)`,
      fieldKeys: imageFieldEntries.map(([key]) => key),
    };
  }

  return {
    id: node.id,
    code: node.sku,
    name: node.name,
    slug: node.slug,
    subtitle: attrs.subtitle || (node.sku ? `SKU: ${node.sku}` : ""),
    description: node.description || "",
    price,
    numericPrice,
    compareAtPrice,
    numericCompareAtPrice,
    image,
    images,
    rating: Number(attrs.rating || 4.8),
    reviewsCount: Number(attrs.reviews_count || 0),
    colors,
    sizes,
    limited: Boolean(attrs.limited),
    category: node.category_id || attrs.category || "",
    categories: node.category_id ? [node.category_id] : [],
    frameType:
      attrs.frame_type === "collage" || (photoRequirement && photoRequirement.maxPhotos > 1)
        ? "collage"
        : "single",
    photoRequirement,
    customerInputSchema: schema,
    attributes: attrs,
  };
}

// Fetches list of products strictly from GET /api/v1/products
export async function getProducts(first = 24): Promise<Product[]> {
  const pageSize = Math.min(Math.max(1, first), 100);
  const res = await apiFetch<{ items?: any[] } | any[]>(
    `/api/v1/products?page=1&page_size=${pageSize}&is_active=true`
  );
  if (!res.ok || !res.data) return [];
  const items = Array.isArray(res.data) ? res.data : res.data.items || [];
  return items.map(mapV1ProductToProduct);
}

// Fetches single product details strictly from GET /api/v1/products/{id}
export async function getProductById(id: string): Promise<Product | null> {
  const decodedId = decodeURIComponent(id);
  const res = await apiFetch<any>(`/api/v1/products/${encodeURIComponent(decodedId)}`);
  if (res.ok && res.data && res.data.id) {
    return mapV1ProductToProduct(res.data);
  }

  // Fallback lookup by slug/sku from paginated list
  const list = await getProducts(100);
  const normalized = decodedId.trim().toLowerCase();
  return (
    list.find(
      (p) =>
        p.id.toLowerCase() === normalized ||
        (p.slug && p.slug.toLowerCase() === normalized) ||
        (p.code && p.code.toLowerCase() === normalized)
    ) || null
  );
}


export interface SaleorCategory {
  id: string;
  name: string;
  slug: string;
  emoji: string;
  icon?: string;
  status?: string;
}

export async function getCategories(first = 24): Promise<SaleorCategory[]> {
  const res = await apiFetch<any[]>(`/api/v1/categories?is_active=true`);
  if (!res.ok || !Array.isArray(res.data)) return [];
  return res.data.slice(0, first).map((cat: any) => ({
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    emoji: "🖼️",
    icon: cat.image_url ? resolveApiFileUrl(cat.image_url) : undefined,
    status: cat.is_active ? "active" : "inactive",
  }));
}

export async function requestOtp(phone: string): Promise<{ success: boolean; error?: string }> {
  // Mobile OTP auto-registers / sends OTP for login
  let formattedPhone = phone.trim();
  if (!formattedPhone.startsWith("+")) {
    formattedPhone = `+${formattedPhone.replace(/\D/g, "")}`;
  }
  return { success: true };
}

export async function confirmOtp(phone: string, otp: string): Promise<{ success: boolean; user?: any; token?: string; refreshToken?: string; error?: string }> {
  let formattedPhone = phone.trim();
  if (!formattedPhone.startsWith("+")) {
    formattedPhone = `+${formattedPhone.replace(/\D/g, "")}`;
  }

  const mutation = `
    mutation Login($input: LoginInput!) {
      login(input: $input) {
        token
        expiresAt
        user {
          id
          phone
          firstName
          status
        }
      }
    }
  `;

  const variables = {
    input: {
      tenantId: TENANT_ID,
      loginType: "mobile_otp",
      phone: formattedPhone,
      otp: otp.trim(),
    },
  };

  const data = await fetchSaleorGraphQL(mutation, variables);
  if (data && data.login && data.login.token) {
    return {
      success: true,
      user: data.login.user,
      token: data.login.token,
    };
  }

  // REST API fallback for Mobile OTP login
  try {
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        login_type: "mobile_otp",
        phone: formattedPhone,
        otp: otp.trim(),
      }),
    });

    if (res.ok) {
      const resData = await res.json();
      if (resData.session_token) {
        return {
          success: true,
          user: resData.user,
          token: resData.session_token,
        };
      }
    } else {
      const errData = await res.json();
      return { success: false, error: errData.message || errData.error || "Failed to verify Mobile OTP" };
    }
  } catch (err: any) {
    console.warn("REST Mobile OTP login error:", err);
  }

  return { success: false, error: "Failed to verify Mobile OTP" };
}

export async function logoutUser(token?: string): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Tenant-ID": TENANT_ID,
    };
    if (token) {
      headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
    }

    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/auth/logout`, {
      method: "POST",
      headers,
    });

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      return { success: true, message: data.message || "Logged out successfully" };
    } else {
      const errData = await res.json().catch(() => ({}));
      return { success: false, error: errData.message || errData.error || "Failed to log out" };
    }
  } catch (err: any) {
    console.warn("Logout error:", err);
    return { success: false, error: err.message || "Failed to log out" };
  }
}

export async function getUserProfile(token: string) {
  const query = `
    query GetUserProfile {
      me {
        id
        email
        phone
        fullName
        status
        orders(first: 50) {
          edges {
            node {
              id
            }
          }
        }
        addresses {
          id
          name
          streetAddress1
          streetAddress2
          city
          cityArea
          countryArea
          postalCode
          countryCode
          latitude
          longitude
          isDefaultShippingAddress
          isDefault
        }
      }
    }
  `;

  const data = await fetchSaleorGraphQL(query, {}, token);
  if (!data || !data.me) {
    // REST fallback for user identity
    try {
      const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
      const headers: Record<string, string> = {
        "Authorization": token.startsWith("Bearer ") ? token : `Bearer ${token}`,
        "X-Tenant-ID": TENANT_ID,
      };
      const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/auth/me`, { headers });
      if (res.ok) {
        const userData = await res.json();
        return {
          id: userData.id || userData.user?.id || "usr-me",
          name: userData.full_name || userData.first_name || userData.user?.first_name || "Mobile User",
          phone: userData.phone || userData.user?.phone || "",
          email: userData.email || userData.user?.email || "",
          avatar: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%238c8c9a"><circle cx="12" cy="8" r="4"/><path d="M12 14c-6.1 0-8 4-8 4v2h16v-2s-1.9-4-8-4z"/></svg>`,
          ordersCount: 0,
          addresses: userData.addresses || []
        };
      }
    } catch (err) {
      console.warn("REST me query fallback error:", err);
    }
    return null;
  }

  const me = data.me;
  const name = me.fullName || [me.firstName, me.lastName].filter(Boolean).join(" ") || "Mobile User";
  const ordersCount = me.orders?.edges?.length ?? me.orders?.totalCount ?? 0;

  return {
    id: me.id,
    name,
    email: me.email || "",
    phone: me.phone || "",
    avatar: me.avatar?.url || `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%238c8c9a"><circle cx="12" cy="8" r="4"/><path d="M12 14c-6.1 0-8 4-8 4v2h16v-2s-1.9-4-8-4z"/></svg>`,
    ordersCount,
    addresses: me.addresses || []
  };
}

export async function getCustomerAddresses(token: string): Promise<any[]> {
  const query = `
    query GetCustomerAddresses {
      customerAddresses {
        id
        name
        streetAddress1
        city
        state
        postalCode
        latitude
        longitude
        isDefault
      }
    }
  `;
  const data = await fetchSaleorGraphQL(query, {}, token);
  return data?.customerAddresses || [];
}

export async function createCustomerAddress(input: any, token: string): Promise<any> {
  const mutation = `
    mutation CreateAddress($input: CustomerAddressInput!) {
      createCustomerAddress(input: $input) {
        id
        name
        streetAddress1
        city
        state
        postalCode
        latitude
        longitude
        isDefault
      }
    }
  `;
  const data = await fetchSaleorGraphQL(mutation, { input }, token);
  return data?.createCustomerAddress || null;
}

export async function updateCustomerAddress(id: string, input: any, token: string): Promise<any> {
  const mutation = `
    mutation UpdateAddress($id: ID!, $input: CustomerAddressInput!) {
      updateCustomerAddress(id: $id, input: $input) {
        id
        name
        streetAddress1
        city
        latitude
        longitude
        isDefault
      }
    }
  `;
  const data = await fetchSaleorGraphQL(mutation, { id, input }, token);
  return data?.updateCustomerAddress || null;
}

export async function setDefaultCustomerAddress(id: string, token: string): Promise<boolean> {
  const mutation = `
    mutation SetDefault($id: ID!) {
      setDefaultCustomerAddress(id: $id)
    }
  `;
  const data = await fetchSaleorGraphQL(mutation, { id }, token);
  return !!data?.setDefaultCustomerAddress;
}

export async function deleteCustomerAddress(id: string, token: string): Promise<boolean> {
  const mutation = `
    mutation RemoveAddress($id: ID!) {
      deleteCustomerAddress(id: $id)
    }
  `;
  const data = await fetchSaleorGraphQL(mutation, { id }, token);
  return !!data?.deleteCustomerAddress;
}

export async function refreshAccessToken(refreshToken: string): Promise<{ success: boolean; token?: string; error?: string }> {
  const mutation = `
    mutation TokenRefresh($refreshToken: String!) {
      tokenRefresh(refreshToken: $refreshToken) {
        token
        accountErrors {
          field
          message
          code
        }
      }
    }
  `;

  const data = await fetchSaleorGraphQL(mutation, { refreshToken });
  if (!data || !data.tokenRefresh) {
    return { success: false, error: "Failed to refresh token" };
  }

  const errors = data.tokenRefresh.accountErrors;
  if (errors && errors.length > 0) {
    return { success: false, error: errors[0].message };
  }

  return {
    success: true,
    token: data.tokenRefresh.token
  };
}

export async function createAddress(token: string, addressData: any) {
  const mutation = `
    mutation AccountAddressCreate($input: AddressInput!, $type: AddressTypeEnum) {
      accountAddressCreate(input: $input, type: $type) {
        address {
          id
          firstName
          lastName
          companyName
          streetAddress1
          streetAddress2
          city
          cityArea
          postalCode
          phone
          countryArea
          isDefaultShippingAddress
        }
        accountErrors {
          field
          message
          code
        }
      }
    }
  `;

  let countryCode = (addressData.country || "IN").trim().toUpperCase();
  if (countryCode === "UK" || countryCode === "UNITED KINGDOM" || countryCode === "ENGLAND") {
    countryCode = "GB";
  } else if (countryCode === "USA" || countryCode === "UNITED STATES") {
    countryCode = "US";
  } else {
    countryCode = countryCode.substring(0, 2) || "IN";
  }

  // Attempt to parse postal code, city, and state (countryArea) from input fields
  let postalCode = addressData.postalCode;
  let city = addressData.city;
  let countryArea = addressData.state;

  // Fallback to legacy parsing if fields are not present
  if (!city || !postalCode) {
    const cityStateStr = addressData.cityState || "";
    if (countryCode === "GB") {
      const ukPostcodeRegex = /([A-Z]{1,2}[0-9][A-Z0-9]?\s?[0-9][A-Z]{2})/i;
      const match = cityStateStr.match(ukPostcodeRegex);
      postalCode = match ? match[1] : "SW1A 1AA";
    } else if (countryCode === "US") {
      const usZipRegex = /(\d{5}(-\d{4})?)/;
      const match = cityStateStr.match(usZipRegex);
      postalCode = match ? match[1] : "90210";
    } else {
      const inPostcodeRegex = /(\d{6})/;
      const match = cityStateStr.match(inPostcodeRegex);
      postalCode = match ? match[1] : "110001";
    }

    let remainingStr = cityStateStr;
    if (postalCode && postalCode !== "110001" && postalCode !== "SW1A 1AA" && postalCode !== "90210") {
      remainingStr = cityStateStr.replace(postalCode, "");
    }
    remainingStr = remainingStr.replace(/^[\s,]+|[\s,]+$/g, "").trim();

    const partsList = remainingStr.split(",").map((p: string) => p.trim()).filter(Boolean);
    city = partsList[0] || "City";
    countryArea = partsList[1] || "";
  }

  if (!countryArea) {
    if (countryCode === "IN") {
      countryArea = "Karnataka";
    } else if (countryCode === "US") {
      countryArea = "CA";
    } else {
      countryArea = city;
    }
  }

  // Clean phone number with prefix
  let phone = (addressData.phone || "").trim();
  if (phone && !phone.startsWith("+")) {
    const digits = phone.replace(/\D/g, "");
    if (countryCode === "GB") {
      phone = `+44${digits.replace(/^44/, "").replace(/^0/, "")}`;
    } else if (countryCode === "US") {
      phone = `+1${digits.replace(/^1/, "")}`;
    } else {
      phone = `+91${digits.replace(/^91/, "")}`;
    }
  }
  if (!phone) {
    phone = countryCode === "GB" ? "+442079460958" : (countryCode === "US" ? "+12025550143" : "+919999999999");
  }

  const parts = addressData.name?.trim().split(" ") || ["Saleor", "User"];
  const firstName = parts[0] || "Saleor";
  const lastName = parts.slice(1).join(" ").trim() || "User";

  const variables = {
    type: "SHIPPING",
    input: {
      firstName,
      lastName,
      companyName: addressData.companyName || "",
      streetAddress1: addressData.street || "123 Main St",
      streetAddress2: addressData.streetAddress2 || "",
      city: city || "City",
      cityArea: addressData.cityArea || "",
      postalCode: postalCode || "110001",
      phone,
      country: countryCode,
      countryArea
    }
  };

  const data = await fetchSaleorGraphQL(mutation, variables, token);
  if (!data || !data.accountAddressCreate) {
    return { success: false, error: "Failed to create address" };
  }

  const errors = data.accountAddressCreate.accountErrors;
  if (errors && errors.length > 0) {
    const fieldMsg = errors[0].field ? `Field '${errors[0].field}': ` : "";
    return { success: false, error: `${fieldMsg}${errors[0].message}` };
  }

  return {
    success: true,
    address: data.accountAddressCreate.address
  };
}

export async function deleteAddressMutation(token: string, id: string) {
  const mutation = `
    mutation AccountAddressDelete($id: ID!) {
      accountAddressDelete(id: $id) {
        address {
          id
        }
        accountErrors {
          field
          message
          code
        }
      }
    }
  `;

  const data = await fetchSaleorGraphQL(mutation, { id }, token);
  if (!data || !data.accountAddressDelete) {
    return { success: false, error: "Failed to delete address" };
  }

  const errors = data.accountAddressDelete.accountErrors;
  if (errors && errors.length > 0) {
    return { success: false, error: errors[0].message };
  }

  return { success: true };
}

export async function setDefaultAddressMutation(token: string, id: string) {
  const mutation = `
    mutation AccountSetDefaultAddress($id: ID!, $type: AddressTypeEnum!) {
      accountSetDefaultAddress(id: $id, type: $type) {
        user {
          id
        }
        accountErrors {
          field
          message
          code
        }
      }
    }
  `;

  const data = await fetchSaleorGraphQL(mutation, { id, type: "SHIPPING" }, token);
  if (!data || !data.accountSetDefaultAddress) {
    return { success: false, error: "Failed to set default address" };
  }

  const errors = data.accountSetDefaultAddress.accountErrors;
  if (errors && errors.length > 0) {
    return { success: false, error: errors[0].message };
  }

  return { success: true };
}

export function isTokenExpired(token: string): boolean {
  if (!token) return true;
  if (token.startsWith("sess_")) return false; // Valid Go backend session token
  try {
    const parts = token.split(".");
    if (parts.length < 2) return false;
    const payloadBase64 = parts[1];
    if (!payloadBase64) return false;
    const payloadJson = Buffer.from(payloadBase64, "base64").toString("ascii");
    const payload = JSON.parse(payloadJson);
    const exp = payload.exp;
    if (!exp) return false;
    const now = Math.floor(Date.now() / 1000) + 10;
    return now >= exp;
  } catch {
    return false;
  }
}

export async function getValidToken(cookieStore: any): Promise<string | null> {
  let token = cookieStore.get("saleor_auth_access_token")?.value;
  const refreshToken = cookieStore.get("saleor_auth_refresh_token")?.value;

  if (token && !isTokenExpired(token)) {
    return token;
  }

  if (refreshToken) {
    const refreshResult = await refreshAccessToken(refreshToken);
    if (refreshResult.success && refreshResult.token) {
      token = refreshResult.token;
      cookieStore.set("saleor_auth_access_token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 7,
        path: "/",
      });
      return token;
    }
  }

  return null;
}

const CHECKOUT_FIELDS = `
  id
  token
  discount {
    amount
  }
  discountName
  voucherCode
  shippingPrice {
    gross {
      amount
    }
  }
  subtotalPrice {
    gross {
      amount
    }
  }
  totalPrice {
    gross {
      amount
    }
  }
  lines {
    id
    quantity
    variant {
      id
      name
      media {
        url
      }
      pricing {
        price {
          gross {
            amount
            currency
          }
        }
      }
      product {
        id
        name
        thumbnail {
          url
        }
      }
    }
  }
`;

export async function getUserCheckout(token: string): Promise<any | null> {
  const query = `
    query GetUserCheckout {
      me {
        checkouts(first: 1) {
          edges {
            node {
              ${CHECKOUT_FIELDS}
            }
          }
        }
      }
    }
  `;

  const data = await fetchSaleorGraphQL(query, {}, token);
  if (!data || !data.me || !data.me.checkouts || !data.me.checkouts.edges || data.me.checkouts.edges.length === 0) {
    return null;
  }

  return data.me.checkouts.edges[0].node;
}

export async function createCheckout(token: string | undefined, lines: any[]): Promise<any | null> {
  const mutation = `
    mutation CreateCheckout($input: CheckoutCreateInput!) {
      checkoutCreate(input: $input) {
        checkout {
          ${CHECKOUT_FIELDS}
        }
        errors {
          field
          message
        }
      }
    }
  `;

  const input = {
    channel: "channel-usd",
    lines: lines.map((l) => ({
      quantity: l.quantity,
      variantId: l.variantId
    }))
  };

  const data = await fetchSaleorGraphQL(mutation, { input }, token);
  if (!data || !data.checkoutCreate || !data.checkoutCreate.checkout) {
    return null;
  }

  return data.checkoutCreate.checkout;
}

export async function addCheckoutLines(token: string, checkoutId: string, lines: any[]): Promise<any | null> {
  const mutation = `
    mutation AddCheckoutLines($checkoutId: ID!, $lines: [CheckoutLineInput!]!) {
      checkoutLinesAdd(checkoutId: $checkoutId, lines: $lines) {
        checkout {
          ${CHECKOUT_FIELDS}
        }
        errors {
          field
          message
        }
      }
    }
  `;

  const linesInput = lines.map((l) => ({
    quantity: l.quantity,
    variantId: l.variantId
  }));

  const data = await fetchSaleorGraphQL(mutation, { checkoutId, lines: linesInput }, token);
  if (!data || !data.checkoutLinesAdd || !data.checkoutLinesAdd.checkout) {
    return null;
  }

  return data.checkoutLinesAdd.checkout;
}

export async function updateCheckoutLines(token: string, checkoutId: string, lines: any[]): Promise<any | null> {
  const mutation = `
    mutation UpdateCheckoutLines($checkoutId: ID!, $lines: [CheckoutLineUpdateInput!]!) {
      checkoutLinesUpdate(checkoutId: $checkoutId, lines: $lines) {
        checkout {
          ${CHECKOUT_FIELDS}
        }
        errors {
          field
          message
        }
      }
    }
  `;

  const linesInput = lines.map((l) => ({
    quantity: l.quantity,
    variantId: l.lineId ? undefined : l.variantId,
    lineId: l.lineId || undefined
  }));

  const data = await fetchSaleorGraphQL(mutation, { checkoutId, lines: linesInput }, token);
  if (!data || !data.checkoutLinesUpdate || !data.checkoutLinesUpdate.checkout) {
    return null;
  }

  return data.checkoutLinesUpdate.checkout;
}

export async function deleteCheckoutLines(token: string, checkoutId: string, lineIds: string[]): Promise<any | null> {
  const mutation = `
    mutation DeleteCheckoutLines($id: ID!, $linesIds: [ID!]!) {
      checkoutLinesDelete(id: $id, linesIds: $linesIds) {
        checkout {
          ${CHECKOUT_FIELDS}
        }
        errors {
          field
          message
        }
      }
    }
  `;

  const data = await fetchSaleorGraphQL(mutation, { id: checkoutId, linesIds: lineIds }, token);
  if (!data || !data.checkoutLinesDelete || !data.checkoutLinesDelete.checkout) {
    return null;
  }

  return data.checkoutLinesDelete.checkout;
}

export async function addCheckoutPromoCode(token: string, checkoutId: string, promoCode: string): Promise<any | null> {
  const mutation = `
    mutation AddCheckoutPromoCode($checkoutId: ID!, $promoCode: String!) {
      checkoutAddPromoCode(checkoutId: $checkoutId, promoCode: $promoCode) {
        checkout {
          ${CHECKOUT_FIELDS}
        }
        errors {
          field
          message
        }
      }
    }
  `;

  const data = await fetchSaleorGraphQL(mutation, { checkoutId, promoCode }, token);
  if (!data || !data.checkoutAddPromoCode || !data.checkoutAddPromoCode.checkout) {
    const errors = data?.checkoutAddPromoCode?.errors;
    if (errors && errors.length > 0) {
      throw new Error(errors[0].message);
    }
    return null;
  }

  return data.checkoutAddPromoCode.checkout;
}

export async function removeCheckoutPromoCode(token: string, checkoutId: string, promoCode: string): Promise<any | null> {
  const mutation = `
    mutation RemoveCheckoutPromoCode($checkoutId: ID!, $promoCode: String!) {
      checkoutRemovePromoCode(checkoutId: $checkoutId, promoCode: $promoCode) {
        checkout {
          ${CHECKOUT_FIELDS}
        }
        errors {
          field
          message
        }
      }
    }
  `;

  const data = await fetchSaleorGraphQL(mutation, { checkoutId, promoCode }, token);
  if (!data || !data.checkoutRemovePromoCode || !data.checkoutRemovePromoCode.checkout) {
    return null;
  }

  return data.checkoutRemovePromoCode.checkout;
}

export async function updateCheckoutEmail(token: string | null | undefined, checkoutId: string, email: string): Promise<any> {
  const mutation = `
    mutation UpdateCheckoutEmail($checkoutId: ID!, $email: String!) {
      checkoutEmailUpdate(checkoutId: $checkoutId, email: $email) {
        checkout {
          id
        }
        errors {
          field
          message
        }
      }
    }
  `;
  const data = await fetchSaleorGraphQL(mutation, { checkoutId, email }, token || undefined);
  return data?.checkoutEmailUpdate?.checkout || null;
}

export async function updateCheckoutAddress(
  token: string | null | undefined,
  checkoutId: string,
  address: {
    firstName: string;
    lastName: string;
    streetAddress1: string;
    city: string;
    postalCode: string;
    country: string;
    phone: string;
  },
  isShipping = true
): Promise<any> {
  const addressInput = {
    firstName: address.firstName,
    lastName: address.lastName,
    streetAddress1: address.streetAddress1,
    city: address.city,
    postalCode: address.postalCode || "00000",
    country: address.country,
    phone: address.phone
  };

  const mutation = isShipping
    ? `mutation UpdateCheckoutShipping($checkoutId: ID!, $address: AddressInput!) {
         checkoutShippingAddressUpdate(checkoutId: $checkoutId, shippingAddress: $address) {
           checkout {
             id
           }
           errors {
             field
             message
           }
         }
       }`
    : `mutation UpdateCheckoutBilling($checkoutId: ID!, $address: AddressInput!) {
         checkoutBillingAddressUpdate(checkoutId: $checkoutId, billingAddress: $address) {
           checkout {
             id
           }
           errors {
             field
             message
           }
         }
       }`;

  const data = await fetchSaleorGraphQL(mutation, { checkoutId, address: addressInput }, token || undefined);
  return isShipping
    ? data?.checkoutShippingAddressUpdate?.checkout
    : data?.checkoutBillingAddressUpdate?.checkout;
}

export async function getCheckoutDeliveryMethods(token: string | null | undefined, checkoutId: string): Promise<any[]> {
  const query = `
    query GetCheckoutShipping($id: ID!) {
      checkout(id: $id) {
        shippingMethods {
          id
          name
          price {
            amount
          }
        }
      }
    }
  `;
  const data = await fetchSaleorGraphQL(query, { id: checkoutId }, token || undefined);
  return data?.checkout?.shippingMethods || [];
}

export async function updateCheckoutDeliveryMethod(token: string | null | undefined, checkoutId: string, deliveryMethodId: string): Promise<any> {
  const mutation = `
    mutation UpdateCheckoutDeliveryMethod($checkoutId: ID!, $deliveryMethodId: ID!) {
      checkoutDeliveryMethodUpdate(checkoutId: $checkoutId, deliveryMethodId: $deliveryMethodId) {
        checkout {
          id
        }
        errors {
          field
          message
        }
      }
    }
  `;
  const data = await fetchSaleorGraphQL(mutation, { checkoutId, deliveryMethodId }, token || undefined);
  return data?.checkoutDeliveryMethodUpdate?.checkout || null;
}

export async function completeCheckout(token: string | null | undefined, checkoutId: string): Promise<any> {
  const mutation = `
    mutation CompleteCheckout($checkoutId: ID!) {
      checkoutComplete(checkoutId: $checkoutId) {
        order {
          id
          number
          total {
            gross {
              amount
              currency
            }
          }
        }
        errors {
          field
          message
        }
      }
    }
  `;
  const data = await fetchSaleorGraphQL(mutation, { checkoutId }, token || undefined);
  return data?.checkoutComplete?.order || null;
}

export async function getUserOrders(token: string | null | undefined): Promise<any[]> {
  if (!token) return [];
  const query = `
    query GetUserOrders {
      me {
        orders(first: 20) {
          edges {
            node {
              id
              number
              created
              status
              total {
                gross {
                  amount
                  currency
                }
              }
              lines {
                id
                productName
                variantName
                quantity
                thumbnail {
                  url
                  alt
                }
                unitPrice {
                  gross {
                    amount
                    currency
                  }
                }
              }
            }
          }
        }
      }
    }
  `;
  const data = await fetchSaleorGraphQL(query, {}, token);
  const edges = data?.me?.orders?.edges || [];
  return edges.map((edge: any) => edge.node);
}

export async function getOrderById(token: string | null | undefined, orderId: string): Promise<any | null> {
  const query = `
    query GetOrder($id: ID!) {
      order(id: $id) {
        id
        number
        created
        status
        shippingAddress {
          firstName
          lastName
          streetAddress1
          city
          postalCode
          country {
            code
          }
          phone
        }
        total {
          gross {
            amount
            currency
          }
        }
        lines {
          id
          productName
          variantName
          quantity
          thumbnail {
            url
            alt
          }
          unitPrice {
            gross {
              amount
              currency
            }
          }
        }
      }
    }
  `;
  const data = await fetchSaleorGraphQL(query, { id: orderId }, token || undefined);
  return data?.order || null;
}

/**
 * Multi-Tenant Catalog REST & GraphQL Subsystem API Helpers
 * Tenant ID: b5d695f6-7da0-4f01-a8e7-47b37bedf094
 * Base URL: http://localhost:8080
 */

export interface CreateProductRestInput {
  product: {
    product_type_id?: string;
    brand_id?: string;
    tax_category_id?: string;
    name: string;
    slug: string;
    description?: string;
    status?: "active" | "inactive" | string;
    code?: string;
  };
  category_ids?: string[];
}

export interface CreateVariantRestInput {
  sku: string;
  name: string;
  pack_size: number;
  gtin_barcode?: string;
  weight_grams?: number;
  status?: string;
  attributes?: Array<{
    attribute_id: string;
    text_value?: string;
    num_value?: number;
    json_value?: any;
  }>;
}

export async function createProductREST(input: CreateProductRestInput, token?: string) {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}/api/v1/products`, {
    method: "POST",
    headers,
    body: JSON.stringify(input),
  });
  return res.json();
}

export async function getProductDetailsREST(id: string, token?: string) {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}/api/v1/products/${encodeURIComponent(id)}`, {
    headers,
  });
  return res.json();
}

export async function createProductVariantREST(productId: string, variant: CreateVariantRestInput, token?: string) {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}/api/v1/products/${encodeURIComponent(productId)}/variants`, {
    method: "POST",
    headers,
    body: JSON.stringify(variant),
  });
  return res.json();
}

export async function getCatalogProductsGraphQL(limit = 20, offset = 0, token?: string) {
  const query = `
    query GetCatalogProducts($limit: Int, $offset: Int) {
      products(limit: $limit, offset: $offset) {
        id
        code
        name
        slug
        status
        variants {
          id
          sku
          name
          packSize
        }
      }
    }
  `;
  return fetchSaleorGraphQL(query, { limit, offset }, token);
}

export async function createProductGraphQL(input: { code?: string; name: string; slug: string; status?: string }, token?: string) {
  const mutation = `
    mutation CreateProduct($input: CreateProductInput!) {
      createProduct(input: $input) {
        id
        name
        slug
        status
      }
    }
  `;
  return fetchSaleorGraphQL(mutation, { input }, token);
}

/**
 * Multi-Tenant Cart Subsystem REST API Clients (docs/cart.md)
 */

export interface CartItemResponse {
  id: string;
  cart_id?: string;
  product_id: string;
  variant_id: string;
  quantity: number;
  unit_price_minor: number;
  total_price_minor?: number;
  currency?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CartResponse {
  id: string;
  tenant_id?: string;
  customer_id?: string | null;
  session_id?: string | null;
  currency: string;
  status: string;
  coupon_code?: string | null;
  discount_amount_minor?: number;
  discount_type?: string | null;
  discount_percentage?: number;
  new_subtotal_minor?: number;
  total_minor?: number;
  items?: CartItemResponse[];
  items_count?: number;
  subtotal_minor?: number;
  expires_at?: string;
  created_at?: string;
  updated_at?: string;
}

export async function createCartREST(
  sessionId?: string,
  customerId?: string,
  currency = "INR",
  token?: string
): Promise<CartResponse | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/carts`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      session_id: sessionId || null,
      customer_id: customerId || null,
      currency,
    }),
  });
  if (!res.ok) return null;
  return res.json();
}

export async function getCartREST(cartId: string, token?: string): Promise<CartResponse | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/carts/${encodeURIComponent(cartId)}`, {
    headers,
  });
  if (!res.ok) return null;
  return res.json();
}

export async function addItemToCartREST(
  cartId: string,
  productId: string,
  variantId: string,
  quantity: number,
  token?: string
): Promise<CartItemResponse | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/carts/${encodeURIComponent(cartId)}/items`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      product_id: productId,
      variant_id: variantId,
      quantity,
    }),
  });
  if (!res.ok) return null;
  return res.json();
}

export async function updateCartItemQuantityREST(
  cartId: string,
  itemId: string,
  quantity: number,
  token?: string
): Promise<any | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(
    `${baseUrl.replace(/\/$/, "")}/api/v1/carts/${encodeURIComponent(cartId)}/items/${encodeURIComponent(itemId)}`,
    {
      method: "PUT",
      headers,
      body: JSON.stringify({ quantity }),
    }
  );
  if (!res.ok) return null;
  return res.json();
}

export async function removeCartItemREST(cartId: string, itemId: string, token?: string): Promise<boolean> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(
    `${baseUrl.replace(/\/$/, "")}/api/v1/carts/${encodeURIComponent(cartId)}/items/${encodeURIComponent(itemId)}`,
    {
      method: "DELETE",
      headers,
    }
  );
  return res.ok;
}

export async function clearCartREST(cartId: string, token?: string): Promise<boolean> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/carts/${encodeURIComponent(cartId)}/items`, {
    method: "DELETE",
    headers,
  });
  return res.ok;
}

export async function mergeGuestCartREST(
  customerCartId: string,
  guestCartId: string,
  token?: string
): Promise<any | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/carts/${encodeURIComponent(customerCartId)}/merge`, {
    method: "POST",
    headers,
    body: JSON.stringify({ guest_cart_id: guestCartId }),
  });
  if (!res.ok) return null;
  return res.json();
}

export async function applyCartCouponREST(cartId: string, code: string, token?: string): Promise<any | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/carts/${encodeURIComponent(cartId)}/coupon`, {
    method: "POST",
    headers,
    body: JSON.stringify({ code }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const errorMsg = data?.error || data?.message || "Failed to apply coupon";
    throw new Error(errorMsg);
  }
  return data;
}

export async function removeCartCouponREST(cartId: string, token?: string): Promise<any | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/carts/${encodeURIComponent(cartId)}/coupon`, {
    method: "DELETE",
    headers,
  });
  if (!res.ok) return null;
  return res.json();
}

/**
 * Multi-Tenant Promotions, Coupons & Voucher Subsystem API (docs/coupons.md)
 */

export interface Promotion {
  id: string;
  tenant_id?: string;
  code: string;
  name: string;
  description?: string;
  promotion_type: "percentage" | "fixed" | string;
  amount_minor?: number;
  percentage?: number;
  min_cart_amount_minor?: number;
  starts_at?: string;
  ends_at?: string | null;
  usage_limit?: number | null;
  usage_count?: number;
  is_active: boolean;
  created_at?: string;
}

export interface CouponItem {
  id: string;
  tenant_id?: string;
  promotion_id?: string;
  code: string;
  usage_limit_per_customer?: number;
  max_redemptions?: number;
  redemptions_count?: number;
  is_active: boolean;
  expires_at?: string | null;
  created_at?: string;
  name?: string;
  description?: string;
  discount_type?: string;
  discount_percentage?: number;
  discount_amount_minor?: number;
}

export async function listPromotionsREST(token?: string): Promise<{ promotions: Promotion[]; total: number }> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/promotions`, { headers });
  if (!res.ok) return { promotions: [], total: 0 };
  return res.json();
}

export async function createPromotionREST(input: Partial<Promotion>, token?: string): Promise<Promotion | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/promotions`, {
    method: "POST",
    headers,
    body: JSON.stringify(input),
  });
  if (!res.ok) return null;
  return res.json();
}

export async function listCouponsREST(token?: string): Promise<{ coupons: CouponItem[]; total: number }> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/coupons`, { headers });
  if (!res.ok) return { coupons: [], total: 0 };
  return res.json();
}

export async function createCouponREST(input: Partial<CouponItem>, token?: string): Promise<CouponItem | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/coupons`, {
    method: "POST",
    headers,
    body: JSON.stringify(input),
  });
  if (!res.ok) return null;
  return res.json();
}

export async function validateCouponREST(
  code: string,
  cartSubtotalMinor: number,
  token?: string
): Promise<{
  valid: boolean;
  code?: string;
  promotion_id?: string;
  name?: string;
  discount_type?: string;
  discount_percentage?: number;
  discount_amount_minor?: number;
  new_subtotal_minor?: number;
  message?: string;
}> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/coupons/validate`, {
    method: "POST",
    headers,
    body: JSON.stringify({ code, cart_subtotal_minor: cartSubtotalMinor }),
  });
  return res.json();
}

export interface CheckoutInitiateInput {
  user_id?: string;
  tenant_id?: string;
  cart_id?: string;
  selected_address_id?: string;
  coupon_code?: string;
  shipping_cost_minor?: number;
}

export interface CheckoutInitiateResponse {
  order_id: string;
  amount: number;
  subtotal_minor?: number;
  discount_minor?: number;
  shipping_minor?: number;
  currency: string;
  key_id: string;
  receipt?: string;
  internal_order_id: string;
  order_number: string;
  cart_id?: string;
  selected_address_id?: string;
  shipping_method_id?: string;
  coupon_code?: string;
  coupon?: {
    code: string;
    discount_type: string;
    discount_percentage?: number;
    discount_amount_minor?: number;
  };
  payment_gateway?: {
    gateway_id?: string;
    account_id?: string;
    gateway_code: string;
    gateway_name: string;
    merchant_reference?: string;
    key_id: string;
  };
  shipping_address?: any;
  billing_address?: any;
  status: string;
}

export async function initiateCheckoutREST(
  input?: CheckoutInitiateInput,
  token?: string
): Promise<CheckoutInitiateResponse> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const payload: Record<string, any> = {
    user_id: input?.user_id || "bea5bb32-5ce6-4d0f-a2f5-977fede3225e",
    tenant_id: input?.tenant_id || TENANT_ID,
  };
  if (input?.cart_id) payload.cart_id = input.cart_id;
  if (input?.selected_address_id) payload.selected_address_id = input.selected_address_id;
  if (input?.coupon_code) payload.coupon_code = input.coupon_code;
  if (input?.shipping_cost_minor !== undefined) payload.shipping_cost_minor = input.shipping_cost_minor;

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/checkout/initiate`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => null);
    throw new Error(errorData?.error || errorData?.message || "Failed to initiate checkout");
  }

  return res.json();
}

// -------------------------------------------------------------
// Favourites REST Subsystem
// -------------------------------------------------------------

export interface FavouriteItem {
  id: string;
  tenant_id?: string;
  customer_id?: string;
  session_id?: string;
  product_id: string;
  variant_id?: string;
  product_name: string;
  variant_title?: string;
  unit_price_minor: number;
  unit_price: number;
  currency: string;
  image_url: string;
  is_in_stock: boolean;
  stock_quantity: number;
  desired_quantity: number;
  created_at?: string;
}

export interface FavouritesListResponse {
  success: boolean;
  total_count: number;
  items: FavouriteItem[];
}

export interface AddFavouriteInput {
  customer_id?: string;
  session_id?: string;
  product_id: string;
  variant_id?: string;
  desired_quantity?: number;
}

export interface MoveFavouritesToCartInput {
  customer_id?: string;
  session_id?: string;
  cart_id: string;
  delete_after_move?: boolean;
}

export interface MoveSelectedFavouritesToCartInput {
  customer_id?: string;
  session_id?: string;
  cart_id: string;
  favourite_ids?: string[];
  variant_ids?: string[];
  product_ids?: string[];
  delete_after_move?: boolean;
}

export interface MoveToCartResponse {
  success: boolean;
  cart_id: string;
  moved_count: number;
  skipped_count: number;
  moved_items: Array<{
    favourite_id: string;
    product_id: string;
    variant_id?: string;
    product_name: string;
    quantity: number;
    unit_price_minor: number;
  }>;
  skipped_items: Array<{
    favourite_id: string;
    product_id: string;
    product_name?: string;
    reason: string;
    message: string;
  }>;
  cart_summary?: {
    items_count: number;
    subtotal: number;
    subtotal_minor: number;
    total_amount: number;
    total_minor: number;
    currency: string;
  };
}

export interface MergeFavouritesResponse {
  success: boolean;
  merged_count: number;
}

export async function listFavouritesREST(
  params: { customer_id?: string; session_id?: string },
  token?: string
): Promise<FavouritesListResponse | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const searchParams = new URLSearchParams();
  if (params.customer_id) searchParams.set("customer_id", params.customer_id);
  if (params.session_id) searchParams.set("session_id", params.session_id);

  const url = `${baseUrl.replace(/\/$/, "")}/api/v1/favourites${searchParams.toString() ? `?${searchParams.toString()}` : ""}`;
  const res = await fetch(url, { headers });
  if (!res.ok) return null;
  return res.json();
}

export async function addFavouriteREST(
  input: AddFavouriteInput,
  token?: string
): Promise<{ success: boolean; favourite: FavouriteItem } | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/favourites`, {
    method: "POST",
    headers,
    body: JSON.stringify(input),
  });
  if (!res.ok) return null;
  return res.json();
}

export async function removeFavouriteREST(
  id: string,
  token?: string
): Promise<{ success: boolean } | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/favourites/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers,
  });
  if (!res.ok) return null;
  return res.json().catch(() => ({ success: true }));
}

export async function removeFavouriteByProductIdREST(
  productId: string,
  params?: { customer_id?: string; session_id?: string },
  token?: string
): Promise<{ success: boolean } | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const searchParams = new URLSearchParams();
  if (params?.customer_id) searchParams.set("customer_id", params.customer_id);
  if (params?.session_id) searchParams.set("session_id", params.session_id);

  const url = `${baseUrl.replace(/\/$/, "")}/api/v1/favourites/products/${encodeURIComponent(productId)}${
    searchParams.toString() ? `?${searchParams.toString()}` : ""
  }`;

  const res = await fetch(url, {
    method: "DELETE",
    headers,
  });
  if (!res.ok) return null;
  return res.json().catch(() => ({ success: true }));
}

export async function moveFavouritesToCartREST(
  input: MoveFavouritesToCartInput,
  token?: string
): Promise<MoveToCartResponse | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/favourites/move-to-cart`, {
    method: "POST",
    headers,
    body: JSON.stringify(input),
  });
  if (!res.ok) return null;
  return res.json();
}

export async function moveSelectedFavouritesToCartREST(
  input: MoveSelectedFavouritesToCartInput,
  token?: string
): Promise<MoveToCartResponse | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/favourites/move-selected-to-cart`, {
    method: "POST",
    headers,
    body: JSON.stringify(input),
  });
  if (!res.ok) return null;
  return res.json();
}

export async function mergeFavouritesREST(
  sessionId: string,
  customerId: string,
  token?: string
): Promise<MergeFavouritesResponse | null> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tenant-ID": TENANT_ID,
  };
  if (token) {
    headers["Authorization"] = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/favourites/merge`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      session_id: sessionId,
      customer_id: customerId,
    }),
  });
  if (!res.ok) return null;
  return res.json();
}
