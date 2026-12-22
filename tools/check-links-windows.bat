@echo off
rem Venu.Finds link check: opens every product link and saves the results for admin.html.
rem Needs Python 3 from python.org (tick "Add python.exe to PATH" when installing).
cd /d "%~dp0"
set AUTO=
if /i "%~1"=="/auto" set AUTO=1
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 check_links.py
) else (
  python check_links.py
)
if errorlevel 9009 echo Python 3 is needed for the link check. Get it free from https://www.python.org/downloads/
if not defined AUTO (
  echo.
  pause
)
