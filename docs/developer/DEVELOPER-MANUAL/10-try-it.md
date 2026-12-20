# Try it

On a copy of the repository on your own PC, with no real accounts.

1. **Find the checks.** Open `src/app/(control-plane)/restoria/publish/checks.ts` and find the table `CHECK_SEVERITY`.
   Run `npx tsx --test "src/app/(control-plane)/restoria/publish/checks.test.ts"`. — *Correct looks like:* every test
   passes, and you can say which checks block a publish and which only warn.
2. **Follow a value.** Pick `isPhoneNumber` in `src/lib/value-formats.ts` and run
   `npx tsx --test src/lib/value-formats.test.ts`. Then find where the editor calls it. — *Correct looks like:* the
   tests pass and you found the calls in `src/lib/schema.ts`, `src/lib/field-checks.ts` and the client rules
   (`lib/client-rules.ts`, `lib/client-preset.ts`).
3. **Read the credentials map.** Without opening any key file, list the two credentials the editor holds and where
   each one lives, using §4 and `ACCESS-MODEL.md` §10. — *Correct looks like:* you name the `restoria-control-plane`
   key and the `gh` login, say both are outside every repository, and say no site Worker holds a Cloudflare key.
