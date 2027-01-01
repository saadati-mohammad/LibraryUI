import {
  Component,
  ElementRef,
  forwardRef,
  inject,
  input,
  output,
  signal,
  viewChild,
  HostListener,
  OnDestroy,
  ChangeDetectionStrategy
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { FaIconComponent } from '../../../ui/icon/icon.component';
import { SelectComponent } from '../../../ui/select/select.component';
import {
  FileValidationRules,
  clampNumber,
  computeCropSourceRect,
  cropPanBounds,
  formatFileSize,
  readFileAsDataUrl,
  validateFile,
} from '../../util/file.util';

/**
 * Accessible, styled replacement for the raw `<input type="file">` control.
 *
 * Why this exists: the browser's native file control rendered differently in every
 * browser, exposed no type/size validation, showed no preview and could not be styled
 * or labelled consistently with the rest of this RTL Material app.
 *
 * Behaviour:
 *  * implements `ControlValueAccessor`, so `formControlName` binds to `File | null`
 *    (the control is `null` while nothing is selected or after a clear);
 *  * validates type and size client-side and renders a Persian error with `role="alert"`;
 *  * renders an image preview when `preview` is set (and the current value is an image);
 *  * supports click, Enter/Space, drag-and-drop and clipboard paste (row 108);
 *  * can fetch a file from a URL (`allowUrl`, optionally host-allowlisted);
 *  * offers an image cropper (`crop`) with aspect presets, drag-pan and zoom;
 *  * shows an owner-fed `progress` bar and the read progress while previewing;
 *  * announces the selected file name and size politely to screen readers.
 */
@Component({
  selector: 'app-file-picker',
  standalone: true,
  imports: [FaIconComponent, MatButtonModule, MatTooltipModule, SelectComponent],
  templateUrl: './file-picker.component.html',
  styleUrl: './file-picker.component.css',
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => FilePickerComponent),
      multi: true,
    },
  ],
})
export class FilePickerComponent implements ControlValueAccessor, OnDestroy {
  /** Visible field label. Also used as the accessible name of the drop zone. */
  readonly label = input('انتخاب فایل');
  /** id assigned to the underlying `<input type="file">`. */
  readonly inputId = input<string>('appFilePicker');
  /** `data-testid` for the underlying input, so end-to-end specs can target it directly. */
  readonly testId = input<string | null>(null);
  /** `aria-describedby` target rendered by the owner (hint paragraph id). */
  readonly describedBy = input<string | null>(null);
  readonly required = input(false);
  /** `accept` attribute for the native input (e.g. `image/*`). */
  readonly accept = input<string | undefined>(undefined);
  readonly rules = input<FileValidationRules>({});
  /** Renders an image preview of the selected file (or of the current URL). */
  readonly preview = input(false);
  /** Image already stored on the server; shown until the user selects or clears. */
  readonly currentPreviewUrl = input<string | null>(null);
  readonly buttonLabel = input('انتخاب فایل');
  readonly hint = input<string | null>(null);
  readonly disabled = input(false);
  /** Shows the «برش تصویر» action for image files (row 108). */
  readonly crop = input(false);
  /** Shows the fetch-from-URL row (row 108). */
  readonly allowUrl = input(false);
  /** When non-empty, URL fetches are limited to these hosts (or their subdomains). */
  readonly allowedUrlHosts = input<string[]>([]);
  /** Owner-fed upload progress 0–100; rendered as a progress bar when set. */
  readonly progress = input<number | null>(null);
  /** Row 61: show a «گرفتن عکس با وبکم» capture button (still photo → the normal file flow). */
  readonly camera = input(false);

  /** Emits the accepted `File` (or `null` when cleared) so owners can react. */
  readonly fileChange = output<File | null>();
  /** Emits the Persian validation message, or `null` when the picked file is valid. */
  readonly validationError = output<string | null>();

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly previewUrl = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly isDragging = signal(false);
  protected readonly isFocused = signal(false);
  protected readonly isDisabled = signal(false);
  protected readonly readingProgress = signal<number | null>(null);
  protected readonly urlText = signal('');
  protected readonly fetchingUrl = signal(false);
  protected readonly cropOpen = signal(false);
  protected readonly cameraOpen = signal(false);
  protected readonly cameraBusy = signal(false);
  private cameraStream: MediaStream | null = null;
  protected readonly cropSrc = signal<string | null>(null);
  protected readonly cropAspect = signal<'free' | '1:1' | '4:3' | '16:9'>('free');
  protected readonly cropZoom = signal(1);
  protected readonly cropPanX = signal(0);
  protected readonly cropPanY = signal(0);
  protected readonly cropNaturalW = signal(800);
  protected readonly cropNaturalH = signal(600);
  protected readonly frameW = signal(420);
  protected readonly frameH = signal(300);

