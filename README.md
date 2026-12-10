# SE Exit Exam Practice

A static practice-test website for the Ethiopian BSc Software Engineering exit exam.

- 2,000 questions, 50 per test, 4 choices each
- Question and choice order is shuffled for every test
- No question repeats until the whole bank is used
- Course mix follows the Ministry of Education blueprint (Table 2)
- 90 minute timer, flag questions, score review, mobile layout
- Scores are saved in the browser cache. No account and no server.

## Run it on your computer

Open `index.html` in a browser, or run a local server:

```sh
python3 -m http.server 8000
```

Then open http://127.0.0.1:8000/

## Publish it with GitHub Pages

1. Make a new empty repository on GitHub, for example `se-exit-exam`.
2. In this folder, run:

   ```sh
   git remote add origin https://github.com/<your-user>/<your-repo>.git
   git push -u origin main
   ```

3. On GitHub open Settings -> Pages.
4. Under "Build and deployment", set Source to "Deploy from a branch".
5. Pick branch `main` and folder `/ (root)`, then Save.
6. After a minute the site is at `https://<your-user>.github.io/<your-repo>/`.

The file `.nojekyll` stops GitHub from running Jekyll on the files.

## Files

| File | What it does |
| --- | --- |
| `index.html` | The three screens: home, exam, result |
| `css/styles.css` | All styles, including the phone layout |
| `js/app.js` | Test building, timer, flags, scoring, cache |
| `js/questions.js` | The 2,000 question bank |
