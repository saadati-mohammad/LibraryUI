import { Injectable } from '@angular/core';
import type { IScannerControls } from '@zxing/browser';
import type { DecodeHintType as DecodeHintKey } from '@zxing/library';
import { evaluateScan } from '../util/barcode.util';

/** Native BarcodeDetector formats (row 158), richest first; ZXing fallback mirrors this list. */
export const NATIVE_BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code', 'data_matrix'] as const;

export interface DetectedBarcodeLike { rawValue: string; format: string; }
interface NativeBarcodeDetectorLike { detect(source: HTMLCanvasElement): Promise<DetectedBarcodeLike[]>; }
interface NativeBarcodeDetectorConstructor {
  new (options: { formats: readonly string[] }): NativeBarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}
export interface GuideRect { x: number; y: number; w: number; h: number }

/** Square-ish guide for QR/DataMatrix pairing screens (row 158); keep in sync with `.vf-mask`. */
export const SQUARE_GUIDE_VIEWFINDER: GuideRect = { x: 0.2, y: 0.15, w: 0.6, h: 0.7 };

/**
 * Gate one decoded value through the shared scan evaluation (row 158):
 * ISBN/EAN-13 check digits must pass, EAN-5 addons are stripped, other
 * symbologies pass through. Returns null for rejected/empty frames.
 */
export function acceptDecodedScan(raw: string | null | undefined, format?: string | null): string | null {
  if (!raw) return null;
  const evaluated = evaluateScan(raw, format ?? undefined);
  return evaluated.accepted ? evaluated.value : null;
}

export interface CameraScanSession {
  devices: MediaDeviceInfo[];
  selectedDeviceId: string;
  torchSupported: boolean;
}

/** Owns browser camera lifecycle and decoding controls, separate from any particular form. */
@Injectable({ providedIn: 'root' })
export class CameraBarcodeScannerService {
  private controls: IScannerControls | null = null;
  private generation = 0;
  private frameRequest = 0;
  private decodeLoop: ((now: number) => void) | null = null;
  private paused = false;

