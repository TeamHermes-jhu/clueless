import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-game-over',
  imports: [RouterLink],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './game-over.html',
  styleUrl: './game-over.css',
})
export class GameOver {
  readonly message = input.required<string>();
}