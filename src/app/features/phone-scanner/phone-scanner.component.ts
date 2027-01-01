import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ChangeDetectorRef, Component, ElementRef, NgZone, OnDestroy, OnInit, PLATFORM_ID, ViewChild, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { PhoneBarcodeRelayService } from '../../core/service/phone-barcode-relay.service';
import { isValidIsbn, normalizeIsbn } from '../../core/util/isbn.util';
import { CameraBarcodeScannerService, SQUARE_GUIDE_VIEWFINDER } from '../../core/service/camera-barcode-scanner.service';
import { ScannerInputComponent } from '../../shared/component/scanner-input/scanner-input.component';

@Component({
  selector: 'app-phone-scanner',
  standalone: true,
  imports: [CommonModule, ScannerInputComponent],
  providers: [CameraBarcodeScannerService],
  template: `
    <main class="phone-page" dir="rtl" lang="fa">
      <section class="scanner-card" aria-labelledby="scannerTitle">
        <header class="brand"><span class="brand-mark" aria-hidden="true">▤</span><span>کتابخانه</span></header>
        <h1 id="scannerTitle">اسکنر همراه کتابخانه</h1>
        @if (!sessionId || !pairingToken) {
          <div class="notice" role="status">
            برای اتصال، از صفحهٔ افزودن کتاب در رایانه گزینهٔ «اتصال اسکنر گوشی» را بزنید و QR را با این گوشی اسکن کنید.
          </div>
          <p class="status" aria-live="polite">{{statusMessage}}</p>
          @if (registeredDeviceId !== null) { <button type="button" class="secondary" (click)="forgetRegisteredDevice()">فراموش‌کردن ثبت این گوشی</button> }
          <p class="muted">این صفحه را می‌توانید به صفحهٔ اصلی گوشی اضافه کنید؛ برای هر نوبت اسکن، اتصال تازه‌ای از رایانه بسازید.</p>
        } @else {
          <p class="connected" role="status">{{registeredDeviceId !== null ? 'گوشی ثبت‌شده و مجاز' : 'گوشی موقت'}} به فرم کتاب در رایانه وصل است. بارکد ISBN را اسکن کنید.</p>
          <div class="camera-frame" [class.zoomed]="cameraZoomed" [hidden]="!cameraActive && !cameraStarting">
            <video #video autoplay muted playsinline aria-label="نمای زندهٔ دوربین گوشی"></video>
            <div class="viewfinder" aria-hidden="true">
              <span class="vf-mask"></span>
              <span class="vf-corner vf-tl"></span>
              <span class="vf-corner vf-tr"></span>
              <span class="vf-corner vf-bl"></span>
              <span class="vf-corner vf-br"></span>
              <span class="vf-line"></span>
            </div>
            @if(cameraFlash){<div class="vf-flash" aria-hidden="true"></div>}
            @if(cameraStarting){<div class="camera-loading" role="status">در حال آماده‌سازی دوربین…</div>}
          </div>
          @if(cameraActive){<p class="muted">کادر راهنمای قرارگیری است؛ خواندن فقط از داخل کادر انجام می‌شود.</p>}
          @if (cameraActive && cameraDevices.length > 1) {
            <label class="camera-select" for="phoneCameraSelect">انتخاب دوربین
              <select id="phoneCameraSelect" [value]="selectedCameraId" (change)="selectCamera($any($event.target).value)">
                @for (camera of cameraDevices; track camera.deviceId) { <option [value]="camera.deviceId">{{camera.label || 'دوربین ' + ($index + 1)}}</option> }
              </select>
            </label>
          }
          @if (cameraActive && torchSupported) {
            <button type="button" class="secondary" [attr.aria-pressed]="torchEnabled" (click)="toggleTorch()">
              {{torchEnabled ? 'خاموش‌کردن چراغ‌قوه' : 'روشن‌کردن چراغ‌قوه'}}
            </button>
          }
          @if (cameraActive) {
            <!-- ردیف ۵۴ — توقف/ادامه و بزرگ‌نمایی کادر -->
            <button type="button" class="secondary" [attr.aria-pressed]="cameraPaused" (click)="toggleCameraPause()">
              {{cameraPaused ? 'ادامه اسکن' : 'توقف موقت'}}
            </button>
            <button type="button" class="secondary" [attr.aria-pressed]="cameraZoomed" (click)="toggleCameraZoom()">
              {{cameraZoomed ? 'برگردان اندازه' : 'بزرگ‌نمایی ۲×'}}
            </button>
          }
          <div class="actions">
            @if (!cameraActive && !cameraStarting) {
              <button type="button" class="primary" (click)="startCamera()">
                شروع اسکن با دوربین
              </button>
            } @else {
              <button type="button" class="secondary" (click)="stopCamera()">توقف دوربین</button>
            }
          </div>
          <label for="phoneBarcode">یا از اسکنر بلوتوثی/USB متصل به گوشی یا صفحه‌کلید استفاده کنید</label>
          <div class="manual-row">
            <app-scanner-input inputId="phoneBarcode" name="phoneBarcode"
              label="ورود ISBN با اسکنر متصل یا صفحه‌کلید" [value]="barcodeValue"
              (valueChange)="barcodeValue = $event"
              (scanDetected)="submitBarcode($event)"
              (scanRejected)="statusMessage = $event"
              (enterPressed)="submitBarcode()"
              placeholder="ISBN و سپس Enter" inputMode="numeric" direction="ltr"
              hint="ورود دستی با Enter یا اسکنر HID متصل به گوشی؛ اسکن دوربین از بخش بالاست."
              inputClass="phone-scanner-input" />
            <button type="button" class="primary" (click)="submitBarcode()" [disabled]="sending">
              {{sending ? 'در حال ارسال…' : pendingBarcodes.length ? 'ارسال دوبارهٔ صف (' + pendingBarcodes.length + ')' : 'ارسال'}}
            </button>
          </div>
          @if (pendingBarcodes.length) { <p class="status" role="status">{{pendingBarcodes.length}} بارکد در صف ارسال است.</p> }
          <p class="status" aria-live="polite" role="status">{{statusMessage}}</p>
        }
      </section>
      <p class="footer">اتصال رمزدار و موقت · اطلاعات کتاب فقط در فرم رایانه نمایش داده می‌شود</p>
    </main>
  `,
  styleUrl: './phone-scanner.component.css',
})
export class PhoneScannerComponent implements OnInit, OnDestroy {
  @ViewChild('video') private video?: ElementRef<HTMLVideoElement>;
  @ViewChild('barcodeInput') private barcodeInput?: ElementRef<HTMLInputElement>;

