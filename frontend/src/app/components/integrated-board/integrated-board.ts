import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

import { EventBus } from '../../common/events/event-bus/event-bus';
import {
  EventProducer,
  MessageType,
} from '../../common/events/event-types/AppEvents';

import { Board } from '../board/board';
import { GameOver } from '../game-over/game-over';
import { GameSidebar } from '../game-sidebar/game-sidebar';
import { Landmark } from '../landmark/landmark';
import { PlayerHand } from '../player-hand/player-hand';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Board, GameSidebar, Landmark, PlayerHand, GameOver],
  selector: 'app-integrated-board',
  styleUrl: './integrated-board.css',
  templateUrl: './integrated-board.html',
})
export class IntegratedBoard {
  protected readonly gameOverMessage = signal<string | null>(null);
  // protected readonly gameOverMessage = signal<string | null>('TEST: Player Alice Wins!'); // test

  constructor() {
    const eventBus = inject(EventBus);

    eventBus
      .subscribe(MessageType.Message)
      .pipe(
        filter(({ event }) => event.producer === EventProducer.SERVER),
        takeUntilDestroyed(),
      )
      .subscribe(({ event }) => {
        const message = event.payload.msg;

        // Detect when the game has ended
        if (
          message.includes(' Wins!') ||
          message.includes('Game Over!')
        ) {
          this.gameOverMessage.set(message);
        }
      });
  }
}
