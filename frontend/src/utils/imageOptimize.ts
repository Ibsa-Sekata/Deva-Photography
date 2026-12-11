const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|png|webp)$/i;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION = 1920;

export interface PreparedLandingImage {
  file: File;
  previewUrl: string;
  originalBytes: number;
  finalBytes: number;
  width: number;
  height: number;
  wasCompressed: boolean;
}

export function validateLandingImageFile(file: File): string | null {
  if (!file || file.size <= 0) {
    return 'Please choose a valid non-empty image file.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'Image file size cannot exceed 10 MB.';
  }
  const hasAllowedMime =
    !file.type || ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase());
  const hasAllowedExt = ALLOWED_IMAGE_EXT_RE.test(file.name || '');
  if (!hasAllowedMime || !hasAllowedExt) {
    return 'Supported formats are JPG, JPEG, PNG, and WebP.';
  }
  return null;
}

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to read image preview.'));
    img.src = url;
  });
}

/**
 * Validates and compresses large JPG/PNG/WebP images client-side using canvas
 * while preserving aspect ratio and image clarity.
 */
export async function prepareLandingImageForUpload(
  file: File
): Promise<PreparedLandingImage> {
  const errMsg = validateLandingImageFile(file);
  if (errMsg) {
    throw new Error(errMsg);
  }

  const rawUrl = URL.createObjectURL(file);
  let img: HTMLImageElement;
  try {
    img = await loadHtmlImage(rawUrl);
  } catch (err) {
    URL.revokeObjectURL(rawUrl);
    throw err;
  }

  const width = img.naturalWidth || 1;
  const height = img.naturalHeight || 1;

  const needsScale = width > MAX_DIMENSION || height > MAX_DIMENSION;
  const needsCompress = file.size > 1_200_000;

  if (!needsScale && !needsCompress) {
    return {
      file,
      previewUrl: rawUrl,
      originalBytes: file.size,
      finalBytes: file.size,
      width,
      height,
      wasCompressed: false,
    };
  }

  let targetW = width;
  let targetH = height;
  if (needsScale) {
    if (width >= height) {
      targetW = MAX_DIMENSION;
      targetH = Math.max(1, Math.round((height * MAX_DIMENSION) / width));
    } else {
      targetH = MAX_DIMENSION;
      targetW = Math.max(1, Math.round((width * MAX_DIMENSION) / height));
    }
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        file,
        previewUrl: rawUrl,
        originalBytes: file.size,
        finalBytes: file.size,
        width,
        height,
        wasCompressed: false,
      };
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);

    const outputMime =
      file.type === 'image/png'
        ? 'image/webp'
        : file.type === 'image/webp'
          ? 'image/webp'
          : 'image/jpeg';

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), outputMime, 0.86)
    );

    if (!blob || blob.size <= 0 || blob.size >= file.size) {
      return {
        file,
        previewUrl: rawUrl,
        originalBytes: file.size,
        finalBytes: file.size,
        width,
        height,
        wasCompressed: false,
      };
    }

    URL.revokeObjectURL(rawUrl);
    const ext = outputMime === 'image/webp' ? '.webp' : '.jpg';
    const baseName = (file.name || 'image').replace(/\.[^.]+$/, '');
    const optimizedFile = new File([blob], `${baseName}${ext}`, {
      type: outputMime,
      lastModified: Date.now(),
    });
    const optimizedPreviewUrl = URL.createObjectURL(optimizedFile);

    return {
      file: optimizedFile,
      previewUrl: optimizedPreviewUrl,
      originalBytes: file.size,
      finalBytes: optimizedFile.size,
      width: targetW,
      height: targetH,
      wasCompressed: true,
    };
  } catch {
    return {
      file,
      previewUrl: rawUrl,
      originalBytes: file.size,
      finalBytes: file.size,
      width,
      height,
      wasCompressed: false,
    };
  }
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
