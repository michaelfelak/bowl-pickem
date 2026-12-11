import { Pipe, PipeTransform } from '@angular/core';
import { ResourcesService } from '../services/resources.service';

@Pipe({
  name: 'resource',
  standalone: true,
  pure: false,
})
export class ResourcePipe implements PipeTransform {
  constructor(private resources: ResourcesService) {}

  transform(key: string): string {
    return this.resources.get(key);
  }
}
