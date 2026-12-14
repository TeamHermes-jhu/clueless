import { DOCUMENT } from '@angular/common';
import { effect, inject, Injectable, signal } from '@angular/core';

/**
 * Light/dark theme. Starts from the OS colour-scheme setting, then follows the
 * user's choice. Applies the theme as a class on <html> (see styles.css), which
 * PrimeNG also follows (darkModeSelector in app.config.ts).
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly darkMode = signal(
    globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
  );

  constructor() {
    const root = inject(DOCUMENT).documentElement;
    effect(() => {
      const dark = this.darkMode();
      root.classList.toggle('dark-mode', dark);
      root.classList.toggle('light-mode', !dark);
    });
  }
}
