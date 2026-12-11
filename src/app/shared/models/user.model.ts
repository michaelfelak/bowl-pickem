export interface AdminUser {
  id: number;
  username: string;
  email: string;
  is_admin: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface CreateAdminUserRequest {
  username: string;
  email: string;
  password: string;
  is_admin: boolean;
}

export interface UpdateAdminUserRequest {
  id: number;
  username: string;
  email: string;
  password: string;
  is_admin: boolean;
}

export interface ResetAdminUserPasswordRequest {
  id: number;
  password: string;
}

export type AdminUserListResponse = AdminUser[];
