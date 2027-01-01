import { Component, DestroyRef, inject, Input, OnDestroy, OnInit, PLATFORM_ID, ChangeDetectionStrategy } from '@angular/core';
import { TableColumn, ListComponent } from '../../shared/component/list/list.component';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormGroup } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ModalComponent } from '../../shared/component/modal/modal.component';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ToastService } from '../../core/service/toast.service';
import { FormDraftService } from '../../core/service/form-draft.service';
import { focusFirstInvalid } from '../../core/util/form-focus.util';
import { apiErrorMessage, applyApiFieldErrors } from '../../core/util/api-error.util';
import { type UnsavedChangesAware } from '../../core/guard/unsaved-changes.guard';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription, debounceTime } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PersonModel, PersonFilterModel } from '../../core/model/personModel';
import { PersonService } from '../../core/service/person.service';
import { MembershipPlanService, MembershipPlanOption } from '../../core/service/membership-plan.service';
import { ImageLoaderService } from '../../core/service/image-loader.service';
import { InputDeviceService } from '../../core/service/input-device.service';
import type { InputDeviceRuntimeProfile, InputFormPolicy } from '../../core/model/input-device.model';
import { isKeyboardWedgeAllowed, keyboardWedgeProfileFor } from '../../core/util/input-device-policy.util';
import { PaginatedResponse } from '../../core/model/paginated-response.model';
import { downloadUrl, EXCEL_FILE_RULES, IMAGE_FILE_RULES, storedImageToFile } from '../../shared/util/file.util';
import { formatFaNumber, normalizeFaInput, normalizePhone, toEnglishDigits } from '../../core/util/persian-text.util';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { DateInputComponent } from '../../shared/component/date-input/date-input.component';
import { currentTehranDateIso } from '../../core/util/date.util';
import { FilePickerComponent } from '../../shared/component/file-picker/file-picker.component';
import { PagedFilterPage } from '../../shared/component/paged-filter-page';
import { PersonFormFactory } from './person-form.factory';
import { FaIconComponent } from '../../ui/icon/icon.component';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { SelectComponent } from '../../ui/select/select.component';
import { ScannerInputComponent } from '../../shared/component/scanner-input/scanner-input.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { ExcelImportPreviewComponent } from '../../shared/component/excel-import-preview/excel-import-preview.component';

type PersonFilterKey = keyof PersonFilterModel;
interface PersonFilterChip {
  key: PersonFilterKey;
  label: string;
  value: string;
}

export enum FormOperation {
  ADD = 'ADD',
  UPDATE = 'UPDATE',
  VIEW = 'VIEW' // اضافه کردن حالت مشاهده
}

@Component({
  selector: 'app-person',
  standalone: true,
  imports: [FaIconComponent, InlineAlertComponent, 
    ReactiveFormsModule, CommonModule, MatFormFieldModule, SelectComponent,
    MatInputModule, MatButtonModule, MatTooltipModule,
    MatMenuModule, MatProgressSpinnerModule, MatExpansionModule, MatCheckboxModule,
    MatSlideToggleModule, MatCardModule, ListComponent, ModalComponent,
    DateInputComponent, FilePickerComponent, RouterLink, FormsModule, ScannerInputComponent, LoadingStateComponent, ExcelImportPreviewComponent,
  ],
  templateUrl: './person.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./person.component.css'],
})
export class PersonComponent extends PagedFilterPage<PersonModel> implements OnInit, OnDestroy, UnsavedChangesAware {
  @Input() isSlaveMode = false;

  tableTitle = 'لیست اعضا';
  columns: TableColumn[] = [];

  isPersonModalVisible = false;
  personForm: FormGroup;
  isSubmitting = false;
  personListError = '';
  /** Persian message emitted by the picture picker (type/size rejection). */
  fileError: string | null = null;
  currentPictureUrl: string | null = null;
  membershipPlans: MembershipPlanOption[] = [];
  membershipPlansLoading = false;
  membershipPlansError = '';

  /** Upper bound for the birth-date control. */
  readonly today = currentTehranDateIso();
  readonly imageRules = IMAGE_FILE_RULES;
  readonly excelRules = EXCEL_FILE_RULES;

