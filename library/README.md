# Paper library

`library.json` holds every paper and its answers. You edit it; students never type answers in.

- Edit it on GitHub (open the file, pencil icon, **Commit changes**). Phones download the newest file when the app opens, or from **Settings → Paper library → Update now**. No new APK is needed.
- A check runs on every change and fails if a paper has a mistake (a wrong letter, a repeated code, a missing subject). The app also skips any broken paper instead of using it.

## One paper

```json
{
  "code": "SSC-DHK-24-BAN1",
  "level": "SSC",
  "board": "Dhaka Board",
  "school": "",
  "subject": "Bangla 1st Paper",
  "year": "2024",
  "title": "SSC Bangla 1st Paper 2024",
  "key": "BCDADBCADBCADBCADBCADBCADBCADB"
}
```

| Field | Notes |
| --- | --- |
| `code` | **Required, unique.** Letters and numbers. Case, spaces and dashes are ignored, so `ssc dhk 24 ban1` finds `SSC-DHK-24-BAN1`. Print or write this on the paper. |
| `level` | **Required.** `SSC` or `HSC`. Students see only the level they chose. |
| `subject` | **Required.** Use the same spelling every time (for example always `Bangla 1st Paper`). When a paper has no code, the app matches the printed heading to this. |
| `board`, `school`, `year`, `title` | Optional. `board` and `year` help match a printed heading. `title` defaults to level + subject + year. |
| `key` | **Required.** One letter per question, in order: `"BCDA…"`. Spaces and commas are allowed. Bengali ক খ গ ঘ also work. A list `["B","C"]` or an object `{"1":"B","2":"C"}` works too. Anything that is not A–D is an error. |
| `total` | Optional safety check. If you write it, it must equal the number of answers, so a missed or extra letter is caught. |

Put the papers in the `papers` list, separated by commas.

## How a student finds a paper

1. They type the code, or
2. they scan the first page and the app reads the code printed on it, or
3. if there is no code the app knows, it matches the printed heading (subject, board, year, school) to papers of their level and asks them to confirm, or
4. they browse the list for their level.

The code is only found by scanning if it is actually printed or written on the paper. Without a code, matching depends on the heading being readable.

## Adding many papers quickly

In **Settings** switch on **Creator tools**. On **Home → Creator** you can scan or paste keys from a guide book. **My Keys → Export as library entries** shares a file in this format. Check every answer against the book, set the right `level` and a real `code`, then paste the entries into `library.json`.
