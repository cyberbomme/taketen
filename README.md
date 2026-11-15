# Take Ten

Zahlenspiel im Browser: Paare streichen, die gleich sind oder zusammen 10 ergeben.

**Spielen:** https://cyberbomme.github.io/taketen/ – am iPhone über Teilen → „Zum Home-Bildschirm“, danach läuft es auch offline.

Rein statisch (HTML, CSS, JavaScript), kein Server, keine Anmeldung. Spielstand und Bestzeit liegen nur im Browser (`localStorage`).

## Regeln

- Start: 1–9, dann 11–19 als einzelne Ziffern, neun Zahlen je Zeile.
- Ein Paar darf weg, wenn beide Zahlen gleich sind oder zusammen 10 ergeben und sie in Leserichtung direkt aufeinander folgen
  (auch über das Zeilenende) oder in derselben Spalte direkt untereinander stehen. Gestrichene Zahlen dazwischen zählen nicht.
- Volle gestrichene Zeilen verschwinden. Geht nichts mehr, hängt „Ergänzen“ die übrigen Zahlen hinten an.

## Neue Version

`VERSION` in `sw.js` erhöhen und die `?v=` von `app.js`/`app.css` in `index.html`, `sw.js` (`APP`) und `app.js` (`DATEIEN`)
gleich hochzählen. Nach dem Push stellt GitHub Pages die Seite in ein bis zwei Minuten bereit; der Service Worker tauscht
den Offline-Speicher beim nächsten Öffnen aus.
