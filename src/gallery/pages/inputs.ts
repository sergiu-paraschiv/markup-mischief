import { Vector } from '@engine/core';
import {
  Checkbox,
  FormLayout,
  Group,
  Icon,
  Input,
  OptionPicker,
  isPhone,
  RadioGroup,
  Slider,
  Switch,
} from '@gui';
import type { Page } from '../Page';
import { freeze, STATES } from '../states';

const here = () => new Vector();
const onOrOff = (isOn: boolean) => (isOn ? 'on' : 'off');

export const checkboxesPage: Page = {
  id: 'checkboxes',
  name: 'Checkboxes and switches',
  about:
    'Both are on or off. Use a switch for what happens at once, and a checkbox for what is part of a form. A click on the words counts too. The keyboard uses the space bar.',
  code: `new Checkbox(position, {
  label: 'Music',
  isChecked: true,
  offIcon: 'close',   // else it is empty when off
  hideLabel: true,    // only for screen readers
  onChange: isOn => play(isOn),
})
new Switch(position, { label: 'Hints', onChange })`,
  build: log => [
    {
      caption: 'try them',
      node: new Checkbox(here(), {
        label: 'Show hints',
        isChecked: true,
        onChange: isOn => log(`Show hints is ${onOrOff(isOn)}`),
      }),
    },
    {
      caption: '',
      node: new Checkbox(here(), {
        label: 'Sound',
        offIcon: 'close',
        variant: 'primary',
        onChange: isOn => log(`Sound is ${onOrOff(isOn)}`),
      }),
    },
    {
      caption: '',
      node: new Switch(here(), {
        label: 'Music',
        isChecked: true,
        onChange: isOn => log(`Music is ${onOrOff(isOn)}`),
      }),
    },
    ...[Checkbox, Switch].flatMap(Control =>
      [true, false].flatMap(isChecked =>
        STATES.map((state, i) => ({
          caption: `${onOrOff(isChecked)}, ${state}`,
          isFirst: i === 0,
          node: freeze(
            new Control(here(), { label: state, isChecked, hideLabel: true }),
            state
          ),
        }))
      )
    ),
  ],
};

const FRUITS = [
  { value: 'apple', label: 'Apple' },
  { value: 'pear', label: 'Pear' },
  { value: 'plum', label: 'Plum' },
];

export const choicesPage: Page = {
  id: 'choices',
  name: 'Radio buttons and options',
  about:
    'One of a few. The arrow keys change the choice of radio buttons. The option picker is the one from the settings of the game. The art pack has no radio buttons, so these are drawn in its colours.',
  code: `new RadioGroup(position, {
  options: [{ value: 1, label: 'Easy' }, { value: 2, label: 'Hard' }],
  selected: 1,
  direction: 'row',
  onSelect: level => setLevel(level),
})
new OptionPicker(options, selected, onSelect)`,
  build: log => [
    {
      caption: 'try them',
      node: new RadioGroup(here(), {
        options: FRUITS,
        selected: 'pear',
        onSelect: value => log(`Radio: ${value}`),
      }),
    },
    {
      caption: 'in a row',
      node: new RadioGroup(here(), {
        options: FRUITS.slice(0, 2),
        selected: 'apple',
        direction: 'row',
        onSelect: value => log(`Radio in a row: ${value}`),
      }),
    },
    {
      caption: 'disabled',
      node: new RadioGroup(here(), {
        options: FRUITS.slice(0, 2),
        selected: 'pear',
        isDisabled: true,
      }),
    },
    ...STATES.slice(1, 4).map((state, i) => {
      const group = new RadioGroup(here(), {
        options: [{ value: 1, label: 'One' }],
        selected: 1,
      });
      group.children.forEach(button => freeze(button as RadioGroup<1>, state));
      return { caption: state, node: group, isFirst: i === 0 };
    }),
    {
      caption: 'option picker',
      isFirst: true,
      node: new OptionPicker(FRUITS, 'plum', value =>
        log(`Option picker: ${value}`)
      ),
    },
    {
      caption: 'with pictures',
      isFirst: true,
      node: new OptionPicker(
        (['skull', 'trophy'] as const).map(icon => ({
          value: icon,
          label: icon,
          picture: { size: new Vector(40, 30), create: () => new Icon(icon) },
        })),
        'skull',
        value => log(`Option picker: ${value}`)
      ),
    },
  ],
};

export const slidersPage: Page = {
  id: 'sliders',
  name: 'Sliders',
  about:
    'For a number between two others. Drag the handle, click on the track, or use the arrow keys, Home and End.',
  code: `new Slider(position, {
  label: 'Volume',
  min: 0, max: 100, step: 5, value: 60,
  length: 80,          // in pixels of the art
  isVertical: false,
  onChange: volume => setVolume(volume),
})`,
  build: log => [
    {
      caption: 'try it',
      node: new Slider(here(), {
        label: 'Volume',
        value: 60,
        onChange: value => log(`Volume: ${value}`),
      }),
    },
    {
      caption: 'steps of 25',
      node: new Slider(here(), {
        label: 'Speed',
        value: 50,
        step: 25,
        length: 60,
        onChange: value => log(`Speed: ${value}`),
      }),
    },
    {
      caption: 'upright',
      node: new Slider(here(), {
        label: 'Brightness',
        value: 25,
        isVertical: true,
        length: 60,
        onChange: value => log(`Brightness: ${value}`),
      }),
    },
    ...STATES.map((state, i) => ({
      caption: state,
      isFirst: i === 0,
      node: freeze(
        new Slider(here(), { label: state, value: 50, length: 40 }),
        state
      ),
    })),
    ...STATES.map((state, i) => ({
      caption: state,
      isFirst: i === 0,
      node: freeze(
        new Slider(here(), {
          label: state,
          value: 50,
          length: 40,
          isVertical: true,
        }),
        state
      ),
    })),
  ],
};

export const textInputsPage: Page = {
  id: 'text-inputs',
  name: 'Text inputs and forms',
  about:
    'Real inputs of the browser on paper, so password managers and the keyboards of phones work. A form puts them on a board with buttons and a place for mistakes.',
  code: `const input = new Input(position, { placeholder: 'Name', width: 160 })
input.value
const form = new FormLayout(position, {
  title: 'Login',
  inputs: [{ key: 'name', placeholder: 'Name' }],
  mainAction: { label: 'Login', onAction: values => login(values) },
})
form.showError('Wrong password')`,
  build: log => {
    const disabled = new Input(here(), { placeholder: 'Disabled', width: 140 });
    disabled.setDisabled(true);
    const formWidth = isPhone() ? 130 : 180;
    const form = new FormLayout(here(), {
      title: 'Login',
      inputs: [
        { key: 'name', placeholder: 'Name', width: formWidth },
        {
          key: 'password',
          placeholder: 'Password',
          type: 'password',
          width: formWidth,
        },
      ],
      mainAction: {
        label: 'Login',
        onAction: ({ name }) => {
          log(`Login as "${name}"`);
          form.showError('This is only a gallery');
        },
      },
      secondaryActions: [
        { label: 'Try again', onAction: () => form.hideError() },
      ],
      backAction: () => log('Back'),
    });
    return [
      {
        caption: 'normal',
        node: new Input(here(), { placeholder: 'Your name', width: 140 }),
      },
      { caption: 'disabled', node: disabled },
      {
        caption: 'form',
        // It becomes higher when it shows a mistake
        node: new Group(here(), form.size.add(new Vector(0, 40)), [form]),
        isFirst: true,
      },
    ];
  },
};
