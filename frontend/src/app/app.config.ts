import { sessaoExpirada } from './core/sessao';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { MODO_API, modoApiInicial } from './core/modo-api';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideRouter(routes), provideHttpClient(withInterceptors([sessaoExpirada])), { provide: MODO_API, useFactory: modoApiInicial }],
};
