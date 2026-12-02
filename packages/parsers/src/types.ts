export type DocumentKind =
  'pdf' | 'docx' | 'xlsx' | 'csv' | 'pptx' | 'image' | 'html' | 'markdown' | 'text';

export interface ParsedDocument {
  source: string;
  kind: DocumentKind;
  markdown: string;
  /** Which converter produced the Markdown, e.g. "unpdf" or "markitdown". */
  tool: string;
  /** Problems a human or the document-analyst should know about (empty pages, OCR used, ...). */
  warnings: string[];
}

export interface ParseOptions {
  /** Use Microsoft MarkItDown when its CLI is installed (better fidelity; optional). */
  preferMarkItDown?: boolean;
  /** Skip OCR for images (OCR is slow); the agent can read images with vision instead. */
  ocr?: boolean;
}

export type Converter = (
  file: string,
  data: Buffer,
) => Promise<Omit<ParsedDocument, 'source' | 'kind'>>;
