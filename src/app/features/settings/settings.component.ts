import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { ConfirmationService } from '../../shared/service/confirmation.service';
interface Setting { settingKey:string; settingValue:string|null; description:string|null; updatedAt:string; updatedBy:string|null; }
@Component({selector:'app-settings',imports:[FormsModule],changeDetection:ChangeDetectionStrategy.Eager,templateUrl:'./settings.component.html',styleUrl:'../admin/admin-page.css'})
export class SettingsComponent implements OnInit {
  private readonly http=inject(HttpClient);private readonly destroy=inject(DestroyRef);private readonly confirm=inject(ConfirmationService);private readonly url=`${environment.apiUrl}/admin/settings`;
  settings:Setting[]=[];selected:Setting|null=null;value='';description='';loading=false;saving=false;error='';message='';
  ngOnInit():void{this.load();}
  load():void{if(this.loading)return;this.loading=true;this.error='';this.http.get<Setting[]>(this.url).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:settings=>{this.settings=settings;this.loading=false;},error:error=>{this.loading=false;this.error=apiErrorMessage(error,'تنظیمات دریافت نشد.');}});}
  edit(setting:Setting):void{if(this.saving)return;this.selected=setting;this.value=setting.settingValue??'';this.description=setting.description??'';this.error='';this.message='';}
  cancel():void{if(this.saving)return;this.selected=null;this.value='';this.description='';}
  async save():Promise<void>{const selected=this.selected;if(!selected||this.saving)return;if(this.value.length>4000||this.description.length>1000){this.error='طول مقدار یا توضیح بیشتر از حد مجاز است.';return;}const body={value:this.value,description:this.description};this.saving=true;this.error='';this.message='';const ok=await this.confirm.confirm({title:'ذخیره تنظیم',message:`مقدار تنظیم «${selected.settingKey}» تغییر کند؟ پیش از ادامه از معنای مقدار و اثر آن مطمئن شوید.`,confirmLabel:'ذخیره'});if(!ok||this.destroy.destroyed){this.saving=false;return;}this.http.put<Setting>(`${this.url}/${encodeURIComponent(selected.settingKey)}`,body).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:()=>{this.saving=false;this.cancel();this.message='تنظیم ذخیره شد.';this.load();},error:error=>{this.saving=false;this.error=`${apiErrorMessage(error,'ذخیره تنظیم ممکن نشد.')} پیش از تکرار، مقدار را از سرور بازخوانی کنید.`;}});}
}
