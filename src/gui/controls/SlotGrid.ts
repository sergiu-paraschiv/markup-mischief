import { Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import type { Texture } from '@engine/loaders';
import { createTexture } from '../art/sheets';
import { createSlots, SLOT_SIZE, SLOT_START } from '../art/slots';
import Badge from '../text/Badge';
import Icon from '../text/Icon';
import SpriteButton from './SpriteButton';

export interface SlotItem {
  /** What screen readers say */
  name: string;
  picture: Texture;
  /** Shown if there is one. Usually left out when there is only one thing. */
  count?: number;
}

export interface SlotGridOptions {
  columns: number;
  rows: number;
  /** From left to right, then downwards. Places without an item are empty. */
  items?: (SlotItem | undefined)[];
  selected?: number;
  onSelect?: (index: number, item: SlotItem | undefined) => void;
}

/** The part of a slot that can hold something */
const INSIDE = 20;
const INSIDE_OFFSET = 2;

const createSquare = (draw: 'fill' | 'border' | 'nothing') => {
  const size = INSIDE;
  return createTexture(size, size, context => {
    if (draw === 'nothing') {
      return;
    }
    context.fillStyle =
      draw === 'fill' ? 'rgba(255, 255, 255, 0.2)' : '#ffffff';
    context.fillRect(0, 0, size, size);
    if (draw === 'border') {
      context.clearRect(1, 1, size - 2, size - 2);
    }
  });
};

class Slot extends SpriteButton {
  private readonly arrow = new Icon('right');
  private readonly things = new Node2D();

  constructor(position: Vector) {
    super(
      position,
      new Sprite(createSquare('border')),
      new Sprite(createSquare('nothing')),
      new Sprite(createSquare('fill'))
    );
    this.restOutline = 'transparent';
    this.setFocused(false);
    this.arrow.position = new Vector(1, 8);
    this.addChild(this.things);
    this.addChild(this.arrow);
    this.isSelected = false;
  }

  public set isSelected(isSelected: boolean) {
    this.arrow.isVisible = isSelected;
    this.buttonElement.setAttribute('aria-pressed', `${isSelected}`);
    // Tab goes to the selected slot, and the arrow keys to the others
    this.buttonElement.tabIndex = isSelected ? 0 : -1;
  }

  public show(item: SlotItem | undefined): void {
    this.things.removeAllChildren();
    this.label = item
      ? `${item.name}${item.count === undefined ? '' : `, ${item.count}`}`
      : 'Empty';
    if (!item) {
      return;
    }
    const picture = new Sprite(item.picture);
    picture.position = new Vector(
      Math.floor((this.width - picture.width) / 2),
      Math.floor((this.height - picture.height) / 2)
    );
    this.things.addChild(picture);
    if (item.count !== undefined) {
      const badge = new Badge(new Vector(), `${item.count}`);
      badge.position = new Vector(this.width + 1 - badge.width, -3);
      this.things.addChild(badge);
    }
  }
}

/** A box with places for things, of which one is selected */
export default class SlotGrid extends Node2D {
  private readonly box: Sprite;
  private readonly slots: Slot[] = [];
  private readonly items: (SlotItem | undefined)[] = [];
  private selectedIndex: number;

  constructor(
    position: Vector,
    private readonly options: SlotGridOptions
  ) {
    super(position);
    const { columns, rows, items = [], selected = 0 } = options;
    this.box = new Sprite(createSlots(columns, rows));
    this.addChild(this.box);

    for (let index = 0; index < columns * rows; index += 1) {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const slot = new Slot(
        new Vector(
          SLOT_START.x + column * SLOT_SIZE + INSIDE_OFFSET,
          SLOT_START.y + row * SLOT_SIZE + INSIDE_OFFSET
        )
      );
      slot.action = () => this.choose(index);
      slot
        .getButtonElement()
        .addEventListener('keydown', event => this.handleKey(event, index));
      this.slots.push(slot);
      this.addChild(slot);
      this.setItem(index, items[index]);
    }
    this.selectedIndex = selected;
    this.selected = selected;
  }

  private choose(index: number): void {
    this.selected = index;
    this.options.onSelect?.(index, this.items[index]);
  }

  private handleKey(event: KeyboardEvent, index: number): void {
    const { columns } = this.options;
    const column = index % columns;
    const targets: Record<string, number> = {
      ArrowLeft: column > 0 ? index - 1 : index,
      ArrowRight: column < columns - 1 ? index + 1 : index,
      ArrowUp: index - columns,
      ArrowDown: index + columns,
    };
    if (!(event.key in targets)) {
      return;
    }
    // Else the page would scroll
    event.preventDefault();
    const target = targets[event.key];
    if (target !== index && this.slots[target]) {
      this.slots[target].getButtonElement().focus();
      this.choose(target);
    }
  }

  public setItem(index: number, item: SlotItem | undefined): void {
    this.items[index] = item;
    this.slots[index].show(item);
  }

  public get selected(): number {
    return this.selectedIndex;
  }

  /** Does not call `onSelect`, which is only for what the player does */
  public set selected(index: number) {
    this.selectedIndex = index;
    this.slots.forEach((slot, i) => (slot.isSelected = i === index));
  }

  /** Where the keyboard goes when the grid is shown */
  public focus(): void {
    this.slots[this.selectedIndex].focus();
  }

  override get width(): number {
    return this.box.width;
  }

  override get height(): number {
    return this.box.height;
  }
}
