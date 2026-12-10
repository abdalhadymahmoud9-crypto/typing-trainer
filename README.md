# Typing Trainer (مدرّب الكتابة)

Live: https://abdalhadymahmoud9-crypto.github.io/typing-trainer/

Arabic and English typing practice that runs in the browser and works offline. Three parts: a timed speed test, 12 finger lessons that teach the physical keyboard, and a graded course from the home row to a final test and a certificate.

## What it does

**Speed test.** Pick Arabic or English, 30 or 60 seconds, type, press space to move to the next word. The word you are on stays in view. Each run is saved and you get a chart of your last 20 runs.

**Three speed figures, because one always lies about something.**

| Figure | How it is worked out | What it is for |
| --- | --- | --- |
| ك/د (كلمات صح بس) | only words typed completely right: `(correct chars + 1 space per word) / 5 / minutes` | strictest, reads low |
| سرعة بعد الغلطات | every character typed, spaces included, `/ 5 / minutes`, multiplied by character accuracy | the usual "net" speed |
| دقة الحروف | correct characters / characters typed | accuracy |

Plus **الثبات** (steadiness): how little your speed swings across your last three runs of the same language and length, 0-100, where 100 means every run landed on the same speed. It is only shown once there are three runs to compare.

Arabic diacritics (tashkeel), the superscript alef and tatweel are ignored when comparing, so you never have to type them.

**Mistakes per finger.** Every wrong keypress is recorded against the physical key that was pressed (`KeyboardEvent.code`), mapped to the finger that owns it, and shown as a row per finger with a count and a share. The button under it starts a drill built only from the keys of your two worst fingers: real words when the key set can spell any, otherwise short pseudo-words, so the weak finger does the work instead of the whole keyboard. Older runs that only stored the wrong character are mapped back to a finger through the layout, so the panel is not empty for existing users.

**Lessons.** 12 lessons, each adds two keys on top of the last: home row, G and H, then up the top row, down the bottom row, punctuation. Every step shows the character, the finger that owns it, and its place on a drawn keyboard, coloured per finger. The lesson judges the physical key, not the character, so you can train the Arabic layout on an English keyboard. Stars: 1 = 95% accuracy, 2 = 98% and 20 wpm, 3 = 99% and 30 wpm. Lessons unlock in order.

**Course.** Two tracks (Arabic, English), a warm-up and 7 stages, each with a practice step and a test, then a final test on a fresh text and a completion certificate you can download as an image. Stages 1-3 are graded on the physical key; from stage 4 on they are graded on the character, because Shift and hamza positions differ between systems. The course also has a quick review, a free drill, and a drill built from your weakest letters.

**Accounts (optional).** Sign in with Google and progress syncs to that account through Firestore, one document per app under `users/{uid}/apps/typing`, owner-only by rules. Devices merge instead of overwriting each other. Without signing in everything stays in the browser.

**Offline.** A service worker caches the page, its scripts, the icons and the manifest on first visit, so after that the app opens and works with no connection; runs are saved locally and sync when you are back. Firebase and font requests are never cached, so a stale cache can never sit between the account sync and the server. The page says so when it is running offline.

## Run and test

    python3 -m http.server      # then open http://localhost:8000
    npm test                    # Node 18+, no dependencies

93 tests, run by GitHub Actions on every push and pull request (`.github/workflows/test.yml`). They cover:

- `logic.test.js` - the scoring model, steadiness, per-finger mistakes, drill text, the layout and finger maps, lesson grading and progress, scroll keeping.
- `course*.test.js` - stage pacing, course content integrity (every text uses only the keys of its stage), progress records and certificates.
- `pwa.test.js` - every file the page loads exists and is precached, the cache is versioned, the manifest is valid and its icons exist, canonical and social URLs match where the app is deployed, every element id the scripts reach for exists in the page, and every script parses.
- `smoke.test.js` - boots the real page scripts against a small fake DOM and a fake clock, types a full run, and checks what gets saved, the finger panel, and that a finger drill does not touch lesson progress.

## Files

| File | What is in it |
| --- | --- |
| `logic.js` | scoring, steadiness, finger maps and drill text, lesson steps and grading. Pure functions, no DOM |
| `app.js` | speed test: words, timer, live speed, results, chart, finger panel |
| `lessons.js` | lesson list, drawn keyboard, drill mode |
| `course.js`, `coursecontent*.js`, `coursegen.js`, `coursestate.js`, `course-ui.js` | the course: scoring, texts, key order, progress and certificate |
| `appsync.js`, `merge.js`, `firebase-config.js` | optional Google sign-in and per-account sync |
| `sw.js`, `manifest.webmanifest`, `icon-192.png`, `icon-512.png` | offline cache, install metadata, icons |

## Limits

- The word lists are about 130 Arabic and 130 English common words, written for this project, so long runs repeat words.
- Mobile phone keyboards are not what the lessons train, and autocorrect changes what reaches the page; the course says so. Tested on desktop Chrome.
- The Arabic key order was checked against key-test.com and learntype.app (Arabic 101, unshifted characters only). Arabic diacritics and Arabic-Indic digits are not trained.
- The course pass marks (92-95% accuracy, 8-26 wpm for stages, 96% and 30 wpm for the final test) are this app's own choice, not an outside standard.
- The certificate is issued by the app itself, records completion and your result only, is not identity-checked, and lives in the browser so it can be edited.
- Keyboard layouts other than ANSI / Arabic 101 are not tested.

## Credits

Built with AI assistance.
