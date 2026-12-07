import { useEffect, useState } from 'react';
import { FileText, ImageOff, Loader2 } from 'lucide-react';
import { fetchProtectedBlob } from '../../services/billing.service';

interface ProtectedImageProps {
  url: string;
  alt: string;
  mimeType?: string;
  className?: string;
}

export function ProtectedImage({
  url,
  alt,
  mimeType,
  className = 'h-48 w-full object-cover rounded-xl',
}: ProtectedImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  const isPdf = mimeType === 'application/pdf';

  useEffect(() => {
    if (isPdf) {
      setLoading(false);
      return;
    }

    let active = true;
    let createdUrl: string | null = null;
    setLoading(true);
    setError(false);

    fetchProtectedBlob(url)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [url, isPdf]);

  if (isPdf) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 border border-slate-200 bg-slate-50 text-slate-500 ${className}`}
      >
        <FileText className="h-8 w-8 text-brand-500" />
        <span className="text-xs font-semibold">PDF Document</span>
      </div>
    );
  }

  if (loading) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-100 text-slate-400 ${className}`}
      >
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (error || !objectUrl) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1 bg-slate-100 text-slate-400 ${className}`}
      >
        <ImageOff className="h-6 w-6" />
        <span className="text-[11px]">Preview unavailable</span>
      </div>
    );
  }

  return <img src={objectUrl} alt={alt} className={className} />;
}

export async function downloadProtectedFile(
  url: string,
  filename: string,
  onProgress?: (percent: number) => void
): Promise<void> {
  const blob = await fetchProtectedBlob(url, onProgress);
  const blobUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename || 'download';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  }
}
