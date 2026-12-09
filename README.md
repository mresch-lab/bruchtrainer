# Bruchtrainer

Übungsseite zur Bruchrechnung (2. Klasse AHS): zufällig erzeugte Aufgaben, sofortige Kontrolle mit Hinweisen auf typische Fehler und ausführlicher Lösungsweg.

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html` | Oberfläche (Themenwahl, Eingabe, Feedback, Lösungsweg) |
| `bruch.js` | Aufgabengeneratoren, Lösungswege (als LaTeX) und Kontrolle – ohne Abhängigkeiten |
| `test.js` | Selbsttest: `node test.js` erzeugt 81 000 Aufgaben und rechnet sie mit einem unabhängigen Rechenwerk nach |

## Datenschutz

Keine Anmeldung, keine Cookies, kein Server. Der Fortschritt (Anzahl gelöster Aufgaben) liegt nur im `localStorage` des jeweiligen Browsers.
