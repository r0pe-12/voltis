import { FORMS_CHECKED_ON, footerText } from '../copy';
import { fitText } from './text';
import type { Measure, PdfDoc, PdfOp, Weight } from './types';
import { FONT_SIZE, LINE_HEIGHT, PAGE } from './types';

export type FlowHeader =
    | { kind: 'form'; left: string; heading: string; code: string }
    | { kind: 'plain'; badge?: string };

export type TextOptions = {
    size?: number;
    weight?: Weight;
    align?: 'left' | 'center' | 'right';
    indent?: number;
    underline?: boolean;
};

export type FieldOptions = { unit?: string; indent?: number; bullet?: boolean };

export type InlineField = {
    label: string;
    value: string;
    width: number;
    unit?: string;
};

/** `blank` adds a line for writing by hand after the label. */
export type ChoiceOption = { label: string; checked: boolean; blank?: boolean };

export type TableOptions = {
    boldFirstColumn?: boolean;
    boldFirstRow?: boolean;
    /** The first cell of `row` spans `rows` rows. */
    merge?: { row: number; rows: number }[];
};

type Segment = {
    x: number;
    width: number;
    label: string;
    value: string;
    unit?: string;
};

type SegmentLayout = {
    lines: string[];
    /** Blank line on the last row, relative to the segment. */
    blank: { from: number; to: number } | null;
    unit: { text: string; x: number } | null;
};

const HEADER_GAP = 16;
const CELL_PADDING = 4;
const MARK_SIZE = 8;
const MARK_GAP = 5;
const MIN_BLANK = 48;
const INLINE_BLANK = 70;
const FOOTER_BASELINE = 44;
const FORM_HEADER = { left: 90, right: 130 } as const;

const CONTENT_LEFT = PAGE.marginX;
const CONTENT_RIGHT = PAGE.width - PAGE.marginX;
const CONTENT_WIDTH = CONTENT_RIGHT - CONTENT_LEFT;

function lineHeight(size: number): number {
    return size * LINE_HEIGHT;
}

/**
 * Lays blocks out from top to bottom over as many A4 pages as needed and
 * returns drawing operations; nothing here knows about PDF bytes. Before
 * every block that does not fit above the bottom margin a new page starts.
 */
export class FlowWriter {
    private readonly ops: PdfOp[] = [];

    private readonly top: number;

    private readonly headerHeight: number;

    private page = 0;

    private y: number;

    constructor(
        private readonly o: {
            title: string;
            measure: Measure;
            header: FlowHeader;
        },
    ) {
        this.headerHeight = this.headerLayout().height;
        this.top =
            PAGE.height -
            PAGE.marginTop -
            this.headerHeight -
            (this.headerHeight > 0 ? HEADER_GAP : 0);
        this.y = this.top;
    }

    gap(points: number): this {
        this.y -= points;

        if (this.y < PAGE.marginBottom) {
            this.newPage();
        }

        return this;
    }

    text(text: string, o: TextOptions = {}): this {
        const size = o.size ?? FONT_SIZE.text;
        const weight = o.weight ?? 'regular';
        const indent = o.indent ?? 0;
        const width = CONTENT_WIDTH - indent;
        const height = lineHeight(size);

        for (const line of fitText(text, width, size, weight, this.o.measure)) {
            this.ensure(height);
            const lineWidth = this.o.measure(line, size, weight);
            const x =
                o.align === 'center'
                    ? CONTENT_LEFT + indent + (width - lineWidth) / 2
                    : o.align === 'right'
                      ? CONTENT_RIGHT - lineWidth
                      : CONTENT_LEFT + indent;
            const baseline = this.y - size;

            if (line !== '') {
                this.pushText(x, baseline, line, size, weight);
            }

            if (o.underline === true && line !== '') {
                this.pushLine(x, baseline - 1.5, x + lineWidth, baseline - 1.5);
            }

            this.y -= height;
        }

        return this;
    }

