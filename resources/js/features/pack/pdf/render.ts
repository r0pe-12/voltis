import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb } from 'pdf-lib';
import type { PDFFont, PDFPage } from 'pdf-lib';
import type { PackFonts, PdfDoc, Weight } from './types';
import { PAGE } from './types';

const BLACK = rgb(0, 0, 0);

/**
 * PDF bytes of a laid-out document with a subset of IBM Plex Sans embedded,
 * so č, ć, đ and „ " print. Metadata carry no personal data.
 */
export async function renderPdf(
    doc: PdfDoc,
    fonts: PackFonts,
    createdOn: string,
): Promise<Uint8Array> {
    const pdf = await PDFDocument.create({ updateMetadata: false });
    pdf.registerFontkit(fontkit);
    const embedded: Record<Weight, PDFFont> = {
        regular: await pdf.embedFont(fonts.regular, { subset: true }),
        bold: await pdf.embedFont(fonts.bold, { subset: true }),
    };
    const pages: PDFPage[] = Array.from({ length: doc.pageCount }, () =>
        pdf.addPage([PAGE.width, PAGE.height]),
    );

    for (const op of doc.ops) {
        const page = pages[op.page];

        switch (op.kind) {
            case 'text':
                page.drawText(op.text, {
                    x: op.x,
                    y: op.y,
                    size: op.size,
                    font: embedded[op.weight],
                    color: BLACK,
                });
                break;
            case 'line':
                page.drawLine({
                    start: { x: op.x1, y: op.y1 },
                    end: { x: op.x2, y: op.y2 },
                    thickness: op.thickness,
                    color: BLACK,
                });
                break;
            case 'rect':
                page.drawRectangle({
                    x: op.x,
                    y: op.y,
                    width: op.width,
                    height: op.height,
                    borderWidth: op.thickness,
                    borderColor: BLACK,
                });
                break;
            case 'mark':
                page.drawRectangle({
                    x: op.x,
                    y: op.y,
                    width: op.size,
                    height: op.size,
                    borderWidth: 0.75,
                    borderColor: BLACK,
                });

                if (op.checked) {
                    page.drawLine({
                        start: { x: op.x, y: op.y },
                        end: { x: op.x + op.size, y: op.y + op.size },
                        thickness: 0.75,
                        color: BLACK,
                    });
                    page.drawLine({
                        start: { x: op.x, y: op.y + op.size },
                        end: { x: op.x + op.size, y: op.y },
                        thickness: 0.75,
                        color: BLACK,
                    });
                }

                break;
        }
    }

    const created = new Date(createdOn);
    pdf.setTitle(doc.title);
    pdf.setCreator('Voltis');
    pdf.setProducer('Voltis (pdf-lib)');
    pdf.setLanguage('sr-Latn-ME');
    pdf.setCreationDate(created);
    pdf.setModificationDate(created);

    return pdf.save();
}
