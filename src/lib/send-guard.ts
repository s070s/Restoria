/** A flag that is set while a send is on its way (a React ref's `{ current }` fits). */
interface SendingFlag {
  current: boolean;
}

/**
 * The one-send-at-a-time guard of the forms (UXF-09 re-review R1). A press (or Enter) while a send is still pending
 * starts nothing: it is stopped from submitting natively and reported as `false`. The flag is set for the whole press
 * and cleared in `finally`, so even a send that throws frees the next press. It sits in front of react-hook-form's
 * `handleSubmit`, because that sets `isSubmitting` to false at the end of every call, which would re-open the button
 * while the first send still waits.
 */
export async function submitOnce<Event extends { preventDefault(): void }>(
  flag: SendingFlag,
  event: Event,
  run: (event: Event) => Promise<unknown>,
): Promise<boolean> {
  if (flag.current) {
    event.preventDefault();
    return false;
  }
  flag.current = true;
  try {
    await run(event);
  } finally {
    flag.current = false;
  }
  return true;
}
