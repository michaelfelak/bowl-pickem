import { Component } from '@angular/core';
import { ResourcePipe } from '../pipes/resource.pipe';

@Component({
  standalone: true,
  imports: [ResourcePipe],
  selector: 'app-footer',
  templateUrl: './footer.component.html'
})
export class FooterComponent {}
