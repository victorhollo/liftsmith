#!/bin/sh
# Builds the app and publishes dist/ to the gh-pages branch, which GitHub Pages serves.
# Run from the project folder: sh tools/deploy.sh
set -e
cd "$(dirname "$0")/.."
npm run build
touch dist/.nojekyll
name=$(git config user.name); email=$(git config user.email)
origin=$(git remote get-url origin); head=$(git rev-parse --short HEAD)
cd dist
rm -rf .git
git init -q -b gh-pages
git add -A
git -c user.name="$name" -c user.email="$email" commit -q -m "Deploy $head" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -q -f "$origin" gh-pages
rm -rf .git
echo "Published $head"
