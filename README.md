# Patent class finder

Type a keyword, get the patent classes, copy a ready search query. Free, with no AI, account or key.

- **Keyword to class:** searches 254,314 official CPC classes, with hand-picked starting classes for 98 medical-device topics.
- **Queries:** choose the database from a list and copy its query: PatSnap, Orbit, Derwent Innovation, PatSeer, Google Patents, Espacenet, The Lens, PATENTSCOPE, USPTO and InPASS.
- **Excel:** downloads the classes, queries and search details as an .xlsx file.
- **Saved searches:** kept in your browser. Use Back up to keep a file or move to another computer.

## Put it online with GitHub Pages

1. The repository must be public: **Settings > General > Danger Zone > Change visibility**.
2. Open **Settings > Pages**. Under **Branch**, choose `main` and `/ (root)`, then **Save**.
3. After a minute or two the page is live at https://prajapatiabhishek.github.io/patent-class-finder/

It also works without GitHub: download the files and open `index.html`.

## Update the class list

GitHub checks the official CPC site once a month and saves the new list if anything changed. To run it now, open the **Actions** tab, choose **Update classes**, then **Run workflow**. If the official files look wrong or incomplete, it stops and keeps the old list.

GitHub pauses scheduled jobs in repositories with no activity for 60 days. The Actions tab then shows a button to switch it back on.

To do it by hand, run `python scripts/build_data.py`.

## Change the hand-picked topics

Edit `scripts/topics.txt`. Each line has a topic, its search words and its classes. Then run the update above.

## Add another database

Add an entry to the `DB` list in `engine.js`. Each entry says how that site writes words and classes. After changing `engine.js` or `app.js`, raise the number after `?v=` for both in `index.html`, so browsers load the new copy.

## Good to know

- Hand-picked classes are a starting guide, not an official or complete list. Check the official definition before relying on one.
- A public repository can be seen by anyone. Do not add confidential topics, unfiled ideas or PatSnap exports.
- Saved searches are never uploaded.

## Sources

CPC scheme and CPC-to-IPC concordance: EPO and USPTO, https://www.cooperativepatentclassification.org, version 2026.08.

The data files are built from the official downloads by `scripts/build_data.py`.
