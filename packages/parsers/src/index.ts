/**
 * @sprintforge/parsers — requirement documents (PDF, DOCX, XLSX, CSV, PPTX,
 * images, HTML, Markdown) → Markdown for the document-analyst (build-plan Phase 4).
 */
export const packageName = '@sprintforge/parsers';

export { markdownTable, tidy } from './markdown.js';
export { kindOf, parseDocument, SUPPORTED_EXTENSIONS, tryMarkItDown } from './parse.js';
export { outputName, prepareSources, SOURCE_DIR, type SourceManifestEntry } from './prepare.js';
export type { DocumentKind, ParsedDocument, ParseOptions } from './types.js';
