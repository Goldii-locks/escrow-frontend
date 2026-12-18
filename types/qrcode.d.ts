/**
 * Minimal typings for the `qrcode` package (no types are bundled upstream and
 * `@types/qrcode` is not a dependency). Only the synchronous `create` matrix
 * API used by `app/lib/jobQrCode.ts` is declared.
 */
declare module "qrcode" {
  export interface QrCodeModules {
    /** Modules per side (`17 + 4 × version`). */
    size: number;
    /** Row-major module bits (`1` = dark), length `size * size`. */
    data: Uint8Array;
  }

  export interface QrCodeResult {
    modules: QrCodeModules;
  }

  export function create(
    text: string,
    options?: { errorCorrectionLevel?: string }
  ): QrCodeResult;
}
