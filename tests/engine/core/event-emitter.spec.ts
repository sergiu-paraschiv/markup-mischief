import { describe, expect, it, vi } from 'vitest';
import { Element, Event, EventEmitter } from '@engine/core';

class Ping extends Event {}
class LoudPing extends Ping {}
class Pong extends Event {}

describe('EventEmitter', () => {
  it('calls handlers registered for the event type', () => {
    const emitter = new EventEmitter();
    const onPing = vi.fn();
    const onPong = vi.fn();
    emitter.on(Ping, onPing);
    emitter.on(Pong, onPong);

    const event = new Ping();
    emitter.handleEvent(event);

    expect(onPing).toHaveBeenCalledExactlyOnceWith(event);
    expect(onPong).not.toHaveBeenCalled();
  });

  it('calls handlers of a parent event class too', () => {
    const emitter = new EventEmitter();
    const onPing = vi.fn();
    emitter.on(Ping, onPing);
    emitter.handleEvent(new LoudPing());
    expect(onPing).toHaveBeenCalledOnce();
  });

  it('ignores a handler registered twice', () => {
    const emitter = new EventEmitter();
    const handler = vi.fn();
    emitter.on(Ping, handler);
    emitter.on(Ping, handler);
    emitter.handleEvent(new Ping());
    expect(handler).toHaveBeenCalledOnce();
  });

  it('stops calling a removed handler', () => {
    const emitter = new EventEmitter();
    const handler = vi.fn();
    emitter.on(Ping, handler);
    emitter.off(Ping, handler);
    emitter.off(Pong, handler);
    emitter.handleEvent(new Ping());
    expect(handler).not.toHaveBeenCalled();
  });

  it('stops at the handler that stops propagation', () => {
    const emitter = new EventEmitter();
    const second = vi.fn();
    emitter.on(Ping, e => e.stopPropagation());
    emitter.on(Ping, second);
    const event = new Ping();
    emitter.handleEvent(event);
    expect(second).not.toHaveBeenCalled();
    expect(event.propagationStopped).toBe(true);
  });

  it('records the first emitter as the event source', () => {
    const emitter = new EventEmitter();
    const event = new Ping();
    emitter.handleEvent(event);
    new EventEmitter().handleEvent(event);
    expect(event.source).toBe(emitter);
  });
});

describe('Event', () => {
  it('accepts a target and a source only once', () => {
    const event = new Ping();
    event.target = new Element();
    event.source = new EventEmitter();
    expect(() => (event.target = new Element())).toThrow('target already set');
    expect(() => (event.source = new EventEmitter())).toThrow(
      'source already set'
    );
  });

  it('drops its references when destroyed', () => {
    const event = new Ping();
    event.target = new Element();
    event.source = new EventEmitter();
    event.destroy();
    expect(event.target).toBeNull();
    expect(event.source).toBeNull();
  });
});
