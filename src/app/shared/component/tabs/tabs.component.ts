import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, Input, Output, inject } from '@angular/core';

export interface TabItem {
  id: string;
  label: string;
  badge?: string | number;
  disabled?: boolean;
}

/** Tab navigation only; the owning feature controls and labels its associated panels. */
@Component({
  selector: 'app-tabs',
  standalone: true,
  templateUrl: './tabs.component.html',
  styleUrl: './tabs.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TabsComponent {
  @Input() tabs: TabItem[] = [];
  @Input() activeTab = '';
  @Input() label = 'بخش‌های صفحه';
  @Input() disabled = false;

  @Output() readonly tabChange = new EventEmitter<string>();
  private readonly host = inject(ElementRef<HTMLElement>);

  select(tab: TabItem): void {
    if (this.disabled || tab.disabled || !this.tabs.some(item => item.id === tab.id)) return;
    if (tab.id !== this.activeTab) this.tabChange.emit(tab.id);
  }

  onKeydown(event: KeyboardEvent): void {
    const enabled = this.tabs.filter(tab => !tab.disabled);
    if (!enabled.length || this.disabled) return;
    const current = Math.max(0, enabled.findIndex(tab => tab.id === this.activeTab));
    let next = current;
    const direction = this.host.nativeElement.closest('[dir]')?.getAttribute('dir')
      ?? this.host.nativeElement.ownerDocument.documentElement.dir;
    const rtl = direction.toLowerCase() === 'rtl';
    switch (event.key) {
      case 'ArrowRight':
        next = (current + (rtl ? -1 : 1) + enabled.length) % enabled.length;
        break;
      case 'ArrowLeft':
        next = (current + (rtl ? 1 : -1) + enabled.length) % enabled.length;
        break;
      case 'ArrowDown':
        next = (current + 1) % enabled.length;
        break;
      case 'ArrowUp':
        next = (current - 1 + enabled.length) % enabled.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = enabled.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.select(enabled[next]);
    const target = this.host.nativeElement.querySelector<HTMLElement>(`#${this.tabId(enabled[next].id)}`);
    target?.focus();
  }

  tabId(id: string): string { return `app-tab-${id}`; }
  panelId(id: string): string { return `app-tab-panel-${id}`; }
}