  currentFormOperation: FormOperation = FormOperation.ADD;
  private currentEditingPersonId: number | null = null;
  /** Whether the record being edited has a stored picture (`hasPicture`). */
  hasStoredPicture = false;
  /** Set only when the operator cleared the picker of a member who had a picture. */
  private pictureRemovalArmed = false;
  private pictureRemovalSubscription?: Subscription;
  private personListSubscription?: Subscription;
  private personListRequestId = 0;
  private memberCardLookupSubscription?: Subscription;
  private memberCardLookupRequestId = 0;

  override pageSizeOptions: number[] = [5, 10, 25, 50, 100];
  /** Server sort from the list headers (rows 31/119); '' restores the id default. */
  private listSort = '';
  sortParam(): string { return this.listSort || 'id,desc'; }
  openAddPersonModal(): void { this.openPersonModal(this.FormOperationEnum.ADD); }
  onListSort(event: { sortKey: string; direction: 'asc' | 'desc' | '' }): void {
    this.listSort = event.direction ? `${event.sortKey},${event.direction}` : '';
    this.currentPage = 0;
    this.loadPersons();
  }

  personFiltersForm: FormGroup;
  filterPanelOpenState = false;

  isExcelImportModalVisible = false;
  isImporting = false;
  importError: string | null = null;
  importPreview: import('../../core/model/paginated-response.model').ExcelImportResult | null = null;
  readonly excelImportForm: FormGroup;

  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private personFormFactory = inject(PersonFormFactory);
  private personService = inject(PersonService);
  private readonly membershipPlanService = inject(MembershipPlanService);
  private readonly inputDevices = inject(InputDeviceService);
  memberCardInputPolicy: InputFormPolicy | null = null;

  get memberCardWedgeProfile(): InputDeviceRuntimeProfile | null {
    return keyboardWedgeProfileFor(this.memberCardInputPolicy);
  }

  get memberCardScannerAllowed(): boolean {
    const policy = this.memberCardInputPolicy;
    return isKeyboardWedgeAllowed(policy);
  }
  private imageLoader = inject(ImageLoaderService);
  private toast = inject(ToastService);
  private readonly formDrafts = inject(FormDraftService);
  private confirmation = inject(ConfirmationService);
  private platformId = inject(PLATFORM_ID);

  constructor() {
    super();
    this.personForm = this.personFormFactory.createEditorForm();
    this.personFiltersForm = this.personFormFactory.createFiltersForm();
    this.excelImportForm = this.personFormFactory.createImportForm();
    // Row 120: persist in-progress create drafts (see BookComponent).
    this.personForm.valueChanges.pipe(debounceTime(600), takeUntilDestroyed(this.destroyRef)).subscribe(value => {
      if (this.isPersonModalVisible && this.currentFormOperation === FormOperation.ADD && this.personForm.dirty) {
        this.formDrafts.save('person-add', value);
      }
    });
  }

