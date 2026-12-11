import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { SkyAlertModule } from '@skyux/indicators';
import {
  SkyConfirmInstance,
  SkyConfirmService,
  SkyConfirmType,
} from '@skyux/modals';
import { AdminUser } from '../../shared/models/user.model';
import { UserService } from '../../shared/services/user.service';
import { ResourcePipe } from '../../shared/pipes/resource.pipe';

type UserView = 'list' | 'view' | 'create' | 'edit' | 'reset';
type UserSortColumn =
  | 'username'
  | 'email'
  | 'is_admin'
  | 'created_at'
  | 'last_login_at';

function matchingPasswords(control: AbstractControl): ValidationErrors | null {
  const password = control.get('password')?.value;
  const confirmation = control.get('passwordConfirm')?.value;
  return password && confirmation && password !== confirmation
    ? { passwordMismatch: true }
    : null;
}

@Component({
  standalone: true,
  selector: 'app-admin-users',
  imports: [CommonModule, FormsModule, ReactiveFormsModule, SkyAlertModule, ResourcePipe],
  templateUrl: './users.component.html',
  styleUrls: ['./users.component.scss'],
})
export class UsersComponent implements OnInit {
  public users: AdminUser[] = [];
  public selectedUser: AdminUser | null = null;
  public view: UserView = 'list';
  public isLoading = false;
  public errorMessage = '';
  public successMessage = '';
  public searchTerm = '';
  public sortColumn: UserSortColumn = 'username';
  public sortDirection: 'asc' | 'desc' = 'asc';
  public openActionMenuUserId: number | null = null;

  public readonly createForm: FormGroup<{
    username: FormControl<string | null>;
    email: FormControl<string | null>;
    password: FormControl<string | null>;
    passwordConfirm: FormControl<string | null>;
    is_admin: FormControl<boolean>;
  }>;
  public readonly editForm: FormGroup<{
    username: FormControl<string | null>;
    email: FormControl<string | null>;
    is_admin: FormControl<boolean>;
  }>;
  public readonly resetForm: FormGroup<{
    password: FormControl<string | null>;
    passwordConfirm: FormControl<string | null>;
  }>;

  constructor(
    private readonly userService: UserService,
    private readonly formBuilder: FormBuilder,
    private readonly confirmService: SkyConfirmService
  ) {
    this.createForm = this.formBuilder.group(
      {
        username: new FormControl('', [Validators.required, Validators.minLength(3)]),
        email: new FormControl('', [Validators.required, Validators.email]),
        password: new FormControl('', [Validators.required, Validators.minLength(6)]),
        passwordConfirm: new FormControl('', Validators.required),
        is_admin: new FormControl(false, { nonNullable: true }),
      },
      { validators: matchingPasswords }
    );
    this.editForm = this.formBuilder.group({
      username: new FormControl('', [Validators.required, Validators.minLength(3)]),
      email: new FormControl('', [Validators.required, Validators.email]),
      is_admin: new FormControl(false, { nonNullable: true }),
    });
    this.resetForm = this.formBuilder.group(
      {
        password: new FormControl('', [Validators.required, Validators.minLength(6)]),
        passwordConfirm: new FormControl('', Validators.required),
      },
      { validators: matchingPasswords }
    );
  }

  public ngOnInit(): void {
    this.loadUsers();
  }

