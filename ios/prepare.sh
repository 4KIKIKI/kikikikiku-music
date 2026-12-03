#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p Assets.xcassets/AppIcon.appiconset
sips -z 1024 1024 ../icon-v18-512.png --out Assets.xcassets/AppIcon.appiconset/AppIcon.png >/dev/null
xcodegen generate --spec project.yml
echo "Open ios/KikikiKuMusic.xcodeproj in Xcode."
