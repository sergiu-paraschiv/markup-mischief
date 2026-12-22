import { Node2D } from '@engine/elements';
import { Vector, GlobalContext } from '@engine/core';
import LayoutFlex, { FixedSizeLayoutFlex } from '../layout/LayoutFlex';
import Box from '../layout/Box';
import Group from '../layout/Group';
import Layout3Slice from '../layout/Layout3Slice';
import OutlinedWindow from '../panels/OutlinedWindow';
import Text from '../text/Text';
import { wrapWords } from '../text/wrapWords';
import { AssetsMap } from '@engine/loaders';
import Button from './Button';
import Input from './Input';

export interface FormLayoutConfig {
  title: string;
  inputs: {
    key: string;
    placeholder: string;
    type?: 'text' | 'password' | 'email';
    width?: number;
    name?: string;
    autocomplete?: AutoFill;
    autofocus?: boolean;
  }[];
  mainAction: {
    label: string;
    onAction: (values: Record<string, string>) => void;
  };
  secondaryActions?: {
    label: string;
    onAction: () => void;
  }[];
  backAction?: () => void;
  errorMessage?: string;
}

/** The pieces of paper are wider than what is drawn on them */
const PAPER_BESIDE_ERROR = 18;
const ERROR_LINE_HEIGHT = 16;

export default class FormLayout extends Node2D {
  private readonly window: OutlinedWindow;
  private formLayout: LayoutFlex;
  private inputElements = new Map<string, Input>();
  private mainButton: Button;
  private secondaryButtons: Button[] = [];
  private errorPlaceholder: Box;
  private formElement: HTMLFormElement;
  private autofocusInput: Input | undefined;

  constructor(position: Vector, config: FormLayoutConfig) {
    super(position);

    // Create HTML form element to wrap all inputs for password manager support
    this.formElement = document.createElement('form');
    this.formElement.setAttribute('data-interactive', 'true');
    this.formElement.setAttribute('data-no-auto-position', 'true'); // Don't let renderer position this
    this.formElement.style.position = 'absolute';
    this.formElement.style.left = '0';
    this.formElement.style.top = '0';

    this.attachedDOM = this.formElement;

    // We validate and explain mistakes ourselves
    this.formElement.noValidate = true;

    // Runs for the main button and for the Enter key
    this.formElement.addEventListener('submit', e => {
      e.preventDefault();
      const values: Record<string, string> = {};
      for (const [key, input] of this.inputElements) {
        values[key] = input.value;
      }
      config.mainAction.onAction(values);
    });

    // Create form layout with dynamic sizing
    this.formLayout = new LayoutFlex(new Vector(0, 0));
    this.formLayout.flexDirection = 'column';
    this.formLayout.alignItems = 'center';
    this.formLayout.gap = 0;

    // Input fields
    for (const inputConfig of config.inputs) {
      const input = new Input(new Vector(0, 0), {
        width: inputConfig.width || 200,
        placeholder: inputConfig.placeholder,
        type: inputConfig.type || 'text',
        name: inputConfig.name,
        autocomplete: inputConfig.autocomplete,
      });
      if (inputConfig.autofocus) {
        this.autofocusInput = input;
      }
      this.inputElements.set(inputConfig.key, input);
      this.formLayout.addChild(input);

      // Append input element to form for proper DOM nesting
      // The renderer will detect it already has a parent and won't re-append it
      this.formElement.appendChild(input.getInputElement());
    }

    // Error placeholder (dynamically sized based on content)
    this.errorPlaceholder = new Box(new Vector(0, 0), {}, {});
    this.formLayout.addChild(this.errorPlaceholder);

    // Main action button
    const mainButtonText = new Text(config.mainAction.label);
    this.mainButton = new Button(new Vector(0, 0), mainButtonText, 'primary');
    this.formLayout.addChild(this.mainButton);

    // Set button type to submit and append to form
    this.mainButton.setButtonType('submit');
    this.formElement.appendChild(this.mainButton.getButtonElement());

    // Secondary action buttons (text variant) - horizontal layout
    if (config.secondaryActions && config.secondaryActions.length > 0) {
      let secondaryActionsWidth = 0;
      let secondaryActionsHeight = 0;

      // Create buttons
      for (const action of config.secondaryActions) {
        const buttonText = new Text(action.label);
        const button = new Button(new Vector(0, 0), buttonText, 'text');
        button.action = action.onAction;
        this.secondaryButtons.push(button);
        secondaryActionsWidth += button.width;
        secondaryActionsHeight = Math.max(
          secondaryActionsHeight,
          button.height
        );
      }

      // Add gap between buttons
      const buttonGap = 8;
      secondaryActionsWidth += buttonGap * (this.secondaryButtons.length - 1);

      // Create horizontal layout for secondary actions with fixed size
      const secondaryActionsLayout = new FixedSizeLayoutFlex(
        new Vector(0, 0),
        new Vector(secondaryActionsWidth, secondaryActionsHeight)
      );
      secondaryActionsLayout.flexDirection = 'row';
      secondaryActionsLayout.alignItems = 'center';
      secondaryActionsLayout.justifyContent = 'center';
      secondaryActionsLayout.gap = buttonGap;

      for (const button of this.secondaryButtons) {
        secondaryActionsLayout.addChild(button);
      }

      // Wrap in container with margin
      const topMargin = 8;
      const bottomMargin = 8;
      const secondaryActionsContainer = new Group(
        new Vector(0, 0),
        new Vector(
          secondaryActionsWidth,
          secondaryActionsHeight + topMargin + bottomMargin
        )
      );
      secondaryActionsLayout.position = new Vector(0, topMargin);
      secondaryActionsContainer.addChild(secondaryActionsLayout);

      this.formLayout.addChild(secondaryActionsContainer);
    }

    this.window = new OutlinedWindow(new Vector(), this.formLayout.size, {
      title: config.title.toUpperCase(),
      paper: 'paper',
      onBack: config.backAction,
    });
    this.window.content.addChild(this.formLayout);
    this.addChild(this.window);
  }

