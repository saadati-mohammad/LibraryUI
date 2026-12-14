import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { WorksComponent } from './works.component';
import { WorkService } from '../../core/service/work.service';
import { ConfirmationService } from '../../shared/service/confirmation.service';

describe('WorksComponent', () => {
  const work = { id: 8, title: 'اثر', editionCount: 1, subject: null };
  const page = { content: [work], number: 0, size: 10, totalPages: 1, totalElements: 1 };
  let api: { list: ReturnType<typeof vi.fn>; get: ReturnType<typeof vi.fn>; editions: ReturnType<typeof vi.fn>; items: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn> };
  beforeEach(async () => {
    api = {
      list: vi.fn().mockReturnValue(of(page)), get: vi.fn().mockReturnValue(of(work)),
      editions: vi.fn().mockReturnValue(of({ ...page, content: [{ id: 11, title: 'ویرایش', author: 'نویسنده', active: true }] })),
      items: vi.fn().mockReturnValue(of([{ id: 3, bookId: 11, bookTitle: 'ویرایش', barcode: 'BK-11-1', status: 'AVAILABLE', active: true }])),
      create: vi.fn().mockReturnValue(of(work)), update: vi.fn().mockReturnValue(of(work)), delete: vi.fn().mockReturnValue(of(undefined)),
    };
    await TestBed.configureTestingModule({ imports: [WorksComponent], providers: [provideRouter([]), { provide: WorkService, useValue: api }, { provide: ConfirmationService, useValue: { confirm: vi.fn().mockResolvedValue(true) } }] }).compileComponents();
  });
  it('loads details and displays editions and physical items', () => {
    const fixture = TestBed.createComponent(WorksComponent); fixture.detectChanges();
    fixture.componentInstance.show(8); fixture.detectChanges();
    expect(api.get).toHaveBeenCalledWith(8); expect(api.editions).toHaveBeenCalledWith(8, 0); expect(api.items).toHaveBeenCalledWith(8);
    expect(fixture.nativeElement.textContent).toContain('ویرایش'); expect(fixture.nativeElement.textContent).toContain('BK-11-1');
  });
  it('handles search errors and retries without presenting stale results as success', () => {
    const fixture = TestBed.createComponent(WorksComponent); fixture.detectChanges();
    api.list.mockReturnValueOnce(throwError(() => new Error('offline')));
    fixture.componentInstance.loadList(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('فهرست آثار دریافت نشد');
    fixture.componentInstance.loadList(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('اثر');
  });
  it('saves only real DTO fields and confirms deletion', async () => {
    const fixture = TestBed.createComponent(WorksComponent); fixture.detectChanges();
    const component = fixture.componentInstance; component.title = '  اثر  '; component.save();
    expect(api.create).toHaveBeenCalledWith({ title: 'اثر', subject: null, description: null });
    component.edit(work); component.title = 'جدید'; component.save();
    expect(api.update).toHaveBeenCalledWith(8, { title: 'جدید', subject: null, description: null });
    await component.remove(work); expect(api.delete).toHaveBeenCalledWith(8);
  });
});
