# Set up AgenticSEO

You are setting up AgenticSEO for a person. AgenticSEO tracks how ChatGPT and Gemini answer buyers' questions, and writes and checks the articles that close the gaps. Follow these steps in order. Ask the person only where a step says so.

## Step 1: Connect the AgenticSEO MCP server

Ask the person to add AgenticSEO as a connector in their AI app:

- Server URL: `https://www.agenticseo.tools/api/mcp`
- Authentication: OAuth

In ChatGPT: open Settings, go to Apps & Connectors, open Advanced settings, turn on Developer mode, choose Create, then enter the name "AgenticSEO", the server URL above and OAuth. Save.

## Step 2: Approve the connection

The person clicks Connect, signs in to AgenticSEO with their email (a six-digit code is emailed, no password), and clicks Allow. If they have no account yet, the same sign-in creates one.

When the connection works, call the `list_sites` tool.

## Step 3: Add a site

If `list_sites` returns no sites, the person adds one in the app: go to https://www.agenticseo.tools/sites and add their website address. Wait until they confirm it is added, then call `list_sites` again.

## Step 4: Check the first results

With a site connected:

1. Call `list_sites` and note the site's name and address.
2. Call `list_articles` to see what the app has planned or written so far.
3. Call `get_search_performance` for the site to see how people find it on Google.
4. Tell the person what you found, in plain words: how many articles exist, what is waiting for their decision, and what Google shows.

Do not create tickets or change articles unless the person asks. The connection is read-only unless they allow write access.

## If something fails

- The connector cannot connect: check the server URL is exactly `https://www.agenticseo.tools/api/mcp` and that OAuth is selected.
- Sign-in does not finish: the person can use the sign-up page at https://www.agenticseo.tools/waitlist and try again.
- Anything else: tell the person what failed and link them to https://www.agenticseo.tools/account/help.
