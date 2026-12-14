# MCQ Grader

Scans ticked MCQ answer sheets and scores them against a saved key. Spec: `SPEC.md`.

## Get the APK
Actions tab → latest **Build APK** run → download **MCQ-Grader-apk**.
It is signed with Expo's debug key, which is fine for testing.

## Turn on scanning (Supabase)
1. `supabase secrets set ANTHROPIC_API_KEY=... APP_TOKEN=<any long random text>`
2. `supabase functions deploy read-sheet --no-verify-jwt`
3. In the app, Settings: enter the function URL and the same APP_TOKEN.

Key entry, manual answers, scoring and history work without this.

## Not done yet
PDF key import, sharing the score as an image, ask-about-a-question, Bengali labels toggle, haptics.
