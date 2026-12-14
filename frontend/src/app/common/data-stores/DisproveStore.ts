import type { Signal } from '@angular/core';
import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { create } from '@bufbuild/protobuf';
import { filter } from 'rxjs';
import { EventBus } from '../events/event-bus/event-bus';
import { EventProducer, MessageType } from '../events/event-types/AppEvents';
import type { Card } from '../events/event-types/gen/cards/v1/cards_pb';
import type { SuggestionRequest } from '../events/event-types/gen/suggestion/v1/suggestion_pb';
import { SuggestionResponseSchema } from '../events/event-types/gen/suggestion/v1/suggestion_pb';

export interface PendingDisprove {
  suggestionId: number;
  validCards: Card[];
}

// How a suggestion ended. 'disproved' carries the shown card for the suggester only.
export type DisproveResult =
  { outcome: 'nobody' } | { outcome: 'disproved'; responderId: string; shown: Card['card'] | null };

// Tracks the suggestion this client has been asked to disprove, if any, so the
// player can answer it by clicking a card in their hand. Also tracks the suggestion
// the whole game is resolving, which every player gets to see.
@Injectable({ providedIn: 'root' })
export class DisproveStore {
  private readonly eventBus = inject(EventBus);
  private readonly pendingDisprove = signal<PendingDisprove | null>(null);
  private readonly suggestion = signal<SuggestionRequest | null>(null);
  private readonly result = signal<DisproveResult | null>(null);
  private readonly dismissed = signal(false);

  readonly pending: Signal<PendingDisprove | null> = this.pendingDisprove.asReadonly();
  readonly isPending: Signal<boolean> = computed(() => this.pendingDisprove() !== null);
  readonly validCards: Signal<Card[]> = computed(() => this.pendingDisprove()?.validCards ?? []);

  readonly activeSuggestion: Signal<SuggestionRequest | null> = computed(() =>
    this.dismissed() ? null : this.suggestion(),
  );

  readonly lastResult: Signal<DisproveResult | null> = computed(() =>
    this.dismissed() ? null : this.result(),
  );

  constructor() {
    this.eventBus
      .on(MessageType.DisproveRequest)
      .pipe(takeUntilDestroyed())
      .subscribe((disproveRequest) => {
        // A player with no card that disproves the suggestion has nothing to pick, so
        // they are never asked to.
        if (disproveRequest.validCards.length === 0) {
          this.pendingDisprove.set(null);

          return;
        }

        this.pendingDisprove.set({
          suggestionId: disproveRequest.suggestion?.suggestionId ?? 0,
          validCards: disproveRequest.validCards,
        });
      });

    // The server broadcasts the suggestion when it asks someone to disprove it, and a
    // response once it has been settled. Client-produced copies are this player's own
    // outgoing messages, which say nothing about the game-wide state.
    this.eventBus
      .subscribe(MessageType.SuggestionRequest)
      .pipe(
        filter(({ event }) => event.producer === EventProducer.SERVER),
        takeUntilDestroyed(),
      )
      .subscribe(({ event }) => {
        this.suggestion.set(event.payload);
        this.result.set(null);
        this.dismissed.set(false);
      });

    // Only the suggester is sent the card that was shown, so an answer without one means
    // this player may know that the suggestion was disproved but not by which card. An
    // answer with no responder means nobody held a card to show.
    this.eventBus
      .subscribe(MessageType.SuggestionResponse)
      .pipe(
        filter(({ event }) => event.producer === EventProducer.SERVER),
        takeUntilDestroyed(),
      )
      .subscribe(({ event: { payload } }) => {
        // Once the suggestion is settled or cancelled, this player is no longer being asked.
        if (this.pendingDisprove()?.suggestionId === payload.suggestionId) {
          this.pendingDisprove.set(null);
        }

        if (payload.hasCard) {
          this.result.set({
            outcome: 'disproved',
            responderId: payload.responderId,
            shown: payload.card.case === undefined ? null : payload.card,
          });

          return;
        }

        if (payload.responderId === '') {
          this.result.set({ outcome: 'nobody' });

          return;
        }

        // The asked player cannot answer anymore, so there is no outcome to show.
        this.clear();
      });

    this.eventBus
      .on(MessageType.TurnIndication)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        // The server drops any pending disprove when the turn moves on (for example when
        // the turn timer runs out), so stop asking this player to pick a card.
        this.pendingDisprove.set(null);
        this.clear();
      });

    this.eventBus
      .on(MessageType.StartGame)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.pendingDisprove.set(null);
        this.clear();
      });
  }

  // Hides the suggestion and its outcome until the next suggestion.
  dismiss(): void {
    this.dismissed.set(true);
  }

  private clear(): void {
    this.suggestion.set(null);
    this.result.set(null);
    this.dismissed.set(false);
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
