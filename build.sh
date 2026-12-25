#!/bin/zsh
# Builds Hexstead.app from app/ and mac/. Needs only Apple's command line tools.
set -e
cd "${0:h}"; T=$(mktemp -d); A="$T/Hexstead.app/Contents"; mkdir -p "$A/MacOS" "$A/Resources/app" "$T/i.iconset"
swiftc -O mac/main.swift -o "$A/MacOS/Hexstead"
swiftc mac/icon.swift -o "$T/icon"; "$T/icon" "$T/i.iconset"; iconutil -c icns "$T/i.iconset" -o "$A/Resources/icon.icns"
cp app/*.(js|css|html) "$A/Resources/app/"
cat > "$A/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleName</key><string>Hexstead</string><key>CFBundleIdentifier</key><string>local.hexstead.app</string><key>CFBundleExecutable</key><string>Hexstead</string><key>CFBundleIconFile</key><string>icon</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>1.0</string><key>CFBundleVersion</key><string>1</string><key>LSMinimumSystemVersion</key><string>12.0</string><key>NSHighResolutionCapable</key><true/><key>LSApplicationCategoryType</key><string>public.app-category.board-games</string></dict></plist>
P
xattr -cr "$T/Hexstead.app"; codesign --force -s - "$T/Hexstead.app"
python3 tools/build-windows.py
rm -rf Hexstead.app; ditto "$T/Hexstead.app" Hexstead.app; rm -rf "$T"; echo "Built $PWD/Hexstead.app"
