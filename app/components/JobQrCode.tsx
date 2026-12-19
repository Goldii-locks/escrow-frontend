"use client";

import { startTransition, useEffect, useState } from "react";
import {
  buildJobQrModules,
  qrModulesToSvgPath,
  QR_QUIET_ZONE,
  type QrModules,
} from "@/app/lib/jobQrCode";

/**
 * Renders a QR code for a job-page URL with a "Download PNG" button (#1119).
 *
 * The code is generated client-side only (in an effect after mount, so it is
 * never server-rendered) and no external service receives the URL. The URL
 * itself is shown as visible text below the code, which is also its
 * accessible text alternative. Integration into the public job page is a
 * separate step: render `<JobQrCode url={…} />` there once that page exists.
 */
export default function JobQrCode({ url }: { url: string }) {
  const [modules, setModules] = useState<QrModules | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!url) {
      startTransition(() => {
        setModules(null);
        setFailed(true);
      });
      return;
    }
    try {
      const next = buildJobQrModules(url);
      startTransition(() => {
        setModules(next);
        setFailed(false);
      });
    } catch {
      startTransition(() => {
        setModules(null);
        setFailed(true);
      });
    }
  }, [url]);

  const downloadPng = () => {
    if (!modules) return;
    try {
      const { size, data } = modules;
      const total = size + QR_QUIET_ZONE * 2;
      const modulePx = Math.max(8, Math.floor(512 / total));
      const canvas = document.createElement("canvas");
      canvas.width = total * modulePx;
      canvas.height = total * modulePx;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#000000";
      for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
          if (data[row * size + col]) {
            ctx.fillRect(
              (col + QR_QUIET_ZONE) * modulePx,
              (row + QR_QUIET_ZONE) * modulePx,
              modulePx,
              modulePx
            );
          }
        }
      }
      canvas.toBlob((blob) => {
        if (!blob) return;
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = "job-qr.png";
        link.click();
        URL.revokeObjectURL(objectUrl);
      }, "image/png");
    } catch {
      // Canvas is unavailable (e.g. some embedded webviews); the on-screen
      // code and URL text remain usable.
    }
  };

  return (
    <div className="flex flex-col items-start gap-3" data-testid="job-qr-code">
      {modules ? (
        <svg
          viewBox={`0 0 ${modules.size + QR_QUIET_ZONE * 2} ${modules.size + QR_QUIET_ZONE * 2}`}
          role="img"
          aria-label={`QR code for ${url}`}
          data-testid="job-qr-svg"
          className="w-full max-w-[240px] h-auto rounded-lg bg-white p-1"
        >
          <rect
            width={modules.size + QR_QUIET_ZONE * 2}
            height={modules.size + QR_QUIET_ZONE * 2}
            fill="#ffffff"
          />
          <path d={qrModulesToSvgPath(modules)} fill="#000000" />
        </svg>
      ) : failed ? (
        <p className="text-sm text-danger-soft" role="alert">
          Couldn&apos;t create a QR code for this link.
        </p>
      ) : (
        <p className="text-sm text-text-muted" role="status">
          Creating QR code…
        </p>
      )}

      <p className="text-xs text-text-muted break-all max-w-[320px]">
        <a
          href={url}
          className="underline underline-offset-2 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft rounded"
        >
          {url}
        </a>
      </p>

      <button
        type="button"
        onClick={downloadPng}
        disabled={!modules}
        data-testid="job-qr-download"
        className="text-xs px-3 py-1.5 rounded-lg border border-border-subtle bg-surface-field text-text-primary hover:bg-surface-card transition disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft"
      >
        Download PNG
      </button>
    </div>
  );
}
