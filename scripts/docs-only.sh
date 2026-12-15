#!/bin/sh
# Exit zero only for a known documentation-only diff. Disable rename detection
# so moving a source file into docs still counts as deleting source code.
[ -n "$1" ] && [ -n "$2" ] || exit 1
git cat-file -e "$1^{commit}" 2>/dev/null || exit 1
git cat-file -e "$2^{commit}" 2>/dev/null || exit 1
git diff --quiet --no-renames "$1" "$2" -- . \
  ':(exclude)README.md' ':(exclude)README_CN.md' \
  ':(exclude,glob)docs/**/*.md' \
  ':(exclude,glob)assets/*.svg' ':(exclude,glob)assets/*.webp' \
  ':(exclude,glob)assets/*.png' ':(exclude,glob)assets/*.jpg'
