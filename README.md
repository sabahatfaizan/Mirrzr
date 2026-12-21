# MCQ Grader

MCQ Grader reads a student's marked MCQ answer sheet, lets the student verify every selection, and calculates the score locally against the shared paper library.

## Students

1. On first launch, choose SSC or HSC. Change the level later in Settings.
2. Open **Scan a paper**, find the paper by code or heading, and confirm the match.
3. Photograph or import the marked answer sheet. The AI reads the ticks twice in different ways; only answers both readings agree on are accepted automatically.
4. Review every answer, correct uncertain selections, and calculate the score. Marks are calculated by plain app code.

Students do not enter answer keys or configure an AI provider.

## Owner and trusted helpers

1. Deploy the Cloudflare Worker by following [server/README.md](server/README.md).
2. Add the Gemini key as the Worker secret `GEMINI_KEY` and set a private `ADMIN_TOKEN`.
3. Put the deployed Worker URL in `src/config.ts` as `SERVER`, then build and publish a new APK.
4. Turn on **Creator tools** in Settings. Open Creator tools, enter the admin passcode once, and upload a PDF or photo of answer grids.
5. Review every extracted paper, edit its metadata and answer cells, fix missing answers, then approve. The shared library is updated for all students.
6. In the Papers list, Creator mode plus a saved admin passcode reveals a delete control for each shared paper.

Until `SERVER` is set, the app retains the old direct-provider fallback for the owner's phone. The key is kept in Android secure storage; students without a configured server or key receive a clear setup message.

## Paper library and scoring

The app bundles `library/library.json` as an offline seed. When `SERVER` is configured, phones refresh from the Worker; otherwise they refresh from the GitHub raw library file. The latest downloaded copy is cached in SQLite for offline use.

The AI only reads the sheet. It does not calculate marks. The score is calculated by `src/score.ts`.

## Build and tests

- Run tests: `npm test`
- Typecheck: `npm run typecheck`
- APK: GitHub Actions → latest **Build APK** run → **MCQ-Grader-apk** artifact. The workflow also publishes the signed APK to the `latest-apk` release.

The Worker has independent fake-KV and stubbed-fetch tests in `test/worker.test.ts`. The passcode check endpoint is `GET /admin/check`.
