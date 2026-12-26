import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { FilePickerComponent } from './file-picker.component';
import { IMAGE_FILE_RULES } from '../../util/file.util';

/** Host that binds the picker to a reactive control, the way both forms use it. */
@Component({
  imports: [FilePickerComponent, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <app-file-picker
      inputId="cover"
      [formControl]="control"
      [rules]="rules"
      [preview]="preview()"
      [crop]="crop()"
      [allowUrl]="allowUrl()"
      [allowedUrlHosts]="allowedHosts()"
      [progress]="progress()"
      [camera]="camera()"
      [currentPreviewUrl]="storedUrl()"
      (validationError)="lastError.set($event)"
      (fileChange)="lastFile.set($event)"
    ></app-file-picker>
  `,
})
class HostComponent {
  readonly control = new FormControl<File | null>(null);
  readonly rules = IMAGE_FILE_RULES;
  readonly preview = signal(true);
  readonly crop = signal(false);
  readonly allowUrl = signal(false);
  readonly allowedHosts = signal<string[]>([]);
  readonly progress = signal<number | null>(null);
  readonly camera = signal(false);
  readonly storedUrl = signal<string | null>(null);
  readonly lastError = signal<string | null>('unset');
  readonly lastFile = signal<File | null>(null);
}

/** Supplies the FileList surface consumed by the picker in the DOM emulator. */
function setFiles(input: HTMLInputElement, files: File[]): void {
  Object.defineProperty(input, 'files', {
    value: files as unknown as FileList,
    configurable: true,
  });
  input.dispatchEvent(new Event('change'));
}

describe('FilePickerComponent', () => {
  let hostFixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let input: HTMLInputElement;

  function hostElement(): HTMLElement {
    return hostFixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();

    hostFixture = TestBed.createComponent(HostComponent);
    host = hostFixture.componentInstance;
    hostFixture.detectChanges();
    input = hostElement().querySelector('input[type="file"]') as HTMLInputElement;
  });

  it('exposes the native input under the requested id with an accessible label', () => {
    expect(input).not.toBeNull();
    expect(input.id).toBe('cover');
    expect(hostElement().querySelector('.file-picker-label')?.textContent).toContain('انتخاب فایل');
  });

  it('accepts a valid image, writes it to the form control and announces the name', () => {
    const file = new File(['x'], 'cover.png', { type: 'image/png' });

    setFiles(input, [file]);
    hostFixture.detectChanges();

    expect(host.control.value).toBe(file);
    expect(host.lastFile()).toBe(file);
    expect(host.lastError()).toBeNull();
    expect(hostElement().textContent).toContain('cover.png');
    expect(hostElement().textContent).toContain('بایت');
  });

  it('rejects a non-image file with a Persian error and keeps the control clean', () => {
    setFiles(input, [new File(['x'], 'doc.pdf', { type: 'application/pdf' })]);
    hostFixture.detectChanges();

    expect(host.control.value).toBeNull();
    expect(host.lastError()).toContain('تصویری');
    expect(hostElement().querySelector('[role="alert"]')?.textContent).toContain('تصویری');
  });

  it('rejects an oversized image', () => {
    const big = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' });

    setFiles(input, [big]);
    hostFixture.detectChanges();

    expect(host.control.value).toBeNull();
    expect(host.lastError()).toContain('حجم فایل');
  });

  it('clears the selection to null so an update can signal deletion', () => {
    setFiles(input, [new File(['x'], 'cover.png', { type: 'image/png' })]);
    hostFixture.detectChanges();
    expect(host.control.value).not.toBeNull();

    const clear = hostElement().querySelector('.clear-button') as HTMLButtonElement;
    expect(clear).not.toBeNull();
    clear.click();
    hostFixture.detectChanges();

    expect(host.control.value).toBeNull();
    expect(host.lastFile()).toBeNull();
  });

  it('mirrors the tri-state value written by the form (File / null)', () => {
    const file = new File(['x'], 'cover.png', { type: 'image/png' });
    host.control.setValue(file);
    hostFixture.detectChanges();

    expect(hostElement().textContent).toContain('cover.png');

    host.control.setValue(null);
    hostFixture.detectChanges();

    expect(hostElement().textContent).not.toContain('cover.png');
  });

  it('shows the stored image as the preview until a new file replaces it', () => {
    host.storedUrl.set('https://example.test/cover.jpg');
    hostFixture.detectChanges();

    const image = hostElement().querySelector('.preview-image') as HTMLImageElement;
    expect(image?.getAttribute('src')).toBe('https://example.test/cover.jpg');
  });

  it('is a keyboard-operable drop zone', () => {
    const zone = hostElement().querySelector('.drop-zone') as HTMLElement;

    expect(zone.getAttribute('role')).toBe('button');
    expect(zone.getAttribute('tabindex')).toBe('0');
    expect(zone.getAttribute('aria-labelledby')).toContain('cover');
  });
  // ردیف ۱۰۸: paste، دریافت از URL، نوار پیشرفت و دکمهٔ برش.
  it('row 108: accepts a pasted file from the clipboard', () => {
    const file = new File(['img'], 'pasted.png', { type: 'image/png' });
    const event = new Event('paste');
    Object.defineProperty(event, 'clipboardData', { value: { files: [file] } });
    document.dispatchEvent(event);
    hostFixture.detectChanges();
    expect(host.lastFile()?.name).toBe('pasted.png');
  });

  it('row 108: does not hijack pastes aimed at text inputs', () => {
    const text = document.createElement('input');
    document.body.appendChild(text);
    const event = new Event('paste', { bubbles: true });
    Object.defineProperty(event, 'clipboardData', { value: { files: [new File(['x'], 'a.png', { type: 'image/png' })] } });
    text.dispatchEvent(event);
    hostFixture.detectChanges();
    expect(host.lastFile()).toBeNull();
    text.remove();
  });

  it('row 108: fetches a file from an allowed URL', async () => {
    host.allowUrl.set(true);
    host.allowedHosts.set(['cdn.example.com']);
    hostFixture.detectChanges();
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      blob: () => Promise.resolve(new Blob(['img'], { type: 'image/png' })),
    });
    vi.stubGlobal('fetch', fetchSpy);
    try {
      const urlInput = hostElement().querySelector<HTMLInputElement>('input[type="url"]')!;
      urlInput.value = 'https://cdn.example.com/covers/book.png';
      urlInput.dispatchEvent(new Event('input'));
      hostFixture.detectChanges();
      const button = [...hostElement().querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.includes('دریافت از نشانی'))!;
      button.click();
      await new Promise(resolve => setTimeout(resolve, 0));
      hostFixture.detectChanges();
      expect(fetchSpy).toHaveBeenCalledWith('https://cdn.example.com/covers/book.png');
      expect(host.lastFile()?.name).toBe('book.png');
      expect(host.lastFile()?.type).toBe('image/png');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('row 108: rejects URLs from non-allowlisted hosts without fetching', async () => {
    host.allowUrl.set(true);
    host.allowedHosts.set(['cdn.example.com']);
    hostFixture.detectChanges();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    try {
      const urlInput = hostElement().querySelector<HTMLInputElement>('input[type="url"]')!;
      urlInput.value = 'https://evil.example.net/x.png';
      urlInput.dispatchEvent(new Event('input'));
      hostFixture.detectChanges();
      const button = [...hostElement().querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.includes('دریافت از نشانی'))!;
      button.click();
      await new Promise(resolve => setTimeout(resolve, 0));
      hostFixture.detectChanges();
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(hostElement().querySelector('[role="alert"]')?.textContent).toContain('مجاز نیست');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('row 108: renders the owner-fed progress bar', () => {
    host.progress.set(64);
    hostFixture.detectChanges();
    const bar = hostElement().querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('64');
    expect(hostElement().querySelector('.progress-fill')?.getAttribute('style')).toContain('width: 64%');
  });

  it('row 108: shows the crop action only for image files when crop is enabled', () => {
    host.crop.set(true);
    hostFixture.detectChanges();
    expect(hostElement().querySelector('.crop-button')).toBeNull();
    setFiles(input, [new File(['img'], 'cover.jpg', { type: 'image/jpeg' })]);
    hostFixture.detectChanges();
    expect(hostElement().querySelector('.crop-button')?.textContent).toContain('برش تصویر');
  });

  it('row 61: shows the webcam button only when camera capture is enabled', async () => {
    hostFixture.componentInstance.camera.set(true);
    hostFixture.detectChanges();
    const button = [...hostElement().querySelectorAll('button')].find(b => b.textContent?.includes('گرفتن عکس با وبکم'));
    expect(button).toBeTruthy();

    hostFixture.componentInstance.camera.set(false);
    hostFixture.detectChanges();
    const hidden = [...hostElement().querySelectorAll('button')].some(b => b.textContent?.includes('گرفتن عکس با وبکم'));
    expect(hidden).toBe(false);
  });

  it('row 61: explains in Persian when the browser has no camera support', async () => {
    hostFixture.componentInstance.camera.set(true);
    hostFixture.detectChanges();
    const button = [...hostElement().querySelectorAll('button')].find(b => b.textContent?.includes('گرفتن عکس با وبکم'))!;
    button.click();
    await hostFixture.whenStable();
    hostFixture.detectChanges();
    expect(hostElement().querySelector('.file-picker-error')?.textContent).toContain('دوربین');
    expect(hostFixture.componentInstance.lastError()).toContain('دوربین');
  });
});
