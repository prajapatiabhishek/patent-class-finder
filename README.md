# Patent class finder

Type a keyword, get the patent classes, copy a ready search query. Free, with no AI, account or key.

- **Keyword to class:** searches 254,314 official CPC classes, with hand-picked starting classes for 98 medical-device topics.
- **Queries:** builds a search for PatSnap, Google Patents and Espacenet, and lists the IPC codes for InPASS.
- **Excel:** downloads the classes, queries and search details as an .xlsx file.
- **Saved searches:** kept in your browser. Use Back up to keep a file or move to another computer.

## Put it online with GitHub Pages

1. On GitHub, choose **New repository**. Name it `patent-class-finder`, set it to **Public**, and create it.
2. Choose **uploading an existing file**. Drag in everything from inside this folder, including `data` and `scripts`. Then choose **Commit changes**.
3. Open **Settings > Pages**. Under **Branch**, choose `main` and `/ (root)`, then **Save**.
4. After a minute or two the page is live at `https://YOUR-NAME.github.io/patent-class-finder/`.

It also works without GitHub: open `index.html` on your computer.

## Update the class list

CPC changes several times a year. To refresh it automatically:

1. Check that the repository contains `.github/workflows/update-classes.yml`. Some computers hide folders that start with a dot, so it may not have uploaded. If it is missing, choose **Add file > Create new file**, type that path as the name, and paste in the file's text.
2. Open the **Actions** tab, choose **Update classes**, then **Run workflow**.

It then checks monthly. If the official files look wrong or incomplete, it stops and keeps the old list. GitHub pauses scheduled jobs in repositories with no activity for 60 days; the Actions tab shows a button to switch it back on.

To do it by hand, run `python scripts/build_data.py`.

## Change the hand-picked topics

Edit `scripts/topics.txt`. Each line has a topic, its search words and its classes. Then run the update above.

## Good to know

- Hand-picked classes are a starting guide, not an official or complete list. Check the official definition before relying on one.
- A public repository can be seen by anyone. Do not add confidential topics, unfiled ideas or PatSnap exports.
- Saved searches are never uploaded.

## Sources

CPC scheme and CPC-to-IPC concordance: EPO and USPTO, https://www.cooperativepatentclassification.org, version 2026.08.
The first copy of the data was taken from public GitHub copies of those files (cianhammo/cpc-atlas and hameduddin/benchwork-cpc-to-ipc). The update script reads the official site directly.
