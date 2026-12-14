import { inject, Injectable } from '@angular/core';
import { filter, map } from 'rxjs';
import { EventBus } from '../events/event-bus/event-bus';
import { EventProducer, MessageType } from '../events/event-types/AppEvents';
import { AbstractStore } from './AbstractStore';

export interface ChatMessage {
  playerId: string;
  msg: string;
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { playerId, msg } = value as Record<string, unknown>;
  return typeof playerId === 'string' && typeof msg === 'string';
}

@Injectable({ providedIn: 'root' })
export class ChatMessageStore extends AbstractStore<ChatMessage> {
  static readonly STORAGE_KEY = 'clueless.chatMessages';

  constructor() {
    const eventBus = inject(EventBus);

    super(
      eventBus.subscribe(MessageType.Message).pipe(
        filter(({ event }) => event.producer === EventProducer.SERVER),
        map(({ event }) => event.payload),
        filter((payload) => payload.playerId !== ''),
        map((payload) => ({ playerId: payload.playerId, msg: payload.msg })),
      ),
      {
        key: ChatMessageStore.STORAGE_KEY,
        isItem: isChatMessage,
      },
    );
  }
}
