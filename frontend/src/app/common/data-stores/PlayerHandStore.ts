import type { Signal } from '@angular/core';
import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { create } from '@bufbuild/protobuf';
import { EventBus } from '../events/event-bus/event-bus';
import { EventProducer, MessageType } from '../events/event-types/AppEvents';
import type { Characters, Rooms, Weapons } from '../events/event-types/gen/cards/v1/cards_pb';
import type { PlayerHand } from '../events/event-types/gen/glm/v1/glm_pb';
import { PlayerHandSchema } from '../events/event-types/gen/glm/v1/glm_pb';
import { ViewHandRequestSchema } from '../events/event-types/gen/session/v1/session_pb';

const EMPTY_HAND: PlayerHand = create(PlayerHandSchema, {});

// Holds this client's own dealt cards.
@Injectable({ providedIn: 'root' })
export class PlayerHandStore {
  private readonly eventBus = inject(EventBus);
  private readonly hand = signal<PlayerHand>(EMPTY_HAND);

  readonly characters: Signal<Characters[]> = computed(() => this.hand().characters);
  readonly weapons: Signal<Weapons[]> = computed(() => this.hand().weapons);
  readonly rooms: Signal<Rooms[]> = computed(() => this.hand().rooms);

  constructor() {
    this.eventBus
      .on(MessageType.ViewHandResponse)
      .pipe(takeUntilDestroyed())
      .subscribe((hand) => this.hand.set(hand));

    // Cards are dealt when the game starts, so fetch the new hand right away instead of
    // waiting for the player to open it.
    this.eventBus
      .on(MessageType.StartGame)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.hand.set(EMPTY_HAND);
        this.requestHand();
      });
  }

  requestHand(): void {
    this.eventBus.publish({
      type: MessageType.ViewHandRequest,
      producer: EventProducer.CLIENT,
      payload: create(ViewHandRequestSchema, {}),
    });
  }
}
