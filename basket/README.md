# Palasport, 3 contro 3

Gioco di basket 3D nel browser, a tutto campo contro i bot. Nessuna compilazione: si apre `basket/index.html` da un server web qualsiasi.

```
npx serve .        # poi /basket/
```

- `src/sim.js`, `ai.js`, `moves.js`, `ball.js`: regole, bot, palleggi e fisica della palla, a 60 passi al secondo e senza grafica. È la parte pensata per girare un domani anche su un server, per l'online.
- `src/anim.js`, `rig.js`, `characters.js`: corpi, volti, divise e movimenti.
- `src/arena.js`, `gfx.js`: palazzetto, pubblico, luci e livelli di grafica.
- `src/game.js`, `hud.js`, `ui.js`, `input.js`, `audio.js`, `main.js`: partita, telecamera, menu, comandi e suoni.
- `src/teams.js`: le dieci squadre, con colori e nomi dei giocatori.
- `tools/`: script che generano corpi e pubblico. Servono solo per rifare i file in `assets/`.

## Crediti

- Corpi, capelli e vestiti di base: [MakeHuman](http://www.makehumancommunity.org/), CC0.
- [three.js](https://threejs.org/), licenza MIT (`vendor/three.LICENSE`).
- Caratteri Saira Condensed e Barlow, licenza SIL Open Font License 1.1.
- Loghi delle squadre forniti dall'autore del progetto. Giocatori, scarpe e palazzetto sono di fantasia.
