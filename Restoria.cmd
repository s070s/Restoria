@echo off
rem Double-click to start the Restoria editor (plan 39, task 7). The work is done by scripts\launch-editor.ps1;
rem this file only starts it without leaving a black window open, and asks once about a Desktop icon.
start "" powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0scripts\launch-editor.ps1" -OfferShortcut
