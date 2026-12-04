#!/bin/sh
# Pruebas de funciones locales: Anime y su integración visual.
cd "$(dirname "$0")/.." || exit 1
node --test tests/anime/anime.unit.test.js || exit 1
node tests/anime/anime.playwright.js "$@"
