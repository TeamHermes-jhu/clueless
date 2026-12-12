import type { Signal } from '@angular/core';
import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { create } from '@bufbuild/protobuf';
import { EventBus } from '../events/event-bus/event-bus';
import { EventProducer, MessageType } from '../events/event-types/AppEvents';
import type { Card } from '../events/event-types/gen/cards/v1/cards_pb';
import { SuggestionResponseSchema } from '../events/event-types/gen/suggestion/v1/suggestion_pb';

export interface PendingDisprove {
  suggestionId: number;
  validCards: Card[];
}

// Tracks the suggestion this client has been asked to disprove, if any, so the
// player can answer it by clicking a card in their hand.
@Injectable({ providedIn: 'root' })
export class DisproveStore {
  private readonly eventBus = inject(EventBus);
  private readonly pendingDisprove = signal<PendingDisprove | null>(null);

  readonly pending: Signal<PendingDisprove | null> = this.pendingDisprove.asReadonly();
  readonly isPending: Signal<boolean> = computed(() => this.pendingDisprove() !== null);
  readonly validCards: Signal<Card[]> = computed(() => this.pendingDisprove()?.validCards ?? []);

  constructor() {
    this.eventBus
      .on(MessageType.DisproveRequest)
      .pipe(takeUntilDestroyed())
      .subscribe((disproveRequest) => {
        this.pendingDisprove.set({
          suggestionId: disproveRequest.suggestion?.suggestionId ?? 0,
          validCards: disproveRequest.validCards,
        });
      });
  }

  // True when the card is one of the cards that can disprove the pending suggestion.
  canDisproveWith(card: Card['card']): boolean {
    return this.validCards().some(
      (candidate) => candidate.card.case === card.case && candidate.card.value === card.value,
    );
  }

  // Answers the pending suggestion with the given card. Returns false if the card
  // cannot disprove it, or if there is nothing pending.
  disproveWith(card: Card['card']): boolean {
    const pending = this.pendingDisprove();

    if (!pending || card.case === undefined || !this.canDisproveWith(card)) {
      return false;
    }

    this.pendingDisprove.set(null);

    this.eventBus.publish({
      type: MessageType.SuggestionResponse,
      producer: EventProducer.CLIENT,
      payload: create(SuggestionResponseSchema, {
        suggestionId: pending.suggestionId,
        hasCard: true,
        card,
      }),
    });

    return true;
  }
}
