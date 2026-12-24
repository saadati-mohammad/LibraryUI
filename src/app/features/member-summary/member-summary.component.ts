import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
interface Summary {person:{id:number;firstName:string;lastName:string;active:boolean;membershipType:string|null};activeLoans:number;overdueLoans:number;activeReservations:number;outstandingFineAmount:number;blocked:boolean;recentLoans:{id:number;bookTitle:string;status:string;dueDate:string|null;renewalCount?:number|null;lastRenewedAt?:string|null}[];outstandingFines:{id:number;reason:string|null;outstandingAmount:number;currency:string;status:string}[];}
@Component({selector:'app-member-summary',imports:[RouterLink],changeDetection:ChangeDetectionStrategy.Eager,templateUrl:'./member-summary.component.html',styleUrl:'../admin/admin-page.css'})
export class MemberSummaryComponent implements OnInit {
 private readonly route=inject(ActivatedRoute);private readonly http=inject(HttpClient);private readonly destroy=inject(DestroyRef);private request?:Subscription;id=0;summary:Summary|null=null;loading=false;error='';
 ngOnInit():void{this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe(params=>{const id=Number(params.get('id'));this.id=Number.isSafeInteger(id)&&id>0?id:0;this.load();});}
 load():void{this.request?.unsubscribe();this.summary=null;this.error='';if(!this.id){this.loading=false;this.error='شناسه عضو معتبر نیست.';return;}this.loading=true;this.request=this.http.get<Summary>(`${environment.apiUrl}/persons/${this.id}/summary`).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:value=>{this.summary=value;this.loading=false;},error:error=>{this.loading=false;this.error=apiErrorMessage(error,'خلاصه عضو دریافت نشد.');}});}
}
