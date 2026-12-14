# MCQ Grader: NCTB Class 9–10 (Android app)

Give this file to Claude Code as `SPEC.md` and say: "Read SPEC.md and build the app, following the build order."

## 1. What it is

A phone app for a Class 9–10 student in Bangladesh. The student:

1. Saves an **answer key** once per exam, from guide-book solutions (typed, pasted, or scanned from a CamScanner PDF/photo).
2. Solves an exam on a paper MCQ/OMR sheet, marking answers with **ticks** (not filled circles).
3. **Scans the sheet** with the camera.
4. Gets a **result page** in the style of the Udvash-Unmesh app: marks at the top, analysis report, filters, and a per-question review showing where they are wrong.

Claude (vision) only **reads the ticks**. Plain code does the **matching and scoring**, so a score is always reproducible.

## 2. Platform and stack

- **Expo (React Native + TypeScript)**, Android first. Build an APK with EAS Build (`eas build -p android --profile preview`).
- Local storage: `expo-sqlite` (exams, keys, attempts). No login in v1.
- Camera: `expo-camera` or `expo-image-picker`. PDF/image import: `expo-document-picker`.
- Image prep: `expo-image-manipulator` (resize longest side to about 1800 px, JPEG 0.85, auto-rotate).
- **Claude is called through a small backend, never directly from the app.** The API key must not ship inside the APK. Use a Supabase Edge Function (or any serverless function) `read-sheet` that holds `ANTHROPIC_API_KEY`, receives images, calls the Messages API, and returns JSON. Add per-device rate limiting.
- Model: `claude-sonnet-5-5` (vision). Use a stronger model only for retry on low confidence.
- Dark theme by default, with light theme following the system. Font stack must render Bengali (Noto Sans Bengali).

## 3. Screens (Udvash-style)

### 3.1 Home (Dashboard)
- 2-column grid of rounded dark tiles with icons: **New Exam**, **My Exams**, **Scan Sheet**, **Performance**, **Settings**.
- Bottom nav: Dashboard · Exams · Performance · Settings.

### 3.2 New / Edit Exam
- Fields: title (e.g. "ICT MCQ Exam-01"), subtitle (e.g. "SSC Model Test 2027"), subject, total questions, optional marks per question (default 1).
- **Answer key input**, three ways:
  1. Paste/type text.
  2. Import a PDF or photo → Claude extracts the key (section 5.2).
  3. Manual grid: tap A/B/C/D per question number.
- Always show a **key preview grid** (Q1–Qn with the letter) so the student can fix mistakes before saving.

### 3.3 Scan Sheet
- Pick an exam. Capture one or more photos (a sheet may have two parts) or choose from gallery.
- Show thumbnails and a tip: "Keep the sheet flat, well lit, all question numbers visible."
- Button **Match with key** shows a loading state and calls `read-sheet`.

### 3.4 Result page (match the reference recordings)
Top to bottom:
1. Exam title (bold, centered) and subtitle.
2. **Score card:** big green `49/50`, label `MARKS OBTAINED`, divider. Show a date. (Position and highest marks are shown only if later added, see section 9.)
3. **Analysis Report** (green heading) with 4 tiles in a 2×2 grid:
   - Correct (green check icon, count)
   - Incorrect (red cross icon, count)
   - Skipped (cyan skip icon, count)
   - Accuracy (green target icon, `correct / total` as %)
4. **Filter row** of 3 checkboxes: Correct · Incorrect · Skipped. None checked = show all.
5. **Question cards**, one per question:
   - Left chip "Question N", right status text (green Correct / red Incorrect / orange Skipped / yellow "Check photo").
   - Four option rows A–D, each a circle with the letter. The student's pick is filled (grey if correct, red if wrong). The correct option has a green outline and "Correct ✓".
   - **Tap any option to correct a misread.** The score and tiles update immediately.
6. Buttons: **Save attempt**, **Re-scan**, **Share result** (image of the score card).

### 3.5 My Exams / History
- List of exams, each with its attempts (date, score, accuracy). Tap to reopen the result page.

### 3.6 Performance
- Line chart of score % across attempts per subject. Weak questions list (questions missed in 2 or more attempts).

## 4. Data model (SQLite)

```
exams(id, title, subtitle, subject, total_q, marks_per_q, created_at)
keys(exam_id, q, answer)               -- answer in 'A'|'B'|'C'|'D'
attempts(id, exam_id, taken_at, score, correct, incorrect, skipped)
attempt_answers(attempt_id, q, picked, unclear)  -- picked 'A'..'D' or NULL
```