  private cropDrag: { x: number; y: number; panX: number; panY: number } | null = null;

  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('fileInput');
  private readonly cameraVideoRef = viewChild<ElementRef<HTMLVideoElement>>('cameraVideo');
  private readonly frameRef = viewChild<ElementRef<HTMLDivElement>>('cropFrame');
  private readonly host = inject(ElementRef<HTMLElement>);

  private onChange: (value: File | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  // --- ControlValueAccessor -------------------------------------------------

  writeValue(value: File | null): void {
    const file = value instanceof File ? value : null;
    this.selectedFile.set(file);
    this.error.set(null);
    if (file && this.preview()) {
      void this.loadPreview(file);
    } else {
      this.previewUrl.set(null);
    }
  }

  registerOnChange(fn: (value: File | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.isDisabled.set(isDisabled);
  }

  // --- Template API ---------------------------------------------------------

  /** Size of the selected file, formatted for display; empty when nothing is picked. */
  protected selectedSize(): string {
    const file = this.selectedFile();
    return file ? formatFileSize(file.size) : '';
  }

  /** The image shown in the preview box: the freshly picked file wins over the stored one. */
  protected resolvedPreview(): string | null {
    return this.previewUrl() ?? this.currentPreviewUrl();
  }

  /** Effective progress-bar value: owner-fed upload progress wins over read progress. */
  protected effectiveProgress(): number | null {
    return this.progress() ?? this.readingProgress();
  }

  /** Row 108: pasting an image/file anywhere on the page drops it into the picker. */
  @HostListener('document:paste', ['$event'])
  protected onDocumentPaste(event: ClipboardEvent): void {
    if (!this.interactive()) return;
    const target = event.target as HTMLElement | null;
    // Never hijack pastes aimed at text fields or editable regions.
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    const file = event.clipboardData?.files?.[0];
    if (file) this.processFile(file);
  }

  protected onUrlInput(event: Event): void {
    this.urlText.set((event.target as HTMLInputElement).value);
  }

  /** Row 108: fetch a file from a user-supplied URL (https/http, optional host allowlist). */
  protected async fetchFromUrl(): Promise<void> {
    const text = this.urlText().trim();
    if (!text || this.fetchingUrl()) return;
    let url: URL;
    try {
      url = new URL(text);
    } catch {
      this.setFetchError('نشانی واردشده معتبر نیست.');
      return;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      this.setFetchError('فقط نشانی‌های http و https مجاز هستند.');
      return;
    }
    const hosts = this.allowedUrlHosts();
    if (hosts.length > 0 && !hosts.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`))) {
      this.setFetchError(`این دامنه مجاز نیست. دامنه‌های مجاز: ${hosts.join('، ')}`);
      return;
    }
    this.fetchingUrl.set(true);
    try {
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const file = new File([blob], this.fileNameFromUrl(url, blob.type), { type: blob.type });
      this.processFile(file);
    } catch {
      this.setFetchError('دریافت فایل از نشانی ناموفق بود. نشانی و دسترسی سرور را بررسی کنید.');
    } finally {
      this.fetchingUrl.set(false);
    }
  }

  private setFetchError(message: string): void {
    this.error.set(message);
    this.validationError.emit(message);
    this.onTouched();
  }

  private fileNameFromUrl(url: URL, mime: string): string {
    const base = decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() ?? '');
    if (base && base.includes('.')) return base;
    const extensionByMime: Record<string, string> = {
      'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif',
    };
    const extension = extensionByMime[mime] ?? 'bin';
    return (base || 'دانلودشده') + '.' + extension;
  }

  /** Whether the selected file can be cropped (image + crop enabled). */
  protected canCrop(): boolean {
    const file = this.selectedFile();
    return this.crop() && !!file && file.type.startsWith('image/');
  }

  protected async openCrop(): Promise<void> {
    const file = this.selectedFile();
    if (!file || !file.type.startsWith('image/')) return;
    const dataUrl = await readFileAsDataUrl(file);
    if (!dataUrl) return;
    this.cropSrc.set(dataUrl);
    this.cropZoom.set(1);
    this.cropPanX.set(0);
    this.cropPanY.set(0);
    const probe = new Image();
    await new Promise<void>(resolve => {
      probe.onload = () => resolve();
      probe.onerror = () => resolve();
      probe.src = dataUrl;
    });
    this.cropNaturalW.set(probe.naturalWidth || 800);
    this.cropNaturalH.set(probe.naturalHeight || 600);
    this.cropOpen.set(true);
    setTimeout(() => this.measureFrame(), 0);
  }

  private measureFrame(): void {
    const el = this.frameRef()?.nativeElement;
    if (el) {
      this.frameW.set(el.clientWidth || 420);
      this.frameH.set(el.clientHeight || 300);
    }
    this.clampCropPan();
  }

  protected cropAspectCss(): string {
    switch (this.cropAspect()) {
      case '1:1': return '1 / 1';
      case '4:3': return '4 / 3';
      case '16:9': return '16 / 9';
      default: return `${this.cropNaturalW()} / ${this.cropNaturalH()}`;
    }
  }

  protected onCropAspectChange(value: string): void {
    if (value !== 'free' && value !== '1:1' && value !== '4:3' && value !== '16:9') return;
    this.cropAspect.set(value);
    setTimeout(() => this.measureFrame(), 0);
  }

  protected onCropZoom(value: string): void {
    this.cropZoom.set(clampNumber(Number(value) / 100, 1, 3));
    this.clampCropPan();
  }

  private clampCropPan(): void {
    const bounds = cropPanBounds(this.frameW(), this.frameH(), this.cropNaturalW(), this.cropNaturalH(), this.cropZoom());
    this.cropPanX.set(clampNumber(this.cropPanX(), -bounds.maxX, bounds.maxX));
    this.cropPanY.set(clampNumber(this.cropPanY(), -bounds.maxY, bounds.maxY));
  }

  protected cropDisplayW(): number {
    const scale = Math.max(this.frameW() / this.cropNaturalW(), this.frameH() / this.cropNaturalH()) * this.cropZoom();
    return Math.round(this.cropNaturalW() * scale);
  }

  protected cropDisplayH(): number {
    const scale = Math.max(this.frameW() / this.cropNaturalW(), this.frameH() / this.cropNaturalH()) * this.cropZoom();
    return Math.round(this.cropNaturalH() * scale);
  }

  protected cropImgTransform(): string {
    return `translate(calc(-50% + ${this.cropPanX()}px), calc(-50% + ${this.cropPanY()}px))`;
  }

  protected onCropPointerDown(event: PointerEvent): void {
    this.cropDrag = { x: event.clientX, y: event.clientY, panX: this.cropPanX(), panY: this.cropPanY() };
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }

  protected onCropPointerMove(event: PointerEvent): void {
    if (!this.cropDrag) return;
    const bounds = cropPanBounds(this.frameW(), this.frameH(), this.cropNaturalW(), this.cropNaturalH(), this.cropZoom());
    this.cropPanX.set(clampNumber(this.cropDrag.panX + (event.clientX - this.cropDrag.x), -bounds.maxX, bounds.maxX));
    this.cropPanY.set(clampNumber(this.cropDrag.panY + (event.clientY - this.cropDrag.y), -bounds.maxY, bounds.maxY));
  }

  protected onCropPointerUp(): void {
    this.cropDrag = null;
  }

  protected async applyCrop(): Promise<void> {
    const img = this.host.nativeElement.querySelector('.crop-img') as HTMLImageElement | null;
    if (!img) return;
    const rect = computeCropSourceRect(
      this.frameW(), this.frameH(), this.cropNaturalW(), this.cropNaturalH(),
      this.cropZoom(), this.cropPanX(), this.cropPanY(),
    );
    if (rect.sw <= 0 || rect.sh <= 0) return;
    const maxDimension = 1600;
    const shrink = Math.min(1, maxDimension / Math.max(rect.sw, rect.sh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(rect.sw * shrink));
    canvas.height = Math.max(1, Math.round(rect.sh * shrink));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.cropOpen.set(false);
      this.setFetchError('برش تصویر در این مرورگر پشتیبانی نمی‌شود.');
      return;
    }
    ctx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) {
      this.cropOpen.set(false);
      this.setFetchError('ساخت تصویر برش‌خورده ناموفق بود.');
      return;
    }
    const base = (this.selectedFile()?.name ?? 'image').replace(/\.[^.]+$/, '');
    const cropped = new File([blob], `${base}-crop.jpg`, { type: 'image/jpeg' });
    this.cropOpen.set(false);
    this.processFile(cropped);
  }

  /** Whether the picker is interactive (not disabled by the form or the owner). */
  protected interactive(): boolean {
    return !this.disabled() && !this.isDisabled();
  }

  protected openPicker(): void {
    if (!this.interactive()) {
      return;
    }
    this.inputRef()?.nativeElement.click();
  }

  protected onZoneKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.openPicker();
    }
  }

  protected onInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.processFile(file);
    // Reset so picking the same file twice still fires `change`.
    input.value = '';
  }

  protected onDragOver(event: DragEvent): void {
    if (!this.interactive()) {
      return;
    }
    event.preventDefault();
    this.isDragging.set(true);
  }

  protected onDragLeave(): void {
    this.isDragging.set(false);
  }

  protected onDrop(event: DragEvent): void {
    if (!this.interactive()) {
      return;
    }
    event.preventDefault();
    this.isDragging.set(false);
    const file = event.dataTransfer?.files?.[0] ?? null;
    if (file) {
      this.processFile(file);
    }
  }

  ngOnDestroy(): void {
    this.stopCameraStream();
  }

  /** Row 61: opens the webcam preview; the capture then flows through processFile (crop included). */
  protected async startCamera(): Promise<void> {
    if (!this.interactive() || this.cameraBusy()) return;
    const devices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!devices?.getUserMedia) {
      this.error.set('مرورگر شما از دوربین پشتیبانی نمی‌کند یا صفحه روی بستر امن (HTTPS) باز نشده است.');
      this.validationError.emit('مرورگر شما از دوربین پشتیبانی نمی‌کند یا صفحه روی بستر امن (HTTPS) باز نشده است.');
      return;
    }
    this.cameraBusy.set(true);
    try {
      this.cameraStream = await devices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      this.cameraOpen.set(true);
      this.error.set(null);
      setTimeout(() => {
        const video = this.cameraVideoRef()?.nativeElement;
        if (video && this.cameraStream) {
          video.srcObject = this.cameraStream;
          void video.play().catch(() => undefined);
        }
      }, 0);
    } catch (e) {
      const name = e instanceof DOMException ? e.name : '';
      const message = name === 'NotAllowedError'
        ? 'دسترسی به دوربین داده نشد؛ اجازهٔ دوربین را در تنظیمات مرورگر فعال کنید.'
        : name === 'NotFoundError' || name === 'OverconstrainedError'
          ? 'دوربینی پیدا نشد؛ از اتصال وبکم مطمئن شوید.'
          : 'دوربین در دسترس نیست؛ برنامهٔ دیگری ممکن است از آن استفاده کند.';
      this.error.set(message);
      this.validationError.emit(message);
    } finally {
      this.cameraBusy.set(false);
    }
  }

  /** Row 61: freezes the current video frame into a JPEG File and hands it to the normal flow. */
  protected capturePhoto(): void {
    const video = this.cameraVideoRef()?.nativeElement;
    if (!video || !video.videoWidth || !video.videoHeight) {
      this.error.set('هنوز تصویری از دوربین آماده نیست؛ چند لحظه صبر کنید.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.error.set('ثبت عکس از دوربین در این مرورگر ممکن نشد.');
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
      if (!blob) {
        this.error.set('ثبت عکس از دوربین ممکن نشد؛ دوباره تلاش کنید.');
        return;
      }
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
      const file = new File([blob], `webcam-${stamp}.jpg`, { type: 'image/jpeg' });
      this.stopCamera();
      this.processFile(file);
    }, 'image/jpeg', 0.92);
  }

  protected stopCamera(): void {
    this.stopCameraStream();
    this.cameraOpen.set(false);
  }

  private stopCameraStream(): void {
    this.cameraStream?.getTracks().forEach(track => track.stop());
    this.cameraStream = null;
    const video = this.cameraVideoRef()?.nativeElement;
    if (video) video.srcObject = null;
  }

  /** Clears the selection and tells the owner (an update will send `null` = delete). */
  protected clear(): void {
    this.selectedFile.set(null);
    this.previewUrl.set(null);
    this.error.set(null);
    this.readingProgress.set(null);
    this.cropOpen.set(false);
    this.onChange(null);
    this.fileChange.emit(null);
    this.validationError.emit(null);
    this.onTouched();
  }

  // --- Internals ------------------------------------------------------------

  private processFile(file: File | null): void {
    if (!file) {
      return;
    }
    const invalid = validateFile(file, this.rules());
    if (invalid) {
      // Keep any previously selected file: a rejected pick must not destroy a good one.
      this.error.set(invalid.message);
      this.validationError.emit(invalid.message);
      this.onTouched();
      return;
    }

    this.selectedFile.set(file);
    this.error.set(null);
    this.validationError.emit(null);
    this.onChange(file);
    this.fileChange.emit(file);
    this.onTouched();

    if (this.preview()) {
      void this.loadPreview(file);
    }
  }

  private async loadPreview(file: File): Promise<void> {
    const dataUrl = await readFileAsDataUrl(file, percent => {
      if (this.selectedFile() === file) this.readingProgress.set(percent);
    });
    // Guard against a slower earlier read overwriting a newer selection.
    if (this.selectedFile() === file) {
      this.previewUrl.set(dataUrl);
      this.readingProgress.set(null);
    }
  }
}
