# HUMAN-AND-HANDOVER-STEPS — A21. Business GitHub owner

> 4. On the PC: `gh auth login` as the business user. `gh`'s default account does not matter to the editor (it always
>    uses the key of the account Publish settings… names), so `gh auth switch --user <personal login>` may keep the
>    personal one as the default for other projects.

> You should now see: `gh api 'orgs/Restoria-Sites/members?role=admin'` lists the business user (and the colleague).

## Roll

For [Roll every key](../../owner/HUMAN-AND-HANDOVER-STEPS/01-shared-recipes/11-roll-every-key.md) part 2, after the
sign-ins are revoked on github.com. Clear the old sign-in, then sign in again (put `s070s` in place of `restoria95` for
the personal login):

```powershell
gh auth logout --hostname github.com --user restoria95
```

```powershell
gh auth login --hostname github.com --git-protocol https --web
```

Check, then make the personal login the default again:

```powershell
gh auth status
```

```powershell
gh auth switch --hostname github.com --user s070s
```
