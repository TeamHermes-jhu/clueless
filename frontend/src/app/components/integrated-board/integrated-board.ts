import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EventBus } from '../../common/events/event-bus/event-bus';
import { MessageType } from '../../common/events/event-types/AppEvents';

import { Board } from '../board/board';
import { ChatBox } from '../chat-box/chat-box';
import { GameOver } from '../game-over/game-over';
import { GameSidebar } from '../game-sidebar/game-sidebar';
import { Landmark } from '../landmark/landmark';
import { PlayerHand } from '../player-hand/player-hand';
import { SuggestionDisplay } from '../suggestion-display/suggestion-display';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Board, ChatBox, GameSidebar, Landmark, PlayerHand, GameOver, SuggestionDisplay],
  selector: 'app-integrated-board',
  styleUrl: './integrated-board.css',
  templateUrl: './integrated-board.html',
})
export class IntegratedBoard {
  private readonly eventBus = inject(EventBus);
  private readonly router = inject(Router);
  protected readonly gameOverMessage = signal<string | null>(null);

  constructor() {
    // Eliminations are shown by the accusation cards in app-suggestion-display.
    this.eventBus
      .on(MessageType.GameOver)
      .pipe(takeUntilDestroyed())
      .subscribe((gameOver) => {
        const message = gameOver.isMessageToWinningPlayer
          ? `Congratulations! You have won the game! Please join a new session to play again.`
          : `Player ${gameOver.playerId} has won the game! Please join a new session to play again.`;
        this.gameOverMessage.set(message);
      });
  }
}