## 5. Claude integration

### 5.1 Reading a solved sheet (`read-sheet`)
Request: images (base64 JPEG), `total_q`. System/user prompt:

> You are reading a student's MCQ answer sheet from the photo(s) (Bangladesh NCTB Class 9–10 exam style). The student marked answers with a TICK or check mark (not a filled circle) next to or inside the chosen option. Options are labelled A/B/C/D or ক/খ/গ/ঘ (ক=A, খ=B, গ=C, ঘ=D) or 1/2/3/4. Read carefully by question number. The sheet has questions 1 to {N}. For each question return the single option letter ticked, as A, B, C or D. If no option is ticked return null. If more than one option is ticked or you cannot tell, return null and list the question number in "unclear". Do not guess and do not try to solve the questions. Return ONLY JSON: {"answers":{"1":"B","2":null},"unclear":[3,7]}

Rules:
- Validate and parse the JSON; strip stray code fences; reject letters outside A–D.
- If more than about 15% of questions are `unclear`, tell the user to retake the photo (better light, flatter, closer).
- Never let Claude do the scoring.

### 5.2 Extracting the key from a PDF/photo (`read-key`)
Same function style. Prompt: "This page is an answer key from a guide book. Return ONLY JSON {"key":{"1":"B","2":"C"}} with letters A–D (ক=A, খ=B, গ=C, ঘ=D). If a number has no clear answer, omit it." Always show the preview grid for the student to confirm. Never trust the extraction blindly.

### 5.3 Optional "Ask about this question"
A button on each wrong question opens a short chat with Claude. Input: question number, the student's typed or photographed question text, their answer, and the key answer. Claude explains why the key answer is right. If the key and the explanation disagree, Claude says so, so the student can check the guide book (guide keys sometimes contain errors).

## 6. Scoring logic (plain code, unit tested)

```ts
status(q) = picked==null ? 'skipped' : picked===key[q] ? 'correct' : 'incorrect'
score = correct * marks_per_q
accuracy = round(correct / total_q * 100)
```
- `unclear` questions count as skipped until the student taps an option.
- No negative marking in v1 (add a per-exam toggle later).
- Bengali digits (০–৯) and letters (ক খ গ ঘ) are normalised before parsing keys.

## 7. Key text parser
Accept `1-B 2-C`, `1.ক 2.খ`, `১. ক`, `1 a, 2 b`, and `1-3` (digit answers 1–4 map to A–D). Regex idea: `(\d{1,3})\s*[.\-:)=]?\s*\(?\s*([A-Da-dকখগঘ]|[1-4](?!\d))\s*\)?` after converting Bengali digits.

## 8. Edge cases
- Two photos of one sheet: send all images in one request; merge answers.
- Blurry or skewed photo: show "Retake" guidance, never a wrong score silently.
- Key has fewer or more questions than the exam: warn before saving.
- Offline: key entry and history work offline. Scanning needs internet; show a clear message.
- Privacy: images are sent only to the `read-sheet` function and are not stored on the server.

## 9. Not in v1 (explain in UI where relevant)
- **Position / highest marks** need many students' results in a shared database. Possible later with accounts and a leaderboard per exam code.
- Question text and solution explanations: only if the student scans or pastes them (5.3).

## 10. Build order for Claude Code
1. Scaffold Expo + TypeScript, navigation, dark/light theme, Bengali-capable font.
2. SQLite schema and the key parser with unit tests.
3. Scoring module with unit tests (include Bengali input and unclear cases).
4. Exam create/edit screen with key preview grid.
5. Result page UI from section 3.4 using hard-coded sample data.
6. Backend `read-sheet` and `read-key` functions; call from the app.
7. Camera capture, image prep, loading and error states.
8. History, Performance, Share result.
9. Polish: Bengali labels toggle, haptics, empty states.
10. EAS build for an Android APK and test on a real phone with 5 real sheets.

## 11. Acceptance tests
- Pasting `1-B 2-C … 50-D` saves 50 answers and shows the grid.
- A clear sheet photo with 50 ticks returns 50 answers, with at most 2 unclear.
- Score card shows `X/50`, and the tiles' numbers sum to 50.
- Tapping an option on a card changes the score at once and survives Save attempt.
- Filters show exactly the matching questions.
- The API key appears nowhere in the APK or app bundle.
