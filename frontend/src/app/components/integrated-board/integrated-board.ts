import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EventBus } from '../../common/events/event-bus/event-bus';
import type { EliminatedMessage } from '../../common/events/event-types/gen/session/v1/session_pb';
import { MessageType } from '../../common/events/event-types/AppEvents';

import { Board } from '../board/board';
import { GameOver } from '../game-over/game-over';
import { GameSidebar } from '../game-sidebar/game-sidebar';
import { GameTerminal } from '../game-terminal/game-terminal';
import { Landmark } from '../landmark/landmark';
import { PlayerHand } from '../player-hand/player-hand';
import { PopupMessage } from '../popup-message/popup-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Board, GameSidebar, Landmark, PlayerHand, PopupMessage, GameOver, GameTerminal],
  selector: 'app-integrated-board',
  styleUrl: './integrated-board.css',
  templateUrl: './integrated-board.html',
})
export class IntegratedBoard {
  private readonly eventBus = inject(EventBus);
  private readonly router = inject(Router);
  protected readonly popupMessage = signal<string | null>(null);
  protected readonly gameOverMessage = signal<string | null>(null);

  constructor() {
    this.eventBus
      .on(MessageType.EliminatedMessage)
      .pipe(takeUntilDestroyed())
      .subscribe((eliminatedMessage: EliminatedMessage) => {
        const playerMessage = eliminatedMessage.isMessageToEliminatedPlayer
          ? `You have made an incorrect accusation and have been eliminated from the game. 
          Please remain in the session to watch the rest of the game and disprove suggestions as needed. `
          : `Player ${eliminatedMessage.playerId} has made an incorrect accusation and has been eliminated from the game. `;

        const playersRemainingMessage = eliminatedMessage.remainingPlayers === 1
          ? `There is ${eliminatedMessage.remainingPlayers} player remaining. `
          : `There are ${eliminatedMessage.remainingPlayers} players remaining. `;

        const message = playerMessage + playersRemainingMessage;

        this.popupMessage.set(message);
      });

    this.eventBus
      .on(MessageType.GameOver)
      .pipe(takeUntilDestroyed())
      .subscribe((gameOver) => {
        const message = gameOver.allPlayersEliminated ?
          `All players have been eliminated. Game Over! Please join a new session to play again.`
          : (gameOver.isMessageToWinningPlayer
          ? `Congratulations! You have won the game! Please join a new session to play again.`
          : `Player ${gameOver.playerId} has won the game! Please join a new session to play again.`);
        this.gameOverMessage.set(message);
      });
  }

  protected closePopup(): void {
    this.popupMessage.set(null);
  }
}
