import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ResourcesService {
  private readonly fallbackResources: Record<string, string> = {
    admin_group_preContest: 'Pre-contest',
    admin_group_liveContest: 'Live contest',
    admin_group_other: 'Other',
  };
  private resources: Record<string, string> = {};

  constructor(private http: HttpClient) {}

  public load(): Promise<void> {
    return firstValueFrom(
      this.http.get<Record<string, string>>('assets/resources.json')
    ).then((resources) => {
      this.resources = resources;
    });
  }

  public get(key: string): string {
    return this.resources[key] || this.fallbackResources[key] || key;
  }
}
