import type { IScannerControls } from '@zxing/browser';
import { CameraBarcodeScannerService, waitForFirstFrame } from './camera-barcode-scanner.service';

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
