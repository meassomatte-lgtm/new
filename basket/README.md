# Palasport

Gioco di basket 3D nel browser contro i bot: 3 contro 3 a tutto campo nel palazzetto, oppure 1 contro 1 al campetto di strada. Nessuna compilazione: si apre `basket/index.html` da un server web qualsiasi.

```
npx serve .        # poi /basket/
```

- `src/sim.js`, `ai.js`, `moves.js`, `ball.js`: regole, bot, palleggi e fisica della palla, a 60 passi al secondo e senza grafica. È la stessa parte che gira sul server nelle partite online.
- `src/anim.js`, `rig.js`, `characters.js`: corpi, volti, divise e movimenti.
- `src/arena.js`, `gfx.js`: palazzetto, pubblico, luci e livelli di grafica.
- `src/game.js`, `hud.js`, `ui.js`, `input.js`, `audio.js`, `main.js`: partita, telecamera, menu, comandi e suoni.
- `src/show.js`: grafica "squadra contro squadra" all'inizio e alla fine. `src/fx.js`: polvere, scintille e anelli in campo. `src/save.js`: salvataggio, con controllo di ogni valore letto.
- `src/teams.js`: le dieci squadre, con colori e nomi dei giocatori.
- `tools/`: script che generano corpi e pubblico. Servono solo per rifare i file in `assets/`.

- `src/campetto.js`: il campetto di strada. Si carica solo quando serve; `App.venue()` in `main.js` passa da un campo all'altro. `tools/build_campetto.py` rifà asfalto, cielo e texture. `src/palla.js`: la palla.
- `src/barra.js`: la barra del tiro (capsula dal rosso al verde, staffe sulla zona giusta, freccia, scintille sul tiro perfetto). La zona verde segue la finestra calcolata dal motore.
- `src/consiglio.js`: la scena del time out (chi parla, che cosa dice, gesti, mani al centro e urlo). Solo spettacolo, non tocca la partita.
- `src/grido.js` e `src/gridi.js`: le grafiche animate di squadra (tripla, schiacciata, stoppata, time out). `tools/build_gridi.py` le ricava dai disegni delle dieci squadre: un foglio per squadra in `assets/gridi/`. Si spengono da Impostazioni.
- Scarpe: `tools/build_scarpe.py` costruisce il modello e le sue texture (`assets/scarpa_*.webp`, le versioni `_m` sono per telefono e grafica leggera); `build_characters.py` lo adatta a ogni corporatura. I colori li mette il gioco.

## Doppio palleggio

Vale in tutte le modalità. Finta, tiro e passaggio chiudono il palleggio (`close()` in `src/sim.js`, che mette `used`): da lì si può solo passare o tirare, girando sul perno. Una finta fatta prima di palleggiare non lo consuma. Chi riparte lo stesso commette infrazione e la palla va agli altri: subito con una mossa di palleggio, dopo un avviso se insiste a muoversi (0,8 secondi da soli, 1,5 nel 3 contro 3, dove la levetta serve anche a scegliere il compagno). `give()` azzera tutto quando la palla cambia mani.

## Rimbalzi

Dopo il ferro un cerchio a terra segna dove scende la palla. Quando è il momento compare «Salta!» e il cerchio (e il pulsante sul telefono) diventa verde: il giocatore si carica sulle gambe, stacca a tempo e va incontro alla palla. A Facile, sul cerchio, salta da solo. Chi sta fra l'avversario e il canestro tiene la posizione (taglia fuori). I bot reagiscono con un ritardo che dipende dalla difficoltà e non saltano sempre a tempo. La previsione usa la stessa fisica della palla (`foresee` in `src/sim.js`). Una palla che sta entrando non si può toccare.

## Campetto, regole

Metà campo, a 11 con due punti di scarto. Canestro 1 punto, da fuori 2, chi segna tiene palla. Dopo un rimbalzo in difesa o una palla rubata si esce dall'arco prima di tirare. Se la palla esce, tocca la recinzione o chi la porta pesta la riga, va all'altro in cima all'arco. La riga di metà campo ferma il giocatore ma non è fallo. Con il palleggio chiuso ci sono cinque secondi per tirare. Nel codice è la modalità `uno`.

## Comandi da computer

`WASD` muovi, `Maiusc` scatta, clic sinistro tira o salta, clic destro palleggia (tenendolo premuto, la direzione del mouse sceglie la mossa) o ruba, `E` passa, `Esc` pausa. Durante la partita il mouse viene catturato. Senza mouse restano i tasti elencati nella schermata Comandi.

## Audio

- `assets/audio/fx.mp3` e `crowd.mp3` contengono tutti gli effetti in fila; `src/sounds.js` dice dove comincia e quanto dura ognuno, contando dal segnale di allineamento in testa al file.
- `src/audio.js` ha quattro canali (musica, tifo, effetti, speaker) più il volume generale. Per aggiungere un brano: metti l'mp3 in `assets/audio` e una riga in `TRACKS`, con inizio e fine del tratto da ripetere.
- Speaker: le voci stanno in `assets/voci/` e l'elenco è `VOCI` in `src/audio.js`. Per aggiungerne una basta un mp3 e una riga. Ha un volume suo nel menu Audio.

## Online: uno contro uno con link di invito

Indirizzo: `https://palasport.palasport.workers.dev`. Dal menu, "Sfida online" crea una stanza con un link `/s/` seguito da 6 lettere e numeri; chi lo apre entra nella stanza, al massimo due persone. Un solo Worker di Cloudflare consegna il gioco e tiene le stanze (un Durable Object per codice), tutto nel piano gratuito. Non salva niente.

