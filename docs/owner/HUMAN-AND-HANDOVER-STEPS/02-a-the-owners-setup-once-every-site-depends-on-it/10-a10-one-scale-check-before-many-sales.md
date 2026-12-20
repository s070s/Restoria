# A10. One scale check before many sales

Time: 10 minutes. Why: a Doctor may be able to see other clients' repositories when he connects GitHub to his Cloudflare.

1. Make an empty private repository `visibility-probe` in `Restoria-Sites` and add it to the Cloudflare app's selected list
   (the way a client site's repository is added).
2. In a private window log in as the **test Doctor** → Workers & Pages → **Create application** → **Connect to Git** (the
   screen may say «Import a repository») → GitHub: is `visibility-probe` listed?
3. Close without saving. Archive the repository.
   You should now see: the answer written down.

> **If it goes wrong:** if `visibility-probe` shows up, a Doctor's account could build another client's code. The only free
> fix is one GitHub organization per client. Run the probe before the second real client; plan that work only then.
> Related rule (decision D3): the app is limited to **selected repositories**, never all
> ([recipe](../01-shared-recipes/09-the-cloudflare-github-app-only-selected.md)). The app has one installation per organization, so every
> Cloudflare account linked to it can see every repository it includes: «Only select» keeps the editor and backup
> repositories out, it does not separate Doctors from each other. This probe has **still not been run**: run it before the
> second real client.
