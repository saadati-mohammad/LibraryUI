import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { ConfirmationService } from '../../shared/service/confirmation.service';

interface Plan { id: number; code: string; name: string; description: string | null; loanDays: number; maxLoans: number; maxRenewals: number; maxReservations: number; finePerDay: number; active: boolean; }
interface PlanDraft { code: string; name: string; description: string; loanDays: number | null; maxLoans: number | null; maxRenewals: number | null; maxReservations: number | null; finePerDay: number | null; active: boolean; }
const emptyDraft = (): PlanDraft => ({code:'', name:'', description:'', loanDays:14, maxLoans:5, maxRenewals:2, maxReservations:3, finePerDay:0, active:true});
@Component({selector:'app-membership-plans',imports:[FormsModule],changeDetection:ChangeDetectionStrategy.Eager,templateUrl:'./membership-plans.component.html',styleUrl:'../admin/admin-page.css'})
export class MembershipPlansComponent implements OnInit {
  private readonly http=inject(HttpClient); private readonly destroy=inject(DestroyRef); private readonly confirm=inject(ConfirmationService);
  private readonly url=`${environment.apiUrl}/admin/membership-plans`;
  plans:Plan[]=[]; draft=emptyDraft(); editingId:number|null=null; loading=false; saving=false; error=''; message='';
  ngOnInit():void { this.load(); }
  load():void { if(this.loading)return; this.loading=true; this.error=''; this.http.get<Plan[]>(this.url).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:plans=>{this.plans=plans;this.loading=false;},error:error=>{this.loading=false;this.error=apiErrorMessage(error,'دریافت طرح‌ها ممکن نشد.');}}); }
  edit(plan:Plan):void { if(this.saving)return; this.editingId=plan.id; this.draft={code:plan.code,name:plan.name,description:plan.description ?? '',loanDays:plan.loanDays,maxLoans:plan.maxLoans,maxRenewals:plan.maxRenewals,maxReservations:plan.maxReservations,finePerDay:plan.finePerDay,active:plan.active};this.error='';this.message=''; }
  reset():void { if(this.saving)return; this.editingId=null;this.draft=emptyDraft();this.error=''; }
  async save():Promise<void> {
    if(this.saving)return;
    const d=this.draft;const limits=[d.loanDays,d.maxLoans,d.maxRenewals,d.maxReservations,d.finePerDay];
    if(!d.code.trim() || !d.name.trim() || d.code.trim().length>64 || d.name.trim().length>120 || d.description.length>1000 || limits.some(value=>value===null || !Number.isSafeInteger(value) || value<0 || value>2147483647) || !d.loanDays || d.loanDays<1 || !d.maxLoans || d.maxLoans<1) { this.error='کد و نام معتبر، مدت و سقف امانت حداقل یک، و سایر مقادیر صحیح غیرمنفی را وارد کنید.';return; }
    const id=this.editingId;
    const payload={code:d.code.trim(),name:d.name.trim(),description:d.description.trim(),loanDays:d.loanDays,maxLoans:d.maxLoans,maxRenewals:d.maxRenewals,maxReservations:d.maxReservations,finePerDay:d.finePerDay,active:d.active};
    this.saving=true;this.error='';this.message='';
    const ok=await this.confirm.confirm({title:id===null?'ایجاد طرح عضویت':'ویرایش طرح عضویت',message:`طرح «${payload.name}» با مقادیر واردشده ذخیره شود؟ تغییر سیاست می‌تواند بر عملیات کتابخانه اثر بگذارد.`,confirmLabel:'ذخیره'});
    if(!ok||this.destroy.destroyed){this.saving=false;return;}
    const request=id===null?this.http.post<Plan>(this.url,payload):this.http.put<Plan>(`${this.url}/${id}`,payload);
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({next:()=>{this.saving=false;this.reset();this.message='طرح ذخیره شد.';this.load();},error:error=>{this.saving=false;this.error=`${apiErrorMessage(error,'ذخیره طرح ممکن نشد.')} قبل از تکرار، فهرست را بازخوانی کنید.`;}});
  }
}