    /** `label value unit`; an empty value is a line for writing by hand. */
    field(label: string, value: string, o: FieldOptions = {}): this {
        const indent = o.indent ?? 0;

        return this.segments([
            {
                x: CONTENT_LEFT + indent,
                width: CONTENT_WIDTH - indent,
                label: o.bullet === true ? `• ${label}` : label,
                value,
                unit: o.unit,
            },
        ]);
    }

    /** Several fields on one row, each in its own width. */
    inline(fields: InlineField[]): this {
        const total = fields.reduce((sum, field) => sum + field.width, 0);
        const scale = total > CONTENT_WIDTH ? CONTENT_WIDTH / total : 1;
        let x = CONTENT_LEFT;

        return this.segments(
            fields.map((field) => {
                const width = field.width * scale;
                const segment = {
                    x,
                    width: width - 8,
                    label: field.label,
                    value: field.value,
                    unit: field.unit,
                };
                x += width;

                return segment;
            }),
        );
    }

    choices(
        options: ChoiceOption[],
        o: { indent?: number; inline?: boolean } = {},
    ): this {
        const size = FONT_SIZE.text;
        const height = lineHeight(size);
        const left = CONTENT_LEFT + (o.indent ?? 0);
        const labelOffset = MARK_SIZE + MARK_GAP;

        if (o.inline === true) {
            let x = left;
            this.ensure(height);

            for (const option of options) {
                const width =
                    labelOffset +
                    this.o.measure(option.label, size, 'regular') +
                    (option.blank === true ? INLINE_BLANK + 4 : 0);

                if (x > left && x + width > CONTENT_RIGHT) {
                    this.y -= height;
                    this.ensure(height);
                    x = left;
                }

                this.drawChoice(
                    x,
                    option,
                    size,
                    Math.min(width, CONTENT_RIGHT - x),
                );
                x += width + 18;
            }

            this.y -= height;

            return this;
        }

        for (const option of options) {
            const lines = fitText(
                option.label,
                CONTENT_RIGHT - left - labelOffset,
                size,
                'regular',
                this.o.measure,
            );
            this.ensure(height * lines.length);
            this.drawChoice(left, option, size, CONTENT_RIGHT - left);
            this.y -= height * lines.length;
        }

        return this;
    }

    table(rows: string[][], colWidths: number[], o: TableOptions = {}): this {
        const size = FONT_SIZE.table;
        const total = colWidths.reduce((sum, width) => sum + width, 0);
        const scale = total > CONTENT_WIDTH ? CONTENT_WIDTH / total : 1;
        const widths = colWidths.map((width) => width * scale);
        const merges = new Map(
            (o.merge ?? []).map((merge) => [merge.row, merge.rows]),
        );
        const weightOf = (row: number, column: number): Weight =>
            (o.boldFirstColumn === true && column === 0) ||
            (o.boldFirstRow === true && row === 0)
                ? 'bold'
                : 'regular';
        /** A row with fewer cells than columns: its last cell spans the rest. */
        const rowWidths = (row: number): number[] => {
            const count = Math.max(rows[row].length, 1);

            if (count >= widths.length) {
                return widths;
            }

            return [
                ...widths.slice(0, count - 1),
                widths.slice(count - 1).reduce((a, b) => a + b, 0),
            ];
        };
        const cellLines = (row: number, column: number): string[] =>
            fitText(
                rows[row][column] ?? '',
                rowWidths(row)[column] - 2 * CELL_PADDING,
                size,
                weightOf(row, column),
                this.o.measure,
            );
        const heightOf = (lines: number): number =>
            Math.max(lines, 1) * lineHeight(size) + 2 * CELL_PADDING;

        let row = 0;

        while (row < rows.length) {
            const span = Math.min(merges.get(row) ?? 1, rows.length - row);
            const merged = span > 1;
            const groupRows = Array.from({ length: span }, (_, i) => row + i);
            const heights = groupRows.map((r) =>
                Math.max(
                    ...rowWidths(r).map((_, column) =>
                        merged && column === 0
                            ? heightOf(1)
                            : heightOf(cellLines(r, column).length),
                    ),
                ),
            );

            if (merged) {
                const needed = heightOf(cellLines(row, 0).length);
                const sum = heights.reduce((a, b) => a + b, 0);

                if (needed > sum) {
                    heights[heights.length - 1] += needed - sum;
                }
            }

            const groupHeight = heights.reduce((a, b) => a + b, 0);
            this.ensure(groupHeight);
            const groupTop = this.y;

            if (merged) {
                this.drawCell(
                    CONTENT_LEFT,
                    groupTop,
                    widths[0],
                    groupHeight,
                    cellLines(row, 0),
                    size,
                    weightOf(row, 0),
                );
            }

            let top = groupTop;

            groupRows.forEach((r, index) => {
                let x = CONTENT_LEFT;

                rowWidths(r).forEach((width, column) => {
                    if (!(merged && column === 0)) {
                        this.drawCell(
                            x,
                            top,
                            width,
                            heights[index],
                            cellLines(r, column),
                            size,
                            weightOf(r, column),
                        );
                    }

                    x += width;
                });

                top -= heights[index];
            });

            this.y = groupTop - groupHeight;
            row += span;
        }

        return this;
    }

