import { TestBed } from '@angular/core/testing';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject } from 'rxjs';
import { ToastService } from './toast.service';

class FakeRef {
  readonly dismissed = new Subject<void>();
  readonly acted = new Subject<void>();
  afterDismissed() { return this.dismissed.asObservable(); }
  onAction() { return this.acted.asObservable(); }
  dismiss() { this.dismissed.next(); }
}

class FakeSnackBar {
  readonly opens: { message: string; action: string; config: Record<string, unknown> }[] = [];
  readonly refs: FakeRef[] = [];
  open(message: string, action: string, config: Record<string, unknown> = {}) {
    this.opens.push({ message, action, config });
    const ref = new FakeRef();
    this.refs.push(ref);
    // Emulate Material: opening a new snackbar dismisses the previous one.
    return ref;
  }
}

describe('ToastService (row 109)', () => {
  let snackBar: FakeSnackBar;
  let announce: ReturnType<typeof vi.fn>;
  let toast: ToastService;

  beforeEach(() => {
    snackBar = new FakeSnackBar();
    announce = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        ToastService,
        { provide: MatSnackBar, useValue: snackBar },
        { provide: LiveAnnouncer, useValue: { announce } },
      ],
    });
    toast = TestBed.inject(ToastService);
  });

  it('queues messages so bursts never overwrite each other', () => {
    toast.show('اول');
    toast.show('دوم');
    toast.show('سوم');
    expect(snackBar.opens.map(o => o.message)).toEqual(['اول']);
    snackBar.refs[0].dismissed.next();
    expect(snackBar.opens.map(o => o.message)).toEqual(['اول', 'دوم']);
    snackBar.refs[1].dismissed.next();
    expect(snackBar.opens.map(o => o.message)).toEqual(['اول', 'دوم', 'سوم']);
  });

  it('defaults the action label to «بستن» and runs the undo callback once', () => {
    const undo = vi.fn();
    toast.show('حذف شد', { actionLabel: 'واگرد', onAction: undo });
    expect(snackBar.opens[0].action).toBe('واگرد');
    snackBar.refs[0].acted.next();
    snackBar.refs[0].acted.next();
    expect(undo).toHaveBeenCalledTimes(1);
    snackBar.refs[0].dismissed.next();
    expect(snackBar.opens.length).toBe(1);

    toast.show('پیام ساده');
    expect(snackBar.opens[1].action).toBe('بستن');
  });

  it('announces every message for assistive technology', () => {
    toast.show('اطلاع یکم');
    toast.error('خطای دوم');
    snackBar.refs[0].dismissed.next();
    expect(announce.mock.calls.map(c => c[0])).toEqual(['اطلاع یکم', 'خطای دوم']);
  });

  it('applies kind panel classes and error-friendly default durations', () => {
    toast.success('انجام شد');
    expect(snackBar.opens[0].config['panelClass']).toEqual(['library-toast library-toast-success']);
    expect(snackBar.opens[0].config['duration']).toBe(5000);
    snackBar.refs[0].dismissed.next();

    toast.error('خطا رخ داد');
    expect(snackBar.opens[1].config['panelClass']).toEqual(['library-toast library-toast-error']);
    expect(snackBar.opens[1].config['duration']).toBe(7000);
    snackBar.refs[1].dismissed.next();

    toast.show('سفارشی', { duration: 1234 });
    expect(snackBar.opens[2].config['duration']).toBe(1234);
    expect(snackBar.opens[2].config['panelClass']).toEqual(['library-toast']);
  });

  it('dismissAll clears the queue and the visible toast', () => {
    toast.show('نمایان');
    toast.show('در صف');
    toast.dismissAll();
    snackBar.refs[0].dismissed.next();
    expect(snackBar.opens.length).toBe(1);
    toast.show('بعد از بستن همه');
    expect(snackBar.opens.map(o => o.message)).toEqual(['نمایان', 'بعد از بستن همه']);
  });
});
