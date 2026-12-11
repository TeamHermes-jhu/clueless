import { ChangeDetectionStrategy, Component, computed, effect, signal, inject } from '@angular/core';
import { ButtonDirective } from 'primeng/button';
import { Drawer } from 'primeng/drawer';
import { PlusIcon } from 'primeng/icons';
import { PlayerHandStore } from '../../common/data-stores/PlayerHandStore';
import { PlayerStore } from '../../common/data-stores/PlayerStore';
import { Characters } from '../../common/events/event-types/gen/cards/v1/cards_pb';
import type { CardValue } from '../../services/CardAccessService';
import { CardAccessService } from '../../services/CardAccessService';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective, Drawer, PlusIcon],
  selector: 'app-player-hand',
  styleUrl: './player-hand.css',
  templateUrl: './player-hand.html',
})
export class PlayerHand {
  private readonly cardAccessService = inject(CardAccessService);

  protected readonly characters = new Set<Characters>([
    Characters.SCARLET,
    Characters.MUSTARD,
    Characters.WHITE,
    Characters.GREEN,
    Characters.PEACOCK,
    Characters.PLUM,
  ]);

  private readonly playerStore = inject(PlayerStore);
  private readonly playerHandStore = inject(PlayerHandStore);
  protected availableCharacters = new Set<Characters>(this.characters);
  protected readonly selectedCharacter = this.playerStore.character;
  protected readonly visible = signal(false);

  protected readonly handCards = computed(() => {
    const cards: CardValue[] = [
      ...this.playerHandStore.characters().map((value) => ({ case: 'character', value }) as const),
      ...this.playerHandStore.weapons().map((value) => ({ case: 'weapon', value }) as const),
      ...this.playerHandStore.rooms().map((value) => ({ case: 'room', value }) as const),
    ];

    return cards.map((card) => ({
      name: this.cardAccessService.getCardName(card),
      image: this.cardAccessService.getCardImage(card),
    }));
  });

  constructor() {
    effect(() => {
      if (this.visible()) {
        this.playerHandStore.requestHand();
      }
    });
  }
}
