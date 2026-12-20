/**
 * «Λογαριασμός Cloudflare του γιατρού» (RS-AUTO-05-a/b/c): the Doctor signs up at Cloudflare and invites the business
 * login to his account (his two steps, at his screen); he tells the editor the account's name, and the editor accepts
 * the invitation with the control-plane key and reads the account's facts (id and workers.dev subdomain).
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-client-cf-account-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const CLIENT_CF_ACCOUNT_ID = "client-cf-account";

/** The role the invitation gives the business login (as Cloudflare's invite form names it). */
export const INVITE_ROLE = "Super Administrator - All Privileges";
/** The name of an account as the Doctor sees it: any text of one to 100 characters. */
const ACCOUNT_NAME_PATTERN = "^.{1,100}$";

export const CLIENT_CF_ACCOUNT: WorkflowDefinition = {
  id: CLIENT_CF_ACCOUNT_ID,
  title: "Λογαριασμός Cloudflare του γιατρού",
  description: "Ο γιατρός φτιάχνει λογαριασμό στο Cloudflare και προσκαλεί τον λογαριασμό της επιχείρησης· ο επεξεργαστής δέχεται την πρόσκληση και διαβάζει τα στοιχεία του λογαριασμού.",
  scope: "client",
  steps: [
    {
      id: "signup",
      title: "Εγγραφή του γιατρού στο Cloudflare",
      kind: "human",
      human: {
        instructions: "Ο γιατρός πατά «Άνοιγμα σελίδας», γράφει το email και τον κωδικό του στη φόρμα εγγραφής του Cloudflare και επιβεβαιώνει το email του από το μήνυμα που θα λάβει.",
        linkId: "cf-signup",
        copyValues: [],
        needsDoctor: true,
      },
    },
    {
      id: "invite",
      title: "Πρόσκληση του λογαριασμού της επιχείρησης",
      kind: "human",
      human: {
        instructions:
          "Ο γιατρός, μέσα στον λογαριασμό του στο Cloudflare, ανοίγει «Manage Account → Members» και πατά «Invite». Γράφει το email της επιχείρησης (φαίνεται στη γραμμή αυτού του βήματος), επιλέγει τον ρόλο που αντιγράφετε από κάτω και στέλνει την πρόσκληση.",
        copyValues: [{ label: "Ρόλος", value: INVITE_ROLE }],
        needsDoctor: true,
      },
    },
    {
      id: "account-name",
      title: "Όνομα του λογαριασμού",
      kind: "human",
      human: {
        instructions: "Γράψτε το όνομα του λογαριασμού ακριβώς όπως το βλέπει ο γιατρός στο Cloudflare (πάνω αριστερά, στη λίστα λογαριασμών).",
        copyValues: [],
        paste: { label: "Όνομα του λογαριασμού", secret: false, pattern: ACCOUNT_NAME_PATTERN },
      },
    },
    { id: "accept", title: "Αποδοχή της πρόσκλησης", kind: "api" },
    { id: "facts", title: "Στοιχεία του λογαριασμού", kind: "api" },
  ],
};
