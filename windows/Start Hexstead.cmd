@echo off
rem Opens Hexstead in its own window using Microsoft Edge, or else in your default browser.
start "" msedge --app="file:///%~dp0Hexstead.html" || start "" "%~dp0Hexstead.html"
