import { CommonModule } from '@angular/common';
import type { ElementRef } from '@angular/core';
import { ChangeDetectionStrategy, Component, effect, input, output, viewChild } from '@angular/core';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [CommonModule],
    selector: 'app-popup-message',
    styleUrl: './popup-message.css',
    templateUrl: './popup-message.html',
})
export class PopupMessage {
    readonly message = input.required<string>();
    readonly exitGame = input(false);
    readonly closed = output<void>();
    readonly dialogRef = viewChild.required<ElementRef<HTMLDialogElement>>('dialogRef');

    constructor() {
        effect(() => {
            this.dialogRef().nativeElement.showModal();
        });
    }

    onPopupClose(): void {
        this.dialogRef().nativeElement.close();
        this.closed.emit();
    }
}