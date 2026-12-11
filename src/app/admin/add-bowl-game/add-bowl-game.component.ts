import { Component } from '@angular/core';
import { BowlService } from '../../shared/services/bowl.service';
import {
  Bowl,
  Game,
  GameResultModel,
  School,
} from '../../shared/services/bowl.model';
import { forkJoin } from 'rxjs';
import {
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
} from '@angular/forms';
import { CommonModule } from '@angular/common';
import { SettingsService } from 'src/app/shared/services/settings.service';
import { ResourcePipe } from '../../shared/pipes/resource.pipe';

@Component({
  standalone: true,
  selector: 'app-add-bowl-game',
  imports: [CommonModule, ReactiveFormsModule, ResourcePipe],
  providers: [SettingsService],
  templateUrl: './add-bowl-game.component.html',
  styleUrls: ['./add-bowl-game.component.scss'],
})
export class AddBowlGameComponent {
  public hour = 1;
  public minute = 0;
  public channel!: string;
  public year = 0;
  public gameDate!: Date;
  public selectedBowl: Bowl = {};
  public selectedSchool1: School = {};
  public selectedSchool2: School = {};
  public isChampionship = false;
  public isPlayoff = false;
  public bowls: Bowl[] = [];
  public schools: School[] = [];
  public availableSchools: School[] = [];
  public addMessage!: string;
  public errorMessage = '';

  private currentYear = 0;

  protected formGroup: FormGroup<{
    hour: FormControl<number | null>;
    minute: FormControl<number | null>;
    year: FormControl<number | null>;
    month: FormControl<number | null>;
    day: FormControl<number | null>;
  }> = new FormGroup<{
    hour: FormControl<number | null>;
    minute: FormControl<number | null>;
    year: FormControl<number | null>;
    month: FormControl<number | null>;
    day: FormControl<number | null>;
  }>({
    hour: new FormControl(12),
    minute: new FormControl(0),
    year: new FormControl(this.currentYear),
    month: new FormControl(12),
    day: new FormControl(16),
  });

  constructor(
    private svc: BowlService,
    private settings: SettingsService,
    private formBuilder: FormBuilder
  ) {
    this.settings.settings$.subscribe((settings) => {
      this.currentYear = settings.current_year;
      this.year = this.currentYear;
      this.formGroup = this.formBuilder.group({
        hour: new FormControl(12),
        minute: new FormControl(0),
        year: new FormControl(this.currentYear),
        month: new FormControl(12),
        day: new FormControl(16),
      });
      this.refresh();
    });
  }

  public refresh() {
    forkJoin({
      schools: this.svc.getSchools(),
      bowls: this.svc.getBowlList(),
      games: this.svc.getGames(this.currentYear),
    }).subscribe({
      next: ({ schools, bowls, games }) => {
        this.schools = this.filterAvailableSchools(schools ?? [], games ?? []);
        this.availableSchools = this.schools;
        this.selectedSchool1 = this.schools[0] || {};
        this.selectedSchool2 = this.schools[1] || {};
        this.bowls = this.filterAvailableBowls(bowls ?? [], games ?? []);
        this.sortBowls();
        this.selectedBowl = this.bowls[0] || {};
      },
      error: () => {
        this.errorMessage = 'Unable to load bowls and available schools.';
      },
    });
  }

  private filterAvailableSchools(
    schools: School[],
    games: Game[]
  ): School[] {
    const usedSchoolIds = new Set<string>();

    games.forEach((game) => {
      if (game.IsPlayoff || game.IsChampionship) {
        return;
      }

      if (game.School1ID) {
        usedSchoolIds.add(game.School1ID);
      }
      if (game.School2ID) {
        usedSchoolIds.add(game.School2ID);
      }
    });

    return schools.filter(
      (school) => school.id && !usedSchoolIds.has(String(school.id))
    );
  }

  private filterAvailableBowls(bowls: Bowl[], games: Game[]): Bowl[] {
    const reusableBowls = new Set(['cfp first round', 'cfp quarterfinal']);
    const usedBowlIds = new Set(
      games
        .filter((game) => game.BowlID)
        .map((game) => String(game.BowlID))
    );

    return bowls.filter(
      (bowl) =>
        !usedBowlIds.has(String(bowl.id)) ||
        reusableBowls.has((bowl.name || '').trim().toLowerCase())
    );
  }

  public sortBowls() {
    if (this.bowls) {
      this.bowls.sort((a: Bowl, b: Bowl) => {
        return a.name! > b.name! ? 1 : -1;
      });
    }
  }

  public addBowlGame() {
    this.addMessage = '';
    this.errorMessage = '';

    if (
      !this.selectedBowl.id ||
      !this.selectedSchool1.id ||
      !this.selectedSchool2.id ||
      this.selectedSchool1.id === this.selectedSchool2.id
    ) {
      this.errorMessage = 'Select a bowl and two different available schools.';
      return;
    }

    const game: Game = {};
    game.BowlID = this.selectedBowl.id;
    game.School1ID = this.selectedSchool1.id;
    game.School2ID = this.selectedSchool2.id;
    game.Year = this.year;
    game.GameTime = new Date(
      this.formGroup.value.year as number,
      (this.formGroup.value.month as number) - 1,
      this.formGroup.value.day as number,
      this.formGroup.value.hour as number,
      this.formGroup.value.minute as number
    );
    game.IsPlayoff = this.isPlayoff;
    game.IsChampionship = this.isChampionship;
    this.svc.addGame(game).subscribe({
      next: () => {
        this.addMessage = this.selectedBowl.name + ' Bowl Added!';
        this.refresh();
      },
      error: () => {
        this.errorMessage = 'Unable to add the bowl game.';
      },
    });
    const r: GameResultModel = {};
    r.score_1 = 0;
    r.score_2 = 0;

    this.svc.addGameResult(r).subscribe();
  }

  public setSchool(id: string, num: number) {
    if (num === 1) {
      this.selectedSchool1 = this.getSchoolFromID(id);
      if (this.selectedSchool1.id === this.selectedSchool2.id) {
        this.selectedSchool2 = {};
      }
    } else if (num === 2) {
      this.selectedSchool2 = this.getSchoolFromID(id);
    }
  }

  public get schoolsForSchool2(): School[] {
    return this.availableSchools.filter(
      (school) => String(school.id) !== String(this.selectedSchool1.id)
    );
  }

  public getSchoolFromID(id: string): School {
    return (
      this.schools.find((school) => String(school.id) === String(id)) || {}
    );
  }

  public setBowlGame(id: string | undefined) {
    this.selectedBowl = this.getBowlFromID(id);
  }

  private getBowlFromID(id: string | undefined): Bowl {
    return (
      this.bowls.find((bowl) => String(bowl.id) === String(id)) || {}
    );
  }
}
