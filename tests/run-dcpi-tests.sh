#!/bin/sh
# Pruebas de DCPI SERVER. Requiere Node 18+ (las dos primeras) y Playwright + Chromium (la de interfaz).
cd "$(dirname "$0")/.." || exit 1
node --test tests/dcpi/dcpi.unit.test.js tests/dcpi/dcpi.integration.test.js || exit 1
node tests/dcpi/ui.playwright.js "$@"
