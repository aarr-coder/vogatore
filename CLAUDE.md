# App vogatore

App web per allenarsi su un vogatore Merach R15 Pro (16 livelli). Il telefono Android sta appoggiato sul vogatore, in Chrome. Lingua dell'interfaccia: italiano.

## File

- `app.html`: l'app. File unico, HTML, CSS e JavaScript senza build.
- `index.html`: pagina di test Bluetooth, con dati grezzi, registro copiabile, prova dei comandi di livello e metronomo a 20 vogate al minuto (un battito forte = tira, due leggeri = torna) per le prove a ritmo costante.
- `canale3d.js`: paesaggi in 3D (Three.js 0.170.0 da jsDelivr, scena tutta disegnata dal codice), con momento della giornata (`MOMENTI`) e stagione (`STAGIONI`) a scelta. Solo migliorie leggere: la fluidità conta più del realismo. Paesaggi in `PAESAGGI`: campagna inglese e Spagna verde, che alternano zone selvagge e villaggi (`zone`). La campagna comprende un tratto di canale (`pezzoCanale`, pezzi 18-24: chiusa, porto, ponte, case di mattoni); il vecchio paesaggio "canale" non c'è più e chi lo aveva scelto passa alla campagna. Vegetazione: foglie ritagliate sui triangoli (`mazzetto`), cinque portamenti di albero con misure e tinta casuali (`PORTAMENTI`), alberi a gruppi irregolari (`gruppi`, mai a passo regolare), tratti anche specchiati (`gira`, tranne il canale). Per compensare il peso: riflessi un fotogramma sì e uno no, tratto alle spalle non disegnato, cielo per ultimo. Per i nuovi fiumi usare `letto()`, che fa acqua, rive e colline. Le ombre degli alberi si fermano alla riva (`m.riva`): sono piatte e sull'acqua sembrerebbero un prato. Prossimi: fiume di montagna, Norvegia, Germania o Francia, Svezia e Danimarca. Solo fiumi, niente laghi. `canale.html` è l'anteprima per misurare la fluidità. L'app lo carica solo se si sceglie un paesaggio 3D (`apri3D`) e passa al fiume disegnato se non si scarica, non parte o si blocca. Se cambia `canale3d.js`, aumentare `?v=` sia in `app.html` sia in `canale.html`. Miniature in `anteprime/`.
- `app.webmanifest`, `sw.js`, `icone/`: app installabile e apertura senza rete. `sw.js` prende i file dell'app sempre prima dalla rete, così gli aggiornamenti arrivano subito. Se si aggiunge una miniatura, metterla anche in `BASE`. Il browser integrato di Claude non avvia i service worker: provarlo in Chrome.
- `prove/`: prova automatica con vogatore e fascia finti e orologio accelerato. Si lancia con `python prove/prova.py` (circa mezzo minuto; servono solo Python e Chrome) e deve finire con "TUTTO BENE". `--versione <commit>` prova una versione vecchia, `--solo <testo>` solo alcune prove. `app.html` non viene modificato: `finti.js` è aggiunto al volo. I controlli sono in `prove.js`; quando un difetto noto (`DIFETTI`) risulta "RISOLTO", spostarlo tra le `PROVE`. Non copre Bluetooth vero, telefono, 3D, YouTube, suoni, voce e aspetto dello schermo.

Si pubblica con GitHub Pages: Web Bluetooth e il player YouTube richiedono https.

## Bluetooth

