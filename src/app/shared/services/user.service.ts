import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_CONSTANTS } from '../constants/api.constants';
import {
  AdminUser,
  AdminUserListResponse,
  CreateAdminUserRequest,
  ResetAdminUserPasswordRequest,
  UpdateAdminUserRequest,
} from '../models/user.model';

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private readonly usersUrl = API_CONSTANTS.USER_API_URL;

  constructor(private http: HttpClient) {}

  public getUsers(): Observable<AdminUser[]> {
    return this.http.get<AdminUserListResponse>(`${this.usersUrl}/list`);
  }

  public getUser(id: number): Observable<AdminUser> {
    return this.http.get<AdminUser>(`${this.usersUrl}?id=${id}`);
  }

  public createUser(request: CreateAdminUserRequest): Observable<AdminUser> {
    return this.http.put<AdminUser>(this.usersUrl, request);
  }

  public updateUser(request: UpdateAdminUserRequest): Observable<AdminUser> {
    return this.http.post<AdminUser>(this.usersUrl, request);
  }

  public resetPassword(
    request: ResetAdminUserPasswordRequest
  ): Observable<void> {
    return this.http.post<void>(`${this.usersUrl}/password`, request);
  }

  /** The backend permanently deletes the user; it does not expose a deactivate flag. */
  public deleteUser(id: number): Observable<void> {
    return this.http.delete<void>(`${this.usersUrl}?id=${id}`);
  }
}