  async start(
    video: HTMLVideoElement,
    preferredDeviceId: string,
    onFrame: (value: string | null) => void,
    options?: { guide?: GuideRect },
  ): Promise<CameraScanSession> {
    this.stop();
    const generation = this.generation;
    const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
      import('@zxing/browser'), import('@zxing/library'),
    ]);
    const hints = new Map<DecodeHintKey, unknown>();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF, BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX]);
    hints.set(DecodeHintType.TRY_HARDER, true);
    const reader = new BrowserMultiFormatReader(hints);
    const videoConstraints: MediaTrackConstraints = preferredDeviceId
      ? { deviceId: { exact: preferredDeviceId } }
      : { facingMode: { ideal: 'environment' } };

    // ردیف ۵۲ — stream را خودمان می‌گیریم تا هر فریم پیش از decode به اندازهٔ کادر
    // راهنما بریده شود و فقط محتوای داخل کادر خوانده شود.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: videoConstraints });
    if (generation !== this.generation) {
      stream.getTracks().forEach(track => track.stop());
      throw new DOMException('Camera startup was cancelled.', 'AbortError');
    }
    video.srcObject = stream;
    try { await video.play(); } catch { /* muted autoplay is allowed; a stalled play is surfaced below */ }
    // ردیف ۵۳ — نشانگر «در حال آماده‌سازی» تا اولین فریم واقعی ویدیو ادامه می‌یابد.
    await waitForFirstFrame(video);
    if (generation !== this.generation) {
      stream.getTracks().forEach(track => track.stop());
      throw new DOMException('Camera startup was cancelled.', 'AbortError');
    }

    // Row 158: prefer the native BarcodeDetector when the browser offers it
    // (fast, covers QR/DataMatrix); ZXing remains the fallback everywhere else.
    const DetectorCtor = (globalThis as unknown as { BarcodeDetector?: NativeBarcodeDetectorConstructor }).BarcodeDetector;
    const nativeDetector = await createNativeDetector(DetectorCtor);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    let lastDecodeAt = 0;
    // BarcodeDetector.detect() is asynchronous. Never mutate the shared canvas
    // while a previous detection is reading it, otherwise results can be stale.
    let nativeDecodeInFlight = false;
    let nativeDetectorDisabled = false;
    let nativeEmptyFrames = 0;
    this.paused = false;

    const decodeWithZxing = (): void => {
      try {
        const result = reader.decodeFromCanvas(canvas);
        if (generation !== this.generation) return;
        const text = result?.getText() ?? null;
        const formatName = result ? BarcodeFormat[result.getBarcodeFormat()] : null;
        onFrame(text ? acceptDecodedScan(text, formatName) : null);
      } catch {
        if (generation === this.generation) onFrame(null);
      }
    };

    const decodeLoop = (now: number): void => {
      if (generation !== this.generation || this.paused) return;
      this.frameRequest = requestAnimationFrame(decodeLoop);
      if (now - lastDecodeAt < DECODE_INTERVAL_MS) return;
      if (nativeDetector && !nativeDetectorDisabled && nativeDecodeInFlight) return;
      lastDecodeAt = now;
      if (!context || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth) return;
      const crop = computeGuideCropRect(video.videoWidth, video.videoHeight, options?.guide ?? GUIDE_VIEWFINDER);
      if (canvas.width !== crop.w || canvas.height !== crop.h) { canvas.width = crop.w; canvas.height = crop.h; }
      try {
        context.drawImage(video, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
        if (nativeDetector && !nativeDetectorDisabled) {
          nativeDecodeInFlight = true;
          void nativeDetector.detect(canvas).then(results => {
            if (generation !== this.generation) return;
            const accepted = (results ?? [])
              .map(hit => acceptDecodedScan(hit.rawValue, hit.format))
              .find((value): value is string => value !== null) ?? null;
            if (accepted) {
              nativeEmptyFrames = 0;
              onFrame(accepted);
              return;
            }

            // BarcodeDetector implementations rarely support every symbology.
            // Periodically let ZXing inspect empty/unsupported native frames so
            // Code39, ITF, QR and DataMatrix remain usable without doubling CPU
            // work on every camera frame.
            nativeEmptyFrames++;
            if (nativeEmptyFrames >= NATIVE_FALLBACK_EVERY_EMPTY_FRAMES) {
              nativeEmptyFrames = 0;
              decodeWithZxing();
            } else {
              onFrame(null);
            }
          }).catch(() => {
            if (generation !== this.generation) return;
            // Some browsers expose BarcodeDetector but reject real camera frames.
            // Fall back to the full ZXing format set rather than silently disabling scans.
            nativeDetectorDisabled = true;
            decodeWithZxing();
          }).finally(() => {
            nativeDecodeInFlight = false;
          });
        } else {
          decodeWithZxing();
        }
      } catch {
        if (generation === this.generation) onFrame(null);
      }
    };
    this.decodeLoop = decodeLoop;
    this.frameRequest = requestAnimationFrame(decodeLoop);

    const track = stream.getVideoTracks()[0];
    const capabilities = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
    const torchSupported = 'torch' in capabilities;
    const controls: IScannerControls = {
      stop: () => {
        cancelAnimationFrame(this.frameRequest);
        this.decodeLoop = null;
        stream.getTracks().forEach(mediaTrack => mediaTrack.stop());
        if (video.srcObject === stream) video.srcObject = null;
      },
      ...(torchSupported && track
        ? { switchTorch: async (enabled: boolean): Promise<void> => {
            const constraints = { advanced: [{ torch: enabled }] } as unknown as MediaTrackConstraints;
            await track.applyConstraints(constraints);
          } }
        : {}),
    };
    if (generation !== this.generation) {
      controls.stop();
      throw new DOMException('Camera startup was cancelled.', 'AbortError');
    }
    this.controls = controls;

    const [devices, activeDeviceId] = await Promise.all([
      BrowserMultiFormatReader.listVideoInputDevices().catch(() => []),
      Promise.resolve(track?.getSettings().deviceId),
    ]);
    if (generation !== this.generation) {
      controls.stop();
      throw new DOMException('Camera startup was cancelled.', 'AbortError');
    }
    return {
      devices,
      selectedDeviceId: activeDeviceId ?? preferredDeviceId,
      torchSupported: typeof this.controls.switchTorch === 'function',
    };
  }

  stop(): void {
    this.generation++;
    this.controls?.stop();
    this.controls = null;
    this.decodeLoop = null;
    this.paused = false;
  }

  /** ردیف ۵۴ — توقف موقت decode بدون قطع پیش‌نمایش دوربین. */
  pause(): boolean {
    if (!this.decodeLoop || this.paused) return false;
    this.paused = true;
    cancelAnimationFrame(this.frameRequest);
    return true;
  }

  /** ردیف ۵۴ — ادامهٔ اسکن پس از توقف موقت. */
  resume(): boolean {
    if (!this.decodeLoop || !this.paused) return false;
    this.paused = false;
    this.frameRequest = requestAnimationFrame(this.decodeLoop);
    return true;
  }

  async switchTorch(enabled: boolean): Promise<boolean> {
    if (!this.controls?.switchTorch) return false;
    await this.controls.switchTorch(enabled);
    return true;
  }
}

