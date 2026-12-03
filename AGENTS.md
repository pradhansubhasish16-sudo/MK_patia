# Workspace Rules — MK Patia

## Session Continuity Protocol (`SESSION_NOTES.md`)

1. **Resuming a Session:** When the user asks to go through, read, or resume from `SESSION_NOTES.md`, read `SESSION_NOTES.md` first to restore full project context, current fighter/asset state, and pending next steps.
2. **Ending a Session:** Whenever the user indicates they are ending or stopping the session (for example: "I am going to end", "we are done for today", "stop for now", or similar), **automatically update `SESSION_NOTES.md`** before ending your turn with:
   - Updated **Last Updated** date.
   - A concise summary of everything implemented, fixed, or tested in the current session (referencing exact file paths, scripts, assets, and verification results).
   - Updated **How to Resume** commands and **Next Steps** based on the latest state.
   - Preserve the **What This Project Is About** section and only document observed changes and verified results.
