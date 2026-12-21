# MCQ Grader

1. First launch: choose your level (SSC or HSC). Change it later in Settings.
2. The app owner sets up the AI provider and key under Settings → Creator tools. Students do not need to configure AI. Google Gemini has a free tier (key at aistudio.google.com/apikey, no card). OpenAI and Anthropic are paid per scan. Keys stay in encrypted storage on the phone.
3. Scan Paper: type the paper's code, or scan the paper and the app finds it. The answers come from the paper library, so students never enter or scan answer keys.
4. The ticks are read twice in two different ways. Only answers both readings agree on are kept; the rest are marked for you to confirm. Then you get the marks.

The owner adds papers in `library/library.json` (see `library/README.md`). Phones download changes by themselves.

The AI only reads the file and the paper. The marks are calculated by plain code.

APK: Actions tab → latest **Build APK** run → **MCQ-Grader-apk**.

`SPEC.md` is the original brief. The app now differs: no manual answer entry, and no backend server.