/**
 * Resolves once the video has current frame data (or when a frame event fires).
 * Exported for unit tests; a safety timeout keeps startup from hanging forever
 * when a browser attaches the stream but never reports `playing`.
 */
export function waitForFirstFrame(
  video: HTMLVideoElement,
  timeoutMs = 3000,
): Promise<void> {
  if (typeof video.readyState === 'number' && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const done = (): void => {
      clearTimeout(timer);
      video.removeEventListener('playing', done);
      video.removeEventListener('loadeddata', done);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    video.addEventListener('playing', done);
    video.addEventListener('loadeddata', done);
  });
}

/** Minimum gap between decode attempts — keep camera work bounded on low-end phones. */
const DECODE_INTERVAL_MS = 75;
/** Check less common formats with ZXing at least several times per second. */
const NATIVE_FALLBACK_EVERY_EMPTY_FRAMES = 4;

/**
 * BarcodeDetector is still unevenly implemented across browsers. Use it only
 * when the core library formats are supported and fall back to ZXing if setup
 * or runtime decoding fails.
 */
async function createNativeDetector(
  DetectorCtor?: NativeBarcodeDetectorConstructor,
): Promise<NativeBarcodeDetectorLike | null> {
  if (!DetectorCtor) return null;
  try {
    const supported = typeof DetectorCtor.getSupportedFormats === 'function'
      ? await DetectorCtor.getSupportedFormats()
      : [...NATIVE_BARCODE_FORMATS];
    const supportedSet = new Set(supported);
    const required = ['ean_13', 'ean_8', 'code_128'];
    if (!required.every(format => supportedSet.has(format))) return null;
    const formats = NATIVE_BARCODE_FORMATS.filter(format => supportedSet.has(format));
    return formats.length ? new DetectorCtor({ formats }) : null;
  } catch {
    return null;
  }
}

/**
 * The on-screen guide rectangle as fractions of the displayed (object-fit: cover)
 * preview. Keep these numbers in sync with the `.vf-mask` inset in the components.
 */
export const GUIDE_VIEWFINDER = { x: 0.12, y: 0.25, w: 0.76, h: 0.5 } as const;

/**
 * Source-pixel rectangle that matches the visible guide: first mirror the
 * 4:3 cover-crop the preview applies, then take the guide fractions of it.
 * Exported for unit tests (row 52).
 */
export function computeGuideCropRect(
  videoWidth: number,
  videoHeight: number,
  guide: { x: number; y: number; w: number; h: number } = GUIDE_VIEWFINDER,
): { x: number; y: number; w: number; h: number } {
  const targetRatio = 4 / 3;
  let sourceX = 0;
  let sourceY = 0;
  let sourceWidth = videoWidth;
  let sourceHeight = videoHeight;
  if (videoWidth / videoHeight > targetRatio) {
    sourceWidth = Math.round(videoHeight * targetRatio);
    sourceX = Math.round((videoWidth - sourceWidth) / 2);
  } else {
    sourceHeight = Math.round(videoWidth / targetRatio);
    sourceY = Math.round((videoHeight - sourceHeight) / 2);
  }
  return {
    x: sourceX + Math.round(guide.x * sourceWidth),
    y: sourceY + Math.round(guide.y * sourceHeight),
    w: Math.max(8, Math.round(guide.w * sourceWidth)),
    h: Math.max(8, Math.round(guide.h * sourceHeight)),
  };
}
