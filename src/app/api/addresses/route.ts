import { NextResponse } from "next/server";
import { apiFetch } from "@/services/apiClient";
import { getServerAuthToken } from "@/services/serverAuth";

function mapV1Address(addr: any) {
  return {
    id: addr.id,
    name: addr.recipient_name || addr.label || "Address",
    street: addr.line1 || "",
    streetAddress1: addr.line1 || "",
    streetAddress2: addr.line2 || "",
    city: addr.city || "",
    state: addr.state || "",
    cityState: [addr.city, addr.state].filter(Boolean).join(", "),
    postalCode: addr.postal_code || "",
    country: addr.country || "IN",
    phone: addr.phone || "",
    isDefault: Boolean(addr.is_default),
    isDefaultShippingAddress: Boolean(addr.is_default),
  };
}

export async function GET(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const res = await apiFetch<any[]>("/api/v1/users/me/addresses", { token });
    if (!res.ok) {
      return NextResponse.json({ error: res.error || "Failed to fetch addresses" }, { status: res.status || 400 });
    }

    const addresses = (res.data || []).map(mapV1Address);
    return NextResponse.json({ success: true, addresses });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch addresses";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const body = await request.json();
    const payload = {
      label: body.label || "home",
      recipient_name: body.name || body.recipient_name || [body.firstName, body.lastName].filter(Boolean).join(" ") || "Customer",
      phone: body.phone || "",
      line1: body.street || body.streetAddress1 || body.line1 || "",
      line2: body.streetAddress2 || body.line2 || null,
      city: body.city || "",
      state: body.state || body.countryArea || "",
      postal_code: body.postalCode || body.postal_code || "",
      country: body.country || "IN",
      is_default: Boolean(body.isDefault ?? body.is_default ?? body.isDefaultShippingAddress),
    };

    const res = await apiFetch<any>("/api/v1/users/me/addresses", {
      method: "POST",
      token,
      body: JSON.stringify(payload),
    });

    if (!res.ok || !res.data) {
      return NextResponse.json({ error: res.error || "Failed to create address" }, { status: res.status || 400 });
    }

    return NextResponse.json({ success: true, address: mapV1Address(res.data) });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to create address";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const body = await request.json();
    const id = body.id;
    if (!id) {
      return NextResponse.json({ error: "Address ID is required" }, { status: 400 });
    }

    const raw = body.input || body;
    const payload: Record<string, any> = {};
    if (raw.name !== undefined || raw.recipient_name !== undefined) payload.recipient_name = raw.name || raw.recipient_name;
    if (raw.phone !== undefined) payload.phone = raw.phone;
    if (raw.street !== undefined || raw.streetAddress1 !== undefined || raw.line1 !== undefined) {
      payload.line1 = raw.street || raw.streetAddress1 || raw.line1;
    }
    if (raw.streetAddress2 !== undefined || raw.line2 !== undefined) {
      payload.line2 = raw.streetAddress2 || raw.line2;
    }
    if (raw.city !== undefined) payload.city = raw.city;
    if (raw.state !== undefined || raw.countryArea !== undefined) payload.state = raw.state || raw.countryArea;
    if (raw.postalCode !== undefined || raw.postal_code !== undefined) payload.postal_code = raw.postalCode || raw.postal_code;
    if (raw.country !== undefined) payload.country = raw.country;
    if (raw.isDefault !== undefined || raw.is_default !== undefined) {
      payload.is_default = Boolean(raw.isDefault ?? raw.is_default);
    }

    const res = await apiFetch<any>(`/api/v1/users/me/addresses/${encodeURIComponent(id)}`, {
      method: "PATCH",
      token,
      body: JSON.stringify(payload),
    });

    if (!res.ok || !res.data) {
      return NextResponse.json({ error: res.error || "Failed to update address" }, { status: res.status || 400 });
    }

    return NextResponse.json({ success: true, address: mapV1Address(res.data) });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update address";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const token = await getServerAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Address ID is required" }, { status: 400 });
    }

    const res = await apiFetch(`/api/v1/users/me/addresses/${encodeURIComponent(id)}`, {
      method: "DELETE",
      token,
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.error || "Failed to delete address" }, { status: res.status || 400 });
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to delete address";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