  ngOnInit(): void {
    this.setupTableColumns();
    this.loadPersons();
    this.loadMembershipPlans();
    // Row 160: use the effective station/device profile for member-card HID scans.
    this.inputDevices.effectivePolicy('member-lookup')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: policy => { this.memberCardInputPolicy = policy; },
        error: () => { this.memberCardInputPolicy = null; },
      });

    // Row 62 and the command palette use the same one-shot create-member route contract.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      if (params.get('create') !== 'member' || this.isPersonModalVisible) return;
      this.openPersonModal(FormOperation.ADD);
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { create: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });

    this.watchFilters(this.personFiltersForm);
  }

  ngOnDestroy(): void {
    this.personListRequestId++;
    this.memberCardLookupRequestId++;
    this.personListSubscription?.unsubscribe();
    this.memberCardLookupSubscription?.unsubscribe();
    this.pictureRemovalSubscription?.unsubscribe();
    // Release the object URLs for every picture this page loaded.
    [...this.imageLoader.pictures.keys()].forEach((id) => this.imageLoader.forget('picture', id));
  }

  setupTableColumns(): void {
    this.columns = [
      {
        columnDef: 'profilePicture',
        header: 'عکس',
        isImageColumn: true,
        // The DTO never carried the bytes; the picture is served by
        // GET /api/person/{id}/picture and cached by `ImageLoaderService`. `hasPicture`
        // gates the request so a member without a photo costs no round trip.
        imageSrc: (element: PersonModel) =>
          element.hasPicture && element.id !== undefined
            ? this.imageLoader.getCached('picture', element.id)
            : null,
        defaultImage: './assets/pics/default-pic.png', // تصویر پیش‌فرض مخصوص پروفایل
        cell: (element: PersonModel) => `پروفایل ${element.firstName} ${element.lastName}` // برای متن alt
      },
      { columnDef: 'fullName', header: 'نام و نام خانوادگی', sortKey: 'lastName', cell: (el: PersonModel) => `${el.firstName} ${el.lastName}`, cellClass: () => 'emphasize' },
      { columnDef: 'nationalId', header: 'کد ملی', sortKey: 'nationalId', cell: (el: PersonModel) => el.nationalId || '---' },
      { columnDef: 'email', header: 'ایمیل', cell: (el: PersonModel) => el.email || '---' },
      { columnDef: 'phone', header: 'تلفن', cell: (el: PersonModel) => el.phone || '---' },
      { columnDef: 'membershipType', header: 'نوع عضویت', cell: (el: PersonModel) => el.membershipType || '---' },
      { columnDef: 'membershipPlanName', header: 'طرح عضویت', cell: (el: PersonModel) => el.membershipPlanName || 'بدون طرح اختصاصی' },
      { columnDef: 'active', header: 'وضعیت', cell: (el: PersonModel) => el.active ? 'فعال' : 'غیرفعال', badgeClass: (el: PersonModel) => el.active ? 'status-badge status-active' : 'status-badge status-inactive' }
    ];
  }

  formatPlanNumber(value: number): string { return formatFaNumber(value); }

  get selectedMembershipPlan(): MembershipPlanOption | null {
    if (this.membershipPlansLoading || this.membershipPlansError) return null;
    const currentId = this.personForm?.get('membershipPlanId')?.value as number | null | undefined;
    if (currentId == null) return null;
    return this.membershipPlans.find(plan => plan.id === currentId) ?? null;
  }

  get currentPlanIsUnlisted(): boolean {
    if (this.membershipPlansLoading || this.membershipPlansError) return false;
    const currentId = this.personForm?.get('membershipPlanId')?.value as number | null | undefined;
    return currentId != null && !this.membershipPlans.some(plan => plan.id === currentId);
  }

  loadMembershipPlans(): void {
    if (this.membershipPlansLoading) return;
    this.membershipPlansLoading = true;
    this.membershipPlansError = '';
    this.membershipPlanService.listForAssignment().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: plans => { this.membershipPlans = plans; this.membershipPlansLoading = false; },
      error: error => { this.membershipPlansLoading = false; this.membershipPlansError = 'فهرست طرح‌های عضویت دریافت نشد؛ اتصال یا دسترسی را بررسی کنید.'; console.error('Membership plan lookup failed:', error); },
    });
  }

  loadPersons(): void {
    const requestId = ++this.personListRequestId;
    this.personListSubscription?.unsubscribe();
    this.personListError = '';
    this.isLoadingTable = true;
    const filters: PersonFilterModel = { ...this.personFiltersForm.value };
    // Row 125: Arabic-script variants and Persian digits never reach the API.
    if (filters.firstName) filters.firstName = normalizeFaInput(filters.firstName);
    if (filters.lastName) filters.lastName = normalizeFaInput(filters.lastName);
    if (filters.email) filters.email = normalizeFaInput(filters.email).toLowerCase();
    if (filters.phone) filters.phone = normalizePhone(filters.phone);
    if (filters.nationalId) filters.nationalId = toEnglishDigits(filters.nationalId).replace(/\D/g, '');
    if (filters.address) filters.address = normalizeFaInput(filters.address);

    this.personListSubscription = this.personService.getPersonList(filters, this.currentPage, this.pageSize, this.sortParam())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response: PaginatedResponse<PersonModel>) => {
          if (requestId !== this.personListRequestId) return;
          this.personListSubscription = undefined;
          this.personListError = '';
          this.data = response.content;
          this.totalElements = response.totalElements;
          this.isLoadingTable = false;
          // Pictures are not part of the DTO: fetch the ones this page actually has.
          this.imageLoader.preloadPictures(
            this.data.filter((person) => person.hasPicture && person.id !== undefined).map((person) => person.id as number),
          );
        },
        error: (err) => {
          if (requestId !== this.personListRequestId) return;
          this.personListSubscription = undefined;
          console.error('Error loading persons:', err);
          this.personListError = apiErrorMessage(err, 'فهرست اعضا دریافت نشد؛ اتصال یا دسترسی را بررسی کنید.');
          this.isLoadingTable = false;
        }
      });
  }

  dismissPersonListError(): void { this.personListError = ''; }

  protected override reloadPage(): void { this.loadPersons(); }

  memberCardScanValue = '';
  memberCardScanMessage = '';

  /** Row 160 — member-card scan (national code encoded on the card) via the HID wedge profile. */
  onMemberCardScan(code: string): void {
    this.memberCardScanValue = code;
    this.scanMemberCard(code);
  }

  scanMemberCard(code: string = this.memberCardScanValue): void {
    const requestId = ++this.memberCardLookupRequestId;
    this.memberCardLookupSubscription?.unsubscribe();
    this.memberCardLookupSubscription = undefined;
    const nationalId = toEnglishDigits(code).replace(/\D/g, '');
    if (!/^\d{10}$/.test(nationalId)) {
      this.memberCardScanMessage = 'کد ملی روی کارت باید ۱۰ رقم باشد.';
      return;
    }
    this.memberCardScanMessage = '';
    this.memberCardLookupSubscription = this.personService.getPersonList({ active: true, nationalId }, 0, 5)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        if (requestId !== this.memberCardLookupRequestId) return;
        this.memberCardLookupSubscription = undefined;
        const matches = (result.content ?? []).filter(person => toEnglishDigits(person.nationalId ?? '').replace(/\D/g, '') === nationalId);
        if (matches.length === 1 && matches[0].id != null) {
          void this.router.navigate(['/person', matches[0].id, 'summary']);
        } else {
          this.memberCardScanMessage = matches.length > 1 ? 'چند عضو با این کد ملی پیدا شد؛ از فهرست انتخاب کنید.' : 'عضوی با این کد ملی پیدا نشد.';
        }
      },
      error: () => {
        if (requestId !== this.memberCardLookupRequestId) return;
        this.memberCardLookupSubscription = undefined;
        this.memberCardScanMessage = 'جست‌وجوی کارت عضو انجام نشد. دوباره تلاش کنید.';
      },
    });
  }

  /** Active server filters remain visible even when the advanced panel is collapsed. */
  get activeFilterChips(): PersonFilterChip[] {
    const values = this.personFiltersForm.getRawValue() as PersonFilterModel;
    const definitions: Array<{ key: PersonFilterKey; label: string }> = [
      { key: 'firstName', label: 'نام' },
      { key: 'lastName', label: 'نام خانوادگی' },
      { key: 'nationalId', label: 'کد ملی' },
      { key: 'email', label: 'ایمیل' },
      { key: 'phone', label: 'تلفن' },
      { key: 'membershipType', label: 'نوع عضویت' },
      { key: 'address', label: 'نشانی' },
      { key: 'membershipDateFrom', label: 'عضویت از' },
      { key: 'membershipDateTo', label: 'عضویت تا' },
    ];
    const chips = definitions.flatMap(({ key, label }) => {
      const raw = values[key];
      const value = typeof raw === 'string' ? raw.trim() : '';
      return value ? [{ key, label, value }] : [];
    });

    if (values.active === false) chips.push({ key: 'active', label: 'وضعیت', value: 'غیرفعال' });
    else if (values.active === null) chips.push({ key: 'active', label: 'وضعیت', value: 'همه' });
    return chips;
  }

  removeFilter(key: PersonFilterKey): void {
    const control = this.personFiltersForm.get(key);
    if (!control) return;
    control.setValue(key === 'active' ? true : '', { emitEvent: false });
    control.markAsPristine();
    control.markAsUntouched();
    this.personFiltersForm.updateValueAndValidity({ emitEvent: false });
    this.applyFilters();
  }

  applyFilters(): void {
    if (this.personFiltersForm.invalid) {
      this.personFiltersForm.markAllAsTouched();
      return;
    }
    this.resetPageAndReload();
    this.filterPanelOpenState = false;
  }

  resetFilters(): void {
    this.personFiltersForm.reset({ active: true });
    this.resetPageAndReload();
  }

  openPersonModal(operation: FormOperation, person?: PersonModel): void {
    this.personForm.enable();
    this.currentFormOperation = operation;
    this.personForm.reset({ active: true, profilePicture: null });
    if (operation === FormOperation.ADD) {
      const draft = this.formDrafts.load<Record<string, unknown>>('person-add');
      if (draft) {
        this.personForm.patchValue(draft);
        this.toast.info('پیش‌نویس ذخیره‌شدهٔ فرم بازیابی شد.');
      }
    }
    this.resetFileState();

    if ((operation === FormOperation.UPDATE || operation === FormOperation.VIEW) && person) {
      this.currentEditingPersonId = person.id ?? null;
      const { profilePicture, ...personDetails } = person;
      this.personForm.patchValue(personDetails);
      // Pre-fill the picker only when the API handed back a real File or decodable base64.
      // A plain URL cannot be rebuilt into a File, and treating that failure as "cleared"
      // is exactly the bug that silently deleted members' pictures.
      this.personForm.patchValue({ profilePicture: this.pictureToFile(profilePicture) });

      // The authoritative "this record has a picture" signal is the DTO flag (the bytes
      // are deliberately not serialised).
      this.hasStoredPicture = person.hasPicture === true || profilePicture != null;

      if (profilePicture) {
        try {
          // اگر رشته است
          if (typeof profilePicture === 'string') {
            const isBase64 = profilePicture.startsWith('data:image') || profilePicture.length > 100;
            this.currentPictureUrl = isBase64
              ? profilePicture.startsWith('data:image')
                ? profilePicture
                : `data:image/jpeg;base64,${profilePicture}`
              : profilePicture; // URL ساده

            // اگر آرایه بایت است
          } else if (Array.isArray(profilePicture) || profilePicture instanceof Uint8Array) {
            const byteArray = new Uint8Array(profilePicture as ArrayLike<number>);
            const blob = new Blob([byteArray], { type: 'image/jpeg' });
            const reader = new FileReader();

            reader.onload = () => {
              this.currentPictureUrl = reader.result as string;
            };

            reader.readAsDataURL(blob);
          }

        } catch (error) {
          console.error('❌ خطا در تبدیل عکس پروفایل:', error);
          this.currentPictureUrl = null;
        }
      }
      if (operation === FormOperation.VIEW) {
        this.personForm.disable();
      }
    }

    // Track removal from the form control: armed only when the operator cleared the picker
    // of a member who HAS a stored picture. Merely opening the modal never arms a deletion.
    this.pictureRemovalArmed = false;
    this.pictureRemovalSubscription?.unsubscribe();
    this.pictureRemovalSubscription = this.personForm
      .get('profilePicture')!
      .valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.pictureRemovalArmed = this.hasStoredPicture && value === null;
      });

    this.isPersonModalVisible = true;
  }

  /**
   * URL for the stored-picture preview in the modal: the fetched object URL, or a legacy
   * inline URL/base64 value. Hidden while a removal is pending or a new file is selected
   * (the picker previews that one itself).
   */
  get picturePreviewUrl(): string | null {
    if (this.pictureRemovalArmed || this.personForm?.get('profilePicture')?.value instanceof File) {
      return null;
    }
    const id = this.currentEditingPersonId;
    const fromLoader = id !== null && this.hasStoredPicture
      ? this.imageLoader.getCached('picture', id)
      : null;
    return fromLoader ?? this.currentPictureUrl;
  }

  /**
   * Rebuilds the editable `File` for a stored picture, or null when there is none.
   *
   * A `File` is returned as-is; a `data:` URL / bare base64 blob is decoded; a plain URL
   * yields null. Null here means "nothing to pre-fill", **not** "delete the picture" —
   * removal is only ever armed by an explicit clear (see {@link shouldRemovePicture}).
   */
  private pictureToFile(picture: PersonModel['profilePicture']): File | null {
    return storedImageToFile(picture, 'profile.jpg');
  }

  /** Row 120: leaving the page with unsaved modal edits prompts via the route guard. */
  hasUnsavedChanges(): boolean {
    return this.isPersonModalVisible && this.personForm.dirty;
  }

  onPersonModalClose(): void {
    this.isPersonModalVisible = false;
  }

  onPersonSubmit(): void {
    if (this.personForm.invalid) {
      this.personForm.markAllAsTouched();
      if (isPlatformBrowser(this.platformId)) {
        // Row 120: land on the first problem instead of only toasting about it.
        focusFirstInvalid(document.querySelector('app-modal') ?? document);
        this.toast.show('لطفاً تمامی فیلدهای ضروری را به درستی پر کنید.', { duration: 3000 });
      }
      return;
    }

    this.isSubmitting = true;

    // Strip the file control from the JSON DTO; the binary (or its deletion) travels in
    // the multipart part / the entity's explicit `profilePicture: null`.
    const rawFormValue = this.personForm.getRawValue() as PersonModel & { profilePicture: File | null };
    const { profilePicture, ...personFields } = rawFormValue;
    const personData: PersonModel = {
      ...personFields,
      firstName: normalizeFaInput(personFields.firstName ?? '').trim(),
      lastName: normalizeFaInput(personFields.lastName ?? '').trim(),
      nationalId: toEnglishDigits(personFields.nationalId ?? '').replace(/\D/g, ''),
      phone: personFields.phone ? normalizePhone(personFields.phone) : personFields.phone,
      address: personFields.address ? normalizeFaInput(personFields.address).trim() : personFields.address,
      // `''` is not a valid LocalDate; the API expects null/absent for "no date".
      birthDate: personFields.birthDate || null,
      membershipPlanSpecified: true,
    };

    let pictureToSend: File | null | undefined = undefined;
    if (this.shouldRemovePicture) {
      pictureToSend = null;
    } else if (profilePicture instanceof File) {
      pictureToSend = profilePicture;
    }

    const serviceCall = this.currentFormOperation === FormOperation.ADD
      ? this.personService.addPerson(personData, pictureToSend ?? undefined)
      : this.personService.updatePerson(this.currentEditingPersonId!, personData, pictureToSend);

    const successMessage = this.currentFormOperation === FormOperation.ADD ? 'عضو با موفقیت اضافه شد!' : 'عضو با موفقیت بروزرسانی شد!';

    serviceCall.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (isPlatformBrowser(this.platformId)) {
          this.toast.show(successMessage, { duration: 3000 });
        }
        // The stored bytes changed (or were deleted): drop the cached object URL so the
        // list re-reads instead of showing a stale picture.
        if (this.currentFormOperation === FormOperation.ADD) this.formDrafts.clear('person-add');
        this.imageLoader.forget('picture', this.currentEditingPersonId);
        this.isSubmitting = false;
        this.isPersonModalVisible = false;
        this.loadPersons();
      },
      error: (error) => {
        console.error('Error submitting person:', error);
        const hasFieldErrors = applyApiFieldErrors(this.personForm, error);
        if (hasFieldErrors && isPlatformBrowser(this.platformId)) {
          focusFirstInvalid(document.querySelector('app-modal') ?? document);
        }
        const backendError = apiErrorMessage(error, 'ثبت اطلاعات عضو انجام نشد.');
        if (isPlatformBrowser(this.platformId)) {
          this.toast.show(`خطا: ${backendError} لطفاً دوباره تلاش کنید.`, { duration: 5000 });
        }
        this.isSubmitting = false;
      }
    });
  }

  /** Mirrors the picker's validation message (the picker does the type/size check). */
  onPictureValidationError(message: string | null): void {
    this.fileError = message;
  }

  /** A newly selected picture cancels any pending removal. */
  onPictureFileChange(): void {
    this.fileError = null;
  }

  /**
   * True only while the operator has actually cleared the picture of a member who had
   * one.
   *
   * This used to be a plain flag that `openPersonModal` set through `resetFileState()`,
   * so **opening the edit modal and saving silently deleted the member's picture**. It is
   * now derived from the form control, so merely opening the modal can never arm removal.
   */
  get shouldRemovePicture(): boolean {
    return (
      this.currentFormOperation === FormOperation.UPDATE &&
      this.currentEditingPersonId !== null &&
      this.pictureRemovalArmed
    );
  }

  private resetFileState(): void {
    this.currentPictureUrl = null;
    this.fileError = null;
    this.hasStoredPicture = false;
  }

  async deactivatePerson(person: PersonModel): Promise<void> {
    if (!person.id) return;
    const confirmed = await this.confirmation.confirm({
      title: 'غیرفعال‌سازی عضو',
      message: `آیا از غیرفعال سازی عضو "${person.firstName} ${person.lastName}" مطمئن هستید؟`,
      confirmLabel: 'غیرفعال‌سازی',
    });
    if (!confirmed) {
      return;
    }
    this.personService.deactivatePerson(person.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.toast.show(`عضو "${person.firstName} ${person.lastName}" با موفقیت غیرفعال شد.`, { duration: 3000 });
        this.loadPersons();
      },
      error: (err) => {
        const backendError = apiErrorMessage(err, 'غیرفعال‌سازی عضو انجام نشد.');
        this.toast.show(backendError, { duration: 5000 });
        console.error(err);
      }
    });
  }

  private previewedFile: File | null = null;
  private importRequestVersion = 0;

  // --- Excel Import Methods ---
  openExcelImportModal(): void {
    this.isExcelImportModalVisible = true;
    this.excelImportForm.reset({ excelFile: null });
    this.importError = null;
    this.isImporting = false;
    this.importPreview = null;
    this.previewedFile = null;
    this.importRequestVersion++;
  }

  onExcelImportModalClose(): void {
    this.isExcelImportModalVisible = false;
    this.importPreview = null;
    this.previewedFile = null;
    this.importRequestVersion++;
  }

  /** Excel picker validation message (wrong extension or too large). */
  onExcelValidationError(message: string | null): void {
    this.importRequestVersion++;
    this.isImporting = false;
    this.previewedFile = null;
    this.importPreview = null;
    this.importError = message;
  }

  get excelPreviewExpired(): boolean {
    const expiresAt = this.importPreview?.expiresAt;
    if (!expiresAt) return false;
    const timestamp = Date.parse(expiresAt);
    return Number.isFinite(timestamp) && timestamp <= Date.now();
  }

  get excelPreviewCanCommit(): boolean {
    return !!this.importPreview?.previewToken
      && (this.importPreview.eligible ?? 0) > 0
      && !this.excelPreviewExpired;
  }

  onExcelImportSubmit(): void {
    const excelFile = this.excelImportForm.get('excelFile')?.value as File | null;
    if (!excelFile) {
      this.importError = 'لطفاً ابتدا یک فایل را انتخاب کنید.';
      return;
    }
    if (this.isImporting) return;
    const confirming = this.importPreview !== null && this.previewedFile === excelFile;
    if (confirming && this.excelPreviewExpired) {
      this.importPreview = null;
      this.previewedFile = null;
      this.importError = 'مهلت پیش‌نمایش تمام شده است؛ فایل را دوباره پیش‌نمایش کنید.';
      return;
    }
    if (confirming && (this.importPreview?.eligible ?? 0) <= 0) {
      this.importError = 'هیچ ردیف معتبری برای واردسازی وجود ندارد.';
      return;
    }
    if (!confirming) { this.importPreview = null; this.previewedFile = null; }
    const requestVersion = ++this.importRequestVersion;
    this.isImporting = true;
    const previewToken = confirming ? this.importPreview?.previewToken : null;
    if (confirming && !previewToken) {
      this.isImporting = false;
      this.importError = 'پیش‌نمایش معتبر نیست؛ دوباره فایل را پیش‌نمایش کنید.';
      this.importPreview = null;
      this.previewedFile = null;
      return;
    }
    const request = confirming
      ? this.personService.importPersonsFromExcel(previewToken!)
      : this.personService.previewPersonsFromExcel(excelFile);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (requestVersion !== this.importRequestVersion) return;
        this.isImporting = false;
        if (!confirming) {
          if (this.excelImportForm.get('excelFile')?.value !== excelFile) return;
          this.previewedFile = excelFile;
          this.importPreview = result;
          return;
        }
        this.isExcelImportModalVisible = false;
        this.excelImportForm.reset({ excelFile: null });
        this.importPreview = null;
        if (isPlatformBrowser(this.platformId)) {
          const count = result.imported ?? 0;
          this.toast.show(`${count} عضو وارد شد؛ ${result.skippedDuplicates ?? 0} تکراری و ${result.skippedInvalid ?? 0} نامعتبر رد شد.`, { duration: 6000 });
        }
        this.loadPersons();
      },
      error: (err) => {
        if (requestVersion !== this.importRequestVersion) return;
        this.isImporting = false;
        const message = apiErrorMessage(err, 'پیش‌نمایش یا بارگذاری فایل ناموفق بود.');
        this.toast.show(message, { duration: 5000 });
        this.importError = message;
        console.error(err);
      }
    });
  }

  onExcelFileChanged(): void {
    this.importRequestVersion++;
    this.isImporting = false;
    this.previewedFile = null;
    this.importPreview = null;
    this.importError = null;
  }

  downloadExcelTemplate(): void {
    downloadUrl('./assets/excel/person-import-template.xlsx', 'person-import-template.xlsx', this.platformId);
  }

  get FormOperationEnum() {
    return FormOperation;
  }
}
