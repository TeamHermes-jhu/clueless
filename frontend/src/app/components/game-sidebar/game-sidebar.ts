import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { create } from '@bufbuild/protobuf';
import { ButtonDirective } from 'primeng/button';
import { BarsIcon } from 'primeng/icons';
import {
  Sidebar,
  SidebarAside,
  SidebarContent,
  SidebarHeader,
  SidebarPanel,
  SidebarSpacer,
  SidebarTrigger,
} from 'primeng/sidebar';
import { EventBus } from '../../common/events/event-bus/event-bus';
import { EventProducer, MessageType } from '../../common/events/event-types/AppEvents';
import type { Characters } from '../../common/events/event-types/gen/cards/v1/cards_pb';
import type {
  PlayerCharacter,
  Session,
} from '../../common/events/event-types/gen/session/v1/session_pb';
import {
  GetCharacterForPlayerRequestSchema,
  GetSessionInfoRequestSchema,
} from '../../common/events/event-types/gen/session/v1/session_pb';
import { DetectiveTable } from '../detective-table/detective-table';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BarsIcon,
    ButtonDirective,
    CommonModule,
    DetectiveTable,
    Sidebar,
    SidebarAside,
    SidebarContent,
    SidebarHeader,
    SidebarPanel,
    SidebarSpacer,
    SidebarTrigger,
  ],
  selector: 'app-game-sidebar',
  styleUrl: './game-sidebar.css',
  templateUrl: './game-sidebar.html',
})

export class GameSidebar {

  private readonly eventBus = inject(EventBus);

  private suspects: string[]
  private weapons: string[]
  private rooms: string[]
  private players: string[]
  private stateSymbols: Record<number, string>
  private characters: Characters[]
  private characterByPlayerId = new Map<string, Characters>();

  constructor() {

    this.suspects = [
      'Miss Scarlett',
      'Colonel Mustard',
      'Mrs. White',
      'Mr. Green',
      'Mrs. Peacock',
      'Professor Plum'
    ]
    this.weapons = [
      'Candlestick',
      'Dagger',
      'Lead Pipe',
      'Revolver',
      'Rope',
      'Wrench'
    ]
    this.rooms = [
      'Kitchen',
      'Ballroom',
      'Conservatory',
      'Dining Room',
      'Billiard Room',
      'Library',
      'Lounge',
      'Hall',
      'Study'
    ]

    this.stateSymbols = {
      0: '',
      1: '✗',
      2: '✓'
    };

    this.players = [];
    this.characters = [];

    this.eventBus
    .on(MessageType.Session)
    .pipe(takeUntilDestroyed())
    .subscribe((session: Session) => {
        this.setPlayers(session);
    });
    this.eventBus
      .on(MessageType.PlayerCharacter)
      .pipe(takeUntilDestroyed())
      .subscribe((playerCharacter: PlayerCharacter) => {
        this.characterByPlayerId.set(
          playerCharacter.playerIdRequested,
          playerCharacter.character,
        );
        this.characters = this.players
          .map((playerId) => this.characterByPlayerId.get(playerId))
          .filter((character): character is Characters => character !== undefined);
      });


    this.getPlayerIds();

  }

  private getPlayerIds(): void {
    this.eventBus.publish({
      type: MessageType.GetSessionInfoRequest,
      producer: EventProducer.CLIENT,
      payload: create(GetSessionInfoRequestSchema, {}),
    });
  }

  private setPlayers(session: Session): void {
    this.players = [...session.players];
    this.characters = [];
    this.characterByPlayerId.clear();

    for (const playerId of this.players) {
      this.eventBus.publish({
        type: MessageType.GetCharacterForPlayerRequest,
        producer: EventProducer.CLIENT,
        payload: create(GetCharacterForPlayerRequestSchema, {
          playerIdRequested: playerId,
        }),
      });
    }
  }

}

