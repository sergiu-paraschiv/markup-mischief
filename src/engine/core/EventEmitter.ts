/* eslint-disable @typescript-eslint/no-explicit-any */
import Event from './Event';

type EventType<E extends Event> = new (...args: never[]) => E;
type EventHandler<E extends Event> = (event: E) => boolean | void;

export default class EventEmitter {
  private _eventHandlers = new Map<EventType<any>, Set<EventHandler<any>>>();

  on<T extends Event>(eventType: EventType<T>, handler: EventHandler<T>): void {
    const handlers = this._eventHandlers.get(eventType) || new Set();
    if (handlers.has(handler)) {
      return;
    }

    handlers.add(handler);
    this._eventHandlers.set(eventType, handlers);
  }

  off<T extends Event>(
    eventType: EventType<T>,
    handler: EventHandler<T>
  ): void {
    const handlers = this._eventHandlers.get(eventType) || new Set();
    handlers.delete(handler);
    this._eventHandlers.set(eventType, handlers);
  }

  handleEvent(event: Event): void {
    // Set the source to the EventEmitter that is handling/dispatching this event
    if (event.source === null) {
      event.source = this;
    }

    if (this._eventHandlers.size === 0) {
      return;
    }

    for (const [eventType, handlers] of this._eventHandlers) {
      if (event instanceof eventType) {
        for (const handler of handlers) {
          handler(event);
          if (event.propagationStopped) {
            return;
          }
        }
      }
    }
  }
}
