import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Board } from '../board/board';
import { GameSidebar } from '../game-sidebar/game-sidebar';
import { Landmark } from '../landmark/landmark';
import { PlayerHand } from '../player-hand/player-hand';
import { SuggestionDisplay } from '../suggestion-display/suggestion-display';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Board, GameSidebar, Landmark, PlayerHand, SuggestionDisplay],
  selector: 'app-integrated-board',
  styleUrl: './integrated-board.css',
  templateUrl: './integrated-board.html',
})
export class IntegratedBoard {}
