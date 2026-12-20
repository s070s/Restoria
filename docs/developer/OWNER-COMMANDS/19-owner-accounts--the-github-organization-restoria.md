# OWNER-ACCOUNTS — The GitHub organization Restoria-Sites

The fields that do work, in one command (Git Bash, signed in as an organization owner; it changes only these settings):

```bash
gh api -X PATCH orgs/Restoria-Sites \
  -f default_repository_permission=write \
  -F members_can_fork_private_repositories=false
```

Check afterwards: `gh api orgs/Restoria-Sites --jq
'{default_repository_permission, members_can_create_repositories, members_can_fork_private_repositories}'`.
