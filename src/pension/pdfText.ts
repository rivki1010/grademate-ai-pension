const PDFJS_CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const PDFJS_WORKER_CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

type PdfJsModule = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (options: { data: Uint8Array }) => { promise: Promise<PdfDocumentProxy> };
};

type PdfDocumentProxy = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPageProxy>;
  destroy: () => Promise<void> | void;
};

type PdfPageProxy = {
  getTextContent: () => Promise<{ items: Array<{ str?: string }> }>;
};

let cachedPdfJs: Promise<PdfJsModule> | null = null;

const getPdfJs = async (): Promise<PdfJsModule> => {
  if (!cachedPdfJs) {
    cachedPdfJs = import(/* @vite-ignore */ PDFJS_CDN) as Promise<PdfJsModule>;
  }
  const mod = await cachedPdfJs;
  mod.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
  return mod;
};

export const extractPdfText = async (file: File): Promise<string> => {
  const pdfjs = await getPdfJs();
  const buffer = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  try {
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items.map((item) => item.str ?? '').join(' ');
      pages.push(pageText);
    }
    return pages.join('\n');
  } finally {
    await doc.destroy();
  }
};

