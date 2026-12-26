# Skald SDK: guide for agents

People come here with an idea and may not know Git or GitHub. Let them describe it in their own words; you find the place in the repository, do the work and handle GitHub. Speak their language.

## Which way to go

| They want | Do this |
| --- | --- |
| to write, change or translate a scenario（劇本） | follow [writing-scenarios](.agents/skills/writing-scenarios/SKILL.md) |
| their own game system or character sheet（系統、角色卡） | follow [writing-systems](.agents/skills/writing-systems/SKILL.md) |
| to add entries to D&D 2024 for their own table | [docs/content-packs.md](docs/content-packs.md); these files are never submitted here |
| a new feature, or a new system built into Skald | open an issue |
| something wrong repaired | open an issue, or a pull request for a small repair |

Both skills work with the author in the browser: `bun run dev` shows the result, and the page has a box for messages to you.

## Requests and bug reports

1. Ask what they were doing, what happened and what they had hoped for. Try it yourself if you can.
2. Search first, closed issues too: `gh issue list --repo wayne930242/skald-sdk --state all --search "<words>"`, or [the issue page](https://github.com/wayne930242/skald-sdk/issues?q=is%3Aissue). If somebody asked already, show it to them and offer to add their case there.
3. Otherwise write the issue from the matching template in `.github/ISSUE_TEMPLATE/`. One issue per request.
4. Show them the whole text, and get their yes before you post it.

A security problem never goes in a public issue: follow [SECURITY.md](SECURITY.md).

## Pull requests

1. Read [CONTRIBUTING.md](CONTRIBUTING.md) before you start: what is accepted, where text and pictures may come from, and how a scenario is submitted. Ask the author for the source and licence of everything they did not make themselves; never guess it.
2. For anything larger than a small repair, open an issue and wait for the maintainer's answer.
3. Work on a branch of their fork, one change per pull request. Files listed in `.github/protected-paths.json` cannot be changed by a pull request; describe that change in an issue.
4. Run `bun install --frozen-lockfile`, then `bun run ci`. For a scenario, also run the checks named in its skill.
5. Show them the changed files and the filled-in template, and get their yes before you push or open the pull request.

Only they can sign the CLA, and it is up to them whether to add their Skald ID: a pull request is public.

## Before anything goes public

Everything on GitHub is public and carries their account's name. Never post, push or comment without their yes to that exact text. Leave out private notes, real names, addresses and keys, and any file they did not mean to share.
If they have no GitHub account or no `gh`, give them the finished text and the page to paste it into: [new issue](https://github.com/wayne930242/skald-sdk/issues/new/choose).
