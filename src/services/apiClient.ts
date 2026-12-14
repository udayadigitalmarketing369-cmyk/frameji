const RAW_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.API_BASE_URL ||
  "http://localhost:8001";

function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/$/, "");
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  if (trimmed.startsWith("localhost") || trimmed.startsWith("127.0.0.1")) {
    return `http://${trimmed}`;
  }
  return `https://${trimmed}`;
}

export const API_BASE_URL = normalizeBaseUrl(RAW_BASE_URL);
export const TENANT_ID = process.env.NEXT_PUBLIC_TENANT_ID || "";
export const TENANT_SLUG = process.env.NEXT_PUBLIC_TENANT_SLUG || "frameji";

export function resolveApiFileUrl(url?: string | null): string {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  if (trimmed.startsWith("/")) {
    return `${API_BASE_URL}${trimmed}`;
  }
  return `${API_BASE_URL}/${trimmed}`;
}

export function getTenantHeaders(): Record<string, string> {
  if (TENANT_ID) {
    return { "X-Tenant-ID": TENANT_ID };
  }
  return { "X-Tenant-Slug": TENANT_SLUG };
}

export interface ApiFetchOptions extends RequestInit {
  token?: string | null;
}

export async function apiFetch<T = any>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const { token, headers, ...rest } = options;
  const url = path.startsWith("http") ? path : `${API_BASE_URL}${path}`;

  const mergedHeaders: Record<string, string> = {
    ...getTenantHeaders(),
    ...(headers as Record<string, string>),
  };

  if (!(rest.body instanceof FormData) && !mergedHeaders["Content-Type"]) {
    mergedHeaders["Content-Type"] = "application/json";
  }

  if (token) {
    mergedHeaders["Authorization"] = `Bearer ${token}`;
  }

  try {
    const res = await fetch(url, {
      ...rest,
      headers: mergedHeaders,
      cache: "no-store",
    });

    if (res.status === 204) {
      return { ok: true, status: 204, data: null };
    }

    const text = await res.text();
    let json: any = null;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        json = { message: text };
      }
    }

    if (!res.ok) {
      const errorMsg =
        json?.detail?.[0]?.msg ||
        (typeof json?.detail === "string" ? json.detail : undefined) ||
        json?.message ||
        json?.error ||
        `Request failed (${res.status})`;
      return { ok: false, status: res.status, data: json, error: errorMsg };
    }

    return { ok: true, status: res.status, data: json as T };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Network error";
    return { ok: false, status: 0, data: null, error: message };
  }
}

