# Gym Tracker

Eine einfache Web-App (PWA) zum Tracken von Körpergewicht und Trainingsgewichten.

- **Training:** Sätze mit Gewicht (kg) und Wiederholungen pro Übung eintragen, mit Bestleistungs-Hinweis und den Werten vom letzten Mal.
- **Körpergewicht:** tägliche Einträge mit Verlaufsdiagramm und Veränderung (30 Tage / gesamt).
- **Fortschritt:** Diagramm je Übung für maximales Gewicht, geschätztes 1RM (Epley) oder Volumen.
- **Mehr:** eigene Übungen anlegen, umbenennen, löschen; Backup als JSON exportieren und importieren.

## Datenschutz

Alle Daten liegen ausschließlich lokal im Browser-Speicher des Geräts (localStorage). Es gibt keinen Server und keine Cloud-Synchronisation. Für Sicherungen die Export-Funktion nutzen.

## Auf dem iPhone installieren

1. Die App-URL in **Safari** öffnen.
2. Teilen-Symbol → **Zum Home-Bildschirm**.
3. Die App startet dann im Vollbild und funktioniert auch offline.

## Entwicklung

Keine Build-Schritte nötig. Lokal starten:

```sh
python3 -m http.server 8000
```

Nach Änderungen an Dateien die `CACHE`-Version in `sw.js` erhöhen, damit installierte Apps das Update laden.
