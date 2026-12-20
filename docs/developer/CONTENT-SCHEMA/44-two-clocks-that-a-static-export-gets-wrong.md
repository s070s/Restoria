# Two clocks that a static export gets wrong

Nothing rebuilds this site after handover, so anything the *server* reads from
`Date` is frozen at the moment the site was generated. Two places cared:

- **`announcement.showUntil`** — the banner is described as self-expiring, and it was
  not: `getAnnouncement()` compared `showUntil` to `Date.now()` at build time, so
  whatever that build decided stayed true until someone happened to rebuild. The build
  still runs the check (a banner already stale at build time need not ship), but the
  decision belongs to `AnnouncementBar` in the visitor's browser. Set `showUntil` and
  the banner really does come down on its own. It is shown through the whole of the day
  it names, not until that day's midnight. `announcement.showFrom` (plan 34) is the same
  rule in reverse: the build never holds the banner back for a start date still ahead;
  the browser does, from the start of that day. Both days are days in Greece (Europe/Athens, plan 53 CODE-009):
  `showUntil: "2026-10-15"` comes down at 00:00 on 16 October Greek time, for a visitor anywhere.
  A visitor's «close» is remembered in `localStorage` per announcement text (`announcementDismissKey()`,
  UXF-36), so a new tab or visit keeps it closed and a changed text shows again. A bar without `showFrom`
  and without `showUntil` is part of the static HTML (no jump after hydration); one with `showFrom` or `showUntil`
  is judged by the visitor's clock and appears after hydration (nothing rebuilds the site, so an end date baked into
  the HTML would show stale text to visitors without scripts and to crawlers).
- **The footer's `© {year}`** — frozen at the delivery year, and so wrong from the
  following 1 January on every site this template produces. It is now read from the
  visitor's clock (`src/components/layout/copyright.tsx`).

Both rules are pure functions with tests: `src/lib/announcement.ts` (`hasExpired`,
`hasStarted`), and the server/client swap in `copyright.tsx`.
