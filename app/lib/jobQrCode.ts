/**
 * jobQrCode — QR module generation for a job-page URL (#1119).
 *
 * Uses the `qrcode` package's synchronous `create` to get the raw module
 * matrix, generated entirely client-side: no external service ever receives
 * the URL. The dependency was already in the tree (transitively, via the
 * wallet stack) at 1.5.3; it is now a direct dependency so this import does
 * not rely on hoisting. Rendering (SVG) and PNG download in
 * `app/components/JobQrCode.tsx` both draw from this one matrix.
 */
import { create } from "qrcode";

export interface QrModules {
  /** Modules per side (`17 + 4 × version`). */
  size: number;
  /** Row-major module bits (`1` = dark), length `size * size`. */
  data: Uint8Array;
}

/** Quiet-zone width in modules around the symbol (QR spec minimum is 4). */
export const QR_QUIET_ZONE = 4;

/**
 * Builds the QR module matrix encoding `url` at error-correction level M.
 * Throws when the text is empty or too long for a QR symbol.
 */
export function buildJobQrModules(url: string): QrModules {
  const { modules } = create(url, { errorCorrectionLevel: "M" });
  return { size: modules.size, data: modules.data };
}

/**
 * SVG path (`d`) drawing every dark module as a 1×1 square, offset by the
 * quiet zone. One path keeps the rendered DOM small (hundreds of modules
 * would otherwise be hundreds of elements).
 */
export function qrModulesToSvgPath(modules: QrModules, quietZone: number = QR_QUIET_ZONE): string {
  const { size, data } = modules;
  const segments: string[] = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (data[row * size + col]) {
        segments.push(`M${col + quietZone} ${row + quietZone}h1v1h-1z`);
      }
    }
  }
  return segments.join("");
}
