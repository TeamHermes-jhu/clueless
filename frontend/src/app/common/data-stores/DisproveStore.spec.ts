import { TestBed } from '@angular/core/testing';
import { create } from '@bufbuild/protobuf';
import { EventBus } from '../events/event-bus/event-bus';
import { EventProducer, MessageType } from '../events/event-types/AppEvents';
import {
  CardSchema,
  Characters,
  Rooms,
  Weapons,
} from '../events/event-types/gen/cards/v1/cards_pb';
import { TurnIndicationSchema } from '../events/event-types/gen/session/v1/turn_indication_pb';
import {
  DisproveRequestSchema,
  SuggestionRequestSchema,
  SuggestionResponseSchema,
} from '../events/event-types/gen/suggestion/v1/suggestion_pb';
import { DisproveStore } from './DisproveStore';

describe('DisproveStore', () => {
  let bus: EventBus;
  let store: DisproveStore;

  const suggestion = create(SuggestionRequestSchema, {
    suggestionId: 7,
    playerId: 'alice',
    character: Characters.PLUM,
    weapon: Weapons.ROPE,
    room: Rooms.STUDY,
  });

  const ropeCard = create(CardSchema, { card: { case: 'weapon', value: Weapons.ROPE } });

  function askToDisprove(validCards = [ropeCard]): void {
    bus.publish({
      type: MessageType.DisproveRequest,
      producer: EventProducer.SERVER,
      payload: create(DisproveRequestSchema, { suggestion, validCards }),
    });
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: EventBus, useFactory: () => new EventBus('test') }],
    });
    bus = TestBed.inject(EventBus);
    store = TestBed.inject(DisproveStore);
  });

  it('asks the player to pick a card when they hold one that disproves the suggestion', () => {
    askToDisprove();

    expect(store.isPending()).toBe(true);
    expect(store.canDisproveWith(ropeCard.card)).toBe(true);
    expect(store.canDisproveWith({ case: 'room', value: Rooms.HALL })).toBe(false);
  });

  it('does not ask the player to pick a card when none can disprove the suggestion', () => {
    askToDisprove([]);

    expect(store.isPending()).toBe(false);
  });

  it('stops asking once the turn moves on', () => {
    askToDisprove();

    bus.publish({
      type: MessageType.TurnIndication,
      producer: EventProducer.SERVER,
      payload: create(TurnIndicationSchema, {}),
    });

    expect(store.isPending()).toBe(false);
  });

  it('stops asking once the suggestion is settled or cancelled', () => {
    askToDisprove();

    bus.publish({
      type: MessageType.SuggestionResponse,
      producer: EventProducer.SERVER,
      payload: create(SuggestionResponseSchema, {
        suggestionId: 7,
        responderId: 'bob',
        hasCard: false,
      }),
    });

    expect(store.isPending()).toBe(false);
  });

  it('sends the chosen card and stops asking', () => {
    askToDisprove();
    const sent: unknown[] = [];
    bus.on(MessageType.SuggestionResponse).subscribe((payload) => sent.push(payload));

    expect(store.disproveWith(ropeCard.card)).toBe(true);
    expect(store.isPending()).toBe(false);
    expect(sent).toHaveLength(1);
  });
});
