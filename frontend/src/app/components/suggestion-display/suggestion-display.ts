import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ButtonDirective } from 'primeng/button';
import { AccusationStore } from '../../common/data-stores/AccusationStore';
import { DisproveStore } from '../../common/data-stores/DisproveStore';
import type { SuggestionRequest } from '../../common/events/event-types/gen/suggestion/v1/suggestion_pb';
import type { CardValue } from '../../services/CardAccessService';
import { CardAccessService } from '../../services/CardAccessService';

// Shows the cards of the suggestion the game is resolving and of the last accusation, to
// every player, along with how each one ended.
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective],
  selector: 'app-suggestion-display',
  styleUrl: './suggestion-display.css',
  templateUrl: './suggestion-display.html',
})
export class SuggestionDisplay {
  private readonly cardAccess = inject(CardAccessService);
  private readonly disproveStore = inject(DisproveStore);
  private readonly accusationStore = inject(AccusationStore);

  protected readonly suggester = computed(() => this.disproveStore.activeSuggestion()?.playerId);
  protected readonly result = this.disproveStore.lastResult;

  protected readonly accuser = computed(() => this.accusationStore.active()?.playerId);
  protected readonly isCorrect = this.accusationStore.isCorrect;
  protected readonly remainingPlayers = this.accusationStore.remainingPlayers;
  protected readonly isSelfEliminated = this.accusationStore.isSelfEliminated;

  // The card that was shown, which only the suggester is told.
  private readonly shown = computed(() => {
    const result = this.result();
    return result?.outcome === 'disproved' ? result.shown : null;
  });

  protected readonly shownName = computed(() => {
    const shown = this.shown();
    return shown === null ? null : this.cardAccess.getCardName(shown);
  });

  protected readonly cards = computed(() =>
    this.toCards(this.disproveStore.activeSuggestion()).map((card) => {
      const shown = this.shown();
      return {
        ...card,
        shown: shown !== null && shown.case === card.case && shown.value === card.value,
      };
    }),
  );

  protected readonly accusationCards = computed(() => this.toCards(this.accusationStore.active()));

  // Character with the weapon in the room, matching how the game announces it.
  protected readonly accusationSummary = computed(() => {
    const [character, weapon, room] = this.accusationCards();
    return character === undefined ? '' : `${character.name} with the ${weapon.name} in the ${room.name}`;
  });

  protected dismiss(): void {
    this.disproveStore.dismiss();
  }

  protected dismissAccusation(): void {
    this.accusationStore.dismiss();
  }

  private toCards(suggestion: SuggestionRequest | null) {
    if (suggestion === null) {
      return [];
    }

    const values: CardValue[] = [
      { case: 'character', value: suggestion.character },
      { case: 'weapon', value: suggestion.weapon },
      { case: 'room', value: suggestion.room },
    ];

    return values.map((card) => ({
      case: card.case,
      value: card.value,
      name: this.cardAccess.getCardName(card),
      image: this.cardAccess.getCardImage(card),
    }));
  }
}