  private getInput(key: string) {
    return this.inputElements.get(key);
  }

  /**
   * Get input value by key
   */
  public getInputValue(key: string): string {
    const input = this.getInput(key);
    return input?.value || '';
  }

  /**
   * Set input value by key
   */
  public setInputValue(key: string, value: string): void {
    const input = this.getInput(key);
    if (!input) {
      throw new Error(`Unknown input "${key}"`);
    }
    input.value = value;
  }

  /**
   * Clear all inputs
   */
  public clearInputs(): void {
    for (const input of this.inputElements.values()) {
      input.clear();
    }
  }

  /**
   * Show error message and reflow layout
   */
  public showError(message: string): void {
    const error = this.getErrorElement(message);
    this.errorPlaceholder.setContent(error);

    this.updateSize();
  }

  /**
   * Hide error message and reflow layout
   */
  public hideError(): void {
    // Remove content from error placeholder
    if (this.errorPlaceholder['content']) {
      this.errorPlaceholder.removeChild(this.errorPlaceholder['content']);
      this.errorPlaceholder['content'] = undefined;
    }

    this.updateSize();
  }

  private updateSize(): void {
    this.window.setContentSize(this.formLayout.size);
    // Whatever keeps the form in the middle has to do so again
    if (this.parent instanceof LayoutFlex) {
      this.parent.markLayoutDirty();
      this.parent.layout();
    }
  }

  /**
   * Triggers autofocus on the input marked with autofocus.
   * Should be called after the scene is loaded and DOM elements are attached.
   */
  public triggerAutofocus(): void {
    if (this.autofocusInput) {
      this.autofocusInput.focus();
    }
  }

  /**
   * Enable/disable all buttons
   */
  public setButtonsEnabled(enabled: boolean): void {
    this.mainButton.setDisabled(!enabled);
    for (const button of this.secondaryButtons) {
      button.setDisabled(!enabled);
    }
  }

  override get width(): number {
    return this.window.width;
  }

  override get height(): number {
    return this.window.height;
  }

  /** A strip of paper for each line, so that the form doesn't get wider */
  private getErrorElement(message: string): Group {
    const assets = GlobalContext.get<AssetsMap>('assets');
    const tilemap = assets['Wood and Paper UI'].tilemaps['Wood and Paper'];
    const [left, middle, right] = [211, 212, 213].map(id => tilemap.get(id));
    const startCapWidth = left?.width ?? 0;
    const endCapWidth = right?.width ?? 0;

    const maxWidth =
      Math.max(...[...this.inputElements.values()].map(({ width }) => width)) -
      2 * PAPER_BESIDE_ERROR;
    const lines = wrapWords(message, maxWidth, line => new Text(line).width);

    const strips = lines.map((line, i) => {
      const text = new Text(line);
      text.fillColor = '#000000';
      text.position = new Vector(startCapWidth, 13);
      const paper = new Layout3Slice(
        text.width + startCapWidth + endCapWidth,
        left,
        middle,
        right
      );
      const strip = new Group(
        new Vector(0, i * ERROR_LINE_HEIGHT),
        new Vector(paper.width, paper.height),
        [paper, text]
      );
      return { strip, visibleWidth: text.width + 2 * PAPER_BESIDE_ERROR };
    });

    const width = Math.max(...strips.map(({ visibleWidth }) => visibleWidth));
    for (const { strip } of strips) {
      const x = Math.floor((width - strip.width) / 2);
      strip.position = new Vector(x, strip.position.y);
    }
    const height =
      strips[0].strip.height + (strips.length - 1) * ERROR_LINE_HEIGHT;
    return new Group(
      new Vector(0, 0),
      new Vector(width, height),
      strips.map(({ strip }) => strip)
    );
  }
}
