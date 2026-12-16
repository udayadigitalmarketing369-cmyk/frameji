"use client";

import React from "react";
import { MessageCircle, Phone } from "lucide-react";
import { useBranding } from "@/context/BrandingContext";
import { trackLead } from "@/utils/metaPixel";
import styles from "./WhatsAppButton.module.css";

export default function WhatsAppButton() {
  const { widgets, contact_phone, brand_name } = useBranding();

  const waEnabled = widgets?.whatsapp?.enabled ?? Boolean(contact_phone);
  const waNumber = (widgets?.whatsapp?.number || contact_phone || "").replace(/\D/g, "");
  const callEnabled = widgets?.call?.enabled ?? Boolean(contact_phone);
  const callNumber = (widgets?.call?.number || contact_phone || "").trim();

  if ((!waEnabled || !waNumber) && (!callEnabled || !callNumber)) {
    return null;
  }

  const pos =
    widgets?.position === "bottom_left" ||
    widgets?.whatsapp?.position === "bottom_left"
      ? styles.bottomLeft
      : styles.bottomRight;

  const waText = encodeURIComponent(
    widgets?.whatsapp?.text ||
      `Hi ${brand_name || "Frameji"}, I would like to know more about your photo frames.`
  );

  return (
    <div className={`${styles.widgetStack} ${pos}`}>
      {callEnabled && callNumber && (
        <a
          href={`tel:${callNumber}`}
          className={styles.callBtn}
          aria-label="Call Us"
          title="Call Us"
          onClick={() => trackLead("phone_call")}
        >
          <Phone size={20} strokeWidth={2.2} />
        </a>
      )}

      {waEnabled && waNumber && (
        <a
          href={`https://wa.me/${waNumber}?text=${waText}`}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.waBtn}
          aria-label="Chat on WhatsApp"
          title="Chat with us on WhatsApp"
          onClick={() => trackLead("whatsapp_chat")}
        >
          <MessageCircle size={22} strokeWidth={2.2} />
        </a>
      )}
    </div>
  );
}
