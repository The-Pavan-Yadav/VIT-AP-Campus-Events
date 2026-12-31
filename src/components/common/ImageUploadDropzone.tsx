import React, { useEffect, useRef, useState } from 'react';
import { auth } from '../../lib/firebase';
import {
  compressImageForUpload,
  formatFileSizeLabel,
  MAX_RAW_IMAGE_INPUT_BYTES,
  MediaUploadPurpose,
  optimizePosterImageClient,
  UploadedMediaAsset,
  uploadImageWithProgress,
  validateImageFileClient,
} from '../../lib/imageUpload';
import { EventPosterImage } from './EventPosterImage';

interface ImageUploadDropzoneProps {
  purpose: MediaUploadPurpose;
  imageUrl: string;
  publicId?: string;
  altText?: string;
  title?: string;
  emptySubtitle?: string;
  disabled?: boolean;
  isPrivateAsset?: boolean;
  onUploaded: (asset: UploadedMediaAsset) => void;
  onRemoveRequested: (currentPublicId?: string) => Promise<void> | void;
  onToast?: (msg: string, variant?: 'default' | 'success' | 'error') => void;
}

export function ImageUploadDropzone({
  purpose,
  imageUrl,
  publicId,
  altText = 'Uploaded image preview',
  title = 'Drag & drop image or browse',
  emptySubtitle = '2:3 portrait, landscape, or square JPG, JPEG, PNG, or WebP',
  disabled = false,
  isPrivateAsset = false,
  onUploaded,
  onRemoveRequested,
  onToast,
}: ImageUploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [optimizeForWeb, setOptimizeForWeb] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [oversizedPendingFile, setOversizedPendingFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState('');
  const [selectedInfo, setSelectedInfo] = useState('');

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const performUpload = async (
    blob: Blob,
    mimeType: string,
    fileName: string,
    previousPublicId?: string,
  ) => {
    const user = auth.currentUser;
    if (!user) {
      const msg = 'Please sign in before uploading an image.';
      setErrorMsg(msg);
      onToast?.(msg, 'error');
      return;
    }

    setUploading(true);
    setProgress(5);
    setErrorMsg('');

    const objectPreview = URL.createObjectURL(blob);
    setLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return objectPreview;
    });

    try {
      const idToken = await user.getIdToken();
      const result = await uploadImageWithProgress({
        idToken,
        purpose,
        blob,
        mimeType,
        fileName,
        onProgress: setProgress,
      });

      if (previousPublicId && previousPublicId !== result.publicId) {
        await onRemoveRequested(previousPublicId);
      }

      onUploaded(result);
      setOversizedPendingFile(null);
      setSelectedInfo(
        `${fileName} · ${(result.bytes / 1024).toFixed(0)} KB`,
      );
      onToast?.(
        `Uploaded (${(result.bytes / 1024).toFixed(0)} KB)`,
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image upload failed.';
      setErrorMsg(msg);
      setLocalPreviewUrl('');
      onToast?.(msg, 'error');
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const handleSelectedFile = async (file: File | undefined) => {
    if (!file || disabled || uploading) return;
    setErrorMsg('');
    setOversizedPendingFile(null);

    if (optimizeForWeb) {
      const check = await validateImageFileClient(file, { maxBytes: MAX_RAW_IMAGE_INPUT_BYTES });
      if (!check.ok) {
        setErrorMsg(check.error ?? 'Invalid image file.');
        onToast?.(check.error ?? 'Invalid image file.', 'error');
        return;
      }

      try {
        const optimized = await optimizePosterImageClient(file);
        if (optimized.wasCompressed) {
          setSelectedInfo(
            `${formatFileSizeLabel(optimized.originalBytes)} → ${formatFileSizeLabel(optimized.compressedBytes)} (-${optimized.reductionPercent}%)`,
          );
        }
        await performUpload(optimized.blob, optimized.mimeType, optimized.fileName, publicId);
        return;
      } catch (err) {
        if (file.size > 1024 * 1024) {
          const msg = err instanceof Error ? err.message : 'Unable to compress image cleanly.';
          setErrorMsg(msg);
          setOversizedPendingFile(file);
          onToast?.(msg, 'error');
          return;
        }
        // Fallback to uploading validated <=1 MB file cleanly
      }

      await performUpload(
        file,
        check.detectedMime ?? file.type ?? 'image/jpeg',
        file.name,
        publicId,
      );
      return;
    }

    const check = await validateImageFileClient(file);
    if (!check.ok) {
      setErrorMsg(check.error ?? 'Invalid image file.');
      if (check.oversized) {
        setOversizedPendingFile(file);
      }
      onToast?.(check.error ?? 'Invalid image file.', 'error');
      return;
    }

    await performUpload(
      file,
      check.detectedMime ?? file.type ?? 'image/jpeg',
      file.name,
      publicId,
    );
  };

  const handleCompressOversized = async () => {
    if (!oversizedPendingFile || disabled || uploading) return;
    setErrorMsg('');
    try {
      const compressed = await compressImageForUpload(oversizedPendingFile);
      await performUpload(compressed.blob, compressed.mimeType, compressed.fileName, publicId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Compression failed.';
      setErrorMsg(msg);
      onToast?.(msg, 'error');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    void handleSelectedFile(e.dataTransfer.files?.[0]);
  };

  const handleRemove = async () => {
    if (disabled || uploading) return;
    setErrorMsg('');
    setOversizedPendingFile(null);
    setSelectedInfo('');
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
      setLocalPreviewUrl('');
    }
    if (inputRef.current) inputRef.current.value = '';
    await onRemoveRequested(publicId);
  };

  const displayPreviewUrl = localPreviewUrl || (!isPrivateAsset ? imageUrl : '');

  return (
    <div className="flex flex-col gap-gutter-sm">
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        disabled={disabled || uploading}
        onChange={(e) => void handleSelectedFile(e.target.files?.[0])}
        className="hidden"
      />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-center">
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-disabled={disabled || uploading}
          onClick={() => !disabled && !uploading && inputRef.current?.click()}
          onKeyDown={(e) => {
            if (!disabled && !uploading && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            if (!disabled) setDragActive(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`md:col-span-7 border border-dashed rounded-md p-gutter-lg sm:p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm transition-colors duration-state-change ${
            disabled || uploading
              ? 'opacity-60 cursor-not-allowed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low'
              : dragActive
              ? 'cursor-pointer border-light-primary dark:border-dark-primary bg-light-primary-container/40 dark:bg-dark-primary-container/30'
              : 'cursor-pointer border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low hover:border-light-primary dark:hover:border-dark-primary'
          }`}
        >
          <span
            className="material-symbols-outlined text-[28px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
            aria-hidden="true"
          >
            {uploading ? 'cloud_upload' : 'upload_file'}
          </span>
          <span className="font-label text-label-lg">
            {uploading ? `Uploading image (${progress}%)...` : title}
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {selectedInfo || emptySubtitle}
          </span>

          {uploading && (
            <div className="w-full max-w-xs h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden mt-1">
              <div
                className="h-full bg-light-primary dark:bg-dark-primary transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
        </div>

        <div className="md:col-span-5 aspect-[2/3] max-h-[320px] w-full mx-auto rounded-md overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container relative flex items-center justify-center">
          {displayPreviewUrl ? (
            <EventPosterImage
              src={displayPreviewUrl}
              alt={altText}
              className="w-full h-full object-contain"
            />
          ) : isPrivateAsset && imageUrl ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-1 p-4 text-center text-light-primary dark:text-dark-primary">
              <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                verified_user
              </span>
              <span className="font-label text-label-md">Private screenshot attached</span>
              <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Admin-only access control active
              </span>
            </div>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-1 p-4 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                image
              </span>
              <span className="font-label text-label-sm">No image uploaded yet</span>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex flex-wrap items-center gap-gutter-md">
          <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Maximum file size: 1 MB (≤ 1 MB kept untouched; large posters up to 20 MB optimized)
          </p>
          <label className="inline-flex items-center gap-1.5 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer">
            <input
              type="checkbox"
              checked={optimizeForWeb}
              disabled={uploading}
              onChange={(e) => setOptimizeForWeb(e.target.checked)}
              className="rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary focus:ring-light-primary"
            />
            <span>Quality-first optimize (&gt; 1 MB → ≤ 1 MB)</span>
          </label>
        </div>

        {(imageUrl || publicId) && (
          <div className="flex items-center gap-gutter-xs">
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => inputRef.current?.click()}
              className="px-gutter-sm py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-light-outline dark:hover:border-dark-outline disabled:opacity-50"
            >
              Replace
            </button>
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => void handleRemove()}
              className="px-gutter-sm py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-error dark:text-dark-error disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-gutter-sm rounded border border-light-error/40 dark:border-dark-error/40 bg-light-error-container/40 dark:bg-dark-error-container/30 flex flex-wrap items-center justify-between gap-2">
          <p className="font-body text-body-sm text-light-error dark:text-dark-error" role="alert">
            {errorMsg}
          </p>
          {oversizedPendingFile && (
            <button
              type="button"
              disabled={uploading}
              onClick={() => void handleCompressOversized()}
              className="px-gutter-sm py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-50"
            >
              Compress (~150 KB) &amp; Upload
            </button>
          )}
        </div>
      )}
    </div>
  );
}
