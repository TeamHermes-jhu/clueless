import type { Signal } from '@angular/core';
import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { EventBus } from '../events/event-bus/event-bus';
import { EventProducer, MessageType } from '../events/event-types/AppEvents';
import type { SuggestionRequest } from '../events/event-types/gen/suggestion/v1/suggestion_pb';

// Tracks the accusation the server last announced, which every player gets to see until
// they dismiss it. An accusation ends the accuser's game either way, so it is never
// cleared by the turn moving on.
@Injectable({ providedIn: 'root' })
export class AccusationStore {
  private readonly eventBus = inject(EventBus);
  private readonly accusation = signal<SuggestionRequest | null>(null);
  private readonly correct = signal<boolean | null>(null);
  private readonly dismissed = signal(false);
  private readonly remaining = signal<number | null>(null);
  private readonly eliminatedSelf = signal(false);

  readonly active: Signal<SuggestionRequest | null> = computed(() =>
    this.dismissed() ? null : this.accusation(),
  );

  readonly isCorrect: Signal<boolean | null> = computed(() =>
    this.dismissed() ? null : this.correct(),
  );

  readonly remainingPlayers: Signal<number | null> = computed(() =>
    this.dismissed() ? null : this.remaining(),
  );

  readonly isSelfEliminated: Signal<boolean> = computed(() =>
    this.dismissed() ? false : this.eliminatedSelf(),
  );

  constructor() {
    // Server-produced copies are the announcement to every player. The client-produced
    // one is this player's own outgoing accusation, which the server has not accepted yet.
    this.eventBus
      .subscribe(MessageType.AccusationRequest)
      .pipe(
        filter(({ event }) => event.producer === EventProducer.SERVER),
        takeUntilDestroyed(),
      )
      .subscribe(({ event: { payload } }) => {
        this.accusation.set(payload.suggestion ?? null);
        this.correct.set(null);
        this.remaining.set(null);
        this.eliminatedSelf.set(false);
        this.dismissed.set(false);
      });

    this.eventBus
      .on(MessageType.AccusationResponse)
      .pipe(takeUntilDestroyed())
      .subscribe(({ isCorrect }) => this.correct.set(isCorrect));

    this.eventBus
      .on(MessageType.EliminatedMessage)
      .pipe(takeUntilDestroyed())
      .subscribe((eliminated) => {
        this.remaining.set(eliminated.remainingPlayers);
        this.eliminatedSelf.set(eliminated.isMessageToEliminatedPlayer);
      });

    this.eventBus
      .on(MessageType.StartGame)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.accusation.set(null);
        this.correct.set(null);
        this.remaining.set(null);
        this.eliminatedSelf.set(false);
        this.dismissed.set(false);
      });
  }

  // Hides the accusation until the next one is announced.
  dismiss(): void {
    this.dismissed.set(true);
  }
}
