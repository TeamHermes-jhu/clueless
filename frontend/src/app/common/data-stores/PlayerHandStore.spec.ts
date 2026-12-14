import { TestBed } from '@angular/core/testing';
import { create } from '@bufbuild/protobuf';
import { EventBus } from '../events/event-bus/event-bus';
import { EventProducer, MessageType } from '../events/event-types/AppEvents';
import { Characters, Rooms, Weapons } from '../events/event-types/gen/cards/v1/cards_pb';
import { PlayerHandSchema } from '../events/event-types/gen/glm/v1/glm_pb';
import { StartGameSchema } from '../events/event-types/gen/session/v1/session_pb';
import { PlayerHandStore } from './PlayerHandStore';

describe('PlayerHandStore', () => {
  let bus: EventBus;
  let store: PlayerHandStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: EventBus, useFactory: () => new EventBus('test') }],
    });
    bus = TestBed.inject(EventBus);
    store = TestBed.inject(PlayerHandStore);
  });

  it('requests the hand as soon as the game starts', () => {
    let requests = 0;
    bus.on(MessageType.ViewHandRequest).subscribe(() => requests++);

    bus.publish({
      type: MessageType.StartGame,
      producer: EventProducer.SERVER,
      payload: create(StartGameSchema, {}),
    });

    expect(requests).toBe(1);
  });

  it('holds the cards the server sends', () => {
    bus.publish({
      type: MessageType.ViewHandResponse,
      producer: EventProducer.SERVER,
      payload: create(PlayerHandSchema, {
        characters: [Characters.PLUM],
        weapons: [Weapons.ROPE, Weapons.DAGGER],
        rooms: [Rooms.STUDY],
      }),
    });

    expect(store.characters()).toEqual([Characters.PLUM]);
    expect(store.weapons()).toEqual([Weapons.ROPE, Weapons.DAGGER]);
    expect(store.rooms()).toEqual([Rooms.STUDY]);
  });
});
