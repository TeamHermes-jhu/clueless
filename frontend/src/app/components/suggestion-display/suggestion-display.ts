import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ButtonDirective } from 'primeng/button';
import { DisproveStore } from '../../common/data-stores/DisproveStore';
import type { CardValue } from '../../services/CardAccessService';
import { CardAccessService } from '../../services/CardAccessService';

// Shows the cards of the suggestion the game is resolving, to every player, along with
// how it ended once it has been answered.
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

  protected readonly suggester = computed(() => this.disproveStore.activeSuggestion()?.playerId);
  protected readonly result = this.disproveStore.lastResult;

  // The card that was shown, which only the suggester is told.
  private readonly shown = computed(() => {
    const result = this.result();
    return result?.outcome === 'disproved' ? result.shown : null;
  });

  protected readonly shownName = computed(() => {
    const shown = this.shown();
    return shown === null ? null : this.cardAccess.getCardName(shown);
  });

  protected readonly cards = computed(() => {
    const suggestion = this.disproveStore.activeSuggestion();
    if (suggestion === null) {
      return [];
    }

    const values: CardValue[] = [
      { case: 'character', value: suggestion.character },
      { case: 'weapon', value: suggestion.weapon },
      { case: 'room', value: suggestion.room },
    ];

    const shown = this.shown();

    return values.map((card) => ({
      name: this.cardAccess.getCardName(card),
      image: this.cardAccess.getCardImage(card),
      shown: shown !== null && shown.case === card.case && shown.value === card.value,
    }));
  });

  protected dismiss(): void {
    this.disproveStore.dismiss();
  }
}
