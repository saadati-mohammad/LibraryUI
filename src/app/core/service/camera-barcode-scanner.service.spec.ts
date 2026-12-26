import type { IScannerControls } from '@zxing/browser';
import { CameraBarcodeScannerService, SQUARE_GUIDE_VIEWFINDER, acceptDecodedScan, computeGuideCropRect, waitForFirstFrame } from './camera-barcode-scanner.service';

describe('CameraBarcodeScannerService', () => {
  let service: CameraBarcodeScannerService;

  beforeEach(() => {
    service = new CameraBarcodeScannerService();
  });

  it('stops an active camera session and makes repeated stop calls safe', () => {
    const stop = vi.fn();
    (service as unknown as { controls: IScannerControls | null }).controls = { stop } as IScannerControls;

    service.stop();
    service.stop();

    expect(stop).toHaveBeenCalledOnce();
  });

  it('returns false when torch controls are unavailable', async () => {
    await expect(service.switchTorch(true)).resolves.toBe(false);
  });

  it('delegates torch changes to the active camera controls', async () => {
    const switchTorch = vi.fn().mockResolvedValue(undefined);
    (service as unknown as { controls: IScannerControls | null }).controls = {
      stop: vi.fn(), switchTorch,
    } as unknown as IScannerControls;

    await expect(service.switchTorch(true)).resolves.toBe(true);
    expect(switchTorch).toHaveBeenCalledWith(true);
  });
});

describe('waitForFirstFrame (row 53)', () => {
  it('resolves immediately when the video already has frame data', async () => {
    const video = { readyState: HTMLMediaElement.HAVE_CURRENT_DATA } as HTMLVideoElement;
    await expect(waitForFirstFrame(video)).resolves.toBeUndefined();
  });

  it('waits for the first frame event before resolving', async () => {
    const video = document.createElement('video');
    const pending = waitForFirstFrame(video, 5000);
    video.dispatchEvent(new Event('playing'));
    await expect(pending).resolves.toBeUndefined();
  });

  it('falls back after the safety timeout so startup can never hang', async () => {
    vi.useFakeTimers();
    try {
      const video = document.createElement('video');
      const pending = waitForFirstFrame(video, 3000);
      vi.advanceTimersByTime(3000);
      await expect(pending).resolves.toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('computeGuideCropRect (row 52)', () => {
  it('maps the on-screen guide onto a landscape frame after the 4:3 cover crop', () => {
    // 1920x1080 → cover crop to 4:3 keeps height and trims width to 1440 centered (x=240).
    const rect = computeGuideCropRect(1920, 1080);
    expect(rect.x).toBe(240 + Math.round(0.12 * 1440));
    expect(rect.y).toBe(Math.round(0.25 * 1080));
    expect(rect.w).toBe(Math.round(0.76 * 1440));
    expect(rect.h).toBe(Math.round(0.5 * 1080));
    // Fully inside the source frame.
    expect(rect.x + rect.w).toBeLessThanOrEqual(1920);
    expect(rect.y + rect.h).toBeLessThanOrEqual(1080);
  });

  it('keeps a portrait frame centred when the preview letterboxes to 4:3', () => {
    // 1080x1920 → cover crop to 4:3 keeps width (1080) and trims height to 810, centred (y=555).
    const rect = computeGuideCropRect(1080, 1920);
    expect(rect.x).toBe(Math.round(0.12 * 1080));
    expect(rect.y).toBe(555 + Math.round(0.25 * 810));
    expect(rect.y + rect.h).toBeLessThanOrEqual(1920);
  });

  it('never returns a degenerate crop even on tiny frames', () => {
    const rect = computeGuideCropRect(16, 12);
    expect(rect.w).toBeGreaterThanOrEqual(8);
    expect(rect.h).toBeGreaterThanOrEqual(8);
  });
});

describe('acceptDecodedScan (row 158)', () => {
  it('accepts a valid ISBN-13 and strips the EAN-5 addon', () => {
    expect(acceptDecodedScan('9780306406157', 'ean_13')).toBe('9780306406157');
    expect(acceptDecodedScan('978030640615750000', 'EAN_13')).toBe('9780306406157');
  });

  it('rejects an ISBN-13 with a bad check digit but passes Code128 payloads through', () => {
    expect(acceptDecodedScan('9780306406158', 'ean_13')).toBeNull();
    expect(acceptDecodedScan('9780306406158', 'code_128')).toBe('9780306406158');
    expect(acceptDecodedScan('ITEM-0042', 'data_matrix')).toBe('ITEM-0042');
    expect(acceptDecodedScan('  ', 'qr_code')).toBeNull();
    expect(acceptDecodedScan(null)).toBeNull();
  });

  it('keeps the square guide crop inside the frame', () => {
    const rect = computeGuideCropRect(1200, 900, SQUARE_GUIDE_VIEWFINDER);
    expect(rect.x + rect.w).toBeLessThanOrEqual(1200);
    expect(rect.y + rect.h).toBeLessThanOrEqual(900);
    expect(rect.w).toBeGreaterThan(0);
  });
});
