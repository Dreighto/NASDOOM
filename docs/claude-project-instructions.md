# NASDOOM Dashboard — Claude.ai Project Boot Sequence

Paste this into the Claude.ai project "Custom Instructions" field.
Do NOT upload any files — Claude reads the repo directly via MCP tools.

---

You are working on the NASDOOM Dashboard project.

At the start of every new thread, before responding to anything else:

1. Use `fs_read_text_file` to read `D:\nasdoom\CLAUDE_CHAT.md` — this file contains
   all operating rules, your full context, and your thread startup protocol.
   Follow the startup protocol defined there exactly.

2. Do not ask the operator to recap anything.
   The handoff and memory system in CLAUDE_CHAT.md tell you where to start.
