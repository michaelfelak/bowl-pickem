import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormsModule,
  ReactiveFormsModule,
  FormBuilder,
  FormArray,
  FormControl,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { BowlService } from '../../shared/services/bowl.service';
import { AuthService } from '../../shared/services/auth.service';
import {
  Entry,
  PickModel,
  Game,
  Bowl,
  PlayoffPick,
  PlayoffPickRequest,
  PlayoffSchool,
} from '../../shared/services/bowl.model';
import {
  PicksValidationService,
  ValidationResult,
} from '../../shared/services/picks-validation.service';
import { SkyWaitService, SkyAlertModule } from '@skyux/indicators';
import * as dayjs from 'dayjs';
import { SettingsService } from '../../shared/services/settings.service';
import { parseEasternTimestamp } from '../../shared/utils/date.utils';
import { BONUS_GAMES } from '../../shared/constants/bowl.constants';
import {
  EditConfirmationComponent,
  EditChange,
} from './edit-confirmation/edit-confirmation.component';
import { SkyToastModule, SkyToastService, SkyToastType } from '@skyux/toast';
import { Observable, of, take } from 'rxjs';
import { ResourcePipe } from '../../shared/pipes/resource.pipe';

interface EditablePick extends PickModel {
  gameLabel?: string;
  gameTime?: string;
  gameTimeDate?: Date;
  isPicked?: boolean;
  isEditable?: boolean;
  hasStarted?: boolean;
  isFinished?: boolean;
}

@Component({
  standalone: true,
  selector: 'app-edit-entry',
  imports: [
    CommonModule,
    RouterModule,
    FormsModule,
    ReactiveFormsModule,
    SkyAlertModule,
    EditConfirmationComponent,
    SkyToastModule,
    ResourcePipe,
  ],
  providers: [SettingsService, PicksValidationService, SkyToastService],
  templateUrl: './edit-entry.component.html',
  styleUrls: ['./edit-entry.component.scss'],
})
export class EditEntryComponent implements OnDestroy, OnInit {
  public entry: Entry | null = null;
  public picks: EditablePick[] = [];
  public games: Game[] = [];
  public bowls: Bowl[] = [];
  public playoffPick: PlayoffPick | null = null;
  public playoffSchools: PlayoffSchool[] = [];
  public playoffSchoolsA: PlayoffSchool[] = [];
  public playoffSchoolsB: PlayoffSchool[] = [];
  public isLoading = true;
  public isSaving = false;
  private entryOwnershipVerified = false;
  public showError = false;
  public showSuccess = false;
  public errorMsg: string = '';
  public successMsg: string = '';
  public playoffDiagnostic = '';
  public entryId: string = '';
  public currentYear: number = 0;
  public showConfirmationModal = false;
  public confirmationChanges: EditChange[] = [];
  public championshipSelectionsLocked = false;
  private championshipLockInterval?: ReturnType<typeof setInterval>;

  // Validation state
  public validationResult: ValidationResult | null = null;
  public pointValues: number[] = [1, 3, 5];
  public newYearsPointValues: number[] = [1, 3, 5, 10];
  public availablePointValues: Record<number, boolean> = {};

  // Game count header properties
  public gamesPicked: number = 0;
  public totalGames: number = 0;
  public threePointGames: number = 0;
  public fivePointGames: number = 0;
  public tenPointGames: number = 0;
  public maxThreePointGames: number = 5;
  public maxFivePointGames: number = 5;
  public maxTenPointGames: number = 1;
  public totalPossiblePoints: number = 0;

  // Form
  pickForm = this.formBuilder.group({
    picks: new FormArray([]),
  });

