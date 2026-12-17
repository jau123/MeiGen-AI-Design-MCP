# MeiGen 4.0.1 — Safer project setup

Published on [npm](https://www.npmjs.com/package/meigen/v/4.0.1) on 2026-12-17.

This patch fixes [issue #23](https://github.com/jau123/MeiGen-AI-Design-MCP/issues/23) in the optional `meigen init` command. Earlier versions could follow a linked configuration directory and update a file outside the project.

- The helper checks project subdirectories before reading the configuration or creating a backup. It stops on symbolic links, Windows junctions and non-directory parents.
- If you intentionally share a linked configuration, add `https://www.meigen.ai/api/mcp` in your client's connection settings.
- Regular configurations still support merging, private backups and repeat setup without duplicate entries.

Use `meigen@4.0.1` for future setup. Existing native HTTP connections and the ChatGPT app need no changes. You do not need to reconnect or rerun setup to keep using an existing connection.

See the [setup guide](SETUP.md), [migration guide](MIGRATION.md) and [4.0.0 release notes](RELEASE_NOTES_4.0.0.md).
