import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getValidToken,
  getCustomerAddresses,
  createCustomerAddress,
  updateCustomerAddress,
  deleteCustomerAddress,
} from "@/services/saleor";

async function getAuthToken(request: Request): Promise<string | null> {
  // Check Authorization header first
  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.substring(7).trim();
  }
  // Otherwise check cookieStore
  const cookieStore = await cookies();
  return getValidToken(cookieStore);
}

export async function GET(request: Request) {
  try {
    const token = await getAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const addresses = await getCustomerAddresses(token);
    return NextResponse.json({ success: true, addresses });
  } catch (error: any) {
    console.error("API /api/addresses GET error:", error);
    return NextResponse.json({ error: error.message || "Failed to fetch addresses" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const token = await getAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const body = await request.json();
    const input = {
      name: body.name || [body.firstName, body.lastName].filter(Boolean).join(" ") || "Address",
      phone: body.phone || "",
      street: body.street || body.streetAddress1 || body.addressLine1 || "",
      city: body.city || "",
      state: body.state || body.countryArea || "",
      postalCode: body.postalCode || "",
      country: body.country || "India",
      latitude: body.latitude != null ? parseFloat(body.latitude) : undefined,
      longitude: body.longitude != null ? parseFloat(body.longitude) : undefined,
      isDefault: Boolean(body.isDefault ?? body.isDefaultShippingAddress),
    };

    const address = await createCustomerAddress(input, token);
    if (!address) {
      return NextResponse.json({ error: "Failed to create customer address" }, { status: 400 });
    }

    return NextResponse.json({ success: true, address });
  } catch (error: any) {
    console.error("API /api/addresses POST error:", error);
    return NextResponse.json({ error: error.message || "Failed to create address" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const token = await getAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const body = await request.json();
    const id = body.id;
    if (!id) {
      return NextResponse.json({ error: "Address ID is required" }, { status: 400 });
    }

    const rawInput = body.input || body;
    const input: any = {};
    if (rawInput.name !== undefined) input.name = rawInput.name;
    if (rawInput.phone !== undefined) input.phone = rawInput.phone;
    if (rawInput.street !== undefined || rawInput.streetAddress1 !== undefined) {
      input.street = rawInput.street || rawInput.streetAddress1;
    }
    if (rawInput.city !== undefined) input.city = rawInput.city;
    if (rawInput.state !== undefined || rawInput.countryArea !== undefined) {
      input.state = rawInput.state || rawInput.countryArea;
    }
    if (rawInput.postalCode !== undefined) input.postalCode = rawInput.postalCode;
    if (rawInput.country !== undefined) input.country = rawInput.country;
    if (rawInput.latitude !== undefined) input.latitude = rawInput.latitude != null ? parseFloat(rawInput.latitude) : undefined;
    if (rawInput.longitude !== undefined) input.longitude = rawInput.longitude != null ? parseFloat(rawInput.longitude) : undefined;
    if (rawInput.isDefault !== undefined) input.isDefault = Boolean(rawInput.isDefault);

    const address = await updateCustomerAddress(id, input, token);
    if (!address) {
      return NextResponse.json({ error: "Failed to update customer address" }, { status: 400 });
    }

    return NextResponse.json({ success: true, address });
  } catch (error: any) {
    console.error("API /api/addresses PUT error:", error);
    return NextResponse.json({ error: error.message || "Failed to update address" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const token = await getAuthToken(request);
    if (!token) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    const url = new URL(request.url);
    let id = url.searchParams.get("id");

    if (!id) {
      try {
        const body = await request.json();
        id = body?.id;
      } catch {
        // body might be empty in a standard DELETE request
      }
    }

    if (!id) {
      return NextResponse.json({ error: "Address ID is required" }, { status: 400 });
    }

    const success = await deleteCustomerAddress(id, token);
    return NextResponse.json({ success });
  } catch (error: any) {
    console.error("API /api/addresses DELETE error:", error);
    return NextResponse.json({ error: error.message || "Failed to delete address" }, { status: 500 });
  }
}