  public loadUsers(): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.userService.getUsers().subscribe({
      next: (users) => {
        this.users = users;
        this.isLoading = false;
      },
      error: () => this.showError('Unable to load users. Please try again.'),
    });
  }

  public get displayedUsers(): AdminUser[] {
    const searchTerm = this.searchTerm.trim().toLowerCase();
    const filteredUsers = searchTerm
      ? this.users.filter((user) =>
          `${user.username} ${user.email}`.toLowerCase().includes(searchTerm)
        )
      : this.users;

    return [...filteredUsers].sort((first, second) => {
      const firstValue = this.getSortValue(first, this.sortColumn);
      const secondValue = this.getSortValue(second, this.sortColumn);
      const comparison = firstValue < secondValue ? -1 : firstValue > secondValue ? 1 : 0;
      return this.sortDirection === 'asc' ? comparison : -comparison;
    });
  }

  public sortBy(column: UserSortColumn): void {
    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
      return;
    }

    this.sortColumn = column;
    this.sortDirection = 'asc';
  }

  public sortIndicator(column: UserSortColumn): string {
    if (this.sortColumn !== column) {
      return '';
    }
    return this.sortDirection === 'asc' ? ' ▲' : ' ▼';
  }

  public toggleActionMenu(userId: number): void {
    this.openActionMenuUserId =
      this.openActionMenuUserId === userId ? null : userId;
  }

  public async copyUserEmails(): Promise<void> {
    const emails = this.users
      .map((user) => user.email.trim())
      .filter((email) => email.length > 0);

    if (emails.length === 0) {
      this.showError('There are no user emails to copy.');
      return;
    }

    try {
      await navigator.clipboard.writeText(emails.join(', '));
      this.errorMessage = '';
      this.successMessage = `${emails.length} email${emails.length === 1 ? '' : 's'} copied for BCC.`;
    } catch {
      this.showError('Unable to copy the user emails. Please copy them manually.');
    }
  }

  public beginCreate(): void {
    this.clearMessages();
    this.closeActionMenu();
    this.createForm.reset();
    this.view = 'create';
  }

  public beginEdit(user: AdminUser): void {
    this.clearMessages();
    this.closeActionMenu();
    this.selectedUser = user;
    this.editForm.reset({
      username: user.username,
      email: user.email,
      is_admin: user.is_admin,
    });
    this.view = 'edit';
  }

  public beginView(user: AdminUser): void {
    this.clearMessages();
    this.closeActionMenu();
    this.selectedUser = user;
    this.view = 'view';
  }

  public beginReset(user: AdminUser): void {
    this.clearMessages();
    this.closeActionMenu();
    this.selectedUser = user;
    this.resetForm.reset();
    this.view = 'reset';
  }

  public cancel(): void {
    this.closeActionMenu();
    this.selectedUser = null;
    this.view = 'list';
    this.clearMessages();
  }

  public create(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }

    const { username, email, password, is_admin } = this.createForm.getRawValue();
    this.startMutation();
    this.userService.createUser({
      username: username!,
      email: email!,
      password: password!,
      is_admin: is_admin!,
    }).subscribe({
      next: () => {
        this.finishMutation('User created successfully.');
      },
      error: () => this.showError('Unable to create the user. Please try again.'),
    });
  }

  public update(): void {
    if (!this.selectedUser || this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }

    const { username, email, is_admin } = this.editForm.getRawValue();
    this.startMutation();
    this.userService.updateUser({
      id: this.selectedUser.id,
      username: username!,
      email: email!,
      password: '',
      is_admin: is_admin!,
    }).subscribe({
      next: () => this.finishMutation('User updated successfully.'),
      error: () => this.showError('Unable to update the user. Please try again.'),
    });
  }

  public resetPassword(): void {
    if (!this.selectedUser || this.resetForm.invalid) {
      this.resetForm.markAllAsTouched();
      return;
    }

    const { password } = this.resetForm.getRawValue();
    this.startMutation();
    this.userService.resetPassword({
      id: this.selectedUser.id,
      password: password!,
    }).subscribe({
      next: () => this.finishMutation('Password reset successfully.'),
      error: () => this.showError('Unable to reset the password. Please try again.'),
    });
  }

  public delete(user: AdminUser): void {
    this.closeActionMenu();
    const dialog: SkyConfirmInstance = this.confirmService.open({
      message: `Delete ${user.username}?`,
      body: 'This permanently deletes the user and cannot be undone.',
      type: SkyConfirmType.YesCancel,
    });

    dialog.closed.subscribe((result) => {
      if (result.action !== 'yes') {
        return;
      }

      this.startMutation();
      this.userService.deleteUser(user.id).subscribe({
        next: () => {
          this.successMessage = 'User deleted successfully.';
          this.loadUsers();
        },
        error: () => this.showError('Unable to delete the user. Please try again.'),
      });
    });
  }

  private finishMutation(message: string): void {
    this.isLoading = false;
    this.successMessage = message;
    this.createForm.reset();
    this.resetForm.reset();
    this.selectedUser = null;
    this.view = 'list';
    this.loadUsers();
  }

  private showError(message: string): void {
    this.isLoading = false;
    this.successMessage = '';
    this.errorMessage = message;
  }

  private startMutation(): void {
    this.isLoading = true;
    this.clearMessages();
  }

  private clearMessages(): void {
    this.errorMessage = '';
    this.successMessage = '';
  }

  private closeActionMenu(): void {
    this.openActionMenuUserId = null;
  }

  private getSortValue(user: AdminUser, column: UserSortColumn): string | number {
    if (column === 'is_admin') {
      return user.is_admin ? 1 : 0;
    }

    if (column === 'created_at' || column === 'last_login_at') {
      return user[column] ? new Date(user[column] as string).getTime() : 0;
    }

    return user[column].toLowerCase();
  }
}
