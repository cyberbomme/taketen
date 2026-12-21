# Take Ten

Zahlenspiel im Browser: Paare streichen, die gleich sind oder zusammen 10 ergeben.

**Spielen:** https://cyberbomme.github.io/taketen/ – am iPhone über Teilen → „Zum Home-Bildschirm“, danach läuft es auch offline.

Rein statisch (HTML, CSS, JavaScript), kein Server, keine Anmeldung. Spielstand, Bestzeit und Einstellungen (Darstellung, Sprache, Zusatzregeln) liegen nur im Browser (`localStorage`).
Texte auf Deutsch, Englisch und Spanisch stehen in `texte.js`.

## Regeln

- Start: 1–9, dann 11–19 als einzelne Ziffern, neun Zahlen je Zeile.
- Ein Paar darf weg, wenn beide Zahlen gleich sind oder zusammen 10 ergeben und sie in Leserichtung direkt aufeinander folgen
  (auch über das Zeilenende) oder in derselben Spalte direkt untereinander stehen. Gestrichene Zahlen dazwischen zählen nicht.
- Volle gestrichene Zeilen verschwinden. Geht nichts mehr, hängt „Ergänzen“ die übrigen Zahlen hinten an.

Zusatzregeln (Einstellungen):

- **Spielmodus:** „Klassisch“ (Standard) wie oben; „Zufall“ füllt die ersten drei Zeilen mit Zufallsziffern 1–9, danach gelten die
  normalen Regeln. Ein Wechsel gilt ab dem nächsten neuen Spiel (bzw. sofort, solange noch kein Zug gemacht ist).
- **Lindl-Diagonale** (Standard: aus): Paare dürfen zusätzlich schräg direkt aufeinander folgen, gestrichene Zahlen dazwischen zählen
  nicht; am Zeilenrand gibt es keinen Umbruch.

Die Bestzeit wird je Variante getrennt gespeichert (Modus beim Spielstart; ein Spiel zählt als Diagonal-Spiel, sobald die
Lindl-Diagonale darin einmal eingeschaltet war).

## Neue Version

`VERSION` in `app.js` (angezeigte Versionsnummer im Einstellungsmenü) und die `?v=` von `app.js`/`app.css`/`texte.js`
in `index.html` und `sw.js` (`APP`) auf dieselbe Zahl hochzählen, außerdem `VERSION` in `sw.js` (Cache-Name) erhöhen. Nach dem Push stellt GitHub Pages die Seite in ein bis zwei Minuten bereit; der Service Worker tauscht
den Offline-Speicher beim nächsten Öffnen aus.
