import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { create } from '@bufbuild/protobuf';
import { ButtonDirective } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Select } from 'primeng/select';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { timer } from 'rxjs';
import { BoardStateStore } from '../../common/data-stores/BoardStateStore';
import { CharacterSelectionStore } from '../../common/data-stores/CharacterSelectionStore';
import { PlayerStore } from '../../common/data-stores/PlayerStore';
import { EventBus } from '../../common/events/event-bus/event-bus';
import { EventProducer, MessageType } from '../../common/events/event-types/AppEvents';
import { Characters, Rooms, Weapons } from '../../common/events/event-types/gen/cards/v1/cards_pb';
import { EndTurnSchema } from '../../common/events/event-types/gen/session/v1/turn_indication_pb';
import {
  AccusationRequestSchema,
  SuggestionRequestSchema,
} from '../../common/events/event-types/gen/suggestion/v1/suggestion_pb';
import { CardAccessService } from '../../services/CardAccessService';
import { ThemeService } from '../../services/ThemeService';

const CHARACTERS = [
  Characters.SCARLET,
  Characters.MUSTARD,
  Characters.WHITE,
  Characters.GREEN,
  Characters.PEACOCK,
  Characters.PLUM,
];

function toOptions<T extends number>(enumObject: Record<string, string | T>) {
  return Object.entries(enumObject)
    .filter(([, value]) => typeof value === 'number' && value !== 0)
    .map(([key, value]) => ({
      label: key
        .split('_')
        .map((word) => word[0] + word.slice(1).toLowerCase())
        .join(' '),
      value: value as T,
    }));
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective, Dialog, FormsModule, Select, ToggleSwitch],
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
  private readonly myCharacter = inject(PlayerStore).character;

  protected readonly isMyTurn = this.boardState.isMyTurn;
  protected readonly darkMode = inject(ThemeService).darkMode;

  private readonly tick = toSignal(timer(0, 250));

  protected readonly secondsLeft = computed(() => {
    this.tick();
    const endsAt = this.boardState.turnEndsAt();
    return endsAt === null ? null : Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  });

  protected readonly suspects = toOptions(Characters);
  protected readonly weapons = toOptions(Weapons);
  protected readonly rooms = toOptions(Rooms);
  protected readonly accusing = signal(false);
  protected readonly suggesting = signal(false);
  protected readonly suspect = signal<Characters | null>(null);
  protected readonly weapon = signal<Weapons | null>(null);
  protected readonly room = signal<Rooms | null>(null);

  protected readonly roomLabel = computed(() => {
    const room = this.room();
    return this.rooms.find((option) => option.value === room)?.label ?? null;
  });

  protected readonly avatars = computed(() => {
    const order = this.turnOrder();
    const current = this.boardState.currentPlayerId();
    const mine = this.myCharacter();

    return CHARACTERS.map((character) => {
      const playerId = this.selections().find((a) => a.character === character)?.playerId;
      const index = playerId === undefined ? -1 : order.indexOf(playerId);
      const name = this.cardAccess.getCharacterName(character);
      return {
        character,
        seat: index < 0 ? order.length : index,
        playing: playerId !== undefined,
        isTurn: playerId !== undefined && playerId === current,
        isMine: character === mine,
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

  protected openSuggestion(): void {
    this.suspect.set(null);
    this.weapon.set(null);
    this.room.set(this.boardState.myRoom());
    this.suggesting.set(true);
  }

  protected openAccusation(): void {
    this.suspect.set(null);
    this.weapon.set(null);
    this.room.set(null);
    this.accusing.set(true);
  }

  protected suggest(): void {
    const character = this.suspect();
    const weapon = this.weapon();
    const room = this.room();
    if (character === null || weapon === null || room === null) {
      return;
    }

    this.eventBus.publish({
      type: MessageType.SuggestionRequest,
      producer: EventProducer.CLIENT,
      payload: create(SuggestionRequestSchema, { character, weapon, room }),
    });
    this.suggesting.set(false);
  }

  protected accuse(): void {
    const character = this.suspect();
    const weapon = this.weapon();
    const room = this.room();
    if (character === null || weapon === null || room === null) {
      return;
    }

    this.eventBus.publish({
      type: MessageType.AccusationRequest,
      producer: EventProducer.CLIENT,
      payload: create(AccusationRequestSchema, { suggestion: { character, weapon, room } }),
    });
    this.accusing.set(false);
  }

  protected endTurn(): void {
    this.eventBus.publish({
      type: MessageType.EndTurn,
      producer: EventProducer.CLIENT,
      payload: create(EndTurnSchema, {}),
    });
  }
}