  private readonly platformId = inject(PLATFORM_ID);
  private readonly zone = inject(NgZone);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly relay = inject(PhoneBarcodeRelayService);
  private readonly cameraScanner = inject(CameraBarcodeScannerService);
  private cameraGeneration = 0;
  private lastSubmitted = '';
  private lastSubmittedAt = 0;
  sessionId = '';
  pairingToken = '';
  registeredDeviceId: number | null = null;
  registeredDeviceToken = '';
  barcodeValue = '';
  statusMessage = 'دوربین را روشن کنید یا بارکدخوان را به‌صورت صفحه‌کلید وصل کنید.';
  cameraStarting = false;
  cameraActive = false;
  cameraFlash = false;
  private cameraFlashTimer: ReturnType<typeof setTimeout> | null = null;
  cameraDevices: MediaDeviceInfo[] = [];
  selectedCameraId = '';
  torchSupported = false;
  torchEnabled = false;
  sending = false;
  readonly pendingBarcodes: string[] = [];
  // Parallel queue of per-scan UUIDs. They are persisted with each barcode when enabled.
  private readonly submissionIds: string[] = [];
  private readonly handleHashChange = (): void => this.readPairFromHash();

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    window.addEventListener('hashchange', this.handleHashChange);
    const device = new URLSearchParams(window.location.hash.slice(1)).get('device');
    const [deviceId, deviceToken] = device?.split('.', 2) ?? [];
    if (deviceId && /^\d+$/.test(deviceId) && deviceToken && deviceToken.length >= 40) {
      try {
        localStorage.setItem('library.phone-scanner.device', JSON.stringify({ id: Number(deviceId), token: deviceToken }));
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
        this.statusMessage = 'این گوشی به‌عنوان اسکنر ثبت شد. حالا QR اتصال موقت را از رایانه اسکن کنید.';
      } catch { this.statusMessage = 'ذخیره امن دستگاه در این مرورگر ممکن نیست؛ از اتصال موقت استفاده کنید.'; }
    }
    try {
      const saved = JSON.parse(localStorage.getItem('library.phone-scanner.device') ?? 'null') as { id?: number; token?: string } | null;
      if (saved && Number.isSafeInteger(saved.id) && typeof saved.token === 'string') {
        this.registeredDeviceId = saved.id!;
        this.registeredDeviceToken = saved.token;
      }
    } catch { /* Storage may be disabled by the browser; ephemeral QR pairing still works. */ }
    this.readPairFromHash();
  }

  private readPairFromHash(): void {
    const pair = new URLSearchParams(window.location.hash.slice(1)).get('pair');
    const [sessionId, pairingToken] = pair?.split('.', 2) ?? [];
    if (sessionId && pairingToken && /^[0-9a-f-]{36}$/i.test(sessionId) && pairingToken.length >= 40) {
      this.sessionId = sessionId;
      this.pairingToken = pairingToken;
      this.restoreRegisteredQueue();
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      this.changeDetector.detectChanges();
    }
  }

  ngOnDestroy(): void {
    if (isPlatformBrowser(this.platformId)) window.removeEventListener('hashchange', this.handleHashChange);
    this.stopCamera();
  }

  async startCamera(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || this.cameraStarting || this.cameraActive) return;
    if (!this.selectedCameraId) this.selectedCameraId = this.rememberedCamera() ?? '';
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.statusMessage = 'برای دوربین گوشی، برنامه باید از طریق HTTPS باز شود. اسکنر متصل و ورود دستی همچنان کار می‌کنند.';
      return;
    }
    this.cameraStarting = true;
    const generation = ++this.cameraGeneration;
    try {
      const video = this.video?.nativeElement;
      if (!video) throw new Error('Camera preview is unavailable');
      const session = await this.cameraScanner.start(video, this.selectedCameraId, value => {
        if (value && this.cameraActive && generation === this.cameraGeneration) {
          this.flashCameraSuccess();
          this.submitBarcode(value, false);
        }
      }, { guide: SQUARE_GUIDE_VIEWFINDER });
      if (generation !== this.cameraGeneration) return;
      this.cameraActive = true;
      this.cameraDevices = session.devices;
      this.selectedCameraId = session.selectedDeviceId;
      this.rememberCamera(session.selectedDeviceId);
      this.torchSupported = session.torchSupported;
      this.torchEnabled = false;
      this.statusMessage = 'دوربین فعال است؛ بارکد را در تصویر نگه دارید.';
      this.changeDetector.detectChanges();
    } catch (error) {
      if (generation !== this.cameraGeneration) return;
      this.cameraScanner.stop();
      this.cameraActive = false;
      const name = error instanceof Error ? error.name : '';
      this.statusMessage = name === 'NotAllowedError' || name === 'PermissionDeniedError'
        ? 'اجازهٔ دوربین داده نشد؛ تنظیمات مرورگر را بررسی کنید یا بارکد را دستی وارد کنید.'
        : name === 'NotFoundError' || name === 'DevicesNotFoundError'
        ? 'دوربینی پیدا نشد؛ از اسکنر متصل یا ورود دستی استفاده کنید.'
        : name === 'NotReadableError' || name === 'TrackStartError'
        ? 'دوربین در دسترس نیست؛ استفادهٔ برنامه‌های دیگر از دوربین را بررسی کنید.'
        : 'شروع دوربین ممکن نشد؛ از اسکنر متصل یا ورود دستی استفاده کنید.';
    } finally {
      if (generation === this.cameraGeneration) this.cameraStarting = false;
    }
  }

  /** ردیف ۵۱ — فلش سبز کوتاه روی کادر پس از خواندن موفق بارکد. */
  private flashCameraSuccess(): void {
    this.cameraFlash = true;
    if (this.cameraFlashTimer !== null) clearTimeout(this.cameraFlashTimer);
    this.cameraFlashTimer = setTimeout(() => {
      this.cameraFlash = false;
      this.cameraFlashTimer = null;
    }, 450);
    this.playScanFeedback();
  }

  // ===== ردیف ۵۴ — کنترل‌های اسکنر =====
  cameraPaused = false;
  cameraZoomed = false;
  private lastScanFeedbackAt = 0;

  toggleCameraPause(): void {
    if (this.cameraPaused) {
      if (this.cameraScanner.resume()) {
        this.cameraPaused = false;
        this.statusMessage = 'اسکن ادامه یافت؛ بارکد را در تصویر نگه دارید.';
      }
      return;
    }
    if (this.cameraScanner.pause()) {
      this.cameraPaused = true;
      this.statusMessage = 'اسکن متوقف شد؛ پیش‌نمایش زنده مانده است.';
    }
  }

  toggleCameraZoom(): void {
    this.cameraZoomed = !this.cameraZoomed;
  }

  rememberCamera(deviceId: string): void {
    if (!deviceId) return;
    try { localStorage.setItem('library.phone.camera', deviceId); } catch { /* storage may be blocked */ }
  }

  rememberedCamera(): string | null {
    try { return localStorage.getItem('library.phone.camera'); } catch { return null; }
  }

  private playScanFeedback(): void {
    const now = Date.now();
    if (now - this.lastScanFeedbackAt < 1500) return;
    this.lastScanFeedbackAt = now;
    try { navigator.vibrate?.(150); } catch { /* unsupported */ }
    try {
      const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      const context = new AudioCtor();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 1046;
      gain.gain.value = 0.06;
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.1);
      setTimeout(() => { void context.close(); }, 300);
    } catch { /* audio unavailable */ }
  }

  stopCamera(): void {
    this.cameraGeneration++;
    this.cameraScanner.stop();
    this.cameraStarting = false;
    this.cameraActive = false;
    this.cameraFlash = false;
    this.cameraPaused = false;
    this.torchEnabled = false;
  }

  async selectCamera(deviceId: string): Promise<void> {
    if (!deviceId || deviceId === this.selectedCameraId) return;
    this.selectedCameraId = deviceId;
    this.stopCamera();
    await this.startCamera();
  }

  async toggleTorch(): Promise<void> {
    if (!this.torchSupported) {
      this.statusMessage = 'چراغ‌قوه توسط این دوربین یا مرورگر پشتیبانی نمی‌شود.';
      return;
    }
    try {
      const desired = !this.torchEnabled;
      const supported = await this.cameraScanner.switchTorch(desired);
      this.torchEnabled = supported && desired;
      if (!supported) this.torchSupported = false;
    } catch {
      this.torchSupported = false;
      this.torchEnabled = false;
      this.statusMessage = 'کنترل چراغ‌قوه در این دستگاه در دسترس نیست.';
    }
    this.changeDetector.detectChanges();
  }

  forgetRegisteredDevice(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try { localStorage.removeItem('library.phone-scanner.device'); } catch { /* Storage may be disabled by browser policy. */ }
    this.clearRegisteredQueue();
    this.registeredDeviceId = null;
    this.registeredDeviceToken = '';
    this.statusMessage = 'ثبت این گوشی از این مرورگر پاک شد؛ برای ثبت دوباره QR مدیر را اسکن کنید.';
  }

  submitBarcode(rawValue = this.barcodeValue, refocusInput = true): void {
    if (!rawValue.trim() && this.pendingBarcodes.length > 0) {
      if (!this.sending) this.sendBarcode(this.pendingBarcodes[0], refocusInput);
      return;
    }
    const barcode = normalizeIsbn(rawValue);
    if (!isValidIsbn(barcode)) {
      this.statusMessage = 'بارکد ISBN معتبر نیست؛ بارکد کتاب را دوباره بخوانید.';
      return;
    }
    const now = Date.now();
    if (barcode === this.lastSubmitted && now - this.lastSubmittedAt < 1_200) return;
    if (this.pendingBarcodes.length >= 50) {
      this.statusMessage = 'صف اسکن پر است؛ پس از پایان ارسال دوباره اسکن کنید.';
      return;
    }
    const submissionId = environment.scannerIdempotency ? this.newSubmissionId() : '';
    if (environment.scannerIdempotency && !submissionId) {
      this.statusMessage = 'ساخت شناسهٔ امن برای ارسال ممکن نیست؛ مرورگر و اتصال امن را بررسی کنید.';
      return;
    }
    this.pendingBarcodes.push(barcode);
    this.submissionIds.push(submissionId);
    if (!this.persistRegisteredQueue() && environment.scannerIdempotency && this.registeredDeviceId !== null) {
      this.pendingBarcodes.pop();
      this.submissionIds.pop();
      this.statusMessage = 'ذخیرهٔ امن صف ممکن نیست؛ دسترسی ذخیره‌سازی مرورگر را بررسی کنید.';
      return;
    }
    this.barcodeValue = '';
    if (!this.sending) this.sendBarcode(this.pendingBarcodes[0], refocusInput);
    else {
      this.statusMessage = `${this.pendingBarcodes.length} بارکد در صف ارسال است.`;
      this.changeDetector.detectChanges();
    }
  }

  private sendBarcode(barcode: string, refocusInput: boolean): void {
    if (this.sending || this.pendingBarcodes[0] !== barcode) return;
    const submissionId = environment.scannerIdempotency ? this.submissionIds[0] : undefined;
    if (environment.scannerIdempotency && (!submissionId || !this.persistRegisteredQueue())) {
      this.statusMessage = 'ذخیرهٔ امن صف ممکن نیست؛ دسترسی ذخیره‌سازی مرورگر را بررسی کنید.';
      return;
    }
    const now = Date.now();
    this.sending = true;
    this.barcodeValue = '';
    this.lastSubmitted = barcode;
    this.lastSubmittedAt = now;
    const submission = this.registeredDeviceId !== null
      ? this.relay.submitRegisteredFromPhone(this.sessionId, this.pairingToken, barcode, this.registeredDeviceId, this.registeredDeviceToken, submissionId)
      : this.relay.submitFromPhone(this.sessionId, this.pairingToken, barcode, submissionId);
    submission.subscribe({
      next: scan => this.zone.run(() => {
          this.pendingBarcodes.shift();
          this.submissionIds.shift();
          this.persistRegisteredQueue();
          this.lastSubmittedAt = Date.now();
          this.statusMessage = `بارکد ${scan.barcode} به رایانه ارسال شد.`;
          this.sending = false;
          try { navigator.vibrate?.(45); } catch { /* Haptics are optional on unsupported devices. */ }
          this.changeDetector.detectChanges();
          if (refocusInput) setTimeout(() => this.barcodeInput?.nativeElement.focus(), 0);
          if (this.pendingBarcodes.length) setTimeout(() => this.submitBarcode('', false), 0);
        }),
      error: (error: { status?: number }) => this.zone.run(() => {
          this.persistRegisteredQueue();
          if (error.status === 401) {
            this.registeredDeviceId = null;
            this.registeredDeviceToken = '';
            try { localStorage.removeItem('library.phone-scanner.device'); } catch { /* Storage may be disabled by browser policy. */ }
          }
          this.statusMessage = error.status === 410
            ? 'اتصال منقضی شده؛ QR تازه‌ای از رایانه اسکن کنید.'
            : error.status === 401 ? 'دسترسی اسکنر لغو شده است؛ از مدیر بخواهید گوشی را دوباره ثبت کند.'
            : `ارسال انجام نشد؛ ${this.pendingBarcodes.length} بارکد در صف حفظ شد. اتصال را بررسی و ارسال دوباره را بزنید.`;
          this.sending = false;
          this.changeDetector.detectChanges();
        }),
    });
  }

  private restoreRegisteredQueue(): void {
    if (this.registeredDeviceId === null || this.pendingBarcodes.length) return;
    try {
      const saved = JSON.parse(localStorage.getItem(this.queueStorageKey()) ?? '[]') as unknown;
      if (Array.isArray(saved)) {
        for (const item of saved.slice(0, 50)) {
          const barcode = typeof item === 'string' ? item : item?.barcode;
          const oldId = typeof item === 'object' && item !== null ? item.submissionId : '';
          if (typeof barcode !== 'string' || !isValidIsbn(barcode)) continue;
          const id = typeof oldId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(oldId)
            ? oldId : environment.scannerIdempotency ? this.newSubmissionId() : '';
          this.pendingBarcodes.push(normalizeIsbn(barcode));
          this.submissionIds.push(id);
        }
      }
    } catch { /* Storage can be disabled or contain invalid JSON. */ }
  }

  private newSubmissionId(): string {
    try { return globalThis.crypto?.randomUUID?.() ?? ''; }
    catch { return ''; }
  }

  private persistRegisteredQueue(): boolean {
    if (this.registeredDeviceId === null) return true;
    try {
      const entries = environment.scannerIdempotency
        ? this.pendingBarcodes.map((barcode, index) => ({ barcode, submissionId: this.submissionIds[index] }))
        : this.pendingBarcodes;
      localStorage.setItem(this.queueStorageKey(), JSON.stringify(entries));
      return true;
    } catch { return false; }
  }

  private clearRegisteredQueue(): void {
    if (this.registeredDeviceId === null) return;
    try { localStorage.removeItem(this.queueStorageKey()); }
    catch { /* Storage may be disabled by browser policy. */ }
    this.pendingBarcodes.splice(0);
    this.submissionIds.splice(0);
  }

  private queueStorageKey(): string {
    return `library.phone-scanner.queue.${this.registeredDeviceId}`;
  }
}
