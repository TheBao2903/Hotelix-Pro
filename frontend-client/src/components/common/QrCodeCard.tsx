import React, { useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, Download, ExternalLink } from 'lucide-react';
import { useToast } from '@/context/ToastContext';

interface QrCodeCardProps {
  value: string;
  title?: string;
  subtitle?: string;
  codeText?: string;
  size?: number;
  downloadName?: string;
  showActions?: boolean;
  openHref?: string;
}

export const QrCodeCard: React.FC<QrCodeCardProps> = ({
  value,
  title,
  subtitle,
  codeText,
  size = 176,
  downloadName = 'hotelix-qr',
  showActions = true,
  openHref,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const { showToast } = useToast();

  const handleCopy = () => {
    navigator.clipboard?.writeText(value);
    showToast('Đã sao chép đường dẫn QR', 'info');
  };

  const handleDownloadPng = () => {
    const svg = wrapRef.current?.querySelector('svg');
    if (!svg) return;
    const serialized = new XMLSerializer().serializeToString(svg);
    const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const pad = 28;
      const canvas = document.createElement('canvas');
      canvas.width = size * 2 + pad * 2;
      canvas.height = size * 2 + pad * 2;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, pad, pad, size * 2, size * 2);
        const link = document.createElement('a');
        link.download = `${downloadName}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="rounded-xl border border-border-hairline bg-surface-card p-4 text-center space-y-3">
      {title && (
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-on-surface">{title}</p>
          {subtitle && <p className="text-xs text-on-surface-muted leading-relaxed">{subtitle}</p>}
        </div>
      )}

      <div
        ref={wrapRef}
        className="inline-flex items-center justify-center rounded-xl bg-white p-3 border border-border-hairline shadow-sm"
      >
        <QRCodeSVG value={value} size={size} level="M" fgColor="#1B3B32" bgColor="#FFFFFF" />
      </div>

      {codeText && (
        <p className="font-mono text-xs font-semibold text-primary tracking-wider">{codeText}</p>
      )}

      {showActions && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-border-hairline bg-surface text-xs font-semibold text-on-surface hover:border-primary/40 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Tải ảnh QR</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-border-hairline bg-surface text-xs font-semibold text-on-surface hover:border-primary/40 transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Sao chép link</span>
          </button>
          {openHref && (
            <a
              href={openHref}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-primary text-white text-xs font-semibold hover:bg-primary-hover transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Mở ngay</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
};
