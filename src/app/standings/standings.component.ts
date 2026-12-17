import { ResourcePipe } from '../shared/pipes/resource.pipe';
import { Component, OnInit } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { StandingsEntry } from '../shared/services/bowl.model';
import { BowlService } from '../shared/services/bowl.service';
import {
  SkyFlyoutService,
  SkyFlyoutInstance,
  SkyFlyoutConfig,
} from '@skyux/flyout';
import { StandingsFlyoutComponent } from './standings-flyout/standings-flyout.component';
import { StandingsFlyoutContext } from './standings-flyout/standings-flyout.context';
import { SkyWaitService } from '@skyux/indicators';
import { SkyDropdownModule } from '@skyux/popovers';
import { CommonModule } from '@angular/common';
import { SettingsService } from '../shared/services/settings.service';
import { AuthService } from '../shared/services/auth.service';
import { RouterModule } from '@angular/router';
import {
  rankStandings,
  SortDirection,
  sortStandings,
  StandingsSortKey,
} from '../shared/utils/standings.utils';

@Component({
  standalone: true,
  selector: 'app-standings',
  imports: [CommonModule, SkyDropdownModule, ResourcePipe, RouterModule],
  providers: [SettingsService],
  templateUrl: './standings.component.html',
  styleUrls: ['./standings.component.scss'],
})
export class StandingsComponent implements OnInit {
  public standings: StandingsEntry[] = [];
  public userEntries: StandingsEntry[] = [];
  public currentUserId: string | null = null;
  public isLoggedIn = false;
  public flyout: SkyFlyoutInstance<any> | undefined;
  public isAdmin = false;
  public currentYear = 0;
  public currentContestYear = 0;
  public showIncompleteEntryWarning = false;
  public years: number[] = [2026, 2024, 2023, 2022, 2021, 2020, 2019];

  public activeSort: StandingsSortKey | null = null;
  public sortDirection: SortDirection = 'descending';

  constructor(
    private titleService: Title,
    private svc: BowlService,
    private flyoutService: SkyFlyoutService,
    private waitSvc: SkyWaitService,
    private settings: SettingsService,
    private authService: AuthService
  ) {
    // Check admin status
    this.isAdmin = this.authService.isAdmin();
    // Get current user ID if logged in
    const userId = this.authService.getCurrentUserId();
    if (userId) {
      this.currentUserId = userId;
      this.isLoggedIn = true;
    }
  }

  public ngOnInit() {
    this.titleService.setTitle("Bowl Pick'em - Standings");

    this.settings.settings$.subscribe((settings) => {
      this.currentYear = settings.current_year;
      this.currentContestYear = settings.current_year;
      this.retrieveStandings(this.currentYear);
    });
  }

  public retrieveStandings(year: number) {
    // this.waitSvc.beginNonBlockingPageWait();

    this.svc.getStandings(year).subscribe((result: StandingsEntry[]) => {
      const rankedStandings = rankStandings(result);
      this.standings = rankedStandings;

      // Filter user entries if logged in and user_id data is available
      if (this.isLoggedIn && this.currentUserId) {
        const userIdNum = parseInt(this.currentUserId, 10);
        this.userEntries = rankedStandings.filter(
          (entry) => entry.user_id === userIdNum
        );
        const entryIds = this.userEntries
          .filter((entry) => entry.entry_id)
          .map((entry) => entry.entry_id!);
        if (year === this.currentContestYear) {
          this.svc.hasIncompleteBonusPointGames(entryIds).subscribe({
            next: (hasIncompleteEntry) => {
              this.showIncompleteEntryWarning = hasIncompleteEntry;
            },
            error: () => {
              this.showIncompleteEntryWarning = false;
            },
          });
        } else {
          this.showIncompleteEntryWarning = false;
        }
      } else {
        this.showIncompleteEntryWarning = false;
      }

      // this.waitSvc.endNonBlockingPageWait();
      return result;
    });
  }

  public onNameClick(id: number, userId: number) {
    const record: StandingsFlyoutContext = {
      entryId: id.toString(),
      entryUserId: userId,
    };

    const flyoutConfig: SkyFlyoutConfig = {
      providers: [
        {
          provide: StandingsFlyoutContext,
          useValue: record,
        },
      ],
      defaultWidth: 700,
    };
    this.flyout = this.flyoutService.open(
      StandingsFlyoutComponent,
      flyoutConfig
    );

    this.flyout.closed.subscribe(() => {
      this.flyout = undefined;
    });
  }

  public updateYear(year: number) {
    this.currentYear = year;
    // Reset sort state when changing years
    this.activeSort = null;
    this.sortDirection = 'descending';
    this.retrieveStandings(year);
  }

  public sortBy(key: StandingsSortKey): void {
    if (this.activeSort === key) {
      this.sortDirection =
        this.sortDirection === 'descending' ? 'ascending' : 'descending';
    } else {
      this.activeSort = key;
      this.sortDirection = 'descending';
    }

    this.standings = sortStandings(this.standings, key, this.sortDirection);
  }

  public isSortedBy(key: StandingsSortKey): boolean {
    return this.activeSort === key;
  }
}
