import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

type ResourceTree = {
  [key: string]: string | ResourceTree;
};

@Injectable({ providedIn: 'root' })
export class ResourcesService {
  private readonly fallbackResources: Record<string, string> = {
    'admin.group.preContest': 'Pre-contest',
    'admin.group.liveContest': 'Live contest',
    'admin.group.other': 'Other',
  };
  private resources: ResourceTree = {};

  constructor(private http: HttpClient) {}

  public load(): Promise<void> {
    return firstValueFrom(
      this.http.get<ResourceTree>('assets/resources.json')
    ).then((resources) => {
      this.resources = resources;
    });
  }

  public get(key: string): string {
    const value = key.split('.').reduce<string | ResourceTree | undefined>(
      (current, segment) =>
        current && typeof current !== 'string'
          ? current[segment]
          : undefined,
      this.resources
    );

    return typeof value === 'string' ? value : this.fallbackResources[key] || key;
  }
}