    /**
     * Two blocks side by side, both starting at the current row; the cursor
     * ends below the taller one. `height` keeps both on one page.
     */
    sideBySide(
        height: number,
        left: (writer: this) => void,
        right: (writer: this) => void,
    ): this {
        this.ensure(height);
        const top = this.y;
        const page = this.page;
        left(this);
        const leftEnd = this.page === page ? this.y : PAGE.marginBottom;
        this.page = page;
        this.y = top;
        right(this);
        this.y = Math.min(leftEnd, this.y);

        return this;
    }

    /** Signature lines side by side, each with its caption underneath. */
    signatures(captions: string[]): this {
        const size = FONT_SIZE.note;
        const height = 34 + lineHeight(size);
        this.ensure(height);
        const width = CONTENT_WIDTH / captions.length;
        const lineY = this.y - 30;

        captions.forEach((caption, index) => {
            const x = CONTENT_LEFT + index * width;
            this.pushLine(x + 10, lineY, x + width - 10, lineY);
            const captionWidth = this.o.measure(caption, size, 'regular');
            this.pushText(
                x + (width - captionWidth) / 2,
                lineY - 4 - size,
                caption,
                size,
                'regular',
            );
        });

        this.y -= height;

        return this;
    }

    finish(): PdfDoc {
        const pageCount = this.page + 1;
        const chrome: PdfOp[] = [];

        for (let page = 0; page < pageCount; page++) {
            chrome.push(...this.headerOps(page, pageCount));
            chrome.push(...this.footerOps(page, pageCount));
        }

        return {
            title: this.o.title,
            pageCount,
            ops: [...this.ops, ...chrome],
        };
    }

    private segments(segments: Segment[]): this {
        const size = FONT_SIZE.text;
        const height = lineHeight(size);
        const layouts = segments.map((segment) =>
            this.segmentLayout(segment, size),
        );
        const rows = Math.max(...layouts.map((layout) => layout.lines.length));
        this.ensure(rows * height);

        segments.forEach((segment, index) => {
            const layout = layouts[index];

            layout.lines.forEach((line, lineIndex) => {
                if (line !== '') {
                    this.pushText(
                        segment.x,
                        this.y - size - lineIndex * height,
                        line,
                        size,
                        'regular',
                    );
                }
            });

            const lastBaseline =
                this.y - size - (layout.lines.length - 1) * height;

            if (layout.blank !== null) {
                this.pushLine(
                    segment.x + layout.blank.from,
                    lastBaseline - 1,
                    segment.x + layout.blank.to,
                    lastBaseline - 1,
                );
            }

            if (layout.unit !== null) {
                this.pushText(
                    segment.x + layout.unit.x,
                    lastBaseline,
                    layout.unit.text,
                    size,
                    'regular',
                );
            }
        });

        this.y -= rows * height;

        return this;
    }

