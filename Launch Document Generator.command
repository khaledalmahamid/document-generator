#!/bin/bash
cd "$(dirname "$0")"

if [ -d "dist/mac-arm64/Document Generator.app" ]; then
  open "dist/mac-arm64/Document Generator.app"
else
  echo "App not built yet. Installing and starting..."
  npm install
  npm start
fi
