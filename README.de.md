<p align="center"><img src="client/assets/favicon.png" width="128" alt="TheCity"></p>

# TheCity

*[English version](README.md)*

**Ein mittelalterliches Dorf, das sich selbst erzählt.** TheCity simuliert ein Dorf, das von KI-Agenten bewohnt wird. Über 150 Bewohner arbeiten, handeln, tratschen, streiten, verlieben sich und beten. Sie entdecken die (erfundenen) Naturgesetze ihrer Welt, gründen Gilden, stimmen im Dorfrat ab, ziehen Kinder groß und sterben irgendwann. Man sieht ihnen in einem 3D-Diorama im Browser zu, liest ihre Zeitung und Chronik und greift auf Wunsch als „Gott“ ein.

Alles läuft lokal, eine Cloud-API ist nicht nötig.

> Oberfläche und Texte im Spiel gibt es auf **Englisch** (Standard) und **Deutsch**. Die Sprache wird einmal beim Anlegen einer Welt gewählt und lässt sich danach nicht mehr ändern (siehe [Sprache](#sprache)). Code-Kommentare, Logs und die Entwurfsnotizen in `docs/` sind englisch.

---

## Inhalt

1. [Die Idee](#die-idee)
2. [Was ein Bewohner ist](#was-ein-bewohner-ist)
3. [Was im Dorf passiert](#was-im-dorf-passiert)
4. [Wie die KI eingesetzt wird](#wie-die-ki-eingesetzt-wird)
5. [Der 3D-Client](#der-3d-client)
6. [Installation](#installation)
7. [Betrieb mit KI-Modellen](#betrieb-mit-ki-modellen)
8. [Einstellungen](#einstellungen)
9. [Sprache](#sprache)
10. [Daten, Spielstände und Sicherungen](#daten-spielstände-und-sicherungen)
11. [Aufbau des Codes](#aufbau-des-codes)
12. [Entwicklung und Tests](#entwicklung-und-tests)
13. [Destillation des Dialogmodells](#destillation-des-dialogmodells)
14. [Sicherheit](#sicherheit)
15. [Lizenz und Danksagungen](#lizenz-und-danksagungen)

---

## Die Idee

Lässt man Sprachmodell-Agenten einfach miteinander reden, entsteht meist höfliches Geplauder, das sich im Kreis dreht. Lebendig wirkt eine Welt erst durch **Knappheit und Folgen**: Hunger, Geld, Zeit, knapper Wohnraum, Dinge, die man verlieren kann.

TheCity ist deshalb andersherum gebaut:

- **Die Welt läuft nach harten Regeln.** Korn wird angebaut, gemahlen und gebacken. Holz wird geschlagen. Werkzeug wird aus Erz und Holzkohle geschmiedet. Häuser verfallen, Winter sind lang. All das ist reine TypeScript-Simulation (`server/`).
- **Die Modelle entscheiden nur, was ein Bewohner will und was er sagt.** Ein kleines Entscheidungsmodell wählt zwischen konkreten Möglichkeiten. Ein Sprachmodell schreibt Gespräche und Zeitung. Ganz ohne Modell läuft das Dorf trotzdem weiter, mit Regeln und Satzvorlagen.

Zeit: Bei Tempo 1× dauert ein Dorfjahr etwa eine echte Woche. Schneller geht es mit 10×, 25×, 50× oder 250×. Ruhige Nächte, in denen fast alle schlafen, laufen automatisch im Zeitraffer bis zum Morgen.

---

## Was ein Bewohner ist

Jeder Agent hat:

- **Temperament** als Zahlen, die direkt im Code wirken und nicht nur im Prompt stehen: Neugier, Ängstlichkeit, Geselligkeit, Sturheit. Kinder erben eine Mischung der Werte ihrer Eltern, mit etwas Mutation.
- **Ein Gewissen** mit nichtlinearer Kurve. Kleinigkeiten lassen es kalt. Wiederholtes Unrecht stumpft es ab. Große Not lässt es kippen. Reue stellt es teilweise wieder her.
- **Gefühle**, getrennt in gefühlten und gezeigten Zustand. Andere lesen sie ungenau. So sind Verstellung, Mitgefühl und Missverständnisse möglich.
- **Bedürfnisse** (Hunger, Ruhe, Gesellschaft, Neugier …), einen Beruf, ein Zuhause, Geld und Besitz.
- **Gedächtnis und Beziehungen**: was er gesehen und gehört hat, Freunde, Rivalen, Fehden, Ruf. Jeder weiß nur, was er selbst erlebt hat oder was man ihm erzählt hat.
- **Träge Überzeugungen**: Kleine Stöße federn zurück. Nur wiederholte Erfahrung oder ein einschneidendes Erlebnis verschiebt sie dauerhaft. Junge sind formbar, Alte zäh.
- **Lebensziele**: ein Partner, Kinder, ein eigenes Haus, ein Handwerk. Bewohner altern, heiraten, bekommen Kinder, ziehen zu oder weg und sterben. Ihr Leben bleibt in der Chronik erhalten.

Mit der Zeit kommen **besondere Figuren** als Fremde ins Dorf, etwa ein Gaukler, ein Philosoph oder ein Mathematiker. Jede hat ein extremes Temperament und eigene Einfälle. Dazu kommt ein Paar übernatürlicher Besucher, deren wahre Natur nur der Beobachter kennt.

---

## Was im Dorf passiert

**Wirtschaft:** echte Güter statt pauschaler „Nahrung“. Es gibt Höfe und Felder, Mühle, Bäckerei, Fischerei und Viehzucht, Wald, Steinbruch, Lehm, eine Schmiede mit Kohlenmeiler, Erzgrube und Rennofen. Karren fahren Waren, Markt und fahrende Händler kaufen und verkaufen. Eine kleine Marktsteuer geht in die Gemeindekasse. Unterhalt, Feste und der jährliche Zins an den Lehnsherrn nehmen das Geld wieder aus dem Spiel.

**Wissen:** Die Welt hat eigene, **erfundene Naturgesetze**, die ein Sprachmodell nicht schon kennen kann, zum Beispiel ein Kraut, das nur nach Regen gegen Fieber hilft. Bewohner vermuten, probieren vor Zeugen aus, irren sich, streiten mit Skeptikern und Hütern des alten Wissens und geben Wissen weiter, lückenhaft. Ein Wissensbaum mit sechs Zeitaltern schaltet Großprojekte des Rats frei: Steinwege, Laternen, Wasserleitung, Schule, Kornspeicher, Rathaus, Stadtmauer und weitere. Ab 190 Einwohnern kann das Dorf das Stadtrecht bekommen.

**Gesellschaft:**
- Kirche und Pfarrer. Irgendwann kommt ein neuer Pfarrer, und das Dorf muss sich an ihm reiben.
- Ein Wirtshaus als Gegenpol zur Kirche.
- Ein Dorfrat, der über Regeln und Projekte abstimmt, und ein Dorfgericht für Diebstähle.
- Fehden und Ruf. Mit der Zeit bilden sich Gilden, manche davon geheim.
- Lehrlinge, Feste, Hochzeiten und Begräbnisse.
- Werben vor der Ehe, Trennungen und, selten, heimliche Affären. Nachbarn bemerken etwas, das Dorf tratscht, und ein betrogener Ehepartner kann es erfahren.

**Ein höheres Wesen:** Einzelne Bewohner spüren „etwas am Waldrand“. Der Glaube verbreitet sich durch Gerede, und der Rat kann über einen Altar abstimmen (der Pfarrer ist dagegen). Das Wesen erfüllt Wünsche, gute wie böse, spricht zum Wechsel der Jahreszeiten in Rätseln und kann verschwinden, wenn niemand mehr an es glaubt.

**Schicksal:** Eine Ereignis-Regie hält die Spannung hoch, mit Missernten, Hochwasser, Bränden, Krankheiten und Fremden, die Gerüchte mitbringen. So wird es dem Dorf nie zu bequem.

**Das Dorf lesen:**
- eine tägliche **Zeitung**
- eine **Chronik** mit Alltagsgeschichten, Todesfällen und Wendepunkten
- **Monats- und Jahresberichte**, die echte Änderungen in der Simulation von dem trennen, was es nur im Gerede gibt
- ein laufender Bericht über das höhere Wesen
- auf Wunsch eine tägliche Zusammenfassung in Discord (`tools/discord-daily.ts`)

---

## Wie die KI eingesetzt wird

TheCity spricht mit bis zu drei lokalen Modellservern. Alle sind optional.

| Rolle | Aufgabe | Unser Aufbau | Variable |
|---|---|---|---|
| **Entscheidungen** | Bewertet die konkreten Möglichkeiten eines Bewohners (z. B. „Geldbörse zurückgeben“ oder „behalten“) nach Persönlichkeit, Werten und Lage. Liefert Wahrscheinlichkeiten, keinen Text. | Jeff-1.1-Qwen-4B, ein offenes Entscheidungsmodell nach dem Vorbild von JEV, auf `:8013` (`ai/run-jeff.sh`) | `JEV_URL`, `JEV_MODEL` |
| **Dialoge** | Schreibt Gespräche zwischen zwei Bewohnern als JSON (4–8 Zeilen, Streit, Einigung, Gefühle). Den Ausgang geben die Regeln vor. | „dorf-dialog“, ein Qwen3-4B, destilliert aus dem großen Modell, als 4-Bit-GGUF in llama.cpp `llama-server` auf `:8016` (`ai/run-dorf.sh`) | `DIALOG_LLM_URL`, `DIALOG_LLM_MODEL` |
| **Texte** | Zeitung, Chronik, Monats- und Jahresberichte, das Orakel, Einfälle der besonderen Figuren; außerdem Ersatz für die Dialoge. | Beliebiger OpenAI-kompatibler Chat-Endpunkt (bei uns ein Modell mit rund 26 Mrd. Parametern in vLLM auf `:8000`) | `LLM_URL`, `LLM_MODEL` |

Grundsätze:

- **Fallen die Modelle aus, entscheiden die Regeln.** Ist ein Modell langsam oder nicht erreichbar, entscheiden die Regeln, und für Dialoge gibt es Vorlagen. Die Simulation wartet nie auf ein Modell.
- **Budgets und Zeitlimits** begrenzen die Zahl der Aufrufe. Über Tempo 25× werden keine KI-Dialoge geschrieben.
- **Prompts enthalten Wörter und Zahlen**, etwa Temperament, Gewissen, Freunde, Gegner und die Streitfrage. Nichtlineare Teile wie die Gewissenskurve bleiben im Code.
- Auf Wunsch wird jede Chat-Anfrage mit Prompt, Antwort, Tokens und Antwortzeit **mitgeschrieben** (`data/llm-capture.jsonl`). Das dient als Trainingsdaten für die Destillation. `tools/llm-usage.ts` wertet die Datei aus.

---

## Der 3D-Client

Den Client (`client/`, Three.js) bündelt und liefert der Server selbst aus. Man öffnet einfach die Seite.

- Schräger Diorama-Blick mit sanften Hügeln, Fluss, Wald, Sonne und Schatten, Tag und Nacht, Jahreszeiten und Wetter.
- Jedes Haus ist individuell, abgeleitet aus Name und Wohlstand (Dachform, Putzfarbe, Fachwerk, Größe). Ratsbauten haben einen eigenen Stil, Schilder und ein Dorfwappen. Einweihungen gibt es mit Girlanden und Konfetti.
- Animierte Bewohner und Tiere, Karren, Sprechblasen und Gefühlszeichen. Wissen wird in der Welt sichtbar: Pflugfurchen, Bienenkörbe, Glasfenster, eine Windmühle …
- **Fenster:**
  - Person: Bedürfnisse, Gefühle, Beziehungen, Erinnerungen, Ziele
  - Haus: wer drin ist und wie es den Leuten geht
  - Übersicht mit Reitern: Verlauf, Dorfordnung, Land, Wirtschaft, Schmiede, Seelenwaage, Das Wesen, Gilden, Entwicklung, Kasse
  - Chronik, Zeitung und Berichte
- **Suche** (`/` oder `Strg+F`) nach lebenden, verstorbenen und fortgezogenen Bewohnern.
- **Gott-Modus** (mit Passwort): Ereignisse auslösen, Tempo ändern.
- Grafikqualität niedrig, mittel oder hoch, automatisch gewählt und einstellbar.

**Bedienung**

| Eingabe | Wirkung |
|---|---|
| Linke Maustaste ziehen / `W A S D` / Pfeiltasten | verschieben |
| Rechte oder mittlere Maustaste ziehen, `Umschalt` + ziehen | drehen und neigen |
| `Q` / `E` | drehen |
| `R` / `F` | steiler / flacher |
| Mausrad, `+` / `-` | zoomen |
| `Pos1` | Kamera zurücksetzen |
| Klick | Person oder Gebäude auswählen |
| `Esc` | Fenster schließen |
| `Leertaste` | Pause / 1× (Passwort nötig) |
| `/`, `Strg+F` | Suche |

URL-Parameter für feste Ansichten (auch für Screenshots): `?cam=x,z,abstand,drehungGrad&minute=720&season=summer`.

Die alte 2D-Ansicht gibt es noch unter `/2d`. Dort kann man nur zuschauen, weil sie kein Passwort mitschickt.

---

## Installation

Voraussetzungen:

- [Bun](https://bun.sh) ab Version 1.4 (Laufzeit, Bundler, Paketverwaltung)
- Linux oder macOS; Windows funktioniert vermutlich, ist aber ungetestet
- Ein Browser mit WebGL2

```bash
git clone <dieses Repository> thecity
cd thecity
bun install
bun run server/main.ts --no-ai
```

Dann **http://localhost:8420** öffnen. Beim ersten Start entsteht in `data/` ein neues Dorf mit 50 Bewohnern. Der Server lauscht auf allen Netzwerkschnittstellen (`0.0.0.0`), andere Geräte im Heimnetz können also mitschauen.

Für Gott-Modus und Tempowechsel legt man die Passwortdatei an:

```bash
echo 'passwort-waehlen' > data/god-password.txt
chmod 600 data/god-password.txt
```

Der Browser fragt beim ersten Öffnen des Gott-Modus danach.

Für den Dauerbetrieb startet `tools/run-server.sh` den Server nach einem Absturz neu. `tools/start-tmux.sh` startet ihn in einer tmux-Sitzung, zum Beispiel per `@reboot` aus cron.

---

## Betrieb mit KI-Modellen

Die Modelle, ihre Gewichte und Python-Umgebungen sind **nicht** in diesem Repository und müssen selbst eingerichtet werden. Jede Kombination funktioniert. Was fehlt, übernehmen die Regeln.

1. **Textmodell (am besten zuerst):** ein beliebiger OpenAI-kompatibler Endpunkt, z. B. vLLM, llama.cpp `llama-server`, Ollama oder LM Studio. Das Modell sollte gut Deutsch schreiben.
   ```bash
   export LLM_URL=http://localhost:8000/v1
   export LLM_MODEL=<Modellname, wie ihn der Server kennt>
   ```
2. **Dialogmodell:** ein weiterer OpenAI-kompatibler Endpunkt. Ohne destilliertes Modell zeigt man auf das Textmodell oder schaltet es ab; die Dialoge gehen dann an `LLM_URL`.
   ```bash
   export DIALOG_LLM_URL=http://127.0.0.1:8016/v1   # oder: off
   ```
3. **Entscheidungsmodell:** ein JEV-kompatibler Server (bei uns Jeff-1.1-Qwen-4B mit `jeff-serve`; unsere Einstellungen stehen in `ai/run-jeff.sh`). Ohne ihn entscheidet das Textmodell oder die Regeln.
   ```bash
   export JEV_URL=http://127.0.0.1:8013
   ```

Danach den Server ohne `--no-ai` starten:

```bash
bun run server/main.ts
```

Jede Minute zeigt das Log, welche Modelle antworten, die mittlere Antwortzeit, Zeitüberschreitungen und die Zahl der Dialoge. `GET /health` liefert dasselbe als JSON.

Hardware: Wir entwickeln auf einer NVIDIA DGX Spark (GB10, 128 GB gemeinsamer Speicher), auf der alle drei Modelle nebeneinander laufen. Die Simulation selbst braucht sehr wenig: einen CPU-Kern und einige hundert MB Arbeitsspeicher.

---

## Einstellungen

| Option / Variable | Standard | Bedeutung |
|---|---|---|
| `--port N` | `8420` | Port für HTTP und WebSocket |
| `--data VERZ` | `data/` im Repository | Datenverzeichnis: Spielstand, Berichte, Passwort |
| `--lang en\|de`, `THECITY_LANG` | `en` | Sprache einer **neuen** Welt; bei einem vorhandenen Spielstand wirkungslos, er behält seine Sprache (siehe [Sprache](#sprache)) |
| `--no-ai`, `THECITY_AI=0` | KI an | nur Regeln und Vorlagen |
| `LLM_URL` | `http://localhost:8000/v1` | Textmodell (OpenAI-API) |
| `LLM_MODEL` | `gemma-4-26b` | Modellname für `LLM_URL` |
| `DIALOG_LLM_URL` | `http://127.0.0.1:8016/v1` | Dialogmodell; `off` schaltet es ab |
| `DIALOG_LLM_MODEL` | `dorf-dialog` | Modellname für Dialoge |
| `JEV_URL` | `http://127.0.0.1:8013` | Entscheidungsmodell |
| `JEV_MODEL` | `Jeff-1.1-Qwen-4B` | Modellname für Entscheidungen |
| `THECITY_ROOT` | Ort des Skripts | Wurzel des Repositorys für die Shell- und Python-Helfer in `ai/` und `tools/` |
| `data/god-password.txt` | fehlt = gesperrt | Passwort für Gott-Modus und Tempowechsel |
| `data/discord.json` | – | `{"channel": "…", "mention": "…"}` für die Discord-Skripte |

Die meisten Stellschrauben für das Spielgleichgewicht stehen als benannte Konstanten am Anfang der Module, etwa `GELD` und `KONSUM` in `server/geld.ts`, der Wissensbaum in `server/wissensbaum.ts` und `HOF` in `server/entwicklung.ts`. Erklärt werden sie in `docs/`.

---

## Sprache

TheCity spricht Englisch und Deutsch. Alles, was Bewohner sagen, Chronik, Zeitung, Berichte, Namen, KI-Prompts und die ganze Oberfläche gibt es in beiden Sprachen.

- Die Sprache wird **einmal beim Anlegen einer Welt** gewählt: `--lang de` oder `THECITY_LANG=de` (Standard `en`). Sie steht in `data/world.json` und lässt sich nicht mehr ändern; ein abweichendes `--lang` bei vorhandenem Spielstand wird mit einer Warnung ignoriert. Spielstände aus der Zeit vor der Mehrsprachigkeit sind deutsch.
- Für eine Welt in einer anderen Sprache: `--fresh` (oder ein neues `--data`-Verzeichnis). Bei Docker Compose `THECITY_LANG` vor dem ersten Start in `.env` setzen oder das Datenvolume löschen.
- `GET /health` nennt die Sprache der laufenden Welt; der Server gibt sie an die Seite weiter, im Browser ist nichts einzustellen.
- Code-Kommentare und Log-Zeilen sind nur englisch und werden nie übersetzt.

---

## Daten, Spielstände und Sicherungen

Alles, was das laufende Dorf erzeugt, liegt in `data/` (von Git ignoriert):

- `world.json`: der Spielstand, regelmäßig und beim Beenden (`SIGINT`) geschrieben
- `reports/`: Monatsberichte, Jahresberichte und Rückblicke als Markdown
- `dialogues.jsonl`, `llm-capture.jsonl`: Protokoll der Dialoge und die optionale Prompt-Erfassung
- `god-password.txt`, `discord.json`: lokale Geheimnisse und Einstellungen

Zum Sichern kopiert man `data/world.json`, jederzeit, denn die Datei wird atomar geschrieben. Für ein neues Dorf den Server stoppen und `world.json` beiseitelegen.

---

## Aufbau des Codes

```
server/            Simulation und Server (Bun, TypeScript)
  main.ts          HTTP- und WebSocket-Server, Bündeln des Clients, Passwort, Speichern/Laden
  sim.ts           Kern: Zeit, Agenten, Bedürfnisse, Tagesablauf, Bewegung
  world.ts         Kartenerzeugung (Gelände, Fluss, Wald, Gebäude)
  economy.ts       Güter, Produktionsketten, Lager
  smithy.ts        Holzkohle, Erz, Eisen, Werkzeug
  transport.ts     Karren, Werkplätze, Arbeitsstellen
  land.ts          Felder, Rodung, Erweiterung
  knowledge.ts     erfundene Naturgesetze, Versuche, Skeptiker gegen Überlieferung
  wissensbaum.ts   Wissensbaum, Zeitalter und Großprojekte (Daten und Stellschrauben)
  entwicklung.ts   Projekte, Lehrlinge, Besucher, Handel, Steuer, Stadtrecht
  geld.ts          Unterhalt, Lehnsherr, Feste, Verbrauchsgüter
  life.ts          Lebensziele, Heirat, Kinder, Zu- und Wegzug, Neid
  wohnen.ts, freizeit.ts, houses.ts   Hausstufen, Freizeit, Renovierungen
  drama.ts         Schicksal, Fehden, Diebstahl und Gericht, Dorfrat, neuer Pfarrer
  gilden.ts        Gilden, Geheimbünde
  wesen.ts         das höhere Wesen und sein Altar
  figures.ts, seelen.ts   besondere Figuren, Engel und Dämon
  newspaper.ts, monatsbericht.ts, speech.ts   Texte, Berichte, Satzvorlagen
  ai/              brain.ts (wen man was fragt, Budgets), jev.ts (Entscheidungen),
                   llm.ts (Chat-Client und Erfassung), persona.ts (Prompts)
shared/protocol.ts gemeinsame Nachrichten- und Datentypen von Server und Client
client/            Three.js-Client: main3d.ts, ui3d.ts, Fenster, three/ (Szene, Modelle, Effekte)
tools/             Screenshots, Testläufe, Texturerzeugung, Discord-Helfer, Proben
ai/                Startskripte für die lokalen Modelle, Destillation (nur Skripte)
docs/              Entwurfsnotizen je Bereich (deutsch)
```

**Ablauf:**
1. Der Server rechnet die Simulation in festen Schritten.
2. Entscheidungen und Dialoge fragt er asynchron bei der KI-Schicht an. Die Antworten wendet er an, sobald sie da sind, sonst greift die Regel.
3. Über einen WebSocket (`/ws`) schickt er knappe Zustandsänderungen an alle Browser.

Die Clients schauen nur zu. Nur Gott-Modus-Nachrichten mit gültigem Passwort verändern die Welt.

Änderungen in `server/` brauchen einen Neustart des Servers. Für Änderungen am Client reicht es, den Browser neu zu laden, weil der Server den Client beim Start bündelt.

---

## Entwicklung und Tests

```bash
bun run check                                     # TypeScript-Typprüfung
bun run dev                                       # Server mit --watch
bun server/main.ts --port 8497 --data /tmp/kopie --no-ai   # Testserver auf einer Kopie der Welt
bun tools/shot.ts "http://localhost:8420/?cam=40,30,30,20" shot.png   # Screenshot ohne Bildschirm
bun tools/llm-usage.ts                            # wofür das Sprachmodell gebraucht wird (braucht die Erfassung)
```

- Die Screenshot- und UI-Werkzeuge nutzen Playwright (einmalig `bunx playwright install chromium`).
- **Nie gegen das echte Datenverzeichnis testen.** `data/` kopieren und `--data` mit einem anderen Port verwenden.
- `tools/*-test.ts` und `tools/*-probe.ts` sind kleine Szenariotests und WebSocket-Proben, etwa für die Passwortprüfung.
- `tools/gen-*.py` erzeugen die Texturen über ein lokales ComfyUI mit FLUX.2 [klein]. Die fertigen Texturen liegen schon in `client/assets/tex/`.

---

## Destillation des Dialogmodells

Das Dialogmodell wurde aus den Antworten des großen Textmodells im Spiel destilliert:

1. Erfassung der Prompts in `server/ai/llm.ts` → `data/llm-capture.jsonl`
2. Bereinigen und Aufteilen: `ai/distill/scripts/prep.py`
3. LoRA-Feinabstimmung von Qwen3 (1,7 und 4 Mrd. Parameter): `ai/distill/scripts/train.py`
4. Zusammenführen, nach GGUF umwandeln, quantisieren (llama.cpp)
5. Bewertung gegen das Lehrermodell: `ai/distill/scripts/eval-dialog.ts` prüft gültiges JSON, Sprecherwechsel, den vorgegebenen Ausgang und die Zeilenlänge
6. Betrieb: `ai/distill/scripts/llama-serve.sh` / `ai/run-dorf.sh`

Die ausführliche Beschreibung mit allen Zahlen steht in `docs/destillation.md`.

---

## Sicherheit

- Der Server ist für ein **vertrauenswürdiges Heimnetz** gedacht. Er spricht unverschlüsseltes HTTP und WebSocket (`ws://`), das Gott-Passwort lässt sich also im Netz mitlesen. Bevor man ihn aus dem Internet erreichbar macht, gehört HTTPS davor, etwa über einen Reverse Proxy.
- Das Passwort wird als SHA-256-Wert in konstanter Zeit verglichen. Nach wiederholten Fehlversuchen wird die IP-Adresse mit wachsender Wartezeit gesperrt. Eingaben sind in der Länge begrenzt und werden nie ausgeführt, ins Log geschrieben oder an ein Modell gegeben.
- Modellserver sollten nur auf `127.0.0.1` lauschen. Die Skripte in `ai/` tun das.

---

## Lizenz und Danksagungen

Der Code steht unter der **MIT-Lizenz**, siehe `LICENSE`. Schriften, Texturen und fremde Modelle behalten ihre eigenen Lizenzen:

- Schriften: Yrsa und Cantarell, SIL Open Font License (`client/assets/fonts/OFL.txt`)
- Texturen (`client/assets/tex/`): lokal erzeugt mit FLUX.2 [klein] **9B** über ComfyUI (`tools/gen-*.py`). Das Modell steht unter der FLUX Non-Commercial License. Laut Lizenz sind Ausgaben keine abgeleiteten Werke, und Black Forest Labs beansprucht keine Rechte daran; ob man sie kommerziell nutzen darf, ist aber umstritten. Die Texturen fallen deshalb nicht unter die MIT-Lizenz. Für kommerzielle Nutzung erzeugt man sie mit FLUX.2 [klein] 4B (Apache 2.0) neu, indem man `unet_name` in `tools/gen-textures.py` ändert.
- Entscheidungsmodell: Jeff-1.1-Qwen-4B, CC BY-NC 4.0 (nur nichtkommerziell), nicht enthalten
- 3D-Darstellung: [three.js](https://threejs.org), MIT
- Inspiriert vom Stanford-Experiment „Generative Agents“ (Smallville) und von klassischen Aufbauspielen
- Gebaut zusammen mit [Claude Code](https://claude.com/claude-code)
