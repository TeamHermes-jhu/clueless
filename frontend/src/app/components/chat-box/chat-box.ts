import type { ElementRef } from '@angular/core';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { create } from '@bufbuild/protobuf';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { ChatMessageStore } from '../../common/data-stores/ChatMessageStore';
import { EventBus } from '../../common/events/event-bus/event-bus';
import { EventProducer, MessageType } from '../../common/events/event-types/AppEvents';
import { MessageSchema } from '../../common/events/event-types/gen/session/v1/session_pb';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective, FormsModule, InputText],
  selector: 'app-chat-box',
  styleUrl: './chat-box.css',
  templateUrl: './chat-box.html',
})
export class ChatBox {
  private readonly eventBus = inject(EventBus);
  private readonly chatMessageStore = inject(ChatMessageStore);
  private readonly messageList = viewChild.required<ElementRef<HTMLElement>>('messageList');

  protected readonly messages = this.chatMessageStore.getAll();
  protected readonly draft = signal('');

  constructor() {
    effect(() => {
      this.messages();
      const list = this.messageList().nativeElement;
      list.scrollTop = list.scrollHeight;
    });
  }

  protected onSend(): void {
    const msg = this.draft().trim();
    if (!msg) {
      return;
    }

    this.eventBus.publish({
      type: MessageType.Message,
      producer: EventProducer.CLIENT,
      payload: create(MessageSchema, { msg }),
    });

    this.draft.set('');
  }
}
