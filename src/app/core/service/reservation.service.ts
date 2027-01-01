import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CreateReservationRequest,
  ReservationFilterModel,
  ReservationModel,
} from '../model/reservation.model';
import { buildQueryParams } from '../util/http-request.util';
import { PendingMutationKeyService } from './pending-mutation-key.service';

/** Wire shape returned by Spring's ReservationDto. Keep nested API data out of views. */
interface ReservationApiResponse {
  id: number;
  reservationDate: string;
  expiryDate: string;
  status: string;
  queuePosition?: number | null;
  pickupLocation?: string | null;
  pickupExpiryDate?: string | null;
  suspendedUntil?: string | null;
  person: { id: number; firstName: string | null; lastName: string | null };
  book: { id: number; title: string | null; workId?: number | null; workTitle?: string | null };
}

function toReservationModel(response: ReservationApiResponse): ReservationModel {
  return {
    id: response.id,
    personId: response.person.id,
    personFirstName: response.person.firstName,
    personLastName: response.person.lastName,
    bookId: response.book.id,
    bookTitle: response.book.title,
    ...(response.book.workId !== undefined ? { workId: response.book.workId } : {}),
    ...(response.book.workTitle !== undefined ? { workTitle: response.book.workTitle } : {}),
    reservationDate: response.reservationDate,
    expiryDate: response.expiryDate,
    status: response.status,
    queuePosition: response.queuePosition ?? null,
    pickupLocation: response.pickupLocation ?? null,
    pickupExpiryDate: response.pickupExpiryDate ?? null,
    suspendedUntil: response.suspendedUntil ?? null,
  };
}

/**
 * Reservation endpoints.
 *
 * Note the two different request shapes the backend expects:
 *  * `GET /api/reservations/active` takes no paging params and answers a **plain array**;
 *  * `POST /api/reservations` takes `personId`/`bookId`/`expiryDate` as **query params**
 *    (not a JSON body), which `buildQueryParams` already produces, with null/empty
 *    entries dropped so an omitted filter is never serialised as `personId=null`.
 */
@Injectable({
  providedIn: 'root',
})
export class ReservationService {
  readonly baseUrl: string = `${environment.apiUrl}/reservations`;

  private readonly http = inject(HttpClient);
  private readonly pendingKeys = inject(PendingMutationKeyService);

  /** Active reservations. `filters` are optional (server returns every active row). */
  getActiveReservations(filters?: Partial<ReservationFilterModel>): Observable<ReservationModel[]> {
    const params = buildQueryParams(filters, 0, 100);
    return this.http
      .get<ReservationApiResponse[]>(`${this.baseUrl}/active`, { params })
      .pipe(map((rows) => rows.map(toReservationModel)));
  }

  /** Creates a reservation; the payload travels as query parameters. */
  createReservation(request: CreateReservationRequest): Observable<ReservationModel> {
    const params = buildQueryParams(request);
    return this.pendingKeys.withKey('reservation:create', request, key =>
      this.http.post<ReservationApiResponse>(this.baseUrl, null, {
        params,
        headers: { 'Idempotency-Key': key },
      }),
    ).pipe(map(toReservationModel));
  }

  /** Marks a reservation as fulfilled (the book was handed to the member). */
  fulfillReservation(id: number): Observable<ReservationModel> {
    return this.pendingKeys.withKey(`reservation:fulfill:${id}`, { id }, key =>
      this.http.put<ReservationApiResponse>(`${this.baseUrl}/${id}/fulfill`, {}, {
        headers: { 'Idempotency-Key': key },
      }),
    ).pipe(map(toReservationModel));
  }


  suspendReservation(id: number, until: string): Observable<ReservationModel> {
    const payload = { id, until };
    return this.pendingKeys.withKey(`reservation:suspend:${id}`, payload, key =>
      this.http.post<ReservationApiResponse>(`${this.baseUrl}/${id}/suspend`, { until }, {
        headers: { 'Idempotency-Key': key },
      }),
    ).pipe(map(toReservationModel));
  }

  resumeReservation(id: number): Observable<ReservationModel> {
    return this.pendingKeys.withKey(`reservation:resume:${id}`, { id }, key =>
      this.http.post<ReservationApiResponse>(`${this.baseUrl}/${id}/resume`, {}, {
        headers: { 'Idempotency-Key': key },
      }),
    ).pipe(map(toReservationModel));
  }

  updatePickupDetails(id: number, pickupLocation: string, pickupExpiryDate: string | null): Observable<ReservationModel> {
    const payload = { id, pickupLocation: pickupLocation.trim(), pickupExpiryDate };
    return this.pendingKeys.withKey(`reservation:pickup:${id}`, payload, key =>
      this.http.post<ReservationApiResponse>(`${this.baseUrl}/${id}/pickup-location`, {
        pickupLocation: payload.pickupLocation,
        pickupExpiryDate: payload.pickupExpiryDate,
      }, { headers: { 'Idempotency-Key': key } }),
    ).pipe(map(toReservationModel));
  }

  /** Cancels an active reservation and keeps the historical state on the server. */
  cancelReservation(id: number): Observable<ReservationModel> {
    return this.pendingKeys.withKey(`reservation:cancel:${id}`, { id }, key =>
      this.http.put<ReservationApiResponse>(`${this.baseUrl}/${id}/cancel`, {}, {
        headers: { 'Idempotency-Key': key },
      }),
    ).pipe(map(toReservationModel));
  }
}
