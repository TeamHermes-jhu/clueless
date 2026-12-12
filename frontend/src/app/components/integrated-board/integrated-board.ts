import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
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
  private readonly router = inject(Router);
  protected readonly popupMessage = signal<string | null>(null);
  private readonly returnToLandingOnClose = signal(false);

  constructor() {
    this.eventBus
      .on(MessageType.EliminatedMessage)
      .pipe(takeUntilDestroyed())
      .subscribe((eliminatedMessage: EliminatedMessage) => {
        const playerMessage = eliminatedMessage.isMessageToEliminatedPlayer
          ? `You have made an incorrect accusation and have been eliminated from the game. `
          : `Player ${eliminatedMessage.playerId} has made an incorrect accusation and has been eliminated from the game. `;

        const stayMessage = (eliminatedMessage.isMessageToEliminatedPlayer && eliminatedMessage.remainingPlayers > 0) ?
          `Please remain in the session to watch the rest of the game and disprove suggestions as needed. ` : '';

        const playersRemainingMessage = eliminatedMessage.remainingPlayers === 1
          ? `There is ${eliminatedMessage.remainingPlayers} player remaining. `
          : `There are ${eliminatedMessage.remainingPlayers} players remaining. `;

        const joinNewSessionMessage = eliminatedMessage.remainingPlayers < 1
          ? `Please join a new session to play again.`
          : '';

        const message = playerMessage + stayMessage + playersRemainingMessage + ' ' + joinNewSessionMessage;

        this.popupMessage.set(message);
        this.returnToLandingOnClose.set(eliminatedMessage.remainingPlayers < 1);
      });

    this.eventBus
      .on(MessageType.GameOver)
      .pipe(takeUntilDestroyed())
      .subscribe((gameOver) => {
        const message = gameOver.isMessageToWinningPlayer
          ? `Congratulations! You have won the game! Please join a new session to play again.`
          : `Player ${gameOver.playerId} has won the game! Please join a new session to play again.`;
        this.returnToLandingOnClose.set(true);
        this.popupMessage.set(message);
      });
  }

  protected closePopup(): void {
    if (this.returnToLandingOnClose()) {
      void this.router.navigateByUrl('/');
      return;
    }

    this.popupMessage.set(null);
  }
}
