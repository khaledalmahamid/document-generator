#!/bin/zsh
cd "$(dirname "$0")"
if [[ -d "dist/mac-arm64/Document Studio.app" ]]; then
  open "dist/mac-arm64/Document Studio.app"
elif [[ -d "dist/mac/Document Studio.app" ]]; then
  open "dist/mac/Document Studio.app"
else
  echo "Document Studio has not been built yet. Run: npm run build:dir"
  read -r "?Press Return to close..."
fi
