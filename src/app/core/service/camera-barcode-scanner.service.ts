import { Injectable } from '@angular/core';
import type { IScannerControls } from '@zxing/browser';
import type { DecodeHintType as DecodeHintKey } from '@zxing/library';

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
  ): Promise<CameraScanSession> {
    this.stop();
    const generation = this.generation;
    const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
      import('@zxing/browser'), import('@zxing/library'),
    ]);
    const hints = new Map<DecodeHintKey, unknown>();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.UPC_A, BarcodeFormat.CODE_128]);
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

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    let lastDecodeAt = 0;
    this.paused = false;
    const decodeLoop = (now: number): void => {
      if (generation !== this.generation || this.paused) return;
      this.frameRequest = requestAnimationFrame(decodeLoop);
      if (now - lastDecodeAt < DECODE_INTERVAL_MS) return;
      lastDecodeAt = now;
      if (!context || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth) return;
      const crop = computeGuideCropRect(video.videoWidth, video.videoHeight);
      if (canvas.width !== crop.w || canvas.height !== crop.h) { canvas.width = crop.w; canvas.height = crop.h; }
      try {
        context.drawImage(video, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
        const result = reader.decodeFromCanvas(canvas);
        if (generation === this.generation) onFrame(result?.getText() ?? null);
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

/** Minimum gap between decode attempts — zxing is CPU-bound on low-end phones. */
const DECODE_INTERVAL_MS = 90;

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
