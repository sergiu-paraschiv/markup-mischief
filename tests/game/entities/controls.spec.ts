import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Scene, Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import {
  MouseButton,
  MouseButtonAction,
  MouseInputEvent,
  MouseMoveEvent,
} from '@engine/input';
import { Button, FormLayout, Input, SpriteButton, Text } from '@game/entities';
import {
  InputBlurEvent,
  InputChangeEvent,
  InputFocusEvent,
} from '@src/gui/controls/Input';
import { FormLayoutConfig } from '@src/gui/controls/FormLayout';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { solid } from '@tests/helpers/pixels';
import { Stage } from '@tests/helpers/stage';

const v = (x: number, y: number) => new Vector(x, y);

beforeEach(() => loadGameAssets());

/** A button made of plain colours: K outline, R normal, G hover. */
class PlainButton extends SpriteButton {
  constructor(
    readonly parts = {
      outline: new Sprite(solid('K', 6, 4), v(-1, -1)),
      normal: new Sprite(solid('R', 4, 2)),
      hover: new Sprite(solid('G', 4, 2)),
    }
  ) {
    super(v(1, 1), parts.outline, parts.normal, parts.hover);
  }
  get state() {
    return {
      outline: this.parts.outline.fillColor,
      shows: this.parts.hover.isVisible ? 'hover' : 'normal',
    };
  }
}

const NORMAL = { outline: 'rgba(0, 0, 0, 0.3)', shows: 'normal' };
const HOVER = { outline: 'rgba(255, 255, 255, 0.3)', shows: 'hover' };
const FOCUS = { outline: 'rgba(100, 150, 255, 0.6)', shows: 'hover' };
const DISABLED = { outline: 'rgba(0, 0, 0, 0.1)', shows: 'normal' };

const mouse = (button: SpriteButton, type: string) =>
  button.getButtonElement().dispatchEvent(new MouseEvent(type));