    private segmentLayout(segment: Segment, size: number): SegmentLayout {
        const { measure } = this.o;
        const unit = segment.unit ?? '';

        if (segment.value.trim() !== '') {
            const text = [segment.label, segment.value]
                .filter((part) => part !== '')
                .join(' ')
                .concat(
                    unit === '' ? '' : /^[,.;:]/.test(unit) ? unit : ` ${unit}`,
                );

            return {
                lines: fitText(text, segment.width, size, 'regular', measure),
                blank: null,
                unit: null,
            };
        }

        const unitWidth = unit === '' ? 0 : measure(unit, size, 'regular') + 4;
        const labelLines =
            segment.label === ''
                ? ['']
                : fitText(
                      segment.label,
                      segment.width,
                      size,
                      'regular',
                      measure,
                  );
        const last = labelLines[labelLines.length - 1];
        const used = last === '' ? 0 : measure(last, size, 'regular') + 4;
        const lines =
            segment.width - used - unitWidth < MIN_BLANK
                ? [...labelLines, '']
                : labelLines;
        const from = lines.length > labelLines.length ? 0 : used;
        const to = segment.width - unitWidth;

        return {
            lines,
            blank: { from, to },
            unit: unit === '' ? null : { text: unit, x: to + 4 },
        };
    }

    private drawChoice(
        x: number,
        option: ChoiceOption,
        size: number,
        maxWidth: number,
    ): void {
        const baseline = this.y - size;
        this.ops.push({
            kind: 'mark',
            page: this.page,
            x,
            y: baseline - 1,
            size: MARK_SIZE,
            checked: option.checked,
        });

        const lines = fitText(
            option.label,
            maxWidth - MARK_SIZE - MARK_GAP,
            size,
            'regular',
            this.o.measure,
        );

        lines.forEach((line, index) => {
            this.pushText(
                x + MARK_SIZE + MARK_GAP,
                baseline - index * lineHeight(size),
                line,
                size,
                'regular',
            );
        });

        if (option.blank === true) {
            const lastBaseline =
                baseline - (lines.length - 1) * lineHeight(size);
            const from =
                x +
                MARK_SIZE +
                MARK_GAP +
                this.o.measure(lines[lines.length - 1], size, 'regular') +
                4;

            if (from + 8 <= x + maxWidth) {
                this.pushLine(
                    from,
                    lastBaseline - 1,
                    x + maxWidth,
                    lastBaseline - 1,
                );
            }
        }
    }

    private drawCell(
        x: number,
        top: number,
        width: number,
        height: number,
        lines: string[],
        size: number,
        weight: Weight,
    ): void {
        this.ops.push({
            kind: 'rect',
            page: this.page,
            x,
            y: top - height,
            width,
            height,
            thickness: 0.5,
        });

        lines.forEach((line, index) => {
            if (line !== '') {
                this.pushText(
                    x + CELL_PADDING,
                    top - CELL_PADDING - size - index * lineHeight(size),
                    line,
                    size,
                    weight,
                );
            }
        });
    }

    private ensure(height: number): void {
        if (this.y - height < PAGE.marginBottom && this.y < this.top) {
            this.newPage();
        }
    }

    private newPage(): void {
        this.page += 1;
        this.y = this.top;
    }

    private pushText(
        x: number,
        y: number,
        text: string,
        size: number,
        weight: Weight,
    ): void {
        this.ops.push({
            kind: 'text',
            page: this.page,
            x,
            y,
            text,
            size,
            weight,
        });
    }

    private pushLine(x1: number, y1: number, x2: number, y2: number): void {
        this.ops.push({
            kind: 'line',
            page: this.page,
            x1,
            y1,
            x2,
            y2,
            thickness: 0.5,
        });
    }

    private headerLayout(): { height: number; headingLines: string[] } {
        const { header, measure } = this.o;

        if (header.kind === 'plain') {
            return {
                height:
                    header.badge === undefined
                        ? 0
                        : lineHeight(FONT_SIZE.heading),
                headingLines: [],
            };
        }

        const middle = CONTENT_WIDTH - FORM_HEADER.left - FORM_HEADER.right;
        const headingLines = fitText(
            header.heading,
            middle - 2 * CELL_PADDING,
            FONT_SIZE.text,
            'bold',
            measure,
        );
        const height =
            Math.max(
                headingLines.length * lineHeight(FONT_SIZE.text),
                3 * lineHeight(FONT_SIZE.note),
            ) +
            2 * CELL_PADDING;

        return { height, headingLines };
    }

