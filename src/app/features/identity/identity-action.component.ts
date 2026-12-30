import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';

/** The backend invitation accept operation only consumes a token; it does not create credentials. */
@Component({selector:'app-identity-action',imports:[FormsModule,RouterLink],changeDetection:ChangeDetectionStrategy.Eager,template:`
<main class="page" dir="rtl"><h1>{{invitation?'پذیرش دعوت کارکنان':'تأیید ایمیل'}}</h1>
@if(invitation){<p>برای پذیرش دعوت، پیوند یک‌بارمصرفی را که مدیر سامانه برایتان فرستاده ثبت کنید.</p>}@else{<p>پیوند تأیید ایمیل را از صندوق ورودی باز کنید یا کد داخل پیام را وارد کنید. اعتبار پیوند ۲۰ دقیقه است.</p>}
@if(error){<p role="alert">{{error}}</p>}@if(message){<p role="status">{{message}}</p>}
<form (ngSubmit)="submit()"><label for="identity-token">کد یک‌بارمصرف</label><input id="identity-token" name="token" type="password" [(ngModel)]="token" autocomplete="off" dir="ltr" required><button [disabled]="saving">{{saving?'در حال ارسال…':'ثبت کد'}}</button></form><p><a routerLink="/login">بازگشت به ورود</a></p></main>`,styles:[`.page{max-width:620px;margin:3rem auto;padding:1.5rem;border:1px solid var(--app-light-border-color);border-radius:12px}label{display:block}input{display:block;width:100%;min-height:44px;border:1px solid var(--app-light-border-color-stronger);border-radius:6px;padding:.6rem;margin-block:.5rem}button{min-height:44px;padding:.5rem 1rem;background:var(--app-brand-primary);color:var(--app-on-brand);border:0;border-radius:6px}`]})
export class IdentityActionComponent implements OnInit {
 private readonly route=inject(ActivatedRoute);private readonly router=inject(Router);private readonly http=inject(HttpClient);private readonly destroy=inject(DestroyRef);
 invitation=false;token='';saving=false;message='';error='';
 ngOnInit():void{this.invitation=this.route.snapshot.data['invitation']===true;this.token=this.route.snapshot.queryParamMap.get('token') ?? '';if(this.token){void this.router.navigate([],{relativeTo:this.route,queryParams:{token:null},queryParamsHandling:'merge',replaceUrl:true});this.submit();}}
 submit():void{if(this.saving || !this.token.trim()){this.error='کد را وارد کنید.';return;}this.saving=true;this.error='';this.message='';const endpoint=this.invitation?'staff-invitations/accept':'email-verification/verify';this.http.post<{success?:boolean;accepted?:boolean;message?:string}>(`${environment.apiUrl}/auth/${endpoint}`,{token:this.token.trim()}).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:response=>{this.saving=false;this.token='';const accepted=this.invitation?response.accepted===true:response.success===true;if(accepted){this.message=this.invitation?'دعوت پذیرفته شد؛ برای ساخت حساب و رمز با مدیر سامانه هماهنگ کنید.':'ایمیل شما تأیید شد. اکنون می‌توانید به فرم عضویت برگردید و ثبت‌نام را کامل کنید.';}else{this.error='کد معتبر نیست یا منقضی شده است. پیوند تازه درخواست کنید.';}},error:error=>{this.saving=false;this.error=apiErrorMessage(error,'ثبت کد انجام نشد.');}});}
}
