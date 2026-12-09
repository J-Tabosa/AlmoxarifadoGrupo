import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
@Injectable({ providedIn: 'root' })
export class ApiService {
  constructor(private http: HttpClient) {}
  readonly estado = signal<'pendente' | 'conectada' | 'erro'>('pendente');
  private acompanhar<T>(req: Observable<T>): Observable<T> {
    return req.pipe(tap({ next: () => this.estado.set('conectada'), error: () => this.estado.set('erro') }));
  }
  get<T>(rota: string): Observable<T> {
    return this.acompanhar(this.http.get<T>('/api/' + rota));
  }
  post<T>(rota: string, corpo: unknown): Observable<T> {
    return this.acompanhar(this.http.post<T>('/api/' + rota, corpo));
  }
  put<T>(rota: string, corpo: unknown): Observable<T> {
    return this.acompanhar(this.http.put<T>('/api/' + rota, corpo));
  }
  delete<T>(rota: string): Observable<T> {
    return this.acompanhar(this.http.delete<T>('/api/' + rota));
  }
}
