import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { create } from '@bufbuild/protobuf';
import { ButtonDirective } from 'primeng/button';
import { BoardStateStore } from '../../common/data-stores/BoardStateStore';
import { CharacterSelectionStore } from '../../common/data-stores/CharacterSelectionStore';
import { EventBus } from '../../common/events/event-bus/event-bus';
import { EventProducer, MessageType } from '../../common/events/event-types/AppEvents';
import { Characters } from '../../common/events/event-types/gen/cards/v1/cards_pb';
import { EndTurnSchema } from '../../common/events/event-types/gen/session/v1/turn_indication_pb';
import { CardAccessService } from '../../services/CardAccessService';

const CHARACTERS = [
  Characters.SCARLET,
  Characters.MUSTARD,
  Characters.WHITE,
  Characters.GREEN,
  Characters.PEACOCK,
  Characters.PLUM,
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective],
  selector: 'app-landmark',
  styleUrl: './landmark.css',
  templateUrl: './landmark.html',
})
export class Landmark {
  private readonly eventBus = inject(EventBus);
  private readonly boardState = inject(BoardStateStore);
  private readonly cardAccess = inject(CardAccessService);
  private readonly selections = inject(CharacterSelectionStore).getAll();
  private readonly turnOrder = signal<readonly string[]>([]);

  protected readonly isMyTurn = this.boardState.isMyTurn;

  protected readonly avatars = computed(() => {
    const order = this.turnOrder();
    const current = this.boardState.currentPlayerId();

    return CHARACTERS.map((character) => {
      const playerId = this.selections().find((a) => a.character === character)?.playerId;
      const index = playerId === undefined ? -1 : order.indexOf(playerId);
      const name = this.cardAccess.getCharacterName(character);
      return {
        character,
        seat: index < 0 ? order.length : index,
        playing: playerId !== undefined,
        isTurn: playerId !== undefined && playerId === current,
        label: playerId === undefined ? name : `${name} (${playerId})`,
        src: this.cardAccess.getCharacterImage(character),
      };
    }).sort((a, b) => a.seat - b.seat);
  });

  constructor() {
    this.eventBus
      .on(MessageType.Session)
      .pipe(takeUntilDestroyed())
      .subscribe(({ players }) => this.turnOrder.set([...players]));
  }

  protected endTurn(): void {
    this.eventBus.publish({
      type: MessageType.EndTurn,
      producer: EventProducer.CLIENT,
      payload: create(EndTurnSchema, {}),
    });
  }
}
