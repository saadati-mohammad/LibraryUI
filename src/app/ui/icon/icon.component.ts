import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  faArrowsRotate, faBan, faBars, faBell, faBook, faBookMedical, faBookOpen, faBookOpenReader,
  faCalendarCheck, faCalendarDays, faChartColumn, faChartLine, faChevronLeft, faChevronRight,
  faCircleExclamation, faCircleQuestion, faCircleUser, faClipboardCheck, faClock, faClockRotateLeft,
  faCropSimple, faEnvelope, faEye, faEyeSlash, faFileImport, faFileLines, faFloppyDisk, faFolderOpen,
  faGauge, faGear, faIdBadge, faImage, faInbox, faInfo, faKeyboard, faList, faLock, faMagnifyingGlass,
  faMoneyBillWave, faMoon, faPlus, faPrint, faReply, faRightFromBracket, faRightToBracket, faRotateRight,
  faFilter, faPenToSquare, faShapes, faShieldHalved, faSun, faTrashCan, faTriangleExclamation, faUser, faUserCheck, faUserGear,
  faUsers, faXmark, faBuilding, faBoxesStacked, faCamera, faBolt, faExpand, faUndo,
  type IconDefinition,
} from '@fortawesome/free-solid-svg-icons';

/**
 * The single icon component of the application (FontAwesome, offline).
 *
 * Icons are inline SVG paths from the FontAwesome free-solid set, bundled with
 * the application code. No icon font is loaded at runtime, so icons cannot
 * break from font-of-cache mismatches after a deploy and work fully offline.
 * (This replaces the previous Material Icons webfont everywhere.)
 *
 * The `name` input keeps the historical Material icon names used across the
 * templates (e.g. `menu_book`, `assignment_return`); they are mapped to the
 * closest FontAwesome equivalent. Unknown names fall back to an info glyph.
 */
const ICONS: Record<string, IconDefinition> = {
  account_circle: faCircleUser,
  add: faPlus,
  apartment: faBuilding,
  assessment: faChartColumn,
  assignment_return: faReply,
  assignment_turned_in: faClipboardCheck,
  auto_stories: faBookOpenReader,
  autorenew: faArrowsRotate,
  badge: faIdBadge,
  calendar_month: faCalendarDays,
  cancel: faBan,
  category: faShapes,
  chevron_left: faChevronLeft,
  chevron_right: faChevronRight,
  close: faXmark,
  crop: faCropSimple,
  dashboard: faGauge,
  dark_mode: faMoon,
  delete_outline: faTrashCan,
  edit: faPenToSquare,
  filter: faFilter,
  devices: faKeyboard,
  error_outline: faCircleExclamation,
  event_available: faCalendarCheck,
  folder_open: faFolderOpen,
  groups: faUsers,
  help_outline: faCircleQuestion,
  history: faClockRotateLeft,
  history_toggle_off: faClockRotateLeft,
  image: faImage,
  inbox: faInbox,
  insights: faChartLine,
  inventory_2: faBoxesStacked,
  library_add: faBookMedical,
  library_books: faBook,
  light_mode: faSun,
  lock: faLock,
  login: faRightToBracket,
  logout: faRightFromBracket,
  mail: faEnvelope,
  manage_accounts: faUserGear,
  menu: faBars,
  menu_book: faBookOpen,
  notifications: faBell,
  payments: faMoneyBillWave,
  photo_camera: faCamera,
  bolt: faBolt,
  fullscreen: faExpand,
  undo: faUndo,
  person: faUser,
  person_search: faUserCheck,
  print: faPrint,
  refresh: faRotateRight,
  save: faFloppyDisk,
  schedule: faClock,
  search: faMagnifyingGlass,
  security: faShieldHalved,
  settings: faGear,
  summarize: faFileLines,
  upload_file: faFileImport,
  view_list: faList,
  visibility: faEye,
  visibility_off: faEyeSlash,
  warning_amber: faTriangleExclamation,
};

/** Names whose glyph carries reading direction and must mirror under dir=rtl. */
const DIRECTIONAL_NAMES = new Set(['assignment_return', 'login', 'logout']);

export function resolveFaIcon(name: string): IconDefinition {
  return ICONS[name] ?? faInfo;
}

@Component({
  selector: 'app-fa-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [class.directional]="directional()"
      [attr.viewBox]="'0 0 ' + icon().icon[0] + ' ' + icon().icon[1]"
      aria-hidden="true"
      focusable="false"
      role="presentation"
    >
      @for (path of paths(); track $index) {
        <path [attr.d]="path" />
      }
    </svg>
  `,
  styles: [`
    :host { display: inline-flex; align-items: center; justify-content: center; line-height: 0; vertical-align: middle; }
    svg { width: 1em; height: 1em; fill: currentColor; flex: none; }
    /* Row 102: semantic direction arrows mirror in RTL. Chevron names are
       excluded on purpose — templates already pick left/right for the RTL
       reading flow (e.g. carousel paging), so flipping would invert them. */
    :host-context([dir='rtl']) svg.directional { transform: scaleX(-1); }
  `],
})
export class FaIconComponent {
  /** Historical Material icon name (mapped to FontAwesome) or unknown → info glyph. */
  readonly name = input('');

  protected readonly icon = computed(() => resolveFaIcon(this.name()));

  protected readonly directional = computed(() => DIRECTIONAL_NAMES.has(this.name()));

  protected readonly paths = computed<string[]>(() => {
    const path = this.icon().icon[4];
    return Array.isArray(path) ? path : [path];
  });
}
