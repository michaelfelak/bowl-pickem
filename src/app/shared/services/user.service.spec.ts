import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_CONSTANTS } from '../constants/api.constants';
import { UserService } from './user.service';

describe('UserService', () => {
  let service: UserService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [UserService],
    });
    service = TestBed.inject(UserService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists users from the admin user endpoint', () => {
    let users: unknown;
    service.getUsers().subscribe((result) => (users = result));

    const request = http.expectOne(`${API_CONSTANTS.USER_API_URL}/list`);
    expect(request.request.method).toBe('GET');
    request.flush([{
      id: 1,
      username: 'admin',
      email: 'admin@example.com',
      is_admin: true,
      created_at: '2026-01-01T00:00:00Z',
      last_login_at: null,
    }]);

    expect(users).toEqual([
      {
        id: 1,
        username: 'admin',
        email: 'admin@example.com',
        is_admin: true,
        created_at: '2026-01-01T00:00:00Z',
        last_login_at: null,
      },
    ]);
  });

  it('sends passwords only to the create and reset operations', () => {
    service.createUser({
      username: 'new-user',
      email: 'new@example.com',
      password: 'secret',
      is_admin: false,
    }).subscribe();
    const createRequest = http.expectOne(API_CONSTANTS.USER_API_URL);
    expect(createRequest.request.method).toBe('PUT');
    expect(createRequest.request.body).toEqual({
      username: 'new-user',
      email: 'new@example.com',
      password: 'secret',
      is_admin: false,
    });
    createRequest.flush({
      id: 2,
      username: 'new-user',
      email: 'new@example.com',
      is_admin: false,
      created_at: '2026-01-01T00:00:00Z',
      last_login_at: null,
    });

    service.resetPassword({ id: 2, password: 'new-secret' }).subscribe();
    const resetRequest = http.expectOne(
      `${API_CONSTANTS.USER_API_URL}/password`
    );
    expect(resetRequest.request.method).toBe('POST');
    expect(resetRequest.request.body).toEqual({ id: 2, password: 'new-secret' });
    resetRequest.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('deletes a user using the backend query parameter contract', () => {
    service.deleteUser(7).subscribe();

    const request = http.expectOne(`${API_CONSTANTS.USER_API_URL}?id=7`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });
  });
});
