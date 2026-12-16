import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { DailyBlogComponent } from './blog/daily-blog.component';
import { BowlService } from './shared/services/bowl.service';
import { AuthService } from './shared/services/auth.service';
import { SettingsService } from './shared/services/settings.service';
import { ResourcePipe } from './shared/pipes/resource.pipe';
import { RouterModule } from '@angular/router';

@Component({
  standalone: true,
  selector: 'app-home',
  imports: [CommonModule, DailyBlogComponent, ResourcePipe, RouterModule],
  providers: [SettingsService],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss'],
})
export class HomeComponent implements OnInit {
  public showIncompleteEntryWarning = false;

  constructor(
    private titleService: Title,
    private bowlService: BowlService,
    private authService: AuthService,
    private settings: SettingsService
  ) {
    this.titleService.setTitle("Bowl Pick'em - Home");
  }

  ngOnInit(): void {
    const userId = this.authService.getCurrentUserId();
    if (!userId) {
      return;
    }

    this.settings.settings$.subscribe({
      next: (settings) => {
        this.bowlService.getStandings(settings.current_year).subscribe({
          next: (standings) => {
            const userIdNumber = Number(userId);
            const entryIds = standings
              .filter((entry) => entry.user_id === userIdNumber && entry.entry_id)
              .map((entry) => entry.entry_id!);
            this.bowlService.hasIncompleteBonusPointGames(entryIds).subscribe({
              next: (hasIncompleteEntry) => {
                this.showIncompleteEntryWarning = hasIncompleteEntry;
              },
              error: () => {
                this.showIncompleteEntryWarning = false;
              },
            });
          },
          error: () => {
            this.showIncompleteEntryWarning = false;
          },
        });
      },
      error: () => {
        this.showIncompleteEntryWarning = false;
      },
    });
  }
}
