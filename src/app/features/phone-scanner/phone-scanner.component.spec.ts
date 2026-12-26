import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CameraBarcodeScannerService } from '../../core/service/camera-barcode-scanner.service';
import { Subject } from 'rxjs';
import { PhoneBarcodeRelayService, ScannedBarcode } from '../../core/service/phone-barcode-relay.service';
import { PhoneScannerComponent } from './phone-scanner.component';

describe('phone scanner queue', () => {
  let fixture: ComponentFixture<PhoneScannerComponent>;
  let component: PhoneScannerComponent;
  let responses: Subject<ScannedBarcode>[];
  let submit: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    localStorage.clear(); responses = [];
    submit = vi.fn(() => { const response = new Subject<ScannedBarcode>(); responses.push(response); return response; });
    TestBed.configureTestingModule({ imports: [PhoneScannerComponent], providers: [{ provide: PhoneBarcodeRelayService, useValue: { submitRegisteredFromPhone: submit, submitFromPhone: submit } }] });
    fixture = TestBed.createComponent(PhoneScannerComponent); fixture.detectChanges();
    component = fixture.componentInstance; component.registeredDeviceId = 7; component.registeredDeviceToken = 'token';
    component.sessionId = 'session'; component.pairingToken = 'pair';
  });
  afterEach(() => { fixture.destroy(); localStorage.clear(); });
  it('row 54: pauses and resumes decoding without touching the preview', () => {
    // CameraBarcodeScannerService is provided by the component itself, so spy on
    // the instance the component under test actually uses.
    const scanner = (component as unknown as { cameraScanner: CameraBarcodeScannerService }).cameraScanner;
    const pause = vi.spyOn(scanner, 'pause').mockReturnValue(true);
    const resume = vi.spyOn(scanner, 'resume').mockReturnValue(true);
    component.cameraActive = true;
    fixture.detectChanges();
    component.toggleCameraPause();
    expect(pause).toHaveBeenCalled();
    expect(component.cameraPaused).toBe(true);
    component.toggleCameraPause();
    expect(resume).toHaveBeenCalled();
    expect(component.cameraPaused).toBe(false);
  });

  it('persists the in-flight scan and prevents concurrent retries', () => {
    component.submitBarcode('9780306406157', false);
    // scannerIdempotency is on: each queued scan persists its UUID submission id.
    expect(JSON.parse(localStorage.getItem('library.phone-scanner.queue.7')!)).toEqual([
      { barcode: '9780306406157', submissionId: expect.any(String) },
    ]);
    component.submitBarcode('', false); component.submitBarcode('', false);
    expect(submit).toHaveBeenCalledTimes(1);
    responses[0].next({ barcode: '9780306406157' } as ScannedBarcode);
    expect(JSON.parse(localStorage.getItem('library.phone-scanner.queue.7')!)).toEqual([]);
  });
  it('handles a revoked device even when browser storage is blocked', () => {
    component.submitBarcode('9780306406157', false);
    const remove = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked'); });
    try {
      responses[0].error({ status: 401 });
      expect(component.registeredDeviceId).toBeNull();
      expect(component.sending).toBe(false);
      expect(component.pendingBarcodes).toEqual(['9780306406157']);
      expect(component.statusMessage).toContain('دسترسی اسکنر لغو شده');
    } finally { remove.mockRestore(); }
  });
  it('keeps failed scans for a serialized retry', () => {
    component.submitBarcode('9780306406157', false);
    responses[0].error({ status: 500 });
    expect(component.pendingBarcodes).toEqual(['9780306406157']);
    component.submitBarcode('', false); component.submitBarcode('', false);
    expect(submit).toHaveBeenCalledTimes(2);
  });
});
