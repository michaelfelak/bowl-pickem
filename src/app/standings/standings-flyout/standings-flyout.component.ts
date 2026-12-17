import { ResourcePipe } from '../../shared/pipes/resource.pipe';
import { Component, OnInit } from '@angular/core';
import { BowlService } from '../../shared/services/bowl.service';
import { AuthService } from '../../shared/services/auth.service';
import {
  CompletedEntry,
  CompletedPick,
  PlayoffPickFlyout,
} from '../../shared/services/bowl.model';
import { StandingsFlyoutContext } from './standings-flyout.context';
import { CommonModule } from '@angular/common';
import { catchError, mergeMap, of } from 'rxjs';
import { StatusIndicatorComponent } from '../../shared/status-indicator/status-indicator.component';
import { SchoolLogoComponent } from '../../shared/school-logo/school-logo.component';
import { parseEasternTimestamp } from '../../shared/utils/date.utils';


@Component({
  standalone: true,
  selector: 'app-standings-flyout',
  imports: [CommonModule, StatusIndicatorComponent, SchoolLogoComponent, ResourcePipe],
  templateUrl: './standings-flyout.component.html',
  styleUrls: ['./standings-flyout.component.scss'],
})
export class StandingsFlyoutComponent implements OnInit {
  public entry!: CompletedEntry;
  public picks: CompletedPick[] = [];
  public name!: string;
  public points = 0;
  public allBowlGamesPlayed = false;
  public isAdmin = false;
  public isUserOwnEntry = false;
  public currentUserId: string | null = null;
  public playoffDiagnostic = 'Loading playoff picks...';

  constructor(
    public context: StandingsFlyoutContext,
    private svc: BowlService,
    private authService: AuthService
  ) {
    this.isAdmin = this.authService.isAdmin();
    this.currentUserId = this.authService.getCurrentUserId();
  }

  public playoffPicks: PlayoffPickFlyout = {};

  public isGameInFuture(gameTime?: string): boolean {
    if (this.isAdmin) {
      return false;
    }

    if (!gameTime) {
      return false; // Show picks without game_time
    }
    const gameDate = parseEasternTimestamp(gameTime);
    return gameDate ? gameDate.getTime() > Date.now() : false;
  }

  public get hasPlayoffPicks(): boolean {
    return Boolean(
      this.playoffPicks?.school_1 ||
      this.playoffPicks?.school_2 ||
      this.playoffPicks?.champion
    );
  }

  public get hasDeterminedPlayoffResult(): boolean {
    return [
      this.playoffPicks?.school_1_correct,
      this.playoffPicks?.school_2_correct,
      this.playoffPicks?.champion_correct,
    ].some((value) => typeof value === 'boolean');
  }

  public get shouldShowPlayoffPicks(): boolean {
    return this.isAdmin || this.hasDeterminedPlayoffResult;
  }

  public checkIfAllBowlGamesPlayed(): boolean {
    if (!this.entry.picks || this.entry.picks.length === 0) {
      return false;
    }
    
    // Check if all picks have been played (no future games)
    const allPlayed = this.entry.picks.every((pick: CompletedPick) => {
      const gameTime = parseEasternTimestamp(pick.game_time);
      return gameTime ? gameTime.getTime() <= Date.now() : true;
    });
    
    return allPlayed;
  }

  public ngOnInit() {
    this.svc
      .getPlayoffPickForFlyout(this.context.entryId)
      .pipe(
        catchError((error) => {
          this.playoffDiagnostic =
            'Playoff picks endpoint failed; no championship or champion data was rendered.';
          console.error('Unable to load playoff picks for flyout', {
            entryId: this.context.entryId,
            error,
          });
          return of(null);
        }),
        mergeMap((playoffResult) => {
          this.playoffPicks = playoffResult || {};
          if (playoffResult && this.hasPlayoffPicks) {
            if (this.shouldShowPlayoffPicks) {
              this.playoffDiagnostic = '';
            } else {
              this.playoffDiagnostic =
                'Championship picks are hidden until the result is determined.';
              console.info('Flyout playoff picks hidden until result is determined', {
                entryId: this.context.entryId,
              });
            }
          } else if (!this.playoffDiagnostic.startsWith('Playoff picks endpoint failed')) {
            this.playoffDiagnostic =
              'Playoff picks endpoint returned no championship or champion values for this entry.';
            console.warn('Flyout playoff data diagnostic', {
              entryId: this.context.entryId,
              response: playoffResult,
            });
          }
          return this.svc.getStandingsEntry(this.context.entryId);
        })
      )
      .subscribe((result: any) => {
        this.entry = result;
        this.name = this.entry.entry_name!;
        
        // Check if entry is owned by the logged-in user
        if (this.currentUserId && this.context.entryUserId) {
          const userIdNum = parseInt(this.currentUserId, 10);
          this.isUserOwnEntry = this.context.entryUserId === userIdNum;
        }
        
        // For admins or entry owner, show all picks. For regular users, only show played games
        if (this.isAdmin || this.isUserOwnEntry) {
          this.picks = this.entry.picks || [];
        } else {
          // Filter picks to only show those that have already happened
          this.picks = this.entry.picks!.filter((pick: CompletedPick) => {
            const gameTime = parseEasternTimestamp(pick.game_time);
            return gameTime ? gameTime.getTime() <= Date.now() : true; // Show picks with no game_time as fallback
          });
        }
        
        this.picks.forEach((pick: CompletedPick) => {
          // Set correct1 and correct2 based on whether the picked team won
          if (pick.team_1_won || pick.team_2_won) {
            pick.correct1 = pick.team_1 ? (pick.team_1_won ? true : false) : undefined;
            pick.correct2 = pick.team_2 ? (pick.team_2_won ? true : false) : undefined;
          }
          if (pick.earned_points) {
            this.points += pick.earned_points;
          }
        });
        
        // Check if all bowl games have been played
        this.allBowlGamesPlayed = this.checkIfAllBowlGamesPlayed();
      });
  }
}
