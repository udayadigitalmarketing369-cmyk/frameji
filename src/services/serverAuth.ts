import { cookies } from "next/headers";
import { apiFetch } from "@/services/apiClient";

export const ACCESS_TOKEN_COOKIE = "saleor_auth_access_token";
export const REFRESH_TOKEN_COOKIE = "saleor_auth_refresh_token";

export interface V1TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export function isJwtExpired(token: string): boolean {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const payload = JSON.parse(
      Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")
    );
    if (!payload.exp) return false;
    return Math.floor(Date.now() / 1000) >= payload.exp - 30;
  } catch {
    return false;
  }
}

export async function getServerAuthToken(request?: Request): Promise<string | null> {
  if (request) {
    const authHeader = request.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      return authHeader.substring(7).trim();
    }
  }

  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;

  if (accessToken && !isJwtExpired(accessToken)) {
    return accessToken;
  }

  if (refreshToken) {
    const refreshRes = await apiFetch<V1TokenResponse>("/api/v1/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (refreshRes.ok && refreshRes.data?.access_token) {
      cookieStore.set(ACCESS_TOKEN_COOKIE, refreshRes.data.access_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 7,
        path: "/",
      });
      if (refreshRes.data.refresh_token) {
        cookieStore.set(REFRESH_TOKEN_COOKIE, refreshRes.data.refresh_token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          maxAge: 60 * 60 * 24 * 30,
          path: "/",
        });
      }
      return refreshRes.data.access_token;
    }
  }

  return accessToken || null;
}

