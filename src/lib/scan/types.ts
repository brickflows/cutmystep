export type Vec = [number, number, number];

/** One thing worth asking the customer about. It may be a mistake, or it may be on purpose. */
export interface Finding {
  rule: string;
  title: string;
  detail: string;
  /** Where it is on the part, in mm. Empty when it is about the whole file. */
  at: Vec[];
}

export interface Report {
  size: Vec;
  /** Sheet thickness in mm, when the part is sheet metal. */
  thickness?: number;
  bends?: number;
  holes?: number;
  /** The thinnest wall, in mm, for 3D printing. Missing for flat drawings (DXF). */
  thinnest?: number;
  findings: Finding[];
}

/** What the 3D view needs to draw the part. */
export interface Drawing {
  positions: Float32Array;
  index: Uint32Array;
  /** Line segments, six numbers each. */
  lines: Float32Array;
}

export interface Scan {
  report: Report;
  drawing: Drawing;
}

/** One solid from the STEP reader: a triangle mesh, split into the faces of the original model. */
export interface Body {
  positions: ArrayLike<number>;
  index: ArrayLike<number>;
  faces: { first: number; last: number }[];
}
