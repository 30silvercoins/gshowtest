# Daniel Inc. — low-poly 3D GitHub desk

A three.js desk scene: a closed ASUS ROG Zephyrus laptop, an RGB mouse (Kreo Hawk), a toy car (drag it), a wall pipe lamp covered in sticky notes, and one book per GitHub repository.
Drag to orbit. Click the laptop and two hands open it. Click the TOP SECRET file for a live dossier of your GitHub profile (stats, activity chart, languages; it rechecks GitHub every few minutes). Click a book to open it (description inside). If the repo has a deployed website (the "Website" field on GitHub), a sticky note with the link sits on the page: click it and the hands type the address into the laptop and the site loads on its screen. The big red button changes the theme. Click the wall lamp to dim the lights, again to switch them off, again to turn them back on. Esc goes back.
Everything loads live from the GitHub API, so new repositories appear when you refresh.

## Run it (Windows PowerShell)
Modules need a web server, so do not double-click index.html:
```
cd daniel-inc-site
python -m http.server 8000
```
Open http://localhost:8000 (needs internet, three.js loads from the jsDelivr CDN).

## Put it online
```
git init
git add .
git commit -m "Daniel Inc. 3D site"
git branch -M main
git remote add origin https://github.com/danieltheparasite/daniel-inc-site.git
git push -u origin main
```
Then import the repo in Vercel (Framework preset: Other, no build command).

## Notes
- `?q=high` or `?q=low` forces the graphics quality.
- To show a repo's site on the CRT, set its Website field on GitHub. Sites that forbid embedding (X-Frame-Options) show blank; use the "Open site in new tab" button.
- The big red button cycles five themes (room, desk, lamp light and sticky-note color).
- Different account? Change `const U` at the top of `js/app.js`.

## Optional: stop GitHub rate limits (recommended on shared Wi-Fi)
GitHub lets each IP address make 60 anonymous requests per hour, and shared networks (campus, hostel) use that up. The `api/gh.js` function fixes it:
1. GitHub, Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token. Resource owner: you, Repository access: Public repositories (read-only). No extra permissions. Copy the token.
2. Vercel, your project, Settings, Environment Variables, add `GITHUB_TOKEN` with that token, then Redeploy.
Without the token the function still works but the site falls back to the direct requests above.

## Live updates
The site checks GitHub every few minutes (and when you return to the tab). It shows toasts, a "Live updates" list under the Projects button, and a live feed inside the dossier for: new, deleted/private, renamed and archived repos, website/description/language changes, stars, forks, pushes, and profile bio/name/follower changes. It also compares with what it saw on your last visit. GitHub has no push channel for static sites, and its own activity feed can lag by minutes; repository changes themselves appear within about 20 seconds.

## Asset credits
- Car: "Car Concept" by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, CC BY 4.0, from Khronos glTF Sample Assets (simplified, textures resized).
- Desk wood textures: hardwood2 maps from the three.js examples (MIT repository).
