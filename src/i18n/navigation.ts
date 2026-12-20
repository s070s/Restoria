import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

// Locale-aware drop-ins for the Next.js navigation APIs. `Link` is our own wrapper (./link): same link, but it
// does not prefetch inside the editor's preview.
export { Link } from "./link";
export const { usePathname } = createNavigation(routing);
