#!/bin/sh
# Venu.Finds link check: opens every product link and saves the results for admin.html.
cd "$(dirname "$0")" || exit 1
if command -v python3 >/dev/null 2>&1; then
  python3 check_links.py
else
  echo "Python 3 is needed for the link check. Get it free from https://www.python.org/downloads/"
fi
echo
printf "Press Return to close this window. "
read -r _
