"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import MobileContainer from "@/components/MobileContainer";
import BottomNav from "@/components/BottomNav";
import { useCart, Address } from "@/context/CartContext";
import { useToast } from "@/context/ToastContext";
import { ChevronLeft, Plus, MapPin, Trash2, Pencil } from "lucide-react";
import styles from "./page.module.css";

export default function ShippingAddressesPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const {
    addresses,
    addAddress,
    editAddress,
    deleteAddress,
    setAddressAsDefault,
  } = useCart();

  const [showAddForm, setShowAddForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [street, setStreet] = useState("");
  const [streetAddress2, setStreetAddress2] = useState("");
  const [city, setCity] = useState("");
  const [cityArea, setCityArea] = useState("");
  const [stateVal, setStateVal] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [country, setCountry] = useState("India");
  const [phone, setPhone] = useState("");
  const [isDefaultForm, setIsDefaultForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetForm = () => {
    setName("");
    setCompanyName("");
    setStreet("");
    setStreetAddress2("");
    setCity("");
    setCityArea("");
    setStateVal("");
    setPostalCode("");
    setCountry("India");
    setPhone("");
    setIsDefaultForm(false);
    setEditingAddressId(null);
    setShowAddForm(false);
  };

  const handleEditClick = (addr: Address) => {
    setEditingAddressId(addr.id);
    setName(addr.name || "");
    setCompanyName(addr.companyName || "");
    setStreet(addr.street || addr.streetAddress1 || "");
    setStreetAddress2(addr.streetAddress2 || "");
    setCity(addr.city || "");
    setCityArea(addr.cityArea || "");
    setStateVal(addr.state || "");
    setPostalCode(addr.postalCode || "");
    setCountry(addr.country || "India");
    setPhone(addr.phone || "");
    setIsDefaultForm(Boolean(addr.isDefault));
    setShowAddForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !street.trim() || !city.trim() || !stateVal.trim() || !postalCode.trim() || !phone.trim()) {
      showToast("Please fill in all required fields (Name, Street, City, State, Postcode, Phone).", "warning");
      return;
    }

    setIsSubmitting(true);
    const payload = {
      name: name.trim(),
      companyName: companyName.trim() || undefined,
      street: street.trim(),
      streetAddress1: street.trim(),
      streetAddress2: streetAddress2.trim() || undefined,
      cityState: `${city.trim()}, ${stateVal.trim()} ${postalCode.trim()}`,
      city: city.trim(),
      cityArea: cityArea.trim() || undefined,
      state: stateVal.trim(),
      postalCode: postalCode.trim(),
      country: country.trim() || "India",
      phone: phone.trim(),
      isDefault: isDefaultForm,
    };

    let success = false;
    if (editingAddressId) {
      success = await editAddress(editingAddressId, payload);
    } else {
      success = await addAddress(payload);
    }

    setIsSubmitting(false);
    if (success) {
      resetForm();
    }
  };

  return (
    <MobileContainer>
      {/* Header bar */}
      <header className={styles.header}>
        <button
          onClick={() => router.back()}
          className={styles.iconButton}
          aria-label="Go back"
        >
          <ChevronLeft size={22} strokeWidth={1.8} className={styles.icon} />
        </button>
        <h2 className={styles.title}>Shipping Addresses</h2>
        <button
          onClick={() => {
            if (showAddForm) {
              resetForm();
            } else {
              setEditingAddressId(null);
              resetForm();
              setShowAddForm(true);
            }
          }}
          className={`${styles.iconButton} ${showAddForm ? styles.iconButtonActive : ""}`}
          aria-label={showAddForm ? "Close form" : "Add new address"}
        >
          <Plus size={22} strokeWidth={1.8} className={styles.icon} />
        </button>
      </header>

      <main className={styles.mainContent}>
        <div className={styles.responsiveWrapper}>

          {/* List of saved addresses */}
          <div className={styles.listCol}>
            <h3 className={styles.sectionTitle}>Saved Addresses</h3>
            <div className={styles.addressesList}>
              {addresses.map((addr) => (
                <div
                  key={addr.id}
                  className={`${styles.addressCard} ${addr.isDefault ? styles.addressCardDefault : ""}`}
                >
                  <div className={styles.cardHeader}>
                    <div className={styles.headerLeft}>
                      <MapPin size={18} className={styles.pinIcon} />
                      <span className={styles.addressLabel}>{addr.name}</span>
                    </div>
                    {addr.isDefault ? (
                      <span className={styles.defaultBadge}>Default</span>
                    ) : (
                      <button
                        onClick={() => setAddressAsDefault(addr.id)}
                        className={styles.setDefaultBtn}
                        type="button"
                      >
                        Set Default
                      </button>
                    )}
                  </div>

                  <div className={styles.cardBody}>
                    <p className={styles.streetText}>{addr.street || addr.streetAddress1}</p>
                    {addr.streetAddress2 && <p className={styles.cityText}>{addr.streetAddress2}</p>}
                    <p className={styles.cityText}>{addr.cityState || `${addr.city}, ${addr.state} ${addr.postalCode}`}, {addr.country}</p>
                    <p className={styles.phoneText}>Phone: {addr.phone}</p>
                  </div>

                  <div className={styles.cardFooter}>
                    <button
                      onClick={() => handleEditClick(addr)}
                      className={styles.editBtn}
                      type="button"
                      aria-label="Edit address"
                    >
                      <Pencil size={15} /> Edit
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`Are you sure you want to delete ${addr.name}?`)) {
                          deleteAddress(addr.id);
                        }
                      }}
                      className={styles.deleteBtn}
                      type="button"
                      aria-label="Delete address"
                    >
                      <Trash2 size={15} /> Delete
                    </button>
                  </div>
                </div>
              ))}

              {addresses.length === 0 && (
                <div className={styles.emptyState}>
                  <p>No shipping addresses saved.</p>
                </div>
              )}
            </div>
          </div>

          {/* Add / Edit Address Form Block */}
          <div className={`${styles.formCol} ${showAddForm ? styles.formColOpen : ""}`}>
            <div className={styles.dragHandle} />
            <div className={styles.formCard}>
              <h3 className={styles.formTitle}>
                {editingAddressId ? "Edit Address" : "Add New Address"}
              </h3>
              <form onSubmit={handleSubmit} className={styles.addressForm}>

                <div className={styles.inputGroup}>
                  <label className={styles.inputLabel}>Name / Label *</label>
                  <input
                    type="text"
                    placeholder="e.g. Home, Office, Jane Doe"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={styles.textInput}
                    required
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label className={styles.inputLabel}>Company Name (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Acme Corp"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className={styles.textInput}
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label className={styles.inputLabel}>Street Address 1 *</label>
                  <input
                    type="text"
                    placeholder="e.g. 124 MG Road"
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    className={styles.textInput}
                    required
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label className={styles.inputLabel}>Street Address 2 (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Flat 4B, Landmark"
                    value={streetAddress2}
                    onChange={(e) => setStreetAddress2(e.target.value)}
                    className={styles.textInput}
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label className={styles.inputLabel}>City *</label>
                  <input
                    type="text"
                    placeholder="e.g. Bengaluru"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className={styles.textInput}
                    required
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label className={styles.inputLabel}>City Area / Locality (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Indiranagar"
                    value={cityArea}
                    onChange={(e) => setCityArea(e.target.value)}
                    className={styles.textInput}
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label className={styles.inputLabel}>State / Province / Region *</label>
                  <input
                    type="text"
                    placeholder="e.g. Karnataka"
                    value={stateVal}
                    onChange={(e) => setStateVal(e.target.value)}
                    className={styles.textInput}
                    required
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label className={styles.inputLabel}>Postcode / ZIP *</label>
                  <input
                    type="text"
                    placeholder="e.g. 560001"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className={styles.textInput}
                    required
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label className={styles.inputLabel}>Country *</label>
                  <input
                    type="text"
                    placeholder="e.g. India"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className={styles.textInput}
                    required
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label className={styles.inputLabel}>Phone Number *</label>
                  <input
                    type="tel"
                    placeholder="e.g. +91 9876543210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={styles.textInput}
                    required
                  />
                </div>

                <div className={styles.checkboxGroup}>
                  <input
                    type="checkbox"
                    id="default-checkbox"
                    checked={isDefaultForm}
                    onChange={(e) => setIsDefaultForm(e.target.checked)}
                    className={styles.checkboxInput}
                  />
                  <label htmlFor="default-checkbox" className={styles.checkboxLabel}>
                    Set as default shipping address
                  </label>
                </div>

                <div style={{ display: "flex", gap: "10px", marginTop: "12px" }}>
                  <button type="submit" disabled={isSubmitting} className={styles.saveBtn} style={{ flex: 1 }}>
                    {isSubmitting ? "Saving..." : editingAddressId ? "Update Address" : "Save Address"}
                  </button>
                  {editingAddressId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className={styles.saveBtn}
                      style={{ background: "transparent", color: "var(--text-secondary)", border: "1px solid rgba(var(--black-rgb), 0.15)", width: "auto" }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>

          {/* Backdrop layer for mobile bottom sheet */}
          {showAddForm && (
            <div className={styles.backdrop} onClick={resetForm} />
          )}

        </div>
      </main>

      <BottomNav />
    </MobileContainer>
  );
}
