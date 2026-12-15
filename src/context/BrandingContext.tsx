"use client";

import React, { createContext, useContext } from "react";
import { EMPTY_TENANT_INFO, TenantStoreInfo } from "@/services/branding";

const BrandingContext = createContext<TenantStoreInfo>(EMPTY_TENANT_INFO);

export function BrandingProvider({
  initialBranding,
  children,
}: {
  initialBranding?: TenantStoreInfo;
  children: React.ReactNode;
}) {
  return (
    <BrandingContext.Provider value={initialBranding || EMPTY_TENANT_INFO}>
      {children}
    </BrandingContext.Provider>
  );
}

export function useBranding(): TenantStoreInfo {
  return useContext(BrandingContext);
}
