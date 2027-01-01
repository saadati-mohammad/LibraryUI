import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Client, IMessage } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginatedResponse } from '../../core/model/paginated-response.model';
import { AuthService } from '../../core/service/auth.service';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { PaginationComponent } from '../../shared/component/pagination/pagination.component';

interface Envelope<T> { success: boolean; message?: string; data?: T; hasMore?: boolean; }
interface Attachment { id: number; originalFileName: string | null; fileSize: number | null; }
interface Message { id: number; sender: string; recipient: string; message: string; subject: string | null; createDate: string | null; messageStatus: string | null; attachments: Attachment[] | null; }
interface SocketEvent { id?: string; sender?: string; recipient?: string; message?: string; messageType?: string; timestamp?: number; }

@Component({ selector: 'app-messages', imports: [FormsModule, RouterLink, InlineAlertComponent, EmptyStateComponent, LoadingStateComponent, PaginationComponent], changeDetection: ChangeDetectionStrategy.Eager, templateUrl: './messages.component.html', styleUrl: '../admin/admin-page.css' })
export class MessagesComponent implements OnInit {
  private readonly auth = inject(AuthService); private readonly http = inject(HttpClient); private readonly destroy = inject(DestroyRef); private readonly confirm = inject(ConfirmationService);
  private readonly base = `${environment.apiUrl}/messages`; private readonly fileBase = `${environment.apiUrl}/v1/files`;
  private client?: Client; private request?: Subscription; private attachmentRequest?: Subscription; private pendingTimer?: ReturnType<typeof setTimeout>; private pendingTimestamp: number | null = null;
  readonly username = this.auth.username; readonly isMember = this.auth.role()?.toUpperCase() === 'MEMBER';
  recipient = ''; activeRecipient = ''; text = ''; subject = ''; editId: number | null = null; editText = '';
  messages: Message[] = []; page = 0; pages = 0; loading = false; busy = false; connected = false; pending = false; uncertain = false;
  error = ''; socketStatus = 'در حال اتصال…'; notice = ''; attachmentMessage: Message | null = null; attachments: Attachment[] = []; attachmentLoading = false; attachmentError = ''; file: File | null = null;
  ngOnInit(): void { this.connect(); this.destroy.onDestroy(() => { if (this.pendingTimer) clearTimeout(this.pendingTimer); void this.client?.deactivate(); }); }
  private connect(): void {
    const username = this.username();
    if (!username || username.includes('/')) { this.socketStatus = 'اتصال پیام برای این نام کاربری در دسترس نیست.'; return; }
    this.client = new Client({
      webSocketFactory: () => new SockJS(environment.wsUrl), reconnectDelay: 5000, heartbeatIncoming: 10000, heartbeatOutgoing: 10000,
      beforeConnect: () => { const token = this.auth.getToken(); if (!token || this.auth.username() !== username) { void this.client?.deactivate(); return; } if (this.client) this.client.connectHeaders = { Authorization: `Bearer ${token}` }; },
      onConnect: () => { this.connected = true; this.socketStatus = 'متصل'; this.client?.subscribe(`/topic/user/${username}`, frame => this.receive(frame)); },
      onWebSocketClose: () => { this.connected = false; this.socketStatus = 'اتصال قطع شد؛ تلاش برای اتصال مجدد'; if (this.pending) this.markUncertain(); },
      onStompError: () => { this.connected = false; this.socketStatus = 'اتصال پیام تأیید نشد.'; if (this.pending) this.markUncertain(); },
    });
    this.client.activate();
  }
  private receive(frame: IMessage): void {
    let event: SocketEvent;
    try { event = JSON.parse(frame.body) as SocketEvent; } catch { return; }
    if (event.messageType === 'sent_confirmation' && this.pending && event.timestamp === this.pendingTimestamp && event.sender === this.username() && event.recipient === this.activeRecipient) {
      this.clearPending(); this.text = ''; this.subject = ''; this.notice = 'تأیید ثبت پیام دریافت شد.'; this.load(0); return;
    }
    if (event.messageType === 'error' && this.pending) { this.markUncertain(); return; }
    if (this.activeRecipient && (event.sender === this.activeRecipient || event.recipient === this.activeRecipient)) this.load(0);
  }
  open(): void {
    const recipient = this.recipient.trim();
    if (!recipient || recipient.length > 100 || recipient.includes('/') || recipient === this.username()) { this.error = 'نام کاربری مخاطب معتبر و متفاوت از حساب خود وارد کنید.'; return; }
    if (this.pending) { this.error = 'تا روشن شدن نتیجهٔ پیام در حال ارسال، مخاطب را تغییر ندهید.'; return; }
    this.activeRecipient = recipient; this.uncertain = false; this.error = ''; this.notice = ''; this.editId = null; this.attachmentMessage = null; this.load(0);
  }
  load(page = 0): void {
    if (!this.activeRecipient || !Number.isSafeInteger(page) || page < 0 || (this.pages > 0 && page >= this.pages)) return;
    this.request?.unsubscribe(); this.loading = true; this.error = '';
    const params = new HttpParams().set('recipientUsername', this.activeRecipient).set('page', page).set('size', 20);
    this.request = this.http.get<Envelope<PaginatedResponse<Message>>>(`${this.base}/conversation`, { params }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: result => { this.loading = false; if (!result.success || !result.data) { this.error = result.message || 'دریافت مکالمه ممکن نشد.'; return; } this.messages = result.data.content; this.page = result.data.number; this.pages = result.data.totalPages; },
      error: error => { this.loading = false; this.error = apiErrorMessage(error, 'دریافت مکالمه ممکن نشد.'); },
    });
  }
  goToPage(page: number): void {
    if (!Number.isSafeInteger(page) || page < 0 || page >= this.pages || this.loading) return;
    this.load(page);
  }

  dismissError(): void { this.error = ''; }
  dismissAttachmentError(): void { this.attachmentError = ''; }

  send(): void {
    const text = this.text.trim(); const sender = this.username();
    if (!sender || !this.activeRecipient || !this.connected || !this.client?.connected || this.pending || this.uncertain || !text || text.length > 4000 || this.subject.length > 200) { this.error = 'اتصال، مخاطب و متن پیام را بررسی کنید.'; return; }
    const timestamp = Date.now(); this.pendingTimestamp = timestamp; this.pending = true; this.error = ''; this.notice = '';
    try {
      this.client.publish({ destination: '/app/chat.send', body: JSON.stringify({ sender, senderFarsiTitle: sender, recipient: this.activeRecipient, subject: this.subject.trim() || null, message: text, messageType: 'chat', priority: 'normal', timestamp }) });
      this.pendingTimer = setTimeout(() => this.markUncertain(), 15000);
    } catch { this.markUncertain(); }
  }
  private clearPending(): void { if (this.pendingTimer) clearTimeout(this.pendingTimer); this.pendingTimer = undefined; this.pendingTimestamp = null; this.pending = false; }
  private markUncertain(): void { this.clearPending(); this.uncertain = true; this.error = 'نتیجهٔ ارسال مشخص نیست؛ مکالمه را بازخوانی و قبل از ارسال دوباره بررسی کنید.'; }
  acknowledge(): void { if (!this.loading && !this.error) this.uncertain = false; }
  startEdit(item: Message): void { if (this.busy || item.sender !== this.username()) return; this.editId = item.id; this.editText = item.message; this.error = ''; }
  saveEdit(): void {
    const id = this.editId; const text = this.editText.trim(); if (!id || this.busy || !text || text.length > 4000) { this.error = 'متن معتبر حداکثر ۴۰۰۰ نویسه وارد کنید.'; return; }
    this.busy = true; this.error = '';
    this.http.put<Envelope<Message>>(`${this.base}/${id}`, { message: text }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: result => { this.busy = false; if (!result.success) { this.error = result.message || 'ویرایش ممکن نشد.'; return; } this.editId = null; this.notice = 'پیام ویرایش شد.'; this.load(this.page); },
      error: error => { this.busy = false; this.error = `${apiErrorMessage(error, 'ویرایش ممکن نشد.')} پیش از تکرار مکالمه را بازخوانی کنید.`; },
    });
  }
  async delete(item: Message): Promise<void> {
    if (this.busy || item.sender !== this.username()) return; this.busy = true;
    const accepted = await this.confirm.confirm({ title: 'حذف پیام', message: `پیام شمارهٔ ${item.id} حذف شود؟`, confirmLabel: 'حذف' });
    if (!accepted || this.destroy.destroyed) { this.busy = false; return; }
    this.http.delete<Envelope<unknown>>(`${this.base}/${item.id}`).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: result => { this.busy = false; if (!result.success) { this.error = result.message || 'حذف ممکن نشد.'; return; } this.notice = 'پیام حذف شد.'; this.load(this.page); },
      error: error => { this.busy = false; this.error = `${apiErrorMessage(error, 'حذف ممکن نشد.')} پیش از تکرار مکالمه را بازخوانی کنید.`; },
    });
  }
  markRead(item: Message): void {
    if (this.busy || item.recipient !== this.username()) return; this.busy = true;
    this.http.post<Envelope<unknown>>(`${this.base}/${item.id}/mark-read`, {}).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: result => { this.busy = false; if (!result.success) { this.error = result.message || 'ثبت خواندن ممکن نشد.'; return; } this.load(this.page); },
      error: error => { this.busy = false; this.error = apiErrorMessage(error, 'ثبت خواندن ممکن نشد.'); },
    });
  }
  showAttachments(item: Message): void {
    if (this.busy) return; this.attachmentMessage = item; this.attachments = []; this.file = null; this.loadAttachments();
  }
  loadAttachments(): void {
    const item = this.attachmentMessage; if (!item) return; this.attachmentRequest?.unsubscribe(); this.attachmentLoading = true; this.attachmentError = '';
    this.attachmentRequest = this.http.get<Envelope<Attachment[]>>(`${this.fileBase}/message/${item.id}`).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: result => { this.attachmentLoading = false; if (this.attachmentMessage?.id !== item.id) return; if (!result.success || !result.data) { this.attachmentError = result.message || 'فایل‌ها دریافت نشدند.'; return; } this.attachments = result.data; },
      error: error => { this.attachmentLoading = false; this.attachmentError = apiErrorMessage(error, 'فایل‌ها دریافت نشدند.'); },
    });
  }
  chooseFile(event: Event): void { this.file = (event.target as HTMLInputElement).files?.item(0) ?? null; }
  upload(): void {
    const item = this.attachmentMessage; const file = this.file;
    if (!item || !file || !file.size || file.size > 10 * 1024 * 1024 || this.busy) { this.attachmentError = 'فایل غیرخالی تا ۱۰ مگابایت انتخاب کنید.'; return; }
    const body = new FormData(); body.append('file', file, file.name); body.append('messageId', String(item.id)); this.busy = true; this.attachmentError = '';
    this.http.post<Envelope<Attachment>>(`${this.fileBase}/upload`, body).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: result => { this.busy = false; if (!result.success) { this.attachmentError = result.message || 'بارگذاری ممکن نشد.'; return; } this.file = null; this.loadAttachments(); },
      error: error => { this.busy = false; this.attachmentError = `${apiErrorMessage(error, 'بارگذاری ممکن نشد.')} قبل از تکرار فهرست فایل‌ها را بررسی کنید.`; },
    });
  }
  download(file: Attachment): void {
    if (this.busy) return; this.busy = true; this.attachmentError = '';
    this.http.get(`${this.fileBase}/download/${file.id}`, { responseType: 'blob' }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: blob => { this.busy = false; const url = URL.createObjectURL(new Blob([blob], { type: 'application/octet-stream' })); const link = document.createElement('a'); link.href = url; link.download = Array.from(file.originalFileName || 'attachment', char => char === '/' || char === '\\' || char.charCodeAt(0) < 32 ? '_' : char).join(''); link.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); },
      error: error => { this.busy = false; this.attachmentError = apiErrorMessage(error, 'دریافت فایل ممکن نشد.'); },
    });
  }
}
