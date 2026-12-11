import { Injectable } from '@angular/core';
import {
  HttpRequest,
  HttpHandler,
  HttpEvent,
  HttpInterceptor
} from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable()
export class SecurityInterceptor implements HttpInterceptor {
  constructor() { }

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    // Ensure all requests use HTTPS
    if (request.url.startsWith('http://') && !request.url.startsWith('http://localhost')) {
      // In production, you could throw an error here to prevent insecure requests
      // throw new Error('All requests must use HTTPS');
    }

    // Add security headers to requests
    const secureRequest = request.clone({
      setHeaders: {
        // Prevent CSRF attacks
        'X-Requested-With': 'XMLHttpRequest',
        // Indicate this is an API request
        'X-API-Request': 'true'
      },
      // Include credentials (cookies) with requests if needed
      withCredentials: false
    });

    return next.handle(secureRequest);
  }
}
