import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EventBus } from '../../common/events/event-bus/event-bus';
import { MessageType } from '../../common/events/event-types/AppEvents';
import type { EliminatedMessage } from '../../common/events/event-types/gen/session/v1/session_pb';
import { Board } from '../board/board';
import { GameSidebar } from '../game-sidebar/game-sidebar';
import { GameTerminal } from '../game-terminal/game-terminal';
import { Landmark } from '../landmark/landmark';
import { PlayerHand } from '../player-hand/player-hand';
import { PopupMessage } from '../popup-message/popup-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Board, GameSidebar, GameTerminal, Landmark, PlayerHand, PopupMessage],
  selector: 'app-integrated-board',
  styleUrl: './integrated-board.css',
  templateUrl: './integrated-board.html',
})
export class IntegratedBoard {
  private readonly eventBus = inject(EventBus);
  protected readonly popupMessage = signal<string | null>(null);

  constructor() {
    this.eventBus
      .on(MessageType.EliminatedMessage)
      .pipe(takeUntilDestroyed())
      .subscribe((eliminatedMessage: EliminatedMessage) => {
        const message = eliminatedMessage.isMessageToEliminatedPlayer
          ? `You have been eliminated from the game. There are ${eliminatedMessage.remainingPlayers} players remaining.
          Please remain in the session to watch the rest of the game and disprove suggestions as needed!`
          : `Player ${eliminatedMessage.playerId} has made an incorrect accusation and has been eliminated from the game. 
          There are ${eliminatedMessage.remainingPlayers} players remaining.`;

        this.popupMessage.set(message);
      });

    this.eventBus
      .on(MessageType.GameOver)
      .pipe(takeUntilDestroyed())
      .subscribe((gameOver) => {
        const message = gameOver.isMessageToWinningPlayer
          ? `Congratulations! You have won the game! Please join a new session to play again.`
          : `Player ${gameOver.playerId} has won the game! Please join a new session to play again.`;
        this.popupMessage.set(message);
      });
  }

  protected closePopup(): void {
    this.popupMessage.set(null);
  }
}