- Vogatore: servizio FTMS `0x1826`. Dati da Rower Data `0x2AD1`, comandi su Control Point `0x2AD9` (prima `0x00` per il controllo, poi `0x04` per il livello).
- Comando del livello, provato sul vogatore vero: due byte little endian, livello x 10 (`04 32 00` = livello 5). Funziona anche a un byte x 10 (provato fino al 6). Il byte con il livello semplice riceve "accettato" ma non fa nulla: la risposta non è una prova.
- Livello reale: ultimo campo del Rower Data (bit 7), da 1 a 16 senza x 10, aggiornato circa ogni secondo. L'app lo rilegge dopo ogni comando (`dati.liv`, `S.livChiesto`): se entro 4 secondi non è quello chiesto, compare "Metti livello".
- I dati arrivano in due pacchetti al secondo: colpi al minuto e colpi in uno, il resto nell'altro. Dopo un colpo i colpi al minuto restano fermi sull'ultimo valore per qualche secondo, poi vanno a zero.
- "Colpi totali" è affidabile: nelle prove contate a mano differenza massima di un colpo, probabilmente il primo dopo una pausa. Il totale non riparte da zero a ogni collegamento.
- I metri, nella prova, erano sempre 6 per vogata: non aggiungono nulla ai colpi, quindi non servono nemmeno per la gara.
- Il passo sui 500 metri mandato dal vogatore (bit 3) dipende solo dal ritmo, circa 5000 diviso i colpi al minuto: nei registri è identico a livelli diversi, mentre i watt cambiano. Non misura lo sforzo né la velocità.
- Fascia cardio Coospo H808S: servizio `0x180D`, misura `0x2A37`.
- Il vogatore di solito accetta un solo collegamento: l'app Merach va chiusa.

## Stato

Sul vogatore vero sono verificati collegamento, lettura dei dati, comando del livello (dalla pagina di test) e collegamento della fascia. Da verificare:

- cambio automatico del livello dall'app durante un allenamento intero
- valori dei battiti e tempi dei consigli
- quali video YouTube permettono la riproduzione fuori dal sito

Il cambio automatico del livello è spento di base: si attiva dalle impostazioni.

## Decisioni prese

