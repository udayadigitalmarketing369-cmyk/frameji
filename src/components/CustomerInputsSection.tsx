"use client";

import React, { useState } from "react";
import { Upload, X, AlertCircle, Image as ImageIcon, FileText, Film, Type } from "lucide-react";
import { CustomerInputFieldSchema } from "@/data/products";
import { UploadedPhoto } from "./PhotoUploader";
import styles from "./CustomerInputsSection.module.css";

export interface CustomerMediaValue {
  fieldKey: string;
  name: string;
  size: number;
  type: string;
  dataUrl: string;
  fileUrl?: string;
}

interface CustomerInputsSectionProps {
  productId: string;
  schema: Record<string, CustomerInputFieldSchema>;
  textValues: Record<string, string>;
  mediaValues: Record<string, CustomerMediaValue>;
  onTextChange: (fieldKey: string, value: string) => void;
  onMediaChange: (fieldKey: string, value: CustomerMediaValue | null) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export function mediaValuesToUploadedPhotos(
  mediaValues: Record<string, CustomerMediaValue>
): UploadedPhoto[] {
  return Object.values(mediaValues)
    .filter((m) => m.type.startsWith("image/") || m.dataUrl.startsWith("data:image/"))
    .map((m) => ({
      id: `${m.fieldKey}_${m.name}`,
      name: m.name,
      size: m.size,
      type: m.type,
      dataUrl: m.dataUrl,
      fileUrl: m.fileUrl,
      fieldKey: m.fieldKey,
    }));
}

export default function CustomerInputsSection({
  productId,
  schema,
  textValues,
  mediaValues,
  onTextChange,
  onMediaChange,
}: CustomerInputsSectionProps) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const entries = Object.entries(schema || {});
  if (entries.length === 0) return null;