    private headerOps(page: number, pageCount: number): PdfOp[] {
        const { header, measure } = this.o;
        const top = PAGE.height - PAGE.marginTop;
        const ops: PdfOp[] = [];
        const text = (
            x: number,
            y: number,
            value: string,
            size: number,
            weight: Weight,
        ): void => {
            ops.push({
                kind: 'text',
                page,
                x,
                y,
                text: value,
                size,
                weight,
                chrome: true,
            });
        };

        if (header.kind === 'plain') {
            if (header.badge !== undefined) {
                const width = measure(header.badge, FONT_SIZE.heading, 'bold');
                text(
                    CONTENT_RIGHT - width,
                    top - FONT_SIZE.heading,
                    header.badge,
                    FONT_SIZE.heading,
                    'bold',
                );
            }

            return ops;
        }

        const { height, headingLines } = this.headerLayout();
        const middle = CONTENT_WIDTH - FORM_HEADER.left - FORM_HEADER.right;
        const cells = [
            { x: CONTENT_LEFT, width: FORM_HEADER.left },
            { x: CONTENT_LEFT + FORM_HEADER.left, width: middle },
            { x: CONTENT_RIGHT - FORM_HEADER.right, width: FORM_HEADER.right },
        ];

        for (const cell of cells) {
            ops.push({
                kind: 'rect',
                page,
                x: cell.x,
                y: top - height,
                width: cell.width,
                height,
                thickness: 0.75,
            });
        }

        const leftWidth = measure(header.left, FONT_SIZE.text, 'bold');
        text(
            cells[0].x + (cells[0].width - leftWidth) / 2,
            top - height / 2 - FONT_SIZE.text / 2,
            header.left,
            FONT_SIZE.text,
            'bold',
        );

        const headingTop =
            top -
            (height - headingLines.length * lineHeight(FONT_SIZE.text)) / 2;
        headingLines.forEach((line, index) => {
            const width = measure(line, FONT_SIZE.text, 'bold');
            text(
                cells[1].x + (cells[1].width - width) / 2,
                headingTop -
                    FONT_SIZE.text -
                    index * lineHeight(FONT_SIZE.text),
                line,
                FONT_SIZE.text,
                'bold',
            );
        });

        [
            `Oznaka: ${header.code}`,
            'Verzija: 1',
            `Strana ${page + 1} od ${pageCount}`,
        ].forEach((line, index) => {
            text(
                cells[2].x + CELL_PADDING,
                top -
                    CELL_PADDING -
                    FONT_SIZE.note -
                    index * lineHeight(FONT_SIZE.note),
                line,
                FONT_SIZE.note,
                'regular',
            );
        });

        return ops;
    }

    private footerOps(page: number, pageCount: number): PdfOp[] {
        const { header, measure } = this.o;
        const size = FONT_SIZE.footer;
        const ops: PdfOp[] = [];
        const pageLabel =
            header.kind === 'plain'
                ? `Strana ${page + 1} od ${pageCount}`
                : null;
        const pageLabelWidth =
            pageLabel === null ? 0 : measure(pageLabel, size, 'regular');
        const lines = fitText(
            footerText(FORMS_CHECKED_ON),
            CONTENT_WIDTH - (pageLabel === null ? 0 : pageLabelWidth + 12),
            size,
            'regular',
            measure,
        );

        lines.forEach((line, index) => {
            ops.push({
                kind: 'text',
                page,
                x: CONTENT_LEFT,
                y: FOOTER_BASELINE - index * lineHeight(size),
                text: line,
                size,
                weight: 'regular',
                chrome: true,
            });
        });

        if (pageLabel !== null) {
            ops.push({
                kind: 'text',
                page,
                x: CONTENT_RIGHT - pageLabelWidth,
                y: FOOTER_BASELINE,
                text: pageLabel,
                size,
                weight: 'regular',
                chrome: true,
            });
        }

        return ops;
    }
}
