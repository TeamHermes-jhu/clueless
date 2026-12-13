import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlayerStore } from '../common/data-stores/PlayerStore';
import { EventBus } from '../common/events/event-bus/event-bus';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), PlayerStore, { provide: EventBus, useFactory: () => new EventBus('test') }],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the router outlet', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).toBeTruthy();
  });
});
