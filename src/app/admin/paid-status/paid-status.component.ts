import { Component, EventEmitter, OnInit, Output } from '@angular/core';
import { BowlService } from '../../shared/services/bowl.service';
import { Entry } from '../../shared/services/bowl.model';
import { mergeMap } from 'rxjs/operators';
import {
  SkyConfirmInstance,
  SkyConfirmService,
  SkyConfirmType,
} from '@skyux/modals';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SettingsService } from 'src/app/shared/services/settings.service';
import { StatusIndicatorComponent } from 'src/app/shared/status-indicator/status-indicator.component';
import { ResourcePipe } from '../../shared/pipes/resource.pipe';

@Component({
  standalone: true,
  selector: 'app-paid-status',
  imports: [CommonModule, FormsModule, StatusIndicatorComponent, ResourcePipe],
  providers: [SettingsService],
  templateUrl: './paid-status.component.html',
  styleUrls: ['./paid-status.component.scss'],
})
export class PaidStatusComponent implements OnInit {
  @Output()
  public numberOfEntrants = new EventEmitter<string>();

  public entries: Entry[] = [];
  public numUnpaidEntries = 0;
  public numPaidEntries = 0;
  public selectedAction: any;
  public selectedText: any;
  public showPaidEntries = false;
  private currentYear: number = 0;

  constructor(
    private svc: BowlService,
    private confirmService: SkyConfirmService,
    private settings: SettingsService
  ) {}

  public ngOnInit() {
    this.settings.settings$.subscribe((settings) => {
      this.currentYear = settings.current_year;
      this.refresh();
    });
  }

  public refresh() {
    this.svc.getEntries(this.currentYear).subscribe((result: Entry[]) => {
      this.entries = result;

      this.sortEntriesByPaidStatus();
      this.calculatePaidTotal();
    });
  }

  // sorts entries by paid status, unpaid then paid
  public sortEntriesByPaidStatus() {
    if (this.entries) {
      this.entries.sort((a: Entry, b: Entry) => {
        return Number(a.paid) - Number(b.paid);
      });
    }
  }

  public getDisplayedEntries(): Entry[] {
    if (this.showPaidEntries) {
      return this.entries;
    }
    return this.entries.filter((entry) => entry.paid === false);
  }

  public togglePaid(id: string) {
    this.svc
      .togglePaid(id)
      .pipe(
        mergeMap(() => {
          return this.svc.getEntries(this.currentYear);
        })
      )
      .subscribe((result: Entry[]) => {
        this.entries = result;
        this.calculatePaidTotal();
        this.sortEntriesByPaidStatus();
      });
  }

  public deleteEntry(id: string) {
    const dialog: SkyConfirmInstance = this.confirmService.open({
      message: 'Delete entry ' + id,
      body: 'Are you sure you want to delete this entry?',
      type: SkyConfirmType.YesCancel,
    });

    dialog.closed.subscribe((result: any) => {
      if (result.action === 'yes') {
        this.svc.deleteEntry(id).subscribe(() => {
          this.refresh();
          this.calculatePaidTotal();
        });
      }
    });
  }

  private calculatePaidTotal() {
    if (this.entries) {
      this.numPaidEntries = this.entries.filter(function (entry) {
        return entry.paid === true;
      }).length;

      this.numUnpaidEntries = this.entries.filter(function (entry) {
        return entry.paid === false;
      }).length;

      //   <span class="label">
      //   {{ this.numUnpaidEntries }} Unpaid - {{ this.numPaidEntries }} Paid -
      //   {{ this.numPaidEntries + this.numUnpaidEntries }} Total
      // </span>
      const foo =
        this.numUnpaidEntries +
        ' Unpaid - ' +
        this.numPaidEntries +
        ' Paid - ' +
        this.entries +
        ' Total';
      this.numberOfEntrants.emit(foo);
    }
  }
}
