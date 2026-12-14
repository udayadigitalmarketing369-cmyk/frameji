"use client";

import React, { useRef, useState } from "react";
import { Upload, X, AlertCircle, Image as ImageIcon } from "lucide-react";
import { PhotoRequirement } from "@/data/products";
import styles from "./PhotoUploader.module.css";

export interface UploadedPhoto {
  id: string;
  name: string;
  size: number;
  type: string;
  dataUrl: string;
  fileUrl?: string;
  fieldKey?: string;
}

interface PhotoUploaderProps {
  productId?: string;
  frameType?: "single" | "collage";
  requirement: PhotoRequirement;
  photos: UploadedPhoto[];
  onChange: (photos: UploadedPhoto[]) => void;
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

export default function PhotoUploader({
  productId,
  frameType = "single",
  requirement,
  photos,
  onChange,
}: PhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const uploadToBackendIfAuthed = async (
    file: File,
    slotIndex: number
  ): Promise<{ fileUrl?: string; fieldKey?: string }> => {
    const fieldKey =
      requirement.fieldKeys?.[slotIndex] ||
      requirement.fieldKeys?.[0] ||
      `item_${slotIndex + 1}`;
    if (!productId) return { fieldKey };
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(
        `/api/products/${encodeURIComponent(productId)}/upload/${encodeURIComponent(fieldKey)}`,
        {
          method: "POST",
          body: formData,
        }
      );
      if (res.ok) {
        const data = await res.json();
        return { fileUrl: data.file_url, fieldKey: data.field_key || fieldKey };
      }
    } catch {
      // Guest or offline fallback: keep local dataUrl
    }
    return { fieldKey };
  };

  const maxBytes = (requirement.maxFileSizeMB || 2) * 1024 * 1024;
  const isMultiple = requirement.mode === "multiple" || requirement.maxPhotos > 1;
  const isRequirementMet =
    photos.length >= requirement.minPhotos && photos.length <= requirement.maxPhotos;
  const isFull = isMultiple && photos.length >= requirement.maxPhotos;

  const processFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);

    const files = Array.from(fileList);
    const errors: string[] = [];
    const validFiles: File[] = [];

    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        errors.push(`"${file.name}" is not a supported image file.`);
        continue;
      }
      if (file.size > maxBytes) {
        errors.push(
          `"${file.name}" is ${formatFileSize(file.size)}. Max allowed is ${requirement.maxFileSizeMB} MB per image.`
        );
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) {
      if (errors.length > 0) setErrorMsg(errors.join(" "));
      return;
    }

    try {
      setIsUploading(true);
      if (!isMultiple) {
        // Single photo mode: take the first valid file and replace
        const file = validFiles[0];
        const [dataUrl, uploaded] = await Promise.all([
          readFileAsDataUrl(file),
          uploadToBackendIfAuthed(file, 0),
        ]);
        onChange([
          {
            id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            size: file.size,
            type: file.type,
            dataUrl,
            fileUrl: uploaded.fileUrl,
            fieldKey: uploaded.fieldKey,
          },
        ]);
        if (errors.length > 0) setErrorMsg(errors.join(" "));
        return;
      }

      // Multiple photo mode: fill up to maxPhotos
      const remainingSlots = requirement.maxPhotos - photos.length;
      if (remainingSlots <= 0) {
        setErrorMsg(`Maximum ${requirement.maxPhotos} photos allowed for this frame.`);
        return;
      }

      const filesToRead = validFiles.slice(0, remainingSlots);
      if (validFiles.length > remainingSlots) {
        errors.push(
          `Only ${remainingSlots} more photo${remainingSlots === 1 ? "" : "s"} can be added (max ${requirement.maxPhotos}).`
        );
      }

      const newPhotos: UploadedPhoto[] = await Promise.all(
        filesToRead.map(async (file, idx) => {
          const [dataUrl, uploaded] = await Promise.all([
            readFileAsDataUrl(file),
            uploadToBackendIfAuthed(file, photos.length + idx),
          ]);
          return {
            id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            size: file.size,
            type: file.type,
            dataUrl,
            fileUrl: uploaded.fileUrl,
            fieldKey: uploaded.fieldKey,
          };
        })
      );

      onChange([...photos, ...newPhotos]);
      if (errors.length > 0) setErrorMsg(errors.join(" "));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Could not process selected photo(s).";
      setErrorMsg(message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemove = (id: string) => {
    setErrorMsg(null);
    onChange(photos.filter((p) => p.id !== id));
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!isFull) {
      processFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className={styles.wrapper} data-testid="photo-uploader">
      <div className={styles.headerRow}>
        <div className={styles.titleGroup}>
          <ImageIcon size={16} strokeWidth={2.2} />
          <h4 className={styles.title}>Your Photos</h4>
          <span className={styles.badge}>
            {frameType === "collage" ? "Collage" : "Single"}
          </span>
        </div>
        <span
          className={`${styles.counter} ${isRequirementMet ? styles.counterComplete : ""}`}
        >
          {photos.length} / {requirement.maxPhotos} uploaded
        </span>
      </div>

      <p className={styles.requirementText}>{requirement.label}</p>

      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          if (!isFull) inputRef.current?.click();
        }}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !isFull) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isFull) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`${styles.dropzone} ${isDragging ? styles.dropzoneActive : ""} ${
          isFull ? styles.dropzoneDisabled : ""
        }`}
      >
        <Upload size={20} strokeWidth={2} />
        <span className={styles.dropzoneTitle}>
          {isUploading
            ? "Uploading photo(s)..."
            : isFull
            ? `All ${requirement.maxPhotos} photo slots filled`
            : isMultiple
            ? "Click or drag & drop photos here"
            : photos.length === 1
            ? "Click or drag & drop to replace photo"
            : "Click or drag & drop your photo here"}
        </span>
        <span className={styles.dropzoneSub}>
          JPG, PNG, or WebP • Max {requirement.maxFileSizeMB} MB per image
        </span>
        <input
          ref={inputRef}
          type="file"
          accept={requirement.acceptedFormats?.join(",") || "image/*"}
          multiple={isMultiple}
          className={styles.hiddenInput}
          onChange={(e) => {
            processFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {errorMsg && (
        <div className={styles.errorBox} role="alert">
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {photos.length > 0 && (
        <div className={styles.previewGrid}>
          {photos.map((photo, index) => (
            <div key={photo.id} className={styles.previewCard}>
              <div className={styles.previewThumbWrap}>
                <img
                  src={photo.dataUrl}
                  alt={photo.name}
                  className={styles.previewImg}
                />
                <span className={styles.slotBadge}>#{index + 1}</span>
                <button
                  type="button"
                  onClick={() => handleRemove(photo.id)}
                  className={styles.removeBtn}
                  aria-label={`Remove ${photo.name}`}
                >
                  <X size={12} strokeWidth={2.5} />
                </button>
              </div>
              <div className={styles.previewMeta}>
                <span className={styles.fileName} title={photo.name}>
                  {photo.name}
                </span>
                <span className={styles.fileSize}>{formatFileSize(photo.size)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

