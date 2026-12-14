# purpledan portfolio

This static site showcases three Roblox and web projects. Serve the repository root over HTTP to preview it locally. GitHub Pages can serve the checked-in files directly.

## Layout and content

- `index.html` contains the intro, About, selected work and contact sections. The circular work link jumps directly to the projects. `work.html` has the full index. Both pages link directly to the case studies in `projects/` and support `?category=roblox` and `?category=web`.
- `style.css` sets the typography, navigation, project pages and footer. `portfolio.css` styles the opening, hero, work lists, project drawer and contact section. Inter and Albert Sans are local.
- `script.js` handles filtering, case studies, copying contact details and video galleries. Project links open a native dialog when supported. Each dialog includes the demo, a technical summary, the live project and a link to the full page.
- The work lists, next-project links and project share cards use the original `assets/images/*-preview.png` screenshots. Each image has its own HTML width and height (currently 1200 × 630). CSS scales the width and lets the height follow the original proportions.
- The JPG posters in `assets/images/` are stills from the full demos in `assets/videos/`. Chapter buttons use `data-time` in seconds. The wiki gallery supports swiping, arrow keys and previous and next buttons.

To add a project, copy `projects/_template.html`, update both lists and add an entry with your role and demo details to `cases` in `script.js`. Use the same key for `data-project`, the case entry and the JPG poster filename. Update the screenshot path and dimensions in both lists, the next-project link and the sharing metadata.

## Motion and builds

The homepage shows a percentage while fonts and the first images load, then plays the greeting and headline reveal over 3.2 seconds. The timing comes from the `.opening` properties in `portfolio.css`. Scrolling stays locked until the headline settles. Press Escape or use the keyboard's Skip intro button to leave early.

Refreshing returns to the top of the current page, clears the section fragment and keeps the selected work filter. A homepage refresh replays the opening unless reduced motion is enabled. Direct section links and Back or Forward navigation bypass the opening and retain normal browser positioning.

`src/site-motion.js` drives Lenis, text motion, pointer feedback and the scene in `src/hero-atmosphere.js` from one animation loop. The project screenshots stay still within their links. Vertical wheel input stays with Lenis across video boundaries. Touch scrolling stays native.

The original demos play in the project drawers and on the individual pages. The Admin Command Line page keeps the original `projects/war-of-the-worlds.html` address. Project links, native video controls and the email link work without JavaScript.

Run `npm ci` once, then `npm run build` after editing motion sources. Include `assets/js/site-motion.js` and `assets/js/site-motion.css` with the source changes. The other HTML, CSS and JavaScript files need no build step.
