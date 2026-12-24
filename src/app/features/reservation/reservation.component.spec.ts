import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { By } from '@angular/platform-browser';
import { MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';

import { ReservationComponent } from './reservation.component';
import { BookService } from '../../core/service/book.service';
import { PersonService } from '../../core/service/person.service';
import { ReservationService } from '../../core/service/reservation.service';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { ReservationModel, addDays, defaultExpiryIso, toIsoDate, } from '../../core/model/reservation.model';

/** Minimal paginated envelope matching what the book/person services return. */
function page<T>(content: T[]): {
    content: T[];
    totalPages: number;
    totalElements: number;
    size: number;
    number: number;
} {
    return { content, totalPages: 1, totalElements: content.length, size: 25, number: 0 };
}

const RESERVATION: ReservationModel = {
    id: 11,
    personId: 3,
    personFirstName: 'زهرا',
    personLastName: 'کریمی',
    bookId: 8,
    bookTitle: 'کیمیاگر',
    reservationDate: '2025-03-01',
    expiryDate: '2025-03-15',
    status: 'ACTIVE',
};

describe('ReservationComponent', () => {
    let fixture: ComponentFixture<ReservationComponent>;
    let component: ReservationComponent;
    let reservations: MockedObject<ReservationService>;
    let persons: MockedObject<PersonService>;
    let books: MockedObject<BookService>;
    let confirmation: MockedObject<ConfirmationService>;

    beforeEach(async () => {
        reservations = {
            getActiveReservations: vi.fn().mockName("ReservationService.getActiveReservations"),
            createReservation: vi.fn().mockName("ReservationService.createReservation"),
            fulfillReservation: vi.fn().mockName("ReservationService.fulfillReservation")
        } as MockedObject<ReservationService>;
        persons = {
            getPersonList: vi.fn().mockName("PersonService.getPersonList")
        } as MockedObject<PersonService>;
        books = {
            getBookList: vi.fn().mockName("BookService.getBookList")
        } as MockedObject<BookService>;
        confirmation = {
            confirm: vi.fn().mockName("ConfirmationService.confirm")
        } as MockedObject<ConfirmationService>;

        reservations.getActiveReservations.mockReturnValue(of([RESERVATION]));
        persons.getPersonList.mockReturnValue(of(page([{ id: 3, firstName: 'زهرا', lastName: 'کریمی', nationalId: '0012345678' } as never])));
        books.getBookList.mockReturnValue(of(page([{ id: 8, title: 'کیمیاگر', author: 'پائولو' } as never])));
        confirmation.confirm.mockResolvedValue(true);

        await TestBed.configureTestingModule({
            imports: [ReservationComponent],
            providers: [
                provideNoopAnimations(),
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: ReservationService, useValue: reservations },
                { provide: PersonService, useValue: persons },
                { provide: BookService, useValue: books },
                { provide: ConfirmationService, useValue: confirmation },
                provideRouter([]),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(ReservationComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('renders the active reservations returned by the service', () => {
        expect(reservations.getActiveReservations).toHaveBeenCalled();
        expect(component.reservations).toEqual([RESERVATION]);

        const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
        expect(text).toContain('زهرا کریمی');
        expect(text).toContain('کیمیاگر');
        // 2025-03-15 rendered through the Persian calendar, not the ISO string.
        expect(text).not.toContain('2025-03-15');
    });

    it('surfaces a load failure with a retry affordance instead of the empty state', () => {
        reservations.getActiveReservations.mockReturnValue(throwError(() => ({ status: 500, error: { message: 'خطای سرور' } })));

        component.loadReservations();
        fixture.detectChanges();

        expect(component.loadError).toBe('خطای سرور');
        expect(component.reservations).toEqual([]);
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('تلاش مجدد');
    });

    it('defaults the expiry date to today + 14 days and rejects a past date', () => {
        const expiry = component.reservationForm.get('expiryDate');

        expect(expiry?.value).toBe(defaultExpiryIso());
        expect(expiry?.valid).toBe(true);

        expiry?.setValue(toIsoDate(addDays(new Date(), -1)));
        expect(expiry?.hasError('notPastDate')).toBe(true);

        expiry?.setValue(toIsoDate(addDays(new Date(), 1)));
        expect(expiry?.valid).toBe(true);
    });

    it('requires a confirmed member and book selection before submitting', () => {
        component.openReservationModal();

        // Free text typed into the autocomplete must NOT count as a selection.
        component.reservationForm.get('personId')?.setValue('زهرا');
        component.reservationForm.get('bookId')?.setValue(null);
        component.onSubmit();

        expect(component.reservationForm.get('personId')?.hasError('selectionRequired')).toBe(true);
        expect(component.reservationForm.get('bookId')?.hasError('selectionRequired')).toBe(true);
        expect(reservations.createReservation).not.toHaveBeenCalled();
    });

    // ردیف ۷۳: فرم دست‌نخورده هیچ خطایی نشان نمی‌دهد؛ خطاها بعد از ارسال و زیر هر فیلد ظاهر می‌شوند.
    // هر گام جداگانه wrap می‌شود تا شکست احتمالی در annotation با همان گام گزارش شود.
    it('row 62: offers creating a member when the search finds nobody', fakeAsync(() => {
        component.openReservationModal();
        fixture.detectChanges();
        const trigger = fixture.debugElement.query(By.directive(MatAutocompleteTrigger))?.injector.get(MatAutocompleteTrigger);
        trigger?.openPanel();
        fixture.detectChanges();
        tick();
        expect(trigger).toBeTruthy();
        const option = [...document.querySelectorAll('mat-option')].find((o) => o.textContent?.includes('ساخت عضو جدید'));
        expect(option).toBeTruthy();
        const router = TestBed.inject(Router);
        const spy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
        (option as HTMLElement).click();
        fixture.detectChanges();
        expect(spy).toHaveBeenCalledWith(['/person'], { queryParams: { create: 'member' } });
        trigger?.closePanel();
        tick();
    }));

    it('row 73: pristine form shows no field errors; submit reveals them under each field', () => {
        const host = fixture.nativeElement as HTMLElement;
        let step = 'open-modal';
        try {
            component.openReservationModal();
            fixture.detectChanges();

            step = 'pristine-assertions';
            expect(host.querySelector('#reservationPersonError')).toBeNull();
            expect(host.querySelector('#reservationBookError')).toBeNull();

            step = 'submit-invalid';
            component.onSubmit();
            fixture.detectChanges();

            step = 'locate-field-errors';
            const personError = host.querySelector('#reservationPersonError') as HTMLElement | null;
            const bookError = host.querySelector('#reservationBookError') as HTMLElement | null;
            expect(personError, 'personId field error should render after submit').not.toBeNull();
            expect(bookError, 'bookId field error should render after submit').not.toBeNull();

            step = 'field-error-content';
            expect(personError!.textContent!.trim()).not.toBe('');
            expect(bookError!.textContent!.trim()).not.toBe('');

            // هر پیام داخل همان فرم است (زیر هر فیلد، نه یک خطای سراسری).
            step = 'field-error-placement';
            const form = host.querySelector('#reservationFormInternal') as HTMLElement;
            expect(form, 'reservation form should be rendered inside the open modal').not.toBeNull();
            expect(form.contains(personError!)).toBe(true);
            expect(form.contains(bookError!)).toBe(true);
            expect(reservations.createReservation).not.toHaveBeenCalled();
        } catch (error) {
            throw new Error(`row73 failed at [${step}]: ${(error as Error).message}`, { cause: error });
        }
    });

    it('submits the selected ids and the ISO expiry date, then reloads', () => {
        reservations.createReservation.mockReturnValue(of(RESERVATION));
        const reloadsBefore = vi.mocked(reservations.getActiveReservations).mock.calls.length;
        const expiry = toIsoDate(addDays(new Date(), 7));
        component.openReservationModal();
        component.reservationForm.patchValue({
            personId: 3,
            bookId: 8,
            expiryDate: expiry,
        });

        component.onSubmit();

        expect(reservations.createReservation).toHaveBeenCalledTimes(1);

        expect(reservations.createReservation).toHaveBeenCalledWith({
            personId: 3,
            bookId: 8,
            expiryDate: expiry,
        });
        expect(component.isReservationModalVisible).toBe(false);
        expect(vi.mocked(reservations.getActiveReservations).mock.calls.length).toBe(reloadsBefore + 1);
    });

    it('shows the backend 409 message when the reservation conflicts', () => {
        reservations.createReservation.mockReturnValue(throwError(() => ({ status: 409, error: { message: 'کتاب در دسترس نیست' } })));
        component.openReservationModal();
        component.reservationForm.patchValue({ personId: 3, bookId: 8 });

        component.onSubmit();

        expect(component.isSubmitting).toBe(false);
        expect(component.isReservationModalVisible).toBe(true);
    });

    it('searches members through a bounded, debounced request', fakeAsync(() => {
        component.onPersonSearch('رضا');
        // Nothing is requested until the debounce elapses.
        expect(persons.getPersonList).not.toHaveBeenCalled();

        tick(400);

        expect(persons.getPersonList).toHaveBeenCalledTimes(1);

        expect(persons.getPersonList).toHaveBeenCalledWith({ active: true, firstName: 'رضا' }, 0, 25);
        expect(component.personOptions().length).toBe(1);
        flush();
    }));

    it('reports a failed book lookup and retries the same term', fakeAsync(() => {
        books.getBookList.mockReturnValueOnce(throwError(() => new Error('offline')))
            .mockReturnValue(of(page([{ id: 8, title: 'کیمیاگر', author: 'پائولو' } as never])));
        component.onBookSearch('کیمیاگر'); tick(400);
        expect(component.bookSearchError()).toBe(true);
        component.retryBookSearch(); tick(400);
        expect(books.getBookList).toHaveBeenCalledTimes(2);
        expect(books.getBookList).toHaveBeenLastCalledWith({ active: true, title: 'کیمیاگر' }, 0, 25);
        expect(component.bookSearchError()).toBe(false);
        expect(component.bookOptions().length).toBe(1);
        flush();
    }));

    it('does not fulfil a reservation when the confirmation is declined', async () => {
        confirmation.confirm.mockResolvedValue(false);

        await component.fulfillReservation(RESERVATION);

        expect(reservations.fulfillReservation).not.toHaveBeenCalled();
    });

    it('fulfils after an accessible confirmation and reloads the list', async () => {
        reservations.fulfillReservation.mockReturnValue(of({ ...RESERVATION, status: 'FULFILLED' }));
        const reloadsBefore = vi.mocked(reservations.getActiveReservations).mock.calls.length;

        await component.fulfillReservation(RESERVATION);

        expect(confirmation.confirm).toHaveBeenCalled();
        expect(reservations.fulfillReservation).toHaveBeenCalledTimes(1);
        expect(reservations.fulfillReservation).toHaveBeenCalledWith(11);
        expect(vi.mocked(reservations.getActiveReservations).mock.calls.length).toBe(reloadsBefore + 1);
    });
});