  const handleFileSelect = async (
    fieldKey: string,
    cfg: CustomerInputFieldSchema,
    file: File | undefined
  ) => {
    if (!file) return;
    setErrors((prev) => {
      const next = { ...prev };
      delete next[fieldKey];
      return next;
    });

    const maxMB = Number(cfg.max_upload_size_mb || (cfg.type === "video" ? 10 : 2));
    const maxBytes = maxMB * 1024 * 1024;
    if (file.size > maxBytes) {
      setErrors((prev) => ({
        ...prev,
        [fieldKey]: `"${file.name}" is ${formatFileSize(file.size)}. Max allowed is ${maxMB} MB.`,
      }));
      return;
    }

    if (cfg.allowed_extensions && cfg.allowed_extensions.length > 0) {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      const allowed = cfg.allowed_extensions.map((e) => e.toLowerCase().replace(/^\./, ""));
      if (!allowed.includes(ext)) {
        setErrors((prev) => ({
          ...prev,
          [fieldKey]: `Invalid file type ".${ext}". Allowed: ${allowed.join(", ")}.`,
        }));
        return;
      }
    }

    try {
      setUploadingKey(fieldKey);
      const dataUrl = cfg.type === "image" ? await readFileAsDataUrl(file) : "";
      let fileUrl: string | undefined;

      try {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch(
          `/api/products/${encodeURIComponent(productId)}/upload/${encodeURIComponent(fieldKey)}`,
          { method: "POST", body: formData }
        );
        if (res.ok) {
          const data = await res.json();
          fileUrl = data.file_url;
        }
      } catch {
        // Guest fallback: keep local dataUrl/name
      }

      onMediaChange(fieldKey, {
        fieldKey,
        name: file.name,
        size: file.size,
        type: file.type,
        dataUrl,
        fileUrl,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not process file.";
      setErrors((prev) => ({ ...prev, [fieldKey]: msg }));
    } finally {
      setUploadingKey(null);
    }
  };

  return (
    <div className={styles.section}>
      {entries.map(([fieldKey, cfg]) => {
        if (!cfg) return null;
        const isText = cfg.type === "text";
        const isImage = cfg.type === "image";
        const isVideo = cfg.type === "video";
        const val = textValues[fieldKey] || "";
        const media = mediaValues[fieldKey];
        const maxLen = cfg.max_length || 200;
        const maxMB = Number(cfg.max_upload_size_mb || (isVideo ? 10 : 2));
        const acceptAttr =
          cfg.allowed_extensions && cfg.allowed_extensions.length > 0
            ? cfg.allowed_extensions.map((e) => `.${e.replace(/^\./, "")}`).join(",")
            : isImage
            ? "image/*"
            : isVideo
            ? "video/*"
            : "*/*";

        return (
          <div key={fieldKey} className={styles.fieldCard}>
            <div className={styles.fieldHeader}>
              <div className={styles.labelGroup}>
                {isText ? (
                  <Type size={15} strokeWidth={2.2} />
                ) : isImage ? (
                  <ImageIcon size={15} strokeWidth={2.2} />
                ) : isVideo ? (
                  <Film size={15} strokeWidth={2.2} />
                ) : (
                  <FileText size={15} strokeWidth={2.2} />
                )}
                <span className={styles.fieldLabel}>{cfg.label || fieldKey}</span>
                <span className={cfg.required ? styles.reqBadge : styles.optBadge}>
                  {cfg.required ? "Required" : "Optional"}
                </span>
              </div>
              {isText && (
                <span className={styles.charCounter}>
                  {val.length} / {maxLen}
                </span>
              )}
            </div>

            {isText ? (
              maxLen > 80 ? (
                <textarea
                  className={styles.textArea}
                  value={val}
                  maxLength={maxLen}
                  placeholder={`Enter ${(cfg.label || fieldKey).toLowerCase()}...`}
                  onChange={(e) => onTextChange(fieldKey, e.target.value)}
                />
              ) : (
                <input
                  type="text"
                  className={styles.textInput}
                  value={val}
                  maxLength={maxLen}
                  placeholder={`Enter ${(cfg.label || fieldKey).toLowerCase()}...`}
                  onChange={(e) => onTextChange(fieldKey, e.target.value)}
                />
              )
            ) : media ? (
              <div className={styles.previewRow}>
                <div className={styles.previewLeft}>
                  {isImage && (media.dataUrl || media.fileUrl) ? (
                    <img
                      src={media.dataUrl || media.fileUrl}
                      alt={media.name}
                      className={styles.previewThumb}
                    />
                  ) : (
                    <div className={styles.fileIconBox}>
                      {isVideo ? <Film size={18} /> : <FileText size={18} />}
                    </div>
                  )}
                  <div className={styles.previewMeta}>
                    <span className={styles.fileName} title={media.name}>
                      {media.name}
                    </span>
                    <span className={styles.fileSize}>{formatFileSize(media.size)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.removeBtn}
                  onClick={() => onMediaChange(fieldKey, null)}
                  aria-label={`Remove ${media.name}`}
                >
                  <X size={13} strokeWidth={2.5} />
                </button>
              </div>
            ) : (
              <label className={styles.dropzone}>
                <Upload size={18} strokeWidth={2} />
                <span className={styles.dropzoneTitle}>
                  {uploadingKey === fieldKey
                    ? "Uploading..."
                    : `Click to upload ${cfg.label || fieldKey}`}
                </span>
                <span className={styles.dropzoneSub}>
                  {cfg.allowed_extensions?.length
                    ? `${cfg.allowed_extensions.join(", ").toUpperCase()} • `
                    : ""}
                  Max {maxMB} MB
                </span>
                <input
                  type="file"
                  accept={acceptAttr}
                  className={styles.hiddenInput}
                  onChange={(e) => {
                    handleFileSelect(fieldKey, cfg, e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            )}

            {errors[fieldKey] && (
              <div className={styles.errorBox} role="alert">
                <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{errors[fieldKey]}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

