import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface NotificationPreferences {
  emailEnabled: boolean;
  smsEnabled: boolean;
  pushEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
}

@Injectable({ providedIn: 'root' })
export class NotificationPreferenceService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/notifications/preferences/me`;

  getMine(): Observable<NotificationPreferences> {
    return this.http.get<NotificationPreferences>(this.url);
  }

  saveMine(preferences: NotificationPreferences): Observable<NotificationPreferences> {
    // Only the member-owned /me contract is used; identity is derived by the backend.
    return this.http.put<NotificationPreferences>(this.url, {
      emailEnabled: preferences.emailEnabled,
      smsEnabled: preferences.smsEnabled,
      pushEnabled: preferences.pushEnabled,
      quietHoursStart: preferences.quietHoursStart,
      quietHoursEnd: preferences.quietHoursEnd,
    });
  }
}
