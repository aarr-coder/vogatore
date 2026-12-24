# App vogatore

App web per allenarsi su un vogatore Merach R15 Pro (16 livelli). Il telefono Android sta appoggiato sul vogatore, in Chrome. Lingua dell'interfaccia: italiano.

## File

- `app.html`: l'app. File unico, HTML, CSS e JavaScript senza build.
- `index.html`: pagina di test Bluetooth, con dati grezzi, registro copiabile e prova dei comandi di livello.

Si pubblica con GitHub Pages: Web Bluetooth e il player YouTube richiedono https.

## Bluetooth

- Vogatore: servizio FTMS `0x1826`. Dati da Rower Data `0x2AD1`, comandi su Control Point `0x2AD9` (prima `0x00` per il controllo, poi `0x04` per il livello).
- Formati del comando livello: A = un byte, livello x 10; B = un byte, livello; C = due byte little endian, livello x 10.
- Fascia cardio Coospo H808S: servizio `0x180D`, misura `0x2A37`.
- Il vogatore di solito accetta un solo collegamento: l'app Merach va chiusa.

## Stato

Provato solo con vogatore, fascia e player simulati. Da verificare sul vogatore vero:

- collegamento, frequenza dei dati, esattezza di "Colpi totali"
- se accetta i comandi di livello e con quale formato
- quali video YouTube permettono la riproduzione fuori dal sito

Il cambio automatico del livello resta spento finché il formato non è confermato: uno sbagliato può far saltare il livello in alto.

## Decisioni prese

- Niente metri né watt: il vogatore non è preciso. Meglio nessun dato che dati sbagliati.
- Il Garmin FR955 registra l'allenamento per conto suo, con la fascia in ANT+. L'app non gli invia nulla.
- Scenari preferiti: canali inglesi, montagna, colline.
- Fiume disegnato e video dal telefono: schermo intero, dati sopra, pulsanti che compaiono al tocco.
- YouTube: player ufficiale e dati a lato. Le regole di YouTube vietano di coprire il player. Non scaricare video da YouTube.
- Velocità: 22 colpi al minuto = 1x. Se non si rema per 5 secondi lo scenario si ferma.
- Livelli da 1 a 16. Se il comando fallisce, l'app dice quale livello mettere dalla maniglia.

## Prossimi passi

1. Rifare la grafica, partendo dai video YouTube come scelta principale:
   - in orizzontale il video occupa tutta l'altezza dello schermo, in 16:9 e senza tagli
   - i dati stanno nella striscia libera a lato, mai sopra il video; su uno schermo 20:9 è circa un quinto della larghezza
   - la barra delle fasi passa dal fondo alla colonna dei dati
   - numeri leggibili a circa un metro di distanza, mentre si rema
   - rivedere anche la schermata iniziale e il riepilogo
   - prima di scrivere codice, proporre due o tre direzioni grafiche tra cui scegliere
2. Correzioni in base al registro della prova reale sul vogatore.
3. App installabile (PWA).
4. Storico degli allenamenti, editor delle fasi, zone cardio che abbassano il livello.
5. Più avanti, facoltativo: canale inglese in 3D (Three.js), stile illustrato, fluido sul telefono per 30 minuti.

## Regole di lavoro

- Il repository è pubblico: non inserire dati personali, registri di allenamento o chiavi.
- Mantenere "Prova senza vogatore": serve a controllare ogni modifica.
- Controllare verticale e orizzontale, anche con altezze intorno a 320 px.
