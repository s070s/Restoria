/**
 * The registry of the six office codecs of the quick-start file (RS-QUICKSTART-FILE, stream B). Stream A's
 * `quickstart-formats.ts` merges it with the text codecs. Restoria-only: the libraries behind these codecs
 * (`pdf-lib`, `@pdf-lib/fontkit`, `xlsx`) never reach a public-site or editor-client bundle.
 */
import { DOCX_CODEC } from "./quickstart-docx";
import { ODS_CODEC } from "./quickstart-ods";
import { ODT_CODEC } from "./quickstart-odt";
import { PDF_CODEC } from "./quickstart-pdf";
import type { OfficeFormat, QuickstartCodec } from "./quickstart-types";
import { XLS_CODEC } from "./quickstart-xls";
import { XLSX_CODEC } from "./quickstart-xlsx";

export const OFFICE_CODECS: Partial<Record<OfficeFormat, QuickstartCodec>> = {
  docx: DOCX_CODEC,
  odt: ODT_CODEC,
  xlsx: XLSX_CODEC,
  ods: ODS_CODEC,
  xls: XLS_CODEC,
  pdf: PDF_CODEC,
};
