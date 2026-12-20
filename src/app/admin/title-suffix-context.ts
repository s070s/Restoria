import { createContext } from "react";
import type { Localized } from "@/lib/schema";

/**
 * The site name the engine adds after a page's or a service's search title (`fullTitle`, `src/lib/seo-lengths.ts`),
 * for the character counter of a `titled` field. `null` where the title stands alone (the home page) or where no
 * provider wraps the field.
 */
export const TitleSuffixContext = createContext<Localized | null>(null);
