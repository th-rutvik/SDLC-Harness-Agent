# Examples

Synthetic inputs for trying SprintForge and for the harness evals. All companies, people and data are fictional.

| File                              | Intake path                        | Used by                                           |
| --------------------------------- | ---------------------------------- | ------------------------------------------------- |
| `online-store-prd.pdf`            | A: requirement document (PDF)      | Phase 2/4/5 checks, golden project "online store" |
| `admin-dashboard-brief.docx`      | A: requirement document (DOCX)     | Phase 4 checks, golden project "admin dashboard"  |
| `team-wiki-brief.md`              | A: requirement document (Markdown) | Phase 2/4 checks                                  |
| `event-booking-requirements.xlsx` | A: requirement spreadsheet         | Phase 4 checks                                    |
| `event-booking-kickoff.pptx`      | A: kickoff slides                  | Phase 4 checks                                    |
| `whiteboard-note.png`             | A: scanned note (OCR)              | Phase 4 checks                                    |
| `ideas/todo-app.md`               | B: idea only                       | Phase 2 checks, golden project "todo app"         |
| `ideas/habit-tracker.md`          | B: idea only                       | Extra idea-path sample                            |

`scripts/generate-examples.py` regenerates the PDF, DOCX, XLSX, PPTX and PNG from the source text in this folder (`sources/`). Run it with `python3 examples/scripts/generate-examples.py`. It needs `reportlab`, `python-docx`, `openpyxl`, `python-pptx` and Pillow.

## Try the two intake paths in Claude Code

```text
/forge:start --doc examples/online-store-prd.pdf --mode checkpoint
/forge:start --idea "$(cat examples/ideas/todo-app.md)" --mode supervised
```

Run each one in an empty folder with the plugin loaded, for example `claude --plugin-dir /path/to/sprintforge`.
