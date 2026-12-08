# Bruchtrainer

Übungsseite zur Bruchrechnung (2. Klasse AHS): zufällig erzeugte Aufgaben, sofortige Kontrolle mit Hinweisen auf typische Fehler und ausführlicher Lösungsweg.

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html` | Oberfläche (Themenwahl, Eingabe, Feedback, Lösungsweg) |
| `bruch.js` | Aufgabengeneratoren, Lösungswege (als LaTeX) und Kontrolle – ohne Abhängigkeiten |
| `test.js` | Selbsttest: `node test.js` erzeugt 81 000 Aufgaben und rechnet sie mit einem unabhängigen Rechenwerk nach |

Formeln werden mit [KaTeX](https://katex.org) gesetzt (wird vom CDN geladen).

## Veröffentlichen mit GitHub Pages

1. Auf GitHub ein neues **öffentliches** Repository anlegen, z. B. `bruchtrainer`.
2. „uploading an existing file“ → die drei Dateien hineinziehen → *Commit changes*.
3. *Settings → Pages → Build and deployment*: Source „Deploy from a branch“, Branch `main`, Ordner `/ (root)` → *Save*.
4. Nach ca. 1 Minute ist die Seite unter `https://<benutzername>.github.io/bruchtrainer/` erreichbar.

**Eigene Subdomain (optional, später):** Bei Hostinger einen DNS-Eintrag `CNAME  mathe  →  <benutzername>.github.io` anlegen, dann in *Settings → Pages → Custom domain* `mathe.michaelres.ch` eintragen und „Enforce HTTPS“ aktivieren.

## Direktlinks (z. B. für Moodle)

Thema und Stufe lassen sich über die Adresse vorwählen:

```
…/bruchtrainer/?thema=addsub&stufe=2
```

| `thema` | Inhalt |
|---|---|
| `mix` | Schularbeits-Mix (alle Themen) |
| `kuerzen` | Kürzen & Erweitern |
| `gemischt` | Gemischte Zahlen ↔ unechte Brüche |
| `dezimal` | Bruch ↔ Dezimalzahl |
| `vergleich` | Vergleichen & Ordnen (Ungleichungsketten) |
| `bruchteil` | Bruchteile von Größen („3/4 von 60 min“) |
| `addsub` | Addieren & Subtrahieren |
| `mult` | Multiplizieren |
| `div` | Dividieren & Kehrwert |
| `klapustri` | Vorrangregel |

`stufe`: `1` Einstieg, `2` Standard, `3` Profi.

## Datenschutz

Keine Anmeldung, keine Cookies, kein Server. Der Fortschritt (Anzahl gelöster Aufgaben) liegt nur im `localStorage` des jeweiligen Browsers.
