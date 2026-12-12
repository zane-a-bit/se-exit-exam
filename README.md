# SE Exit Exam Practice

A static practice-test website for the Ethiopian BSc Software Engineering exit exam.

- 2,000 questions, 50 per test, 4 choices each
- Question and choice order is shuffled for every test
- No question repeats until the whole bank is used
- Course mix follows the Ministry of Education blueprint (Table 2)
- 90 minute timer, flag questions, score review, mobile layout
- Light and dark theme, with a switch in the header. The first visit follows the
  theme of your device, and your choice is saved.
- A question you get right stays out of the pool until the bank is used up. A
  question you get wrong, or skip, goes back into the pool, so a later test can
  ask it again. The review marks each card Right or Wrong with a coloured bar.
- Scores are saved in the browser cache. No account and no server.


## Files

| File | What it does |
| --- | --- |
| `index.html` | The three screens: home, exam, result |
| `css/styles.css` | All styles, including the phone layout |
| `js/app.js` | Test building, timer, flags, scoring, cache |
| `js/questions.js` | The 2,000 question bank |
