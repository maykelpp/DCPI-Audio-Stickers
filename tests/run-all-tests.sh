#!/bin/sh
# Todas las pruebas del proyecto. Requiere Node 18+; las de interfaz requieren además Playwright + Chromium.
cd "$(dirname "$0")/.." || exit 1
node --test tests/dcpi/dcpi.unit.test.js tests/dcpi/dcpi.integration.test.js tests/anime/anime.unit.test.js || exit 1
node tests/dcpi/ui.playwright.js || exit 1
ANIME_FONDO=fem-sakura node tests/dcpi/ui.playwright.js || exit 1   # las mismas pruebas con un fondo anime activo
node tests/anime/anime.playwright.js "$@"