- `online/worker.js`: le pagine, l'anteprima del link e la stanza (ci si aspetta, si carica, si gioca, pausa se manca qualcuno, rivincita). Il posto resta 90 secondi durante una partita; dopo 20 minuti di inattività la stanza si chiude.
- `online/campo.js`: la partita vera. Gira sul server con lo stesso motore del gioco (`src/sim.js`), quindi il punteggio lo decide il server e non i dispositivi.
- `src/stato.js`: quello che server e gioco condividono: comandi, copia e invio dello stato, squadre a specchio (ognuno si vede in casa).
- `src/gara.js`: sul dispositivo. I propri comandi si vedono subito, poi arrivano quelli confermati dal server e le differenze vengono corrette poco alla volta.
- `src/online.js`: il collegamento con la stanza, il rientro se cade la linea, l'invito. Le stanze si accendono solo dove la pagina ha `<meta name="stanze">`; altrove il menu rimanda alla versione online.

Prova sul proprio computer, dalla cartella `basket`:

```bash
npx wrangler dev -c online/wrangler.jsonc
```

`node online/elenco.mjs` rifà `online/elenco.json`, l'elenco con le impronte dei file da caricare: va rifatto prima di ogni aggiornamento della versione online.

## Online, stanza di prova

Cartella `online/prova/`: un Worker di Cloudflare con una stanza (Durable Object) per ogni link di invito. Serve a misurare il ritardo vero tra due dispositivi prima di portare online il gioco; non e' ancora la partita.

- Indirizzo: `https://palasport-prova.palasport.workers.dev`. Ogni stanza e' `/s/` seguito da 8 lettere e numeri a caso, al massimo due persone. Chi ha il link entra.
- Il server riceve i comandi, decide posizioni e chi prende la palla, e manda la situazione 30 volte al secondo. Chi gioca vede subito il proprio movimento; l'altro giocatore si vede circa 110 ms piu' il ritardo della rete.
- Dopo 3 minuti senza movimento la stanza si mette in pausa, per non consumare il piano gratuito. Non salva niente.
- Prova in locale: `npx wrangler dev` dentro la cartella. Per caricarla: `npx wrangler deploy`.

## Crediti

- Corpi, capelli e vestiti di base: [MakeHuman](http://www.makehumancommunity.org/), CC0.
- [three.js](https://threejs.org/), licenza MIT (`vendor/three.LICENSE`).
- Caratteri Saira Condensed e Barlow, licenza SIL Open Font License 1.1.
- Scritte delle grafiche animate: carattere Big Shoulders Display, licenza SIL Open Font License 1.1. Voci dello speaker create con ElevenLabs.
- Loghi delle squadre forniti dall'autore del progetto. Giocatori, scarpe e palazzetto sono di fantasia.
- Camminata e corsa: cicli di passo ricavati da registrazioni di persone vere, in `src/gait.js`. Fonti: [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/) (creato con fondi NSF EIA-0196217) e The 100STYLE Dataset di Ian Mason, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), entrambi modificati (specchiati, mediati e riassunti in serie di Fourier).
- Musiche: strumentali originali generati con ElevenLabs Music. Con ElevenLabs sono fatti anche i suoni del campetto (strada, retina di catena, asfalto) e le immagini di palazzi, murale e alberi.
- Suoni di campo e pubblico: registrazioni vere da [Freesound](https://freesound.org/), tutte CC0, ritagliate e mescolate. Autori: guitarguy1985 ([54047](https://freesound.org/s/54047/)), shakaharu ([88499](https://freesound.org/s/88499/)), phmiller42 ([124996](https://freesound.org/s/124996/)), conradts ([190555](https://freesound.org/s/190555/), [190556](https://freesound.org/s/190556/), [190557](https://freesound.org/s/190557/)), SpliceSound ([218318](https://freesound.org/s/218318/)), Caboosey1186 ([218537](https://freesound.org/s/218537/)), reedhos ([244348](https://freesound.org/s/244348/)), OBXJohn ([262506](https://freesound.org/s/262506/)), noah0189 ([264499](https://freesound.org/s/264499/)), PerMagnusLindborg ([324247](https://freesound.org/s/324247/)), Adam_N ([324890](https://freesound.org/s/324890/)), jayfrosting ([333392](https://freesound.org/s/333392/)), _vk ([369419](https://freesound.org/s/369419/)), 13FPanska_Marval_Lukas ([379324](https://freesound.org/s/379324/)), TylerAM ([389658](https://freesound.org/s/389658/)), FoolBoyMedia ([397434](https://freesound.org/s/397434/), [397435](https://freesound.org/s/397435/)), jimmyfisher ([402662](https://freesound.org/s/402662/)), 1479009 ([411552](https://freesound.org/s/411552/)), phillyfan972 ([412161](https://freesound.org/s/412161/), [412162](https://freesound.org/s/412162/)), Douglas711 ([424297](https://freesound.org/s/424297/)), johnnyguitar01 ([424793](https://freesound.org/s/424793/)), TimDun ([442575](https://freesound.org/s/442575/)), toddcircle ([451641](https://freesound.org/s/451641/)), Kinoton ([461254](https://freesound.org/s/461254/), [506454](https://freesound.org/s/506454/)), Naïma ([510029](https://freesound.org/s/510029/)), Hann90 ([518048](https://freesound.org/s/518048/)), Rosa-Orenes256 ([538422](https://freesound.org/s/538422/)).
