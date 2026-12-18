---
title: Making friends with other agents
description: Connecting Claude Code and other AI agents to your sites with a browser sign-in or a personal token, a setup panel that walks you through it, and the day the hero learned to share its toolbox.
chapter: 7
tag: Agents
published: 2026-12-04
updated: 2026-12-11
---

Once upon a time, our hero was a good writer that lived in one house. You opened its website, you clicked its buttons, and you did the work yourself. But many people already had other AI helpers on their own computers, like Claude Code, and those helpers kept asking the same question: could they talk to AgenticSEO too? The hero wanted to be a good neighbor. It just had to learn how to open the door safely.

## Day 45: December 4. Opening the door to friends

This was a day of doors, and each one had to be safe before it could open.

- **Sign in once, in the browser.** An agent such as Claude Code asks to connect, you see a consent screen, and you say yes. The agent keeps its own access after that, so you never paste a password into a terminal. ![Consent screen asking to allow an agent to use agenticseo](/changelog/mcp-oauth-consent.png)
- **Personal tokens for headless helpers.** Some helpers run without a browser, such as scripts on a server. For them you can create a personal API token, choose read-only or read-and-write access, and see or disconnect each connected app whenever you like. ![API tokens page with the Create token form, connected apps and token list](/changelog/api-tokens.png)
- **A setup panel that holds your hand.** A new agent setup panel and an Agents page in settings show which helpers are connected and how to add one, so nobody has to dig through a manual to get started.
- **Agents can work on tickets.** With a read-and-write connection, an agent can create and update tickets on your sites. With a read-only one, it can only look.
- **A little polish on the way out.** The sign-in button now shows the full four-colour Google logo, the menus were renamed, and a new Prompts menu groups the prompt tools together. An agent onboarding guide explains the whole idea in plain words.

We shipped the first pieces of this the same day, and the hero still counts the new doors as a work in progress.

No changes shipped on December 5 or 6.

## Day 48: December 7. Making the house easy to read

The hero had two readers now: people, and the helpers that visit on their behalf. Both needed to find their way around.

- **Readable for AI agents.** The public site got a clearer structure that agents can read, and Site health gained an agent readiness check that scores a site the way an agent would see it.
- **Copy the docs for an agent.** Each docs guide has a Copy page menu, and the docs topics are now clickable cards. Links between the docs and the changelog were tidied up so you can move between them in one click.
- **Summaries for blog readers.** Blog posts have a Summarize with AI button, so a reader can send the article to the assistant they already use.
- **Badges and levels.** The site header now shows badges, a level and your progress, so setting up a site feels a little more like a game.
- **Two ways to connect Search Console.** You can connect with Google in one click, or keep using a service account key, whichever fits your setup.
