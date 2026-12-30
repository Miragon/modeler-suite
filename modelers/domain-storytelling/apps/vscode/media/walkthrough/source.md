# Open the source to the side

**Open Source to the Side** in the editor title of the story opens its EGN JSON next to it, and
**Open Diagram to the Side** in the title of the text editor does the reverse.

Every change on the canvas is one edit of the file, so Cmd/Ctrl+Z undoes it in either editor.
While the text is not a story egon.io could open, the canvas keeps the last valid state, read-only,
and the Problems view says what to fix. A warning there names what the canvas leaves out, such as an
activity whose actor the file does not have: the next change on the canvas removes it from the file.
