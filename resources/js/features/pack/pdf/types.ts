export type Weight = 'regular' | 'bold';

/** Width of `text` in points. */
export type Measure = (text: string, size: number, weight: Weight) => number;

/** One drawing operation; `y` is the text baseline or the bottom of a shape. */
export type PdfOp =
    | {
          kind: 'text';
          page: number;
          x: number;
          y: number;
          text: string;
          size: number;
          weight: Weight;
          /** Header and footer. */
          chrome?: true;
      }
    | {
          kind: 'line';
          page: number;
          x1: number;
          y1: number;
          x2: number;
          y2: number;
          thickness: number;
      }
    | {
          kind: 'rect';
          page: number;
          x: number;
          y: number;
          width: number;
          height: number;
          thickness: number;
      }
    | {
          kind: 'mark';
          page: number;
          x: number;
          y: number;
          size: number;
          checked: boolean;
      };

export type PdfDoc = { title: string; pageCount: number; ops: PdfOp[] };

export type PackFonts = { regular: Uint8Array; bold: Uint8Array };

/** A4 in points. */
export const PAGE = {
    width: 595.28,
    height: 841.89,
    marginX: 56,
    marginTop: 48,
    marginBottom: 64,
} as const;

export const FONT_SIZE = {
    text: 10,
    note: 8,
    heading: 11,
    footer: 7.5,
    table: 9,
} as const;

/** Line height as a multiple of the font size. */
export const LINE_HEIGHT = 1.35;
