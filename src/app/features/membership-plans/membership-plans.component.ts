import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { PersonService } from '../../core/service/person.service';
import { PersonModel } from '../../core/model/personModel';
import { PendingMutationKeyService } from '../../core/service/pending-mutation-key.service';
import { SelectComponent } from '../../ui/select/select.component';

interface Plan { id: number; code: string; name: string; description: string | null; loanDays: number; maxLoans: number; maxRenewals: number; maxReservations: number; finePerDay: number; active: boolean; }
interface PlanDraft { code: string; name: string; description: string; loanDays: number | null; maxLoans: number | null; maxRenewals: number | null; maxReservations: number | null; finePerDay: number | null; active: boolean; }
const emptyDraft = (): PlanDraft => ({code:'', name:'', description:'', loanDays:14, maxLoans:5, maxRenewals:2, maxReservations:3, finePerDay:0, active:true});
@Component({selector:'app-membership-plans',imports:[FormsModule, SelectComponent],changeDetection:ChangeDetectionStrategy.Eager,templateUrl:'./membership-plans.component.html',styleUrl:'../admin/admin-page.css'})
export class MembershipPlansComponent implements OnInit {
  private readonly http=inject(HttpClient); private readonly destroy=inject(DestroyRef); private readonly confirm=inject(ConfirmationService);
  private readonly people=inject(PersonService);
  private readonly pendingKeys=inject(PendingMutationKeyService);
  private readonly url=`${environment.apiUrl}/admin/membership-plans`;
  plans:Plan[]=[]; draft=emptyDraft(); editingId:number|null=null; loading=false; saving=false; error=''; message='';
  memberLookupNationalId=''; memberLookupLoading=false; memberLookupError='';
  memberLookupResult:PersonModel|null=null; selectedMembers:PersonModel[]=[];
  assignmentPlanId:number|null=null; assigning=false; assignmentError='';
  ngOnInit():void { this.load(); }
  load():void { if(this.loading)return; this.loading=true; this.error=''; this.http.get<Plan[]>(this.url).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:plans=>{this.plans=plans;this.loading=false;},error:error=>{this.loading=false;this.error=apiErrorMessage(error,'دریافت طرح‌ها ممکن نشد.');}}); }
  edit(plan:Plan):void { if(this.saving)return; this.editingId=plan.id; this.draft={code:plan.code,name:plan.name,description:plan.description ?? '',loanDays:plan.loanDays,maxLoans:plan.maxLoans,maxRenewals:plan.maxRenewals,maxReservations:plan.maxReservations,finePerDay:plan.finePerDay,active:plan.active};this.error='';this.message=''; }
  reset():void { if(this.saving)return; this.editingId=null;this.draft=emptyDraft();this.error=''; }
  findMember():void {
    const nationalId=this.memberLookupNationalId.trim();
    if(this.memberLookupLoading || !nationalId){this.memberLookupError='کد ملی عضو را وارد کنید.';return;}
    this.memberLookupLoading=true;this.memberLookupError='';this.memberLookupResult=null;
    this.people.getPersonList({nationalId},0,20).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next:page=>{
        this.memberLookupLoading=false;
        const matches=page.content.filter(person=>person.nationalId===nationalId && typeof person.id==='number');
        if(matches.length!==1){this.memberLookupError=matches.length?'چند عضو با این شناسه پیدا شد؛ جست‌وجو را دقیق‌تر کنید.':'عضوی با این کد ملی پیدا نشد.';return;}
        this.memberLookupResult=matches[0];
      },
      error:error=>{this.memberLookupLoading=false;this.memberLookupError=apiErrorMessage(error,'جست‌وجوی عضو انجام نشد.');},
    });
  }

  addMember():void {
    const member=this.memberLookupResult;
    if(!member || typeof member.id!=='number')return;
    if(this.selectedMembers.some(item=>item.id===member.id)){
      this.memberLookupError='این عضو قبلاً به فهرست انتخاب‌شده اضافه شده است.';
      return;
    }
    if(this.selectedMembers.length>=500){
      this.memberLookupError='در هر بار تخصیص حداکثر ۵۰۰ عضو انتخاب کنید.';
      return;
    }
    this.selectedMembers=[...this.selectedMembers,member];
    this.memberLookupResult=null;this.memberLookupNationalId='';this.memberLookupError='';
  }

  removeMember(memberId:number|undefined):void {
    this.selectedMembers=this.selectedMembers.filter(member=>member.id!==memberId);
  }

  async assignPlanToSelected():Promise<void> {
    if(this.assigning || !this.selectedMembers.length)return;
    const personIds=this.selectedMembers.map(member=>member.id).filter((id):id is number=>typeof id==='number');
    if(personIds.length!==this.selectedMembers.length){this.assignmentError='یکی از اعضای انتخاب‌شده شناسهٔ معتبر ندارد.';return;}
    const target=this.assignmentPlanId===null?'بدون طرح عضویت':(this.plans.find(plan=>plan.id===this.assignmentPlanId)?.name ?? 'طرح انتخاب‌شده');
    const ok=await this.confirm.confirm({
      title:'تخصیص گروهی طرح عضویت',
      message:`${personIds.length} عضو به «${target}» تغییر داده شوند؟ این تغییر بر قواعد امانت و رزرو بعدی آن‌ها اثر می‌گذارد.`,
      confirmLabel:'اعمال تخصیص',
    });
    if(!ok || this.destroy.destroyed)return;
    this.assigning=true;this.assignmentError='';this.message='';
    const payload={planId:this.assignmentPlanId,personIds:[...personIds].sort((a,b)=>a-b)};
    this.pendingKeys.withKey('membership:assign',payload,key=>
      this.http.put<{planId:number|null;requestedCount:number;updatedCount:number}>(`${this.url}/assignments`,payload,{
        headers:{'Idempotency-Key':key},
      }),
    ).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next:result=>{
        this.assigning=false;
        this.message=`تخصیص گروهی انجام شد؛ ${result.updatedCount} عضو از ${result.requestedCount} عضو تغییر کردند.`;
        this.selectedMembers=[];this.load();
      },
      error:error=>{this.assigning=false;this.assignmentError=apiErrorMessage(error,'تخصیص گروهی انجام نشد.');},
    });
  }

  async deletePlan(plan:Plan):Promise<void> {
    if(this.saving || this.assigning)return;
    const ok=await this.confirm.confirm({
      title:'حذف طرح عضویت',
      message:`طرح «${plan.name}» حذف شود؟ طرحی که به عضو اختصاص داده شده باشد قابل حذف نیست؛ ابتدا باید اعضا را به طرح دیگری منتقل یا بدون طرح کنید.`,
      confirmLabel:'حذف طرح',
    });
    if(!ok || this.destroy.destroyed)return;
    this.saving=true;this.error='';this.message='';
    this.pendingKeys.withKey(`membership:delete:${plan.id}`,{planId:plan.id},key=>
      this.http.delete<void>(`${this.url}/${plan.id}`,{headers:{'Idempotency-Key':key}}),
    ).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next:()=>{this.saving=false;this.message='طرح حذف شد.';if(this.editingId===plan.id)this.reset();this.load();},
      error:error=>{this.saving=false;this.error=apiErrorMessage(error,'طرح حذف نشد؛ ممکن است هنوز به اعضایی اختصاص داشته باشد.');},
    });
  }

  async save():Promise<void> {
    if(this.saving)return;
    const d=this.draft;const limits=[d.loanDays,d.maxLoans,d.maxRenewals,d.maxReservations,d.finePerDay];
    if(!d.code.trim() || !d.name.trim() || d.code.trim().length>64 || d.name.trim().length>120 || d.description.length>1000 || limits.some(value=>value===null || !Number.isSafeInteger(value) || value<0 || value>2147483647) || !d.loanDays || d.loanDays<1 || !d.maxLoans || d.maxLoans<1) { this.error='کد و نام معتبر، مدت و سقف امانت حداقل یک، و سایر مقادیر صحیح غیرمنفی را وارد کنید.';return; }
    const id=this.editingId;
    const payload={code:d.code.trim(),name:d.name.trim(),description:d.description.trim(),loanDays:d.loanDays,maxLoans:d.maxLoans,maxRenewals:d.maxRenewals,maxReservations:d.maxReservations,finePerDay:d.finePerDay,active:d.active};
    this.saving=true;this.error='';this.message='';
    const ok=await this.confirm.confirm({title:id===null?'ایجاد طرح عضویت':'ویرایش طرح عضویت',message:`طرح «${payload.name}» با مقادیر واردشده ذخیره شود؟ تغییر سیاست می‌تواند بر عملیات کتابخانه اثر بگذارد.`,confirmLabel:'ذخیره'});
    if(!ok||this.destroy.destroyed){this.saving=false;return;}
    const scope=id===null?'membership:create':`membership:update:${id}`;
    const request=this.pendingKeys.withKey(scope,payload,key=>
      id===null
        ? this.http.post<Plan>(this.url,payload,{headers:{'Idempotency-Key':key}})
        : this.http.put<Plan>(`${this.url}/${id}`,payload,{headers:{'Idempotency-Key':key}}),
    );
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({next:()=>{this.saving=false;this.reset();this.message='طرح ذخیره شد.';this.load();},error:error=>{this.saving=false;this.error=`${apiErrorMessage(error,'ذخیره طرح ممکن نشد.')} قبل از تکرار، فهرست را بازخوانی کنید.`;}});
  }
}
