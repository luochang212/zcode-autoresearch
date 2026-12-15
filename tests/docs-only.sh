#!/bin/sh
set -eu
check=$PWD/scripts/docs-only.sh
repo=$(mktemp -d)
trap 'node -e "require(\"node:fs\").rmSync(process.argv[1], {recursive:true})" "$repo"' EXIT
(
  cd "$repo"
  git init -q
  git config user.name test
  git config user.email test@example.invalid
  mkdir -p docs/nested assets plugin
  touch source.ts
  git add .
  git commit -qm base
  touch README.md README_CN.md docs/nested/page.md docs/page.md assets/banner.webp assets/icon.svg
  git add .
  git commit -qm docs
  sh "$check" HEAD~1 HEAD
  git mv source.ts docs/moved.md
  git commit -qm rename
  if sh "$check" HEAD~1 HEAD; then exit 1; fi
  touch plugin/SKILL.md
  git add .
  git commit -qm plugin
  if sh "$check" HEAD~1 HEAD; then exit 1; fi
  if sh "$check" HEAD~3 HEAD; then exit 1; fi
  if sh "$check" missing-base HEAD; then exit 1; fi
  if sh "$check" '' HEAD; then exit 1; fi
)
