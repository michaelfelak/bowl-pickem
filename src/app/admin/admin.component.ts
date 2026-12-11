import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BowlService } from '../shared/services/bowl.service';
import { SettingsService } from '../shared/services/settings.service';
import { Router, RouterModule } from '@angular/router';
import { ResourcePipe } from '../shared/pipes/resource.pipe';

interface AdminSection {
  route: string;
  title: string;
}

interface AdminSectionGroup {
  id: string;
  title: string;
  expanded: boolean;
  sections: AdminSection[];
}

@Component({
  standalone: true,
  selector: 'app-my-admin',
  imports: [
    CommonModule,
    RouterModule,
    ResourcePipe,
  ],
  providers: [BowlService, SettingsService],
  templateUrl: './admin.component.html',
  styleUrls: ['./admin.component.scss'],
})
export class AdminComponent {
  public currentYear: number = 0;
  public years: number[] = [2019, 2020, 2021, 2022, 2023, 2024, 2025];
  public entrantsMessage: string = '';
  private readonly expandedStateKey = 'admin-dashboard-section-state';
  private readonly orderStateKey = 'admin-dashboard-section-order';
  public draggedGroupId: string | null = null;

  public sectionGroups: AdminSectionGroup[] = [
    {
      id: 'pre-contest',
      title: 'admin.group.preContest',
      expanded: true,
      sections: [
        { route: 'add-bowl', title: 'admin.section.addBowl' },
        { route: 'add-game', title: 'admin.section.addBowlGame' },
        { route: 'add-school', title: 'admin.section.addPlayoffSchool' },
      ],
    },
    {
      id: 'live-contest',
      title: 'admin.group.liveContest',
      expanded: true,
      sections: [
        { route: 'paid-status', title: 'admin.section.updatePaidStatus' },
        { route: 'scores', title: 'admin.section.updateScores' },
        { route: 'blog', title: 'admin.section.postBlog' },
        { route: 'playoff-result', title: 'admin.section.championshipResults' },
      ],
    },
    {
      id: 'other',
      title: 'admin.group.other',
      expanded: true,
      sections: [{ route: 'users', title: 'admin.section.manageUsers' }],
    },
  ];

  constructor(
    private settingsSvc: SettingsService,
    private router: Router
  ) {
    this.restoreExpandedState();
    this.restoreGroupOrder();
    this.settingsSvc.settings$.subscribe((settings) => {
      this.currentYear = settings.current_year;
    });
  }

  public toggleGroup(group: AdminSectionGroup): void {
    group.expanded = !group.expanded;
    this.saveExpandedState();
  }

  public onGroupDragStart(event: DragEvent, group: AdminSectionGroup): void {
    this.draggedGroupId = group.id;
    event.dataTransfer?.setData('text/plain', group.id);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
    }
  }

  public onGroupDragOver(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
  }

  public onGroupDrop(event: DragEvent, targetGroup: AdminSectionGroup): void {
    event.preventDefault();
    const sourceGroupId =
      event.dataTransfer?.getData('text/plain') || this.draggedGroupId;

    if (!sourceGroupId || sourceGroupId === targetGroup.id) {
      this.onGroupDragEnd();
      return;
    }

    const sourceIndex = this.sectionGroups.findIndex(
      (group) => group.id === sourceGroupId
    );
    const targetIndex = this.sectionGroups.findIndex(
      (group) => group.id === targetGroup.id
    );

    if (sourceIndex === -1 || targetIndex === -1) {
      this.onGroupDragEnd();
      return;
    }

    const [movedGroup] = this.sectionGroups.splice(sourceIndex, 1);
    this.sectionGroups.splice(targetIndex, 0, movedGroup);
    this.saveGroupOrder();
    this.onGroupDragEnd();
  }

  public onGroupDragEnd(): void {
    this.draggedGroupId = null;
  }

  public goBack(): void {
    this.router.navigate(['/admin']);
  }

  public updateYear(year: number) {
    this.currentYear = year;
  }

  public get isHome(): boolean {
    return this.router.url === '/admin' || this.router.url === '/admin/';
  }

  private restoreExpandedState(): void {
    const savedState = localStorage.getItem(this.expandedStateKey);
    if (!savedState) {
      return;
    }

    try {
      const expandedState = JSON.parse(savedState) as Record<string, boolean>;
      this.sectionGroups.forEach((group) => {
        if (typeof expandedState[group.id] === 'boolean') {
          group.expanded = expandedState[group.id];
        }
      });
    } catch {
      localStorage.removeItem(this.expandedStateKey);
    }
  }

  private saveExpandedState(): void {
    const expandedState = this.sectionGroups.reduce(
      (state, group) => ({ ...state, [group.id]: group.expanded }),
      {} as Record<string, boolean>
    );
    localStorage.setItem(this.expandedStateKey, JSON.stringify(expandedState));
  }

  private restoreGroupOrder(): void {
    const savedOrder = localStorage.getItem(this.orderStateKey);
    if (!savedOrder) {
      return;
    }

    try {
      const order = JSON.parse(savedOrder);
      if (!Array.isArray(order)) {
        return;
      }

      const groupsById = new Map(
        this.sectionGroups.map((group) => [group.id, group])
      );
      const orderedGroups = order
        .filter((id): id is string => typeof id === 'string')
        .map((id) => groupsById.get(id))
        .filter((group): group is AdminSectionGroup => !!group);
      const remainingGroups = this.sectionGroups.filter(
        (group) => !order.includes(group.id)
      );
      this.sectionGroups = [...orderedGroups, ...remainingGroups];
    } catch {
      localStorage.removeItem(this.orderStateKey);
    }
  }

  private saveGroupOrder(): void {
    localStorage.setItem(
      this.orderStateKey,
      JSON.stringify(this.sectionGroups.map((group) => group.id))
    );
  }
}
