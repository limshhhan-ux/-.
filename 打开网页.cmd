@echo off
setlocal
if exist "E:\node.exe" (
  "E:\node.exe" "%~dp0scripts\open-preview.mjs" %*
) else (
  node.exe "%~dp0scripts\open-preview.mjs" %*
)
set "previewExit=%errorlevel%"
if not "%previewExit%"=="0" pause
exit /b %previewExit%
