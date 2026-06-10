#!/bin/bash
cd "$(dirname "$0")"

if [ -d "dist/mac-arm64/Raven PDF.app" ]; then
  open "dist/mac-arm64/Raven PDF.app"
elif [ -d "dist/mac/Raven PDF.app" ]; then
  open "dist/mac/Raven PDF.app"
else
  echo "App not built yet. Installing and starting..."
  npm install
  npm start
fi