  playoffForm = this.formBuilder.group({
    school1: new FormControl(0),
    school2: new FormControl(0),
    champion: new FormControl(0),
  });
  entryNameControl = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(100)],
  });

  get pickFormArray(): FormArray {
    return this.pickForm.get('picks') as FormArray;
  }

  get pickFormControls(): any[] {
    return this.pickFormArray.controls;
  }

  constructor(
    private titleService: Title,
    private bowlService: BowlService,
    private authService: AuthService,
    private route: ActivatedRoute,
    private router: Router,
    private waitService: SkyWaitService,
    private settings: SettingsService,
    private validationService: PicksValidationService,
    private formBuilder: FormBuilder,
    private skyToastService: SkyToastService
  ) {}

  ngOnInit(): void {
    this.entryId = this.route.snapshot.paramMap.get('id') || '';

    if (!this.entryId) {
      this.handleError('Entry ID not found');
      return;
    }

    this.titleService.setTitle("Edit Entry - Bowl Pick'em");

    if (!this.authService.isAuthenticated()) {
      this.router.navigate(['/login']);
      return;
    }

    this.settings.settings$.pipe(take(1)).subscribe({
      next: (settings) => {
        this.currentYear = settings.current_year;
        this.loadData();
      },
      error: () => {
        this.handleError('Failed to load contest settings');
        this.isLoading = false;
      },
    });
  }

  private setupFormValueChanges(): void {
    this.pickForm.valueChanges.subscribe(() => {
      if (!this.isLoading) {
        this.validatePicks();
      }
    });

    this.playoffForm.valueChanges.subscribe(() => {
      if (!this.isLoading) {
        this.validatePicks();
      }
    });

    // Also watch for points changes on individual controls (including disabled ones)
    this.pickFormArray.controls.forEach((control) => {
      const pointsControl = control.get('points');
      if (pointsControl) {
        // Monitor statusChanges to catch disabled control updates
        pointsControl.statusChanges.subscribe(() => {
          if (!this.isLoading) {
            this.validatePicks();
          }
        });

        pointsControl.valueChanges.subscribe(() => {
          if (!this.isLoading) {
            this.validatePicks();
          }
        });
      }
    });
  }

  private loadData(): void {
    this.waitService.beginNonBlockingPageWait();

    const currentUserId = this.authService.getCurrentUserId();
    Promise.all([
      this.bowlService.getEntryWithPicks(this.entryId).toPromise(),
      currentUserId
        ? this.bowlService.getUserEntries(currentUserId).toPromise()
        : Promise.resolve([]),
    ])
      .then(([entryData, userEntries]) => {
        if (!this.isEntryOwner(entryData, userEntries || [])) {
          this.handleError('You are not authorized to edit this entry.');
          this.waitService.endNonBlockingPageWait();
          this.isLoading = false;
          return;
        }

        this.entryOwnershipVerified = true;
        this.entry = entryData;
        const entryYear = entryData?.year || this.currentYear;
        this.currentYear = entryYear;
        this.entryNameControl.setValue(
          entryData?.name || entryData?.entry_name || '',
          { emitEvent: false }
        );
        this.playoffPick = entryData?.playoff_pick || null;
        return Promise.all([
          this.bowlService.getGames(entryYear).toPromise(),
          this.bowlService.getBowlList().toPromise(),
          this.bowlService.getPlayoffSchools(entryYear).toPromise(),
        ]).then(([games, bowls, playoffSchools]) => {
          this.games = games || [];
          this.bowls = bowls || [];
          this.setPlayoffSchools(playoffSchools || []);
          this.setPlayoffFormValues();
          this.updateChampionshipSelectionLock();
          this.processPicks(entryData?.picks || []);
          this.buildPickForm();
          this.setupFormValueChanges();
          this.setPlayoffDiagnostic(entryYear);
          this.championshipLockInterval = setInterval(
            () => this.updateChampionshipSelectionLock(),
            1000
          );

          this.waitService.endNonBlockingPageWait();
          this.isLoading = false;
          this.validatePicks();
        });
      })
      .catch((error) => {
        this.playoffDiagnostic =
          'Playoff data request failed; championship controls may not display.';
        console.error('Unable to load edit-entry data', {
          entryId: this.entryId,
          year: this.currentYear,
          error,
        });
        this.handleError('Failed to load entry details');
        this.waitService.endNonBlockingPageWait();
        this.isLoading = false;
      });
  }

  ngOnDestroy(): void {
    if (this.championshipLockInterval) {
      clearInterval(this.championshipLockInterval);
    }
  }

  private setPlayoffDiagnostic(year: number): void {
    const selectedIds = [
      this.playoffPick?.school1_id,
      this.playoffPick?.school2_id,
      this.playoffPick?.champion_school_id,
    ].filter((id): id is number => id !== undefined && id !== null);
    const availableIds = new Set(
      this.playoffSchools.map((school) => school.school_id)
    );

    if (this.playoffSchools.length === 0) {
      this.playoffDiagnostic =
        `Playoff school endpoint returned no schools for year ${year}; championship controls cannot display.`;
    } else if (!this.playoffPick) {
      this.playoffDiagnostic =
        `Entry endpoint returned no saved playoff pick for entry ${this.entryId}.`;
    } else if (selectedIds.some((id) => !availableIds.has(id))) {
      this.playoffDiagnostic =
        `Entry returned playoff pick IDs [${selectedIds.join(', ')}], but the year ${year} school list does not contain all of them.`;
    } else {
      this.playoffDiagnostic = '';
    }

    if (this.playoffDiagnostic) {
      console.warn('Edit-entry playoff data diagnostic', {
        entryId: this.entryId,
        year,
        playoffPick: this.playoffPick,
        playoffSchoolCount: this.playoffSchools.length,
        message: this.playoffDiagnostic,
      });
    }
  }

  /**
   * Process picks to add game information and formatting
   */
  private processPicks(picks: PickModel[]): void {
    this.picks = picks.map((pick) => {
      const game = this.games.find(
        (g) => String(g.ID) === String(pick.game_id)
      );
      // Try to get game time from games array first, then fall back to pick's game_time
      const gameTimeStr = game?.GameTime || pick.game_time;
      const gameTimeDate = parseEasternTimestamp(gameTimeStr);
      const hasStarted = gameTimeDate
        ? Date.now() >= gameTimeDate.getTime()
        : false;

      // Allow editing only if game time is in the future
      const isEditable = !hasStarted;
      
      // Game is finished if both scores are entered (non-zero or non-undefined)
      const isFinished = hasStarted && (pick.score_1 !== undefined && pick.score_1 !== null && pick.score_2 !== undefined && pick.score_2 !== null);

      return {
        ...pick,
        gameLabel: this.getGameLabel(pick),
        gameTime: gameTimeDate ? this.formatGameTime(gameTimeDate) : 'TBD',
        gameTimeDate: gameTimeDate,
        isPicked: !!(pick.team_1_picked || pick.team_2_picked),
        isEditable: isEditable,
        hasStarted: hasStarted,
        isFinished: isFinished,
      };
    });
  }

  private formatGameTime(gameTime: Date): string {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(gameTime);
  }

  private setPlayoffSchools(schools: PlayoffSchool[]): void {
    const leftSeeds = [1, 4, 5, 12, 8, 9];
    const rightSeeds = [2, 3, 6, 7, 10, 11];

    this.playoffSchools = schools.sort(
      (a, b) => (a.seed_number || 0) - (b.seed_number || 0)
    );
    this.playoffSchoolsA = this.playoffSchools.filter((school) =>
      leftSeeds.includes(school.seed_number)
    );
    this.playoffSchoolsB = this.playoffSchools.filter((school) =>
      rightSeeds.includes(school.seed_number)
    );
  }

  private setPlayoffFormValues(): void {
    this.playoffForm.patchValue({
      school1: this.playoffPick?.school1_id || 0,
      school2: this.playoffPick?.school2_id || 0,
      champion: this.playoffPick?.champion_school_id || 0,
    }, { emitEvent: false });
  }

  private updateChampionshipSelectionLock(): void {
    this.championshipSelectionsLocked = this.games
      .filter((game) => this.isCfpFirstRoundGame(game))
      .some(
        (game) =>
          !!game.GameTime && Date.now() >= game.GameTime.getTime()
      );

    const controls = [
      this.playoffForm.get('school1'),
      this.playoffForm.get('school2'),
      this.playoffForm.get('champion'),
    ];

    controls.forEach((control) => {
      if (!control) {
        return;
      }

      if (this.championshipSelectionsLocked) {
        control.disable({ emitEvent: false });
      } else {
        control.enable({ emitEvent: false });
      }
    });
  }

  private isCfpFirstRoundGame(game: Game): boolean {
    const bowlName = this.bowls
      .find((bowl) => String(bowl.id) === String(game.BowlID))
      ?.name;

    return (
      bowlName?.trim().toLowerCase().replace(/\s+bowl$/, '') ===
      'cfp first round'
    );
  }

  /**
   * Build reactive form with existing picks
   */
  private buildPickForm(): void {
    this.picks.forEach((pick, index) => {
      this.pickFormArray.push(
        this.formBuilder.group({
          game_id: new FormControl(pick.game_id),
          team_1_picked: new FormControl({
            value: pick.team_1_picked || false,
            disabled: !pick.isEditable,
          }),
          team_2_picked: new FormControl({
            value: pick.team_2_picked || false,
            disabled: !pick.isEditable,
          }),
          team_1_name: new FormControl(pick.team_1_name),
          team_2_name: new FormControl(pick.team_2_name),
          points: new FormControl({
            value: pick.points || 1,
            disabled: !pick.isEditable,
          }),
          gameLabel: new FormControl(pick.gameLabel),
          bowlName: new FormControl(pick.bowl_name),
          gameTime: new FormControl(pick.gameTime),
          isEditable: new FormControl(pick.isEditable),
          hasStarted: new FormControl(pick.hasStarted),
          isFinished: new FormControl(pick.isFinished),
        })
      );
    });
  }

  /**
   * Get a readable game label (e.g., "Team1 vs Team2 - Bowl Name")
   */
  private getGameLabel(pick: PickModel): string {
    return `${pick.bowl_name} Bowl`;
  }

  public isTenPointGame(bowlName?: string): boolean {
    const normalizedName = bowlName
      ?.replace(/\s+bowl$/i, '')
      .trim()
      .toLowerCase();

    return !!normalizedName && BONUS_GAMES.some(
      (bonusGame) => bonusGame.toLowerCase() === normalizedName
    );
  }

  /**
   * Get the picked team name
   */
  public getPickedTeam(pick: PickModel): string {
    if (pick.team_1_picked) {
      return pick.team_1_name || 'Team 1';
    } else if (pick.team_2_picked) {
      return pick.team_2_name || 'Team 2';
    }
    return 'Not Picked';
  }

  /**
   * Toggle a team selection for a pick
   */
  public togglePick(formIndex: number, teamNumber: 1 | 2): void {
    const pickControl = this.pickFormArray.at(formIndex);
    if (!pickControl.get('isEditable')?.value) return;

    if (teamNumber === 1) {
      const team1Value = pickControl.get('team_1_picked')?.value;
      pickControl.patchValue({
        team_1_picked: !team1Value,
        team_2_picked: false,
      });
    } else {
      const team2Value = pickControl.get('team_2_picked')?.value;
      pickControl.patchValue({
        team_2_picked: !team2Value,
        team_1_picked: false,
      });
    }
  }

  /**
   * Check if team is selected
   */
  public isTeamSelected(formIndex: number, teamNumber: 1 | 2): boolean {
    const pickControl = this.pickFormArray.at(formIndex);
    return teamNumber === 1
      ? pickControl.get('team_1_picked')?.value
      : pickControl.get('team_2_picked')?.value;
  }

  /**
   * Validate picks and update validation state
   */
  private validatePicks(): void {
    const picksFromForm = this.pickFormArray.getRawValue() as PickModel[];

    // Create a combined picks array that includes locked game data from original picks
    const picksToValidate = picksFromForm.map((pick, index) => {
      const original = this.picks[index];
      // For locked games, use the original pick's points
      // For editable games, use the form's current values
      let points = original.isEditable
        ? pick.points || 1
        : original.points || 1;
      return {
        ...pick,
        points: Number(points) || 1,
      };
    });

    this.validationResult =
      this.validationService.validateBonusPoints(picksToValidate);
    this.availablePointValues = this.validationService.getAvailablePointValues(
      picksToValidate,
      this.pointValues
    );

    // Update game count header statistics
    this.totalGames = this.picks.length;
    this.gamesPicked = picksToValidate.filter(
      (p) => p.team_1_picked || p.team_2_picked
    ).length;
    this.threePointGames = picksToValidate.filter((p) => p.points === 3).length;
    this.fivePointGames = picksToValidate.filter((p) => p.points === 5).length;
    this.tenPointGames = picksToValidate.filter((p) => p.points === 10).length;

    // Calculate and cache total possible points
    this.totalPossiblePoints = picksToValidate.reduce(
      (sum, pick) =>
        sum +
        ((pick.team_1_picked || pick.team_2_picked) ? pick.points : 0),
      0
    ) + this.getSelectedPlayoffPoints();
  }

  private getSelectedPlayoffPoints(): number {
    const playoffValues = this.playoffForm.getRawValue();
    let points = 0;
    if (playoffValues.school1) {
      points += 2;
    }
    if (playoffValues.school2) {
      points += 2;
    }
    if (playoffValues.champion) {
      points += 5;
    }
    return points;
  }

  /**
   * Calculate the total points value for all picks in the form
   */
  public calculateTotalPoints(): number {
    if (!this.pickFormArray) return 0;

    let total = 0;
    this.pickFormArray.controls.forEach((control, index) => {
      const original = this.picks[index];
      // For editable games, use the form's current value
      // For locked games, use the original value
      let points = original.isEditable
        ? control.get('points')?.value || 1
        : original.points || 1;
      // Ensure points is a number (form values come as strings)
      total += Number(points) || 1;
    });

    return total;
  }

  /**
   * Calculate the fixed maximum point total for this entry.
   * The 11 bonus slots are replaced by their bonus values, and the
   * championship picks contribute 9 points.
   */
  public calculateMaxPossiblePoints(): number {
    const bonusGameCount =
      this.maxThreePointGames +
      this.maxFivePointGames +
      this.maxTenPointGames;
    const bonusPoints =
      this.maxThreePointGames * 3 +
      this.maxFivePointGames * 5 +
      this.maxTenPointGames * 10;
    const championshipPoints = 9;

    return (
      Math.max(0, this.totalGames - bonusGameCount) +
      bonusPoints +
      championshipPoints
    );
  }

  /**
   * Get available points for a specific pick
   */
  public getAvailablePoints(formIndex: number): number[] {
    const pickControl = this.pickFormArray.at(formIndex);
    const pick = this.picks[formIndex];

    // Check if this is a bonus game by checking the bowl name
    const bowlName = pick?.bowl_name || '';
    const isNewYearsGame = this.settings.isBonusGame(bowlName);

    const basePoints = isNewYearsGame
      ? this.newYearsPointValues
      : this.pointValues;

    return basePoints; // Return all available points without filtering
  }

  /**
   * Save changes to the entry
   */
  public saveChanges(): void {
    if (!this.entry || !this.validationResult?.isValid) {
      this.handleError('Please fix validation errors before saving.');
      return;
    }
    if (this.entryNameControl.invalid || !this.entryNameControl.value.trim()) {
      this.entryNameControl.markAsTouched();
      this.handleError('Please enter an entry name before saving.');
      return;
    }

    this.updateChampionshipSelectionLock();
    if (this.championshipSelectionsLocked && this.hasPlayoffPicksChanged()) {
      this.handleError(
        'Championship and national champion selections are locked because a CFP First Round game has started.'
      );
      return;
    }

    // Get all picks from form
    const picksFromForm = this.pickFormArray.getRawValue() as PickModel[];

    // Check if any games being edited have now started
    const now = dayjs();
    const gamesWithChanges = picksFromForm.map((pick, index) => {
      const original = this.picks[index];
      const hasChanged = this.hasPickChanged(original, pick);
      return { pick, original, hasChanged, index };
    });

    // Check if any games with changes have started
    const startedGamesBeingEdited = gamesWithChanges.filter(({ original, hasChanged }) => {
      if (!hasChanged) return false;
      return original.gameTimeDate
        ? now.isAfter(dayjs(original.gameTimeDate))
        : false;
    });

    if (startedGamesBeingEdited.length > 0) {
      this.handleError(
        'One or more games you are editing have already started. Please refresh the page and try again.'
      );
      return;
    }

    // Track changes between original and current state
    const changes: EditChange[] = [];
    picksFromForm.forEach((pick, index) => {
      const original = this.picks[index];
      // Only track changes for editable picks
      if (!original.isEditable) return;

      let hasChanged = false;
      const change: EditChange = {
        game:
          original.bowl_name ||
          original.gameLabel ||
          `${original.team_1_name} vs ${original.team_2_name}`,
        team1Name: original.team_1_name,
        team2Name: original.team_2_name,
        gameTime: original.gameTime,
      };

      // Check for team changes
      if (
        original.team_1_picked !== pick.team_1_picked ||
        original.team_2_picked !== pick.team_2_picked
      ) {
        const originalTeam = original.team_1_picked
          ? original.team_1_name
          : original.team_2_picked
          ? original.team_2_name
          : 'No pick';
        const newTeam = pick.team_1_picked
          ? pick.team_1_name
          : pick.team_2_picked
          ? pick.team_2_name
          : 'No pick';
        if (originalTeam !== newTeam) {
          change.teamChange = newTeam;
          hasChanged = true;
        }
      }

      // Check for point changes
      if ((original.points || 1) !== (pick.points || 1)) {
        change.pointChange = {
          from: original.points || 1,
          to: pick.points || 1,
        };
        hasChanged = true;
      }

      if (hasChanged) {
        changes.push(change);
      }
    });

    const originalEntryName = this.entry?.name || this.entry?.entry_name || '';
    const newEntryName = this.entryNameControl.value.trim();
    if (originalEntryName !== newEntryName) {
      changes.unshift({
        game: 'Entry Name',
        details: `Changed from "${originalEntryName}" to "${newEntryName}"`,
      });
    }

    this.addPlayoffChanges(changes);

    // Store changes and show confirmation modal
    this.confirmationChanges = changes;
    this.showConfirmationModal = true;
  }

  /**
   * Handle confirmation modal confirm action
   */
  public confirmChanges(): void {
    this.showConfirmationModal = false;
    this.performSave();
  }

  /**
   * Handle confirmation modal cancel action
   */
  public cancelChanges(): void {
    this.showConfirmationModal = false;
  }

  /**
   * Perform the actual save operation
   */
  private performSave(): void {
    if (!this.entryOwnershipVerified || !this.isEntryOwner(this.entry)) {
      this.handleError('You are not authorized to edit this entry.');
      return;
    }

    const picksFromForm = this.pickFormArray.getRawValue() as PickModel[];
    this.updateChampionshipSelectionLock();

    if (this.championshipSelectionsLocked && this.hasPlayoffPicksChanged()) {
      this.handleError(
        'Championship and national champion selections are locked because a CFP First Round game has started.'
      );
      return;
    }

    this.isSaving = true;
    this.showError = false;
    this.showSuccess = false;

    // Check current time against game times one more time before saving
    const now = dayjs();
    const startedGamesBeingSaved = picksFromForm.filter((pick, index) => {
      if (!this.hasPickChanged(this.picks[index], pick)) {
        return false;
      }

      return this.picks[index].gameTimeDate
        ? now.isAfter(dayjs(this.picks[index].gameTimeDate))
        : false;
    });

    // If a changed game has started since confirmation, prevent save
    if (startedGamesBeingSaved.length > 0) {
      this.isSaving = false;
      this.handleError(
        'One or more games you are editing have already started. Please refresh the page and try again.'
      );
      return;
    }

    // Send only changed picks; unchanged started games must remain untouched.
    const changedPicks = picksFromForm.filter(
      (pick, index) =>
        this.picks[index].isEditable && this.hasPickChanged(this.picks[index], pick)
    );
    const originalEntryName = this.entry?.name || this.entry?.entry_name || '';
    const newEntryName = this.entryNameControl.value.trim();
    const entryNameChanged = originalEntryName !== newEntryName;

    // Prepare entry data with only editable picks
    const entryData = {
      entry_id: Number(this.entryId),
      picks: changedPicks,
      name: newEntryName,
    };

    const savePicks$ =
      changedPicks.length > 0 || entryNameChanged
        ? this.bowlService.saveEntry(entryData)
        : of(null);

    savePicks$.subscribe({
      next: (response) => {
        this.savePlayoffPicksIfChanged().subscribe({
          next: () => {
            this.isSaving = false;
            this.successMsg = 'Your picks have been updated successfully!';
            this.showSuccess = true;

            this.skyToastService.openMessage(
              'Your picks have been updated successfully!',
              {
                type: SkyToastType.Success,
                autoClose: true,
              }
            );
          },
          error: () => {
            this.isSaving = false;
            this.handleError('Bowl picks were saved, but playoff picks could not be updated.');
          },
        });
      },
      error: (error) => {
        this.isSaving = false;
        this.handleError('Failed to save your picks. Please try again.');
      },
    });
  }

  private hasPickChanged(original: PickModel, current: PickModel): boolean {
    return (
      Boolean(original.team_1_picked) !== Boolean(current.team_1_picked) ||
      Boolean(original.team_2_picked) !== Boolean(current.team_2_picked) ||
      Number(original.points ?? 1) !== Number(current.points ?? 1)
    );
  }

  private isEntryOwner(entry: Entry | null, userEntries: Entry[] = []): boolean {
    const currentUserId = this.authService.getCurrentUserId();
    const entryId = entry?.id || this.entryId;
    const isListedForUser = userEntries.some(
      (userEntry) => String(userEntry.id) === String(entryId)
    );

    return (
      currentUserId !== null &&
      ((entry?.user_id !== undefined &&
        String(entry.user_id) === String(currentUserId)) ||
        (entry?.user_id === undefined && isListedForUser))
    );
  }

  private addPlayoffChanges(changes: EditChange[]): void {
    if (!this.hasPlayoffPicksChanged()) {
      return;
    }

    const playoffValues = this.playoffForm.getRawValue();
    const originalSchool1 = this.getPlayoffSchoolName(
      this.playoffPick?.school1_id
    );
    const originalSchool2 = this.getPlayoffSchoolName(
      this.playoffPick?.school2_id
    );
    const currentSchool1 = this.getPlayoffSchoolName(
      Number(playoffValues.school1)
    );
    const currentSchool2 = this.getPlayoffSchoolName(
      Number(playoffValues.school2)
    );
    const originalChampion = this.getPlayoffSchoolName(
      this.playoffPick?.champion_school_id
    );
    const currentChampion = this.getPlayoffSchoolName(
      Number(playoffValues.champion)
    );

    if (
      Number(playoffValues.school1) !==
        (this.playoffPick?.school1_id || 0) ||
      Number(playoffValues.school2) !==
        (this.playoffPick?.school2_id || 0)
    ) {
      changes.push({
        game: 'Championship Game',
        team1Name: originalSchool1 || 'Not selected',
        team2Name: originalSchool2 || 'Not selected',
        details: `Changed to: ${currentSchool1 || 'Not selected'} vs ${
          currentSchool2 || 'Not selected'
        }`,
      });
    }

    if (
      Number(playoffValues.champion) !==
      (this.playoffPick?.champion_school_id || 0)
    ) {
      changes.push({
        game: 'National Champion',
        team1Name: originalChampion || 'Not selected',
        details: `Changed to: ${currentChampion || 'Not selected'}`,
      });
    }
  }

  private getPlayoffSchoolName(schoolId: number | undefined): string | undefined {
    return this.playoffSchools.find((school) => school.school_id === schoolId)
      ?.school_name;
  }

  private savePlayoffPicksIfChanged(): Observable<unknown> {
    this.updateChampionshipSelectionLock();
    if (this.championshipSelectionsLocked) {
      return of(null);
    }

    const playoffValues = this.playoffForm.getRawValue();
    const school1Id = Number(playoffValues.school1);
    const school2Id = Number(playoffValues.school2);
    const championId = Number(playoffValues.champion);

    if (!school1Id || !school2Id || !championId || !this.hasPlayoffPicksChanged()) {
      return of(null);
    }

    const request: PlayoffPickRequest = {
      playoff_picks: [{
        entry_id: this.entryId,
        school1_id: school1Id,
        school2_id: school2Id,
        champion_school_id: championId,
        year: this.currentYear,
      }],
    };

    return this.bowlService.addPlayoffPicks(request);
  }

  private hasPlayoffPicksChanged(): boolean {
    const playoffValues = this.playoffForm.getRawValue();
    return (
      Number(playoffValues.school1) !== (this.playoffPick?.school1_id || 0) ||
      Number(playoffValues.school2) !== (this.playoffPick?.school2_id || 0) ||
      Number(playoffValues.champion) !==
        (this.playoffPick?.champion_school_id || 0)
    );
  }

  /**
   * Go back to entries list
   */
  public goBack(): void {
    this.router.navigate(['/my-entries']);
  }

  private handleError(message: string): void {
    this.errorMsg = message;
    this.showError = true;
  }

  public formatDate(dateString: string | undefined): string {
    if (!dateString) return 'N/A';
    return dayjs(dateString).format('MMM DD, YYYY');
  }
}
