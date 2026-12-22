import Element from './Element';

export default class Scene extends Element {
  /** Stops physics. The scene is still drawn and still gets input. */
  public paused = false;
}