- Niente metri né watt: il vogatore non è preciso. Meglio nessun dato che dati sbagliati.
- Il Garmin FR955 registra l'allenamento per conto suo, con la fascia in ANT+. L'app non gli invia nulla.
- Scenari preferiti: canali inglesi, montagna, colline.
- YouTube: player ufficiale e dati a lato. Le regole di YouTube vietano di coprire il player. Non scaricare video da YouTube.
- Velocità: 22 colpi al minuto = 1x. Se non si rema per 5 secondi lo scenario si ferma.
- Schermata di allenamento a tre zone. Con paesaggi e video dal telefono (`.sopra`) lo scenario è a tutto schermo e i dati stanno sopra, su nero trasparente: provate e scartate dall'utente le fasce piene nere, colorate e sfocate. Con YouTube i dati stanno a lato, mai sopra il player. A sinistra tempo trascorso e totale, percentuale fatta, livello in colore neutro con il prossimo ("poi 12"); a destra battiti e vogate/min con l'obiettivo sotto; in basso il profilo (grigio = fatto). Disposizione scelta dall'utente. Sopra lo scenario una riga (`#insegna`) con nome della fase e barra tira/torna; avvisi, consigli e distacco dall'ombra (`#sotto`) stanno sotto la riga nei paesaggi, al posto della barra con YouTube. In verticale lo scenario sta sopra e i dati sotto. Un tocco mostra i pulsanti al posto del profilo. Negli ultimi 5 secondi della fase il livello lampeggia e mostra il successivo ("Tra poco"); con le animazioni ridotte è sottolineato. Se il livello va messo a mano l'etichetta diventa gialla. Nella fase c'è un solo tempo, sul profilo (in Libero è grande a sinistra).
- Barra tira/torna (`#guida`, `tiraTorna`, `pref.guida`): un segno va e torna al ritmo obiettivo della fase, tirata un terzo del tempo e ritorno due terzi, un po' meno ritorno sopra i 22 colpi. Movimento morbido scelto dall'utente: tirata decisa che rallenta in fondo, ritorno dolce; barra gialla con "Tira", scura con "Torna". Scartati il segno a velocità sempre uguale e quello a cambio secco. Mostra il tempo da seguire, non misura la tirata: i dati arrivano una volta al secondo. Ferma in pausa, assente in Libero, si spegne dalle impostazioni.
- Schermo intero e orizzontale solo durante l'allenamento: `bloccaSchermo` all'avvio, `liberaSchermo` a ogni uscita. Lo sblocco va chiesto con `screen.orientation.unlock()`: nell'app installata uscire dallo schermo intero non basta. Il manifest non deve avere `orientation`. Ruotare non tocca allenamento, video e sensori.
- Interruzioni (`s` nella riga dello storico, `SOSTE`): pausa, fermo, vogatore senza dati, fascia senza dati, app in secondo piano; da 10 secondi in su, con durata misurata dall'orologio vero. Si vedono nelle statistiche. In pausa non si contano né tempo né vogate; dopo una sosta i 5 secondi di attesa si tolgono dal tempo remato (`coda`), così la media resta giusta. I campi nuovi dello storico sono sempre facoltativi, così le copie vecchie restano leggibili.
- Sensori persi: durante l'allenamento `riprova` insiste finché il sensore torna (al massimo ogni 10 secondi circa); fuori smette dopo 8 volte. L'avviso (`guasto`) resta accanto al nome della fase e tra i pulsanti compare "Ricollega". Le vogate fatte mentre il vogatore non si sentiva si ricavano dal suo contatore (`dati.conto`), al massimo una al secondo, e `recupera` le distribuisce nel tratto mancante senza cambiare la media.
- App ferma in secondo piano per almeno 10 secondi (`riprendi`): se nel frattempo si è remato (almeno 8 vogate al minuto) tempo, fasi e vogate si recuperano; altrimenti l'allenamento va in pausa e lo dice. I battiti di quel tratto restano vuoti, non si inventano.
- Nei paesaggi 3D si vede chi rema dai suoi occhi, come in un kayak a due remi: mani sulle impugnature, avambracci, gomiti e braccia che escono dallo schermo (`mie`, seguono i remi). Le gambe non si vedono: sono sotto il paraspruzzi, la tela tesa sul pozzetto ovale. L'inquadratura va tenuta poco inclinata: per far vedere le mani si alzano i remi (`ALTI`), non si abbassa la vista.
- Profilo: fase attuale e successiva ingrandite (`ingrandisci`: almeno un terzo e un quinto), le altre si stringono. La fase attuale si riempie da sinistra: scuro = fatto, chiaro = manca, con quanto manca e quanto dura ("29s /30s", in minuti oltre i 90 secondi). La successiva porta nome e livello (`#fpoi`). La barra verticale a tutta altezza è stata tolta: era un doppione.
- Pagina iniziale: sfondo dello scenario scelto, immagine ferma per non consumare batteria (`anteprime/<paesaggio>-grande.jpg`, da creare per ogni paesaggio nuovo e aggiungere a `BASE` in `sw.js`). "Cambia scenario" apre la scelta al posto di titolo e allenamenti.
- Colori per livello: azzurro fino a 6, blu fino a 9, giallo fino a 11, rosso da 12 (9 = ritmo tranquillo). Devono distinguersi anche con daltonismo protano: niente coppie rosso/verde, rosso chiaro con testo bianco.
- Allenamenti personalizzati: salvati solo sul telefono (`localStorage`, `pref.programmi`) come blocchi `{ volte, fasi }`; ogni fase è `[nome, secondi, livello, colpi/min]`. La difficoltà generale non li modifica.
- Battiti a cui puntare: calcolati dalla frequenza massima (`pref.fcmax`, solo sul telefono, mai nel codice) per ogni fase, in base al nome e, se il nome non è noto, al livello scritto nel programma. La difficoltà non li cambia. Sotto il valore attuale di colpi e battiti c'è sempre l'obiettivo. Se manca la frequenza massima, sotto i battiti compare "FC max?"; il campo sta nella pagina iniziale, sotto la difficoltà.
- Storico: solo sul telefono (`localStorage`, `vogatore-storico`), una riga per allenamento vero di almeno un minuto; le prove non entrano. Durante l'allenamento c'è un salvataggio provvisorio (`vogatore-corso`). Record: durata, vogate, colpi/min medi, livello previsto, e vogate a parità di programma. Copia e ripristino con un file JSON: il ripristino aggiunge solo quello che manca.
- Gara contro l'ombra (`pref.ombra`: no, meglio, ultimo): confronto in vogate con un proprio allenamento completato con stesse durate e livelli (`impronta`). Distacco in secondi e vogate, intermedio alla fine delle fasi da almeno un minuto, battiti medi alla fine. Ogni riga dello storico salva le vogate ogni 10 secondi (`o`); le righe più vecchie non ce l'hanno. Se si salta una fase la gara finisce. Nella prova senza vogatore l'ombra segue i ritmi del programma. La barca ombra c'è solo nei paesaggi 3D. È un kayak come il nostro, con chi rema rivolto in avanti, e ha uno scafo suo: la nostra barca è disegnata solo per essere vista da dentro. Alla pari sta poco più avanti di noi.
- Consigli (`consiglia`): ritmo sotto l'obiettivo di oltre 2 colpi per 10 secondi (6 nelle fasi sotto il minuto); battiti solo nelle fasi di almeno 3 minuti, dopo 90 secondi e per 30 secondi di fila; poi "un livello in più" dopo un altro minuto. Nelle fasi tranquille mai "spingi". Al massimo uno al minuto. L'app suggerisce soltanto, non cambia il livello. Soglie da regolare dopo la prova con la fascia vera.
- "Fine" chiede conferma (`chiediFine`), e anche "Salta" nell'ultima fase. L'allenamento intanto va avanti; senza risposta la domanda sparisce dopo 5 secondi, in pausa resta.
- Voce del telefono (`parla`): annuncia partenza, fase successiva, consigli e fine. Si spegne dai pulsanti o dalle impostazioni.
- Ripeti l'ultimo (`pref.rifare`): rimette allenamento, difficoltà, scenario e gara. Se il vogatore non è collegato, il primo tocco collega e il secondo parte.
- Nome dell'app: Voga. Icona: kayak giallo con la scia blu a forma di V su fondo scuro (scelta dall'utente; `icona-tonda-512.png` ha più margine, per il ritaglio tondo di Android). Le chiavi in `localStorage` e il file di copia restano `vogatore`: cambiarle farebbe perdere lo storico.
- Niente classifiche, sfide con altri o account. A Strava pensa Garmin Connect.
- Viaggio a tappe (`viaggio`, `PAESI`): 8 paesi, 4 tappe da 1.500 vogate l'uno, calcolato dalle vogate degli allenamenti fatti dopo `pref.partenza` (prima apertura con il viaggio): lo storico precedente non conta. La partenza è anche nella copia di sicurezza, e il ripristino tiene la più vecchia. Nessun paesaggio bloccato, nessuna punizione, niente sullo schermo mentre si rema. Obiettivo settimanale `pref.settimana` (1-6, di base 3): contano gli allenamenti di almeno 10 minuti. Quando un paesaggio 3D nuovo è pronto, aggiungere `p` al suo paese.
- Fotocamera frontale: i dati restano nella zona sicura, ma sfondo scuro e profilo arrivano al bordo (`--sa`, `--sd`, `--sb`, `--ss` su `#rema`; per simularla sul PC basta dare un valore, per esempio `--ss:36px`).
- Durata a scelta (`pref.min`: 0 = normale, 10, 15, 20, 30 minuti; `adatta`): vale per gli allenamenti preimpostati, non per Libero e per quelli creati. Livelli, ritmi e lunghezza dei tratti forti non cambiano: cambiano ripetizioni, riscaldamento e defaticamento. Record "a parità di programma" per nome e durata (`uguale`).
- Suoni (`creaNatura`, `pref.suoni`): solo nei paesaggi, creati dal codice, nessun file. Acqua secondo la velocità, remo a tempo con il movimento sullo schermo (`remata`, `remo()` di `canale3d.js`), versi secondo ora e stagione. Stesso ritmo di chi rema, non lo stesso istante: i dati arrivano una volta al secondo. Si abbassano con la voce e in pausa. Il pulsante Audio nei paesaggi diventa "Suoni". Volume generale: `FORTE`.
- Fatica da 1 a 10 (`r` nella riga, facoltativo; `voto`): a fine allenamento o dalle statistiche. Sostituisce i watt nei confronti a parità di allenamento.
- Statistiche (`#stat`, `apriStat`): a fine allenamento, anche per la prova, e dallo storico. Battiti nel tempo, zona giusta, fase per fase, confronto con l'ultima volta. Solo numeri misurati, nessun giudizio sulla tecnica. Le righe dello storico salvate prima non hanno `h`, `p` e `z`.
- Progressi nello storico: stesso allenamento (`g`) completato almeno due volte, vogate e battiti medi dalla prima volta all'ultima.
- Passaporto e traguardi nella pagina del viaggio: un timbro per paese e tre traguardi (10.000 vogate, 10 ore, 4 settimane di fila), contati dalla partenza del viaggio.
- Collegamenti: quando vogatore o fascia sono collegati il pulsante diventa bianco con la spunta (`.ok`), non verde, per il daltonismo protano.
- Dentro o fuori fascia (`fascia`): blu con ↑ = sotto, verde acqua = dentro, rosso con ↓ = sopra, per battiti e ritmo separatamente (legare il ritmo ai battiti confondeva). Nei primi 75 secondi di ogni fase (`ATTESA`) i battiti restano grigi, perché il cuore arriva in ritardo; il ritmo si colora da subito. Anche la percentuale "nella zona giusta" (`z`) salta quei secondi; le righe salvate prima del 26 dicembre 2026 li contavano. I consigli tacciono sul ritmo se i battiti sono giusti. Colori controllati per il daltonismo protano: se si cambiano, ricontrollarli.
- Ritmo tenuto (`contaRitmo`, `k` nella riga, facoltativo): percentuale di tempo entro 2 vogate dall'obiettivo e serie più lunga. Premia la precisione, non la quantità: più vogate o battiti più alti non danno mai un premio. Mentre si rema, sotto l'obiettivo delle vogate, `#serie` dice da quanto si tiene il ritmo ("in ritmo 3:20"): sparisce quando la serie si rompe, giallo con ★ quando supera la migliore dello storico. Percentuale e serie si vedono a fine allenamento, nelle statistiche e tra i record; assente in Libero.
- Misure dei dati in `--u` (su `#rema`), un centesimo dell'altezza o, in verticale, della larghezza: usare quella, non i pixel.
- Livelli da 1 a 16. Se il comando fallisce, l'app dice quale livello mettere dalla maniglia.

## Prossimi passi

1. Provare la nuova grafica sul telefono, remando.
2. Correzioni in base al registro della prova reale sul vogatore.
3. Regolare i consigli su ritmo e battiti dopo la prova con la fascia.
4. Paesaggi in 3D: provarli sul telefono remando (fluidi per 30 minuti? scalda?), poi costruire i prossimi fiumi.

## Regole di lavoro

- Il repository è pubblico: non inserire dati personali, registri di allenamento o chiavi.
- Prima di ogni pubblicazione lanciare `python prove/prova.py`: se non dice "TUTTO BENE", non pubblicare.
- Mantenere "Prova senza vogatore": serve a controllare ogni modifica.
- Controllare verticale e orizzontale, anche con altezze intorno a 320 px.
