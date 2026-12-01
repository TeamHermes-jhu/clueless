import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import type { Characters } from '../../common/events/event-types/gen/cards/v1/cards_pb';
import { CardAccessService } from '../../services/CardAccessService';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  selector: 'app-detective-table',
  styleUrl: './detective-table.css',
  templateUrl: './detective-table.html',
})
export class DetectiveTable {
  readonly title = input.required<string>();
  readonly rows = input.required<string[]>();
  readonly players = input.required<string[]>();
  readonly stateSymbols = input.required<Record<number, string>>();
  readonly characters = input.required<Characters[]>();

  readonly grid = signal<number[][]>([]);

  private readonly cardAccessService = inject(CardAccessService);

  protected readonly image = (character: Characters) => 
    this.cardAccessService.getCharacterImage(character);

  protected readonly name = (character: Characters) => 
    this.cardAccessService.getCharacterName(character);

  toggleCell(rowIndex: number, colIndex: number): void {
    const currentValue = this.grid()[rowIndex][colIndex];
    this.grid()[rowIndex][colIndex] = (currentValue + 1) % 3;
  }

  constructor() {
    effect(() => {
      const rows = this.rows();
      const players = this.players();
      this.grid.set(rows.map(() => players.map(() => 0)));
    });
  }
}
