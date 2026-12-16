import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ResourcePipe } from '../../../shared/pipes/resource.pipe';

export interface EditChange {
  game: string;
  team1Name?: string;
  team2Name?: string;
  gameTime?: string;
  teamChange?: string;
  details?: string;
  pointChange?: {
    from: number;
    to: number;
  };
}

@Component({
  standalone: true,
  selector: 'app-edit-confirmation',
  imports: [CommonModule, ResourcePipe],
  templateUrl: './edit-confirmation.component.html',
  styleUrls: ['./edit-confirmation.component.scss'],
})
export class EditConfirmationComponent {
  @Input() changes: EditChange[] = [];
  @Input() onConfirm: () => void = () => {};
  @Input() onCancel: () => void = () => {};

  hasChanges(): boolean {
    return this.changes && this.changes.length > 0;
  }
}