describe('SpriteButton', () => {
  it('lies over its picture as a real, transparent HTML button', () => {
    const stage = new Stage(10, 10);
    const button = new PlainButton();
    stage.scene.addChild(button);
    stage.render();
    const box = button.getButtonElement().getBoundingClientRect();
    expect([box.x, box.y, box.width, box.height]).toEqual([1, 1, 4, 2]);
    expect(button.size).toEqual(v(4, 2));
    expect(button.getButtonElement().dataset['interactive']).toBe('true');
    expect(stage.pixels(1, 1, 4, 2)).toEqual(['RRRR', 'RRRR']);
  });

  it('changes look on hover, focus and disable', () => {
    const button = new PlainButton();
    mouse(button, 'mouseenter');
    expect(button.state).toEqual(HOVER);
    button.setFocused(true);
    expect(button.state).toEqual(FOCUS);
    expect(button.isFocused).toBe(true);
    mouse(button, 'mouseleave');
    expect(button.state).toEqual(FOCUS);
    button.setFocused(false);
    expect(button.state).toEqual(NORMAL);
    button.setDisabled(true);
    expect(button.state).toEqual(DISABLED);
    expect(button.isDisabled).toBe(true);
    expect(button.getButtonElement().disabled).toBe(true);
    expect(button.getButtonElement().style.cursor).toBe('not-allowed');
    button.setDisabled(false);
    expect(button.state).toEqual(NORMAL);
    expect(button.getButtonElement().style.cursor).toBe('pointer');
  });

  it('runs its action once per click, and never while disabled', () => {
    const button = new PlainButton();
    button.activate();
    const action = vi.fn();
    button.action = action;
    mouse(button, 'click');
    expect(action).toHaveBeenCalledTimes(1);
    button.setDisabled(true);
    mouse(button, 'click');
    button.activate();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('looks disabled under the mouse, and lit once it is enabled', () => {
    const button = new PlainButton();
    button.setDisabled(true);
    const disabled = button.state;
    mouse(button, 'mouseenter');
    expect(button.state).toEqual(disabled);
    button.setDisabled(false);
    expect(button.state).toEqual(HOVER);
  });

  it('also reacts to mouse events coming through the canvas', () => {
    const scene = new Scene();
    const button = new PlainButton();
    button.action = vi.fn();
    scene.addChild(button);
    const send = (event: MouseMoveEvent | MouseInputEvent) => {
      event.target = null;
      scene.dispatchEvent(event);
    };
    send(new MouseMoveEvent(v(2, 2)));
    expect(button.state).toEqual(HOVER);
    for (const action of [MouseButtonAction.DOWN, MouseButtonAction.UP]) {
      send(new MouseInputEvent(MouseButton.LEFT, action, v(2, 2)));
    }
    expect(button.action).toHaveBeenCalledTimes(1);
    send(new MouseMoveEvent(v(9, 9)));
    expect(button.state).toEqual(NORMAL);
  });

  it('takes and gives up keyboard focus', () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const button = new PlainButton();
    document.body.appendChild(button.getButtonElement());
    button.focus();
    expect(button.isFocused).toBe(false);
    vi.advanceTimersByTime(100);
    expect(document.activeElement).toBe(button.getButtonElement());
    button.blur();
    expect(document.activeElement).toBe(document.body);
  });

  it('works without any picture', () => {
    const button = new SpriteButton(v(0, 0), undefined, undefined, undefined);
    mouse(button, 'mouseenter');
    button.setDisabled(true);
    button.setDisabled(false);
    mouse(button, 'mouseleave');
    expect(button.size).toEqual(v(0, 0));
  });

  it('is not stuck lit after being disabled under the mouse', () => {
    const button = new PlainButton();
    mouse(button, 'mouseenter');
    button.setDisabled(true); // e.g. while logging in
    mouse(button, 'mouseleave');
    button.setDisabled(false);
    expect(button.state.shows).toBe('normal');
  });
});

describe('Button', () => {
  it('fits its label', () => {
    const label = new Text('Play');
    const { width, height } = label.size;
    const button = new Button(v(3, 4), label);
    expect(button.size).toEqual(v(width + 14, height + 10));
    expect(button.position).toEqual(v(3, 4));
  });

  it('presses its label down a pixel while active', () => {
    const label = new Text('Play');
    const button = new Button(v(0, 0), label);
    expect(label.ownPosition).toEqual(v(0, 0));
    mouse(button, 'mouseenter');
    expect(label.ownPosition).toEqual(v(0, 1));
    mouse(button, 'mouseleave');
    expect(label.ownPosition).toEqual(v(0, 0));
  });

  it('greys its label out while disabled', () => {
    const label = new Text('Play');
    const button = new Button(v(0, 0), label);
    button.setDisabled(true);
    expect(label.fillColor).toBe('rgba(51, 50, 61, 0.5)');
    button.setDisabled(false);
    expect(label.fillColor).toBeUndefined();
  });

  it('underlines a text button only while active', () => {
    const label = new Text('Register');
    const button = new Button(v(0, 0), label, 'text');
    const underline = button.children.at(-1) as Node2D;
    expect(button.size).toEqual(label.size);
    expect(underline.isVisible).toBe(false);
    mouse(button, 'mouseenter');
    expect(underline.isVisible).toBe(true);
    button.setDisabled(true);
    expect(underline.isVisible).toBe(false);
  });

  // Latent: the game creates every button at (0, 0) and moves it later.
  it('keeps its label in place wherever it is created', () => {
    const label = new Text('Play');
    const button = new Button(v(100, 50), label);
    const { x, y } = label.position;
    button.setFocused(false);
    expect(label.position).toEqual(v(x, y));
  });

  it('keeps its shape on phones, where the whole screen is bigger', () => {
    const { size } = new Button(v(0, 0), new Text('Play'));
    GlobalContext.set('deviceInfo', { isMobile: true });
    expect(new Button(v(0, 0), new Text('Play')).size).toEqual(size);
  });

  it('draws every variant in every state', async () => {
    const stage = new Stage(330, 110);
    (['primary', 'secondary', 'text'] as const).forEach((variant, row) => {
      ['normal', 'hover', 'focus', 'disabled'].forEach((state, column) => {
        const button = new Button(v(0, 0), new Text(state), variant);
        button.position = v(8 + column * 80, 8 + row * 34);
        stage.scene.addChild(button);
        if (state === 'hover') mouse(button, 'mouseenter');
        button.setFocused(state === 'focus');
        button.setDisabled(state === 'disabled');
      });
    });
    await expectGolden(stage.render().canvas, 'ui/buttons');
  });
});

describe('Input', () => {
  it('passes its options to a real HTML input', () => {
    const input = new Input(v(0, 0), {
      width: 200,
      placeholder: 'Email',
      type: 'email',
      maxLength: 10,
      name: 'email',
      autocomplete: 'username',
    }).getInputElement();
    expect(input).toMatchObject({
      type: 'email',
      placeholder: 'Email',
      maxLength: 10,
      name: 'email',
      autocomplete: 'username',
    });
    expect(input.style.width).toBe('200px');
    expect(new Input(v(0, 0)).size).toEqual(v(150, 48));
  });

  it('reads, writes and clears its value, reporting changes', () => {
    const input = new Input(v(0, 0));
    const changes: string[] = [];
    input.on(InputChangeEvent, e => void changes.push(e.value));
    input.value = 'set by code';
    expect(input.getInputElement().value).toBe('set by code');
    input.getInputElement().value = 'typed';
    input.getInputElement().dispatchEvent(new globalThis.Event('input'));
    expect(input.value).toBe('typed');
    input.clear();
    expect(input.value).toBe('');
    expect(changes).toEqual(['typed', '']);
  });

  it('shows and reports focus', () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const input = new Input(v(0, 0));
    const outline = input.children[0] as Node2D;
    const seen: string[] = [];
    input.on(InputFocusEvent, () => void seen.push('focus'));
    input.on(InputBlurEvent, () => void seen.push('blur'));
    document.body.appendChild(input.getInputElement());
    input.focus();
    vi.advanceTimersByTime(100);
    // Without window focus, browsers move focus but may hold back the event.
    if (!input.isFocused) {
      input.getInputElement().dispatchEvent(new FocusEvent('focus'));
    }
    expect(input.isFocused).toBe(true);
    expect(outline.fillColor).toBe('rgba(100, 150, 255, 0.6)');
    input.getInputElement().dispatchEvent(new FocusEvent('blur'));
    expect(input.isFocused).toBe(false);
    expect(outline.fillColor).toBe('rgba(0, 0, 0, 0.3)');
    expect(seen).toEqual(['focus', 'blur']);
    input.blur();
    expect(document.activeElement).toBe(document.body);
  });

  it('has a hint that can be read, with styles that are added only once', () => {
    const input = new Input(v(0, 0), { placeholder: 'Email' });
    new Input(v(0, 0));
    expect(document.querySelectorAll('#gui-input-styles')).toHaveLength(1);
    const element = input.getInputElement();
    document.body.append(element);
    // Some browsers have a very light grey
    const { color, opacity } = getComputedStyle(element, '::placeholder');
    expect([color, opacity]).toEqual(['rgb(107, 91, 83)', '1']);
    element.remove();
  });

  it('keeps its shape on phones, where the whole screen is bigger', () => {
    GlobalContext.set('deviceInfo', { isMobile: true });
    expect(new Input(v(0, 0)).height).toBe(48);
  });
});

