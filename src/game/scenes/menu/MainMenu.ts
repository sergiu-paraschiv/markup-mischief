import { Node2D } from '@engine/elements';
import { Vector } from '@engine/core';
import { IconButton } from '@gui';
import { isUprightPhone, wrapWords } from '@game/screen';
import {
  FixedSizeLayoutFlex,
  LayoutFlex,
  Button,
  Text,
  Board,
  ButtonVariant,
  Box,
} from '@game/entities';

export type MenuItem =
  | {
      type: 'button';
      label: string;
      action?: () => void;
      variant?: ButtonVariant;
      autofocus?: boolean;
    }
  | {
      type: 'text';
      text: string;
    }
  | {
      type: 'custom';
      element: Node2D;
    };

/** How wide texts can be on an upright phone, in pixels of the art */
const PHONE_TEXT_WIDTH = 130;

/** A text, in as many lines as it needs on this screen */
function createLines(text: string, create: (line: string) => Text): Node2D {
  const lines = isUprightPhone()
    ? wrapWords(text, PHONE_TEXT_WIDTH, line => create(line).width)
    : [text];
  if (lines.length === 1) {
    return create(text);
  }
  const column = new LayoutFlex();
  column.flexDirection = 'column';
  column.alignItems = 'center';
  column.gap = 2;
  lines.forEach(line => column.addChild(create(line)));
  return column;
}

export default class MainMenu extends Node2D {
  private board: Node2D;
  private menuLayout: FixedSizeLayoutFlex;
  private overlayDiv: HTMLDivElement;
  private autofocusButton: Button | undefined;

  constructor(
    position: Vector,
    menuItems: MenuItem[],
    backAction?: () => void,
    title = 'Markup Mischief'
  ) {
    super(position);

    // Create a DOM mask to hide attachedDOM elements underneath (like tag text)
    // This is invisible but tells the renderer to hide intersecting elements
    this.overlayDiv = document.createElement('div');
    this.overlayDiv.setAttribute('data-mask', 'true'); // Mark as mask element
    this.overlayDiv.style.position = 'absolute';
    this.overlayDiv.style.pointerEvents = 'none';
    this.overlayDiv.style.visibility = 'hidden'; // Mask itself is invisible
    this.attachedDOM = this.overlayDiv;

    // Create back button if needed
    let backButton: Button | undefined;
    if (backAction) {
      // Over the corner, like in the art pack
      backButton = new IconButton(new Vector(-3, 0), 'left', {
        variant: 'secondary',
        label: 'Back',
        onClick: backAction,
      });
    }

    // Create menu buttons/text items and measure them
    const menuElements: Node2D[] = [];
    let maxWidth = 0;
    let totalHeight = 0;
    const gap = 8;

    for (const menuItem of menuItems) {
      let element: Node2D;

      if (menuItem.type === 'button') {
        const buttonText = new Text(menuItem.label);
        const button = new Button(
          new Vector(0, 0),
          buttonText,
          menuItem.variant
        );
        button.action = menuItem.action;
        element = button;

        // Track button marked for autofocus
        if (menuItem.autofocus) {
          this.autofocusButton = button;
        }
      } else if (menuItem.type === 'text') {
        element = createLines(menuItem.text, line => new Text(line));
      } else {
        element = menuItem.element;
      }

      menuElements.push(element);

      maxWidth = Math.max(maxWidth, element.width);
      totalHeight += element.height;
    }

    // Add gap space between elements
    totalHeight += gap * (menuElements.length - 1);

    // Create title with margin
    const titleText = createLines(title, line => new Text(line, 1, 'hero'));
    const titleBox = new Box(new Vector(0, 0), { top: 20 }, {});
    titleBox.setContent(titleText);

    // Create menu layout
    this.menuLayout = new FixedSizeLayoutFlex(
      new Vector(0, 0),
      new Vector(maxWidth, totalHeight)
    );
    this.menuLayout.flexDirection = 'column';
    this.menuLayout.justifyContent = 'center';
    this.menuLayout.alignItems = 'center';
    this.menuLayout.gap = gap;

    for (const element of menuElements) {
      this.menuLayout.addChild(element);
    }

    // Wrap menu layout in a box with padding
    const menuBox = new Box(new Vector(0, 0), {}, { top: 0, bottom: 20 });
    menuBox.setContent(this.menuLayout);

    // Create container for title and menu
    const contentLayout = new FixedSizeLayoutFlex(
      new Vector(0, 0),
      new Vector(
        Math.max(titleBox.width, menuBox.width),
        titleBox.height + menuBox.height
      )
    );
    contentLayout.flexDirection = 'column';
    contentLayout.alignItems = 'center';
    contentLayout.addChild(titleBox);
    contentLayout.addChild(menuBox);

    // Wrap everything in a box with padding for the board
    const boardContentBox = new Box(
      new Vector(0, 0),
      {},
      { top: 20, right: 20, bottom: 20, left: 20 }
    );
    boardContentBox.setContent(contentLayout);

    // Create the board with measured size
    const boardSize = new Vector(boardContentBox.width, boardContentBox.height);
    this.board = new Board(new Vector(0, 0), boardSize, 'primary', true);

    // Add back button to the board if provided
    if (backButton) {
      this.board.addChild(backButton);
    }

    this.board.addChild(boardContentBox);
    this.addChild(this.board);

    // Update overlay size to match the board
    this.overlayDiv.style.width = `${this.board.width}px`;
    this.overlayDiv.style.height = `${this.board.height}px`;
  }

  /**
   * Triggers autofocus on the button marked with autofocus.
   * Should be called after the scene is loaded and DOM elements are attached.
   */
  public triggerAutofocus(): void {
    if (this.autofocusButton) {
      this.autofocusButton.focus();
    }
  }

  override get width() {
    return this.board.width;
  }

  override get height() {
    return this.board.height;
  }
}
