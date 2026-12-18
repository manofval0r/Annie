# Hand-over to the build session: input bar and test

The design is finished. The build session does everything from here; the owner tests.

## Reference
- `input-bar-spec.md`: the rules and what every tag must do
- `commands.json`: commands, tags, families, preview wording, aliases
- `design/showcase/src/cmd.js` and `cmd.css`: the reference behaviour (app and web mockup artifacts show it)
- `ui-rules.md`: corners and padding

## To do
1. Make the merged web and Android input bars match this design (they still have the old sets).
2. Make every tag work, enforced in code; add /focus, /pause, /undo, /look.
3. **No backgrounds behind icons** in either menu (also in the code already merged: the icon tiles in `FloatingComposer.tsx` and `InputMenu.kt`).

## Testing
**Do not use an emulator.** The owner will connect their phone when it is ready to test; say when it is.
