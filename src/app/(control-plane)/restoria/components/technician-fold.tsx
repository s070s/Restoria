/**
 * «Για τον τεχνικό σας» lives in the editor's kit (`@/app/admin/ui-kit/technician-fold`) since UXF2-B8-B, so the
 * editor's «Ανάγνωση αριθμών» can show it too: client builds stash `src/app/(control-plane)`, and the editor never
 * imports from it. The control plane's dialogs keep importing it from here.
 */
export { TechnicianFold } from "@/app/admin/ui-kit/technician-fold";
