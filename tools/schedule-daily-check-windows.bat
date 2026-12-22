@echo off
rem Runs the Venu.Finds link check every day at 10:00 while you're signed in to this computer.
rem To stop it later, run:  schtasks /Delete /TN "Venu.Finds link check" /F
schtasks /Create /F /SC DAILY /ST 10:00 /TN "Venu.Finds link check" /TR "\"%~dp0check-links-windows.bat\" /auto"
if %errorlevel%==0 (
  echo.
  echo Done. The link check will run every day at 10:00. Open admin.html to see what it finds.
) else (
  echo.
  echo Windows didn't accept the schedule. You can still double-click check-links-windows.bat any time.
)
echo.
pause
