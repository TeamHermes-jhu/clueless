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
import { Characters } from '../../common/events/event-types/gen/cards/v1/cards_pb';
import type { Session } from '../../common/events/event-types/gen/session/v1/session_pb';
import { GetSessionInfoRequestSchema } from '../../common/events/event-types/gen/session/v1/session_pb';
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

  constructor() {

    this.characters = [
      Characters.SCARLET,
      Characters.MUSTARD,
      Characters.WHITE,
      Characters.GREEN,
      Characters.PEACOCK,
      Characters.PLUM,
    ];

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

    this.eventBus
    .on(MessageType.Session)
    .pipe(takeUntilDestroyed())
    .subscribe((session: Session) => {
        this.createNotebooks(session);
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

  private createNotebooks(session: Session): void {
    this.players = session.players;
  }

}

