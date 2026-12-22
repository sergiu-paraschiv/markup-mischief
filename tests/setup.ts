import '@tests/helpers/oldBrowser';
import { afterEach, vi } from 'vitest';

// WorkLoop listens for tab switches on the document and can never be disposed,
// so loops from earlier tests would react to later ones. Drop them ourselves.
const visibilityListeners: EventListenerOrEventListenerObject[] = [];
const addEventListener = document.addEventListener.bind(document);
document.addEventListener = (
  type: string,
  listener: EventListenerOrEventListenerObject,
  options?: boolean | AddEventListenerOptions
) => {
  if (type === 'visibilitychange') {
    visibilityListeners.push(listener);
  }
  addEventListener(type, listener, options);
};

afterEach(() => {
  visibilityListeners
    .splice(0)
    .forEach(l => document.removeEventListener('visibilitychange', l));
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});
