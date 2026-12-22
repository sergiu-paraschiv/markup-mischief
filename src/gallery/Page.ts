import type { Node2D } from '@engine/elements';

/** One control, or a few that belong together, in one state */
export interface Example {
  caption: string;
  node: Node2D;
  /** Starts a new line */
  isFirst?: boolean;
}

export type Log = (message: string) => void;

export interface Page {
  id: string;
  name: string;
  /** What it is for and what to know about it */
  about: string;
  /** How to use it */
  code: string;
  /** `log` tells the visitor what a control reports */
  build: (log: Log) => Example[];
}

/** A screenshot of the art pack, rebuilt with the library */
export interface Sample {
  id: string;
  name: string;
  about: string;
  /** The picture it was made after, on the page of the art pack */
  original: string;
  build: (log: Log) => Node2D;
}

/** The size of the original screenshots, in pixels of the art */
export const SAMPLE_SIZE = 150;
