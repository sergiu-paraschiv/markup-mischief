import Event from './Event';
import ElementAddedEvent from './ElementAddedEvent';
import ElementRemovedEvent from './ElementRemovedEvent';
import EventEmitter from './EventEmitter';
import ElementAttachedEvent from './ElementAttachedEvent';

const ALREADY_HAS_PARENT =
  'Cannot set parent while one already set! First remove this child from existing parent.';

export default class Element extends EventEmitter {
  private _parent?: Element;
  private _children: Element[] = [];
  private _depthSortedChildrenCache?: Element[];
  private _childrenCacheDirty = true;

  private _visible = true;
  private _depth = 0;
  private _treeVersion = 0;

  constructor(children?: Element[]) {
    super();

    if (children) {
      children.forEach(child => this.addChild(child));
    }
  }

  set isVisible(visible) {
    this._visible = visible;
  }

  get isVisible(): boolean {
    if (!this._visible) {
      return false;
    }

    const parent = this.parent;
    if (parent) {
      return parent.isVisible;
    }

    return true;
  }

  /** Hidden itself, whatever its parents are */
  get isHidden(): boolean {
    return !this._visible;
  }

  /** Changes whenever something below this element is added or removed */
  get treeVersion(): number {
    return this._treeVersion;
  }

  private treeChanged() {
    this._treeVersion += 1;
    this._parent?.treeChanged();
  }

  get depth(): number {
    return this._depth;
  }

  set depth(newDepth: number) {
    if (this._depth === newDepth) {
      return;
    }

    this._depth = newDepth;

    // Mark parent's cache as dirty when depth changes
    if (this._parent) {
      this._parent._childrenCacheDirty = true;
    }
  }

  get children() {
    return this._children;
  }

  get depthSortedChildren() {
    if (this._childrenCacheDirty || !this._depthSortedChildrenCache) {
      this._depthSortedChildrenCache = [...this._children].sort(
        (a, b) => a.depth - b.depth
      );
      this._childrenCacheDirty = false;
    }
    return this._depthSortedChildrenCache;
  }

  get parent(): Element | undefined {
    return this._parent;
  }

  set parent(newParent: Element) {
    if (this._parent !== undefined) {
      throw new Error(ALREADY_HAS_PARENT);
    }
    this._parent = newParent;
    this.dispatchEvent(new ElementAttachedEvent());
  }

  get rootElement(): Element {
    if (this._parent === undefined) {
      return this;
    }

    return this._parent.rootElement;
  }

  clearParent() {
    this._parent = undefined;
  }

  addChild(child: Element, depth = 0): void {
    if (child._parent !== undefined) {
      throw new Error(ALREADY_HAS_PARENT);
    }

    this._children.push(child);
    child._depth = depth;
    this._childrenCacheDirty = true;
    this.treeChanged();
    child.parent = this;
    child.dispatchEvent(new ElementAddedEvent());
  }

  removeChild(child: Element): void {
    if (child._parent !== this) {
      return;
    }

    this._children = this._children.filter(
      searchedChild => searchedChild !== child
    );
    this._childrenCacheDirty = true;
    this.treeChanged();
    child.dispatchEvent(new ElementRemovedEvent());
    child.clearParent();
  }

  removeAllChildren(): void {
    this._children.forEach(child => {
      child.dispatchEvent(new ElementRemovedEvent());
      child.removeAllChildren();
      child.clearParent();
    });
    this._children = [];
    this._childrenCacheDirty = true;
    this.treeChanged();
  }

  remove(): void {
    if (this._parent === undefined) {
      throw new Error('Cannot remove, no parent set!');
    }

    this._parent.removeChild(this);
  }

  private pathFromRoot(): Element[] {
    return [...(this._parent?.pathFromRoot() ?? []), this];
  }

  /**
   * An event without a target yet gets this element as its target and visits
   * the path from the root down to it. An event whose target is null is a
   * broadcast: it visits this element and everything below, parents first.
   */
  dispatchEvent(event: Event): void {
    if (event.target === undefined) {
      event.target = this;

      for (const element of this.pathFromRoot()) {
        element.handleEvent(event);
        if (event.propagationStopped) {
          return;
        }
      }
      return;
    }

    this.handleEvent(event);
    if (event.propagationStopped) {
      return;
    }

    for (const child of this._children) {
      child.dispatchEvent(event);
      if (event.propagationStopped) {
        return;
      }
    }
  }
}
