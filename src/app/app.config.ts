import { ApplicationConfig, ErrorHandler, provideZoneChangeDetection, isDevMode } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { routes } from './app.routes';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { MAT_TOOLTIP_DEFAULT_OPTIONS } from '@angular/material/tooltip';
import { authInterceptor } from './core/interceptor/auth.interceptor';
import { provideServiceWorker } from '@angular/service-worker';
import { AppErrorHandler } from './core/error/app-error-handler';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    // خطاهای هندل‌نشده → صفحهٔ برند ۵۰۰ (ردیف ۱۲۹ چک‌لیست).
    { provide: ErrorHandler, useClass: AppErrorHandler },
    // Row 33: one tooltip style/delay for every page (keyboard shows it too via focus).
    { provide: MAT_TOOLTIP_DEFAULT_OPTIONS, useValue: { showDelay: 400, hideDelay: 150, touchendHideDelay: 400 } },
    // بازگرداندن اسکرول هنگام بازگشت/جلو و اسکرول به anchor — ردیف ۱۱۷ چک‌لیست.
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({
      scrollPositionRestoration: 'enabled',
      anchorScrolling: 'enabled',
    })),
    // Note: SSR/hydration is intentionally not enabled — this is a client-rendered
    // SPA (see git history "clear ssr from project"). Registering provideClientHydration
    // here previously had no effect and only added confusion.
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    provideAnimationsAsync(), provideServiceWorker('ngsw-worker.js', {
            enabled: !isDevMode(),
            registrationStrategy: 'registerWhenStable:30000'
          }),
  ]
};
