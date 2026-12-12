import { Injectable } from '@angular/core';
import type { Card } from '../common/events/event-types/gen/cards/v1/cards_pb';
import { Characters, Rooms, Weapons } from '../common/events/event-types/gen/cards/v1/cards_pb';

// A card value tagged with which deck it came from. Matches the oneof on cards.v1.Card,
// which is needed because the three enums share numeric values.
export type CardValue = Card['card'];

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

const ROOM_IMAGES: Partial<Record<Rooms, string>> = {
  [Rooms.BALLROOM]: '/assets/rooms/ball_room.jpg',
  [Rooms.BILLIARD_ROOM]: '/assets/rooms/billiard_room.jpg',
  [Rooms.CONSERVATORY]: '/assets/rooms/conservatory.jpg',
  [Rooms.DINING_ROOM]: '/assets/rooms/dining_room.jpg',
  [Rooms.HALL]: '/assets/rooms/hall.jpg',
  [Rooms.KITCHEN]: '/assets/rooms/kitchen.jpg',
  [Rooms.LIBRARY]: '/assets/rooms/library.jpg',
  [Rooms.LOUNGE]: '/assets/rooms/lounge.jpg',
  [Rooms.STUDY]: '/assets/rooms/study.jpg',
};

// LEAD_PIPE -> Lead Pipe
function toDisplayName(enumName: string): string {
  return enumName
    .split('_')
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(' ');
}

@Injectable({ providedIn: 'root' })
export class CardAccessService {
  getCharacterImage(character: Characters): string | undefined {
    return CHARACTER_IMAGES[character];
  }

  getCharacterName(character: Characters): string {
    return toDisplayName(Characters[character]);
  }

  getWeaponImage(weapon: Weapons): string | undefined {
    return WEAPON_IMAGES[weapon];
  }

  getWeaponName(weapon: Weapons): string {
    return toDisplayName(Weapons[weapon]);
  }

  getRoomImage(room: Rooms): string | undefined {
    return ROOM_IMAGES[room];
  }

  getRoomName(room: Rooms): string {
    return toDisplayName(Rooms[room]);
  }

  getCardName(card: CardValue): string {
    switch (card.case) {
      case 'character':
        return this.getCharacterName(card.value);
      case 'weapon':
        return this.getWeaponName(card.value);
      case 'room':
        return this.getRoomName(card.value);
      default:
        return '';
    }
  }

  getCardImage(card: CardValue): string | undefined {
    switch (card.case) {
      case 'character':
        return this.getCharacterImage(card.value);
      case 'weapon':
        return this.getWeaponImage(card.value);
      case 'room':
        return this.getRoomImage(card.value);
      default:
        return undefined;
    }
  }
}
