import { NextResponse } from "next/server";
import { apiFetch, resolveApiFileUrl } from "@/services/apiClient";
import { getServerAuthToken } from "@/services/serverAuth";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; fieldKey: string }> }
) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Authentication required to upload files" }, { status: 401 });
    }

    const { id, fieldKey } = await context.params;
    const formData = await request.formData();

    const res = await apiFetch(
      `/api/v1/products/${encodeURIComponent(id)}/upload/${encodeURIComponent(fieldKey)}`,
      {
        method: "POST",
        token,
        body: formData,
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { error: res.error || "Upload failed" },
        { status: res.status || 400 }
      );
    }

    const payload = res.data as Record<string, any> | null;
    if (payload?.file_url) {
      payload.file_url = resolveApiFileUrl(payload.file_url);
    }

    return NextResponse.json(payload);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

