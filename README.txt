Venu.Finds website
==================

FILES
  index.html      Your website
  admin.html      Your admin panel (keep it on your computer)
  data.js         All products, categories, profile and settings
  link-report.js  Results of the last link check (the admin reads it)
  assets/         Styles, scripts and icons
  images/         Photos: your profile photo and the product photos you add
  tools/          The link check (see LINK CHECK below)

FIRST UPLOAD
  Upload index.html, data.js, assets/ and images/ to your website hosting.
  You don't need to upload admin.html, link-report.js, tools/ or this README.

MANAGE PRODUCTS
  1. Open admin.html from this folder in Chrome or Edge (double-click it).
  2. Add or edit products, categories and your profile. The preview on the
     right shows your page as you work, in light or dark mode.
     Your draft is saved in this browser automatically.
  3. Click "Download update". You get a .zip with data.js and any new photos.

ORDER
  Products are listed newest first: the product you added or changed most
  recently is at the top, on your website and in the admin.

NOTIFICATIONS
  The bell at the top of the admin shows what needs attention:
  - a product with no link, a link that isn't a web address, or a link with
    spaces or extra text in it
  - an Amazon link without your affiliate tag, or two products with the same link
  - product pages that didn't open in the last link check
  - products without a photo, and a reminder when links haven't been checked
  Click "Fix link" to open the product. "Ignore" hides a notice until that link
  changes. Recent activity lists what you added, changed, deleted or downloaded.

LINK CHECK (does each product page open?)
  Your browser can't open store pages in the background, so this check is a
  small program that runs on your computer. It needs Python 3, which is free
  from https://www.python.org/downloads/ (on Windows, tick "Add python.exe to PATH").
  1. Open the tools folder.
  2. Windows: double-click check-links-windows.bat
     Mac: double-click check-links-mac.command (the first time, right-click it,
     choose Open, then Open again).
  3. When it says it's done, refresh admin.html. Links that don't open show up
     under the bell.
  To run it every day by itself on Windows, double-click
  schedule-daily-check-windows.bat once.

PUT CHANGES LIVE
  1. Unzip the update into this folder (replace data.js, add the photos to images/).
  2. Upload data.js and the images folder to your website, into the folder
     that has index.html.
  3. Open your site and refresh the page.