describe('FormLayout', () => {
  afterEach(() => vi.useRealTimers());

  function setup(config: Partial<FormLayoutConfig> = {}) {
    const onAction = vi.fn();
    const onSecondary = vi.fn();
    const form = new FormLayout(v(10, 10), {
      title: 'Login',
      inputs: [
        { key: 'email', placeholder: 'Email', type: 'email', autofocus: true },
        { key: 'password', placeholder: 'Password', type: 'password' },
      ],
      mainAction: { label: 'Login', onAction },
      secondaryActions: [{ label: 'Register', onAction: onSecondary }],
      ...config,
    });
    const stage = new Stage(300, 330);
    stage.scene.addChild(form);
    stage.render();
    const element = form.attachedDOM as HTMLFormElement;
    const buttons = [...stage.root.querySelectorAll('button')];
    return { form, element, stage, buttons, onAction, onSecondary };
  }

  it('is a real form around the inputs, for password managers', () => {
    const { element } = setup();
    expect(element.tagName).toBe('FORM');
    expect([...element.querySelectorAll('input')].map(i => i.type)).toEqual([
      'email',
      'password',
    ]);
    expect(element.querySelector('button')!.type).toBe('submit');
  });

  it('sends all values when Enter submits it', () => {
    const { form, element, onAction } = setup();
    form.setInputValue('email', 'a@b.c');
    form.setInputValue('password', 'secret');
    const submit = new SubmitEvent('submit', { cancelable: true });
    element.dispatchEvent(submit);
    expect(submit.defaultPrevented).toBe(true);
    expect(onAction.mock.calls).toEqual([
      [{ email: 'a@b.c', password: 'secret' }],
    ]);
  });

  it('gives access to its inputs by key', () => {
    const { form } = setup();
    form.setInputValue('email', 'x');
    expect(form.getInputValue('email')).toBe('x');
    expect(form.getInputValue('nope')).toBe('');
    expect(() => form.setInputValue('nope', 'x')).toThrow(
      'Unknown input "nope"'
    );
    form.clearInputs();
    expect(form.getInputValue('email')).toBe('');
  });

  it('runs the secondary and back actions', () => {
    const backAction = vi.fn();
    const { onSecondary, buttons, onAction } = setup({ backAction });
    const own = buttons.filter(b => b.type !== 'submit' || !b.closest('form'));
    own.forEach(b => b.click());
    expect(onSecondary).toHaveBeenCalledTimes(1);
    expect(backAction).toHaveBeenCalledTimes(1);
    expect(onAction).not.toHaveBeenCalled();
  });

  it('disables and enables its buttons', () => {
    const { form, buttons } = setup();
    form.setButtonsEnabled(false);
    expect(buttons.map(b => b.disabled)).toEqual([true, true]);
    form.setButtonsEnabled(true);
    expect(buttons.map(b => b.disabled)).toEqual([false, false]);
  });

  it('focuses the input marked for it', () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const { form, element } = setup();
    form.triggerAutofocus();
    vi.advanceTimersByTime(100);
    expect(document.activeElement).toBe(element.querySelector('input'));
  });

  it('works without autofocus or secondary actions', () => {
    const { form, buttons } = setup({
      inputs: [{ key: 'a', placeholder: 'A' }],
      secondaryActions: undefined,
    });
    form.triggerAutofocus();
    expect(buttons).toHaveLength(1);
  });

  it('shows and hides an error', () => {
    const { form, stage } = setup();
    const before = stage.canvas.toDataURL();
    form.showError('Invalid email address');
    expect(stage.render().canvas.toDataURL()).not.toBe(before);
    form.hideError();
    form.hideError();
    expect(stage.render().canvas.toDataURL()).toBe(before);
  });

  it('makes room for an error message and closes up again', () => {
    const { form } = setup();
    const height = form.height;
    form.showError('Invalid email address');
    expect(form.height).toBeGreaterThan(height + 20);
    expect(form['window'].height).toBe(form.height);
    form.hideError();
    expect(form.height).toBe(height);
  });

  it('does not get wider for a long error', () => {
    const { form } = setup();
    const { width } = form;
    form.showError('Invalid email address');
    const { height } = form;
    form.showError('This is a mistake that takes many more words to explain');
    expect(form.width).toBe(width);
    expect(form.height).toBeGreaterThan(height);
  });

  it('runs its action once per click, also with a half-typed email', () => {
    const { form, element, onAction } = setup();
    form.setInputValue('email', 'not an email');
    element.querySelector('button')!.click();
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('draws as designed', async () => {
    const { stage, form } = setup({ backAction: () => undefined });
    await expectGolden(stage.canvas, 'ui/form');
    form.showError('Invalid email address');
    await expectGolden(stage.render().canvas, 'ui/form-error');
  });
});
