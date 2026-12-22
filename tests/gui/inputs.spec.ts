import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Vector } from '@engine/core';
import {
  Checkbox,
  getUiScale,
  Input,
  Magnifier,
  RadioGroup,
  Slider,
  Switch,
} from '@gui';
import { look, mount, setUpGui, useDevice } from '@tests/helpers/gui';

const here = () => new Vector();

beforeEach(async () => {
  await setUpGui();
  useDevice('computer');
});

describe.each([
  { name: 'Checkbox', Control: Checkbox, role: null },
  { name: 'Switch', Control: Switch, role: 'switch' },
])('$name', ({ Control, role }) => {
  it('is turned on and off by the mouse and the keyboard', async () => {
    const onChange = vi.fn();
    const control = new Control(here(), { label: 'Music', onChange });
    const stage = mount(control);
    const input = control.getInputElement();

    const off = look(stage);
    await userEvent.click(input);
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(control.isChecked).toBe(true);
    const on = look(stage);
    expect(on).not.toBe(off);

    await userEvent.keyboard(' ');
    expect(onChange).toHaveBeenLastCalledWith(false);
    expect(control.isChecked).toBe(false);
    expect(look(stage)).not.toBe(on);
  });

  it('is a real checkbox with a name for screen readers', () => {
    const control = new Control(here(), { label: 'Music', hideLabel: true });
    const input = control.getInputElement();
    expect(input.type).toBe('checkbox');
    expect(input.getAttribute('role')).toBe(role);
    expect(input.getAttribute('aria-label')).toBe('Music');
    expect(control.label).toBe('Music');
  });

  it('can be clicked on its words', async () => {
    const control = new Control(here(), { label: 'Long words' });
    mount(control);
    const { width } = control;
    await userEvent.click(control.getInputElement(), {
      position: { x: width - 3, y: 5 },
    });
    expect(control.isChecked).toBe(true);
  });

  it('does nothing while it is disabled', () => {
    const onChange = vi.fn();
    const options = { label: 'Music', onChange, isDisabled: true };
    const control = new Control(here(), options);
    const stage = mount(control);
    const disabled = look(stage);
    control.getInputElement().click();
    expect(onChange).not.toHaveBeenCalled();
    expect(control.isDisabled).toBe(true);

    control.setDisabled(false);
    expect(look(stage)).not.toBe(disabled);
    control.getInputElement().click();
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('only reports what the player does', () => {
    const onChange = vi.fn();
    const control = new Control(here(), { label: 'Music', onChange });
    control.isChecked = true;
    expect(control.isChecked).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('is easy to hit with a finger', () => {
    useDevice('phone');
    const control = new Control(here(), { label: 'Music', hideLabel: true });
    const stage = mount(new Magnifier(control, getUiScale()));
    const { width, height, left } = control
      .getInputElement()
      .getBoundingClientRect();
    expect(width).toBeGreaterThanOrEqual(44);
    expect(height).toBeGreaterThanOrEqual(44);
    // The picture is in the middle of it
    const canvas = stage.canvas.getBoundingClientRect();
    expect(left - canvas.left + width / 2).toBe(20 + control.width);
  });
});

describe('Checkbox', () => {
  it('can show another icon while it is off', () => {
    const empty = mount(new Checkbox(here(), { label: 'a', hideLabel: true }));
    const crossed = mount(
      new Checkbox(here(), { label: 'a', hideLabel: true, offIcon: 'close' })
    );
    expect(look(crossed)).not.toBe(look(empty));
  });
});

describe('RadioGroup', () => {
  const options = [
    { value: 1, label: 'Easy' },
    { value: 2, label: 'Hard' },
    { value: 3, label: 'Cruel' },
  ];
  const inputs = (stage: ReturnType<typeof mount>) => [
    ...stage.root.querySelectorAll('input'),
  ];

  it('has exactly one choice', async () => {
    const onSelect = vi.fn();
    const group = new RadioGroup(here(), { options, selected: 1, onSelect });
    const stage = mount(group);
    const before = look(stage);

    await userEvent.click(inputs(stage)[1]);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(2);
    expect(group.selected).toBe(2);
    expect(inputs(stage).map(({ checked }) => checked)).toEqual([
      false,
      true,
      false,
    ]);
    expect(look(stage)).not.toBe(before);
  });

  it('goes on with the arrow keys', async () => {
    const onSelect = vi.fn();
    const group = new RadioGroup(here(), { options, selected: 1, onSelect });
    const stage = mount(group);
    inputs(stage)[0].focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(onSelect).toHaveBeenLastCalledWith(2);
  });

  it('does not share its choice with other groups', () => {
    const first = new RadioGroup(here(), { options, selected: 1 });
    const second = new RadioGroup(here(), { options, selected: 2 });
    mount(first);
    mount(second);
    expect(first.selected).toBe(1);
    expect(second.selected).toBe(2);
  });

  it('can be set and disabled as a whole', () => {
    const onSelect = vi.fn();
    const group = new RadioGroup(here(), {
      options,
      selected: 1,
      onSelect,
      direction: 'row',
    });
    const stage = mount(group);
    group.selected = 3;
    expect(group.selected).toBe(3);
    expect(onSelect).not.toHaveBeenCalled();
    group.selected = undefined;
    expect(group.selected).toBeUndefined();

    group.setDisabled(true);
    expect(inputs(stage).every(({ disabled }) => disabled)).toBe(true);
  });
});

describe('Slider', () => {
  const settings = { label: 'Volume', value: 50, length: 100 };

  it('is a real slider with a name for screen readers', () => {
    const slider = new Slider(here(), { ...settings, min: 10, max: 90 });
    const input = slider.getInputElement();
    expect(input.type).toBe('range');
    expect(input.getAttribute('aria-label')).toBe('Volume');
    expect([input.min, input.max, input.value]).toEqual(['10', '90', '50']);
  });

  it('starts at the lowest value', () => {
    expect(new Slider(here(), { label: 'x', min: 5 }).value).toBe(5);
    // Nothing to choose from must not break it
    const fixed = new Slider(here(), { label: 'x', min: 5, max: 5 });
    expect(fixed.value).toBe(5);
  });

  it.each([
    { isVertical: false, low: { x: 4, y: 5 }, high: { x: 96, y: 5 } },
    { isVertical: true, low: { x: 5, y: 95 }, high: { x: 5, y: 5 } },
  ])(
    'goes to where it is clicked, upright: $isVertical',
    async ({ isVertical, low, high }) => {
      const onChange = vi.fn();
      const slider = new Slider(here(), { ...settings, isVertical, onChange });
      const stage = mount(slider);
      const element = slider.attachedDOM!;
      const middle = look(stage);

      await userEvent.click(element, { position: high });
      expect(slider.value).toBeGreaterThan(97);
      expect(onChange).toHaveBeenLastCalledWith(slider.value);
      const top = look(stage);
      expect(top).not.toBe(middle);

      await userEvent.click(element, { position: low });
      expect(slider.value).toBeLessThan(3);
      expect(look(stage)).not.toBe(top);
    }
  );

  it.each([false, true])(
    'goes in steps with the arrow keys, upright: %s',
    async isVertical => {
      const slider = new Slider(here(), { ...settings, isVertical, step: 10 });
      mount(slider);
      slider.getInputElement().focus();
      await userEvent.keyboard('{ArrowUp}{ArrowUp}');
      expect(slider.value).toBe(70);
      await userEvent.keyboard('{ArrowDown}');
      expect(slider.value).toBe(60);
    }
  );

  it.each([false, true])(
    'has its handle under the finger on phones, upright: %s',
    async isVertical => {
      useDevice('phone');
      const slider = new Slider(here(), {
        ...settings,
        length: 60,
        isVertical,
      });
      mount(new Magnifier(slider, getUiScale()));
      const frame = slider.attachedDOM!.getBoundingClientRect();
      expect(Math.min(frame.width, frame.height)).toBeGreaterThanOrEqual(44);

      const input = slider.getInputElement();
      // The handle is 14 or 18 long and moves in a track of 120
      const position = isVertical ? { x: 26, y: 9 } : { x: 113, y: 26 };
      await userEvent.click(slider.attachedDOM!, { position });
      expect(Number(input.value)).toBe(100);
    }
  );

  it('can be set without a report, and disabled', () => {
    const onChange = vi.fn();
    const slider = new Slider(here(), { ...settings, onChange });
    const stage = mount(slider);
    const before = look(stage);
    slider.value = 80;
    expect(slider.value).toBe(80);
    expect(onChange).not.toHaveBeenCalled();
    const after = look(stage);
    expect(after).not.toBe(before);
    slider.setDisabled(true);
    expect(look(stage)).not.toBe(after);
  });
});

describe('focus of inputs', () => {
  it('waits until the input is on the page', async () => {
    const slider = new Slider(here(), { label: 'Volume' });
    slider.focus();
    mount(slider);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(slider.getInputElement())
    );
  });
});

describe('Input', () => {
  it('has a name and can be disabled', () => {
    const input = new Input(here(), { placeholder: 'Name' });
    const element = input.getInputElement();
    expect(element.getAttribute('aria-label')).toBe('Name');
    const named = new Input(here(), { placeholder: 'Name', label: 'Nickname' });
    expect(named.getInputElement().getAttribute('aria-label')).toBe('Nickname');

    input.setDisabled(true);
    expect(element.disabled).toBe(true);
    input.setDisabled(false);
    expect(element.disabled).toBe(false);
    expect(element.style.opacity).toBe('1');
  });
});
