import { Injectable } from '@angular/core';
import { Characters, Weapons } from '../common/events/event-types/gen/cards/v1/cards_pb';

const CHARACTER_IMAGES: Partial<Record<Characters, string>> = {
  [Characters.SCARLET]: '/assets/characters/scarlet.jpg',
  [Characters.MUSTARD]: '/assets/characters/mustard.jpg',
  [Characters.WHITE]: '/assets/characters/white.jpg',
  [Characters.GREEN]: '/assets/characters/green.jpg',
  [Characters.PEACOCK]: '/assets/characters/peacock.jpg',
  [Characters.PLUM]: '/assets/characters/plum.jpg',
};

const WEAPON_IMAGES: Partial<Record<Weapons, string>> = {
  [Weapons.CANDLESTICK]: '/assets/weapons/candlestick.jpg',
  [Weapons.DAGGER]: '/assets/weapons/dagger.jpg',
  [Weapons.LEAD_PIPE]: '/assets/weapons/pipe.jpg',
  [Weapons.REVOLVER]: '/assets/weapons/revolver.jpg',
  [Weapons.ROPE]: '/assets/weapons/rope.jpg',
  [Weapons.WRENCH]: '/assets/weapons/wrench.jpg',
};

@Injectable({ providedIn: 'root' })
export class CardAccessService {
  getCharacterImage(character: Characters): string | undefined {
    return CHARACTER_IMAGES[character];
  }

  getCharacterName(character: Characters): string {
    return Characters[character];
  }

  getWeaponImage(weapon : Weapons): string | undefined {
    return WEAPON_IMAGES[weapon];
  }

  getWeaponName(weapon : Weapons): string {
    return Weapons[weapon];
  }
}
