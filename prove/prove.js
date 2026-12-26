/* I controlli. Ogni prova apre l'app da zero in un riquadro, usa i pulsanti come farebbe una persona
   e guarda lo schermo e lo storico salvato. I sensori e l'orologio finti sono in finti.js. */
window.oraIniziale = new Date(2026, 2, 2, 9, 0).getTime();

const PREF = { video: 'fiume', paes: 'fiume', voce: false, suoni: false, fcmax: '180', prog: 'mio1', min: 0, duro: 0, auto: false };
/* Un allenamento scritto dalla prova: così cambiare quelli dell'app non la rompe. Fasi: [nome, secondi, livello, vogate/min] */
const mio = (...fasi) => ({ programmi: [{ id: 'mio1', nome: 'Prova', scopo: '', blocchi: [{ volte: 1, fasi }] }] });
const DUE = mio(['Costante', 300, 9, 20], ['Medio', 300, 10, 20]);
const PAUSA = 0, FERMO = 1, VOGATORE = 2, FASCIA = 3, SFONDO = 4;

/* ---------- Strumenti ---------- */
let aperte = [], errori = [];
const ok = (vero, testo) => { if (!vero) errori.push(testo); return !!vero; };
const uguale = (cosa, trovato, atteso) => ok(trovato === atteso, cosa + ': ' + JSON.stringify(trovato) + ' invece di ' + JSON.stringify(atteso));
const circa = (cosa, trovato, atteso, scarto) => ok(typeof trovato === 'number' && Math.abs(trovato - atteso) <= scarto, cosa + ': ' + (typeof trovato === 'number' ? Math.round(trovato * 10) / 10 : trovato) + ' invece di circa ' + Math.round(atteso * 10) / 10);
const leggi = k => JSON.parse(localStorage.getItem(k) || 'null');
const storico = () => leggi('vogatore-storico') || [];
const somma = l => (l || []).reduce((a, b) => a + b, 0);
const media = x => x.v / x.a * 60;

class App {
  constructor(f) { this.f = f; this.w = f.contentWindow; this.finti = this.w.finti; if (!this.finti) throw new Error('i sensori finti non sono partiti'); Object.assign(this, { V: this.finti.V, F: this.finti.F }); }
  e(id) { const e = this.w.document.getElementById(id); if (!e) throw new Error('nell\'app non c\'è più "' + id + '"'); return e; }
  c(id) { return this.w.document.getElementById(id); }
  testo(id) { return this.e(id).textContent.trim(); }
  visibile(id) { const e = this.c(id); return !!e && e.checkVisibility({ visibilityProperty: true }); }
  /* Come un dito: un pulsante che non si vede non si può toccare. Durante l'allenamento prima si tocca lo schermo */
  tocca(id) {
    if (!this.visibile(id) && this.visibile('rema')) this.e('num').click();
    if (!this.visibile(id)) throw new Error('il pulsante "' + id + '" non si vede');
    this.e(id).click();
  }
  avanti(sec) { return this.finti.avanti(sec); }
  async fino(cond, max) { for (let i = 0; i < max; i++) { if (cond()) return true; await this.avanti(1); } return cond(); }
  /* Secondi veri dalla prima vogata */
  get vero() { return (this.finti.adesso() - this.V.primo) / 1000; }
  finita() { return this.visibile('fine'); }
  /* Quello che si legge nel riepilogo finale */
  riepilogo() { return Object.fromEntries([...this.e('riep').children].map(g => [g.querySelector('dt').textContent, g.querySelector('dd').textContent])); }
  async collega(fascia) {
    this.tocca('cv'); await this.avanti(3); ok(/collegato/.test(this.testo('cv')), 'il vogatore non risulta collegato');
    if (fascia) { this.tocca('cf'); await this.avanti(3); ok(/collegata/.test(this.testo('cf')), 'la fascia non risulta collegata'); }
  }
  /* Collega, tocca Inizia e rema. Torna quando la prima vogata è arrivata */
  async parti({ fascia = false, ritmo = 20 } = {}) {
    await this.collega(fascia); this.tocca('via'); await this.avanti(3);
    if (!this.visibile('rema')) throw new Error('"Inizia" non apre l\'allenamento');
    this.V.ritmo = ritmo; if (!await this.fino(() => this.V.primo !== null, 5)) throw new Error('il vogatore finto non rema');
  }
  async finisci() { this.tocca('stop'); if (this.visibile('sifine')) this.tocca('sifine'); await this.avanti(1); if (!this.finita()) throw new Error('"Fine" non chiude l\'allenamento'); return storico()[0]; }
  /* Rema fino alla fine del programma */
  async completa(max = 1200) { if (!await this.fino(() => this.finita(), max)) throw new Error('l\'allenamento non finisce mai'); return storico()[0]; }
  /* Come quando Android chiude l'app di colpo */
  chiudi() { for (const x of this.finti.errori.splice(0)) errori.push('JavaScript, ' + x); window.oraIniziale = this.finti.data(); this.f.remove(); aperte = aperte.filter(x => x !== this); }
}
async function apri(pref) {
  if (pref) localStorage.setItem('vogatore', JSON.stringify({ ...PREF, ...pref }));
  const f = document.createElement('iframe'); f.width = 800; f.height = 360;
  await new Promise(r => { f.onload = r; f.src = '/app.html'; document.body.append(f); });
  const a = new App(f); aperte.push(a); return a;
}
/* Interruzioni registrate: controlla che ce ne sia una sola, del tipo e della durata giusti */
function interruzione(x, tipo, sec, scarto) {
  const s = x && x.s || []; if (!ok(s.length === 1, 'interruzioni registrate: ' + JSON.stringify(s) + ' invece di una sola')) return;
  uguale('tipo di interruzione', s[0][1], tipo); circa('durata dell\'interruzione', s[0][2], sec, scarto);
}
/* Vogate salvate uguali a quelle fatte davvero, una in più o in meno */
const vogateGiuste = (a, x) => { circa('vogate salvate', x.v, a.V.fatte, 1); if (x.o) circa('vogate divise in tratti di 10 secondi', somma(x.o), x.v, 4); };

/* ---------- Prove ---------- */
const PROVE = {
  async 'Allenamento intero di 30 minuti'() {
    const a = await apri({ prog: 2, min: 30 }), fasi = a.w.eval('fasi()').map(f => ({ ...f })), inizi = []; let t = 0; for (const f of fasi) { inizi.push(t); t += f.sec; }
    uguale('durata del programma', t, 1800);
    const ritmo = s => fasi[Math.max(0, inizi.findLastIndex(i => s >= i))].spm, attese = somma(fasi.map(f => f.sec * f.spm / 60));
    await a.parti({ fascia: true, ritmo }); const visti = [];
    while (!a.finita() && a.vero < 1900) { const n = a.testo('fnome'); if (!visti.length || visti[visti.length - 1][0] !== n) visti.push([n, a.vero]); await a.avanti(1); }
    if (!ok(a.finita(), 'dopo 1900 secondi l\'allenamento non è finito')) return;
    circa('durata con l\'orologio vero', a.vero, 1800, 2);
    uguale('fasi viste sullo schermo', visti.map(v => v[0]).join(', '), fasi.map(f => f.nome).join(', ')); visti.forEach((v, i) => circa('inizio di ' + v[0], v[1], inizi[i], 1.5));
    uguale('righe nello storico', storico().length, 1); const x = storico()[0];
    circa('tempo salvato', x.t, 1800, 1); ok(x.f, 'non risulta completato'); vogateGiuste(a, x); circa('vogate', x.v, attese, 2); circa('media vogate/min', media(x), attese / 30, .2);
    uguale('battiti medi', x.m, 130); uguale('battiti massimi', x.x, 130); uguale('interruzioni', x.s, undefined);
    ok(Array.isArray(x.p) && x.p.length === fasi.length, 'le fasi salvate non sono ' + fasi.length); (x.p || []).forEach((p, i) => { circa('durata salvata di ' + p[0], p[1], fasi[i].sec, 1); circa('vogate in ' + p[0], p[4], fasi[i].sec * fasi[i].spm / 60, 2); });
    const r = a.riepilogo(); uguale('tempo nel riepilogo', r.Tempo, '30:00'); uguale('vogate nel riepilogo', r.Vogate, String(x.v));
    a.e('voto').querySelectorAll('button')[6].click(); uguale('fatica salvata', storico()[0].r, 7);
    a.chiudi(); await apri(); uguale('righe nello storico dopo la riapertura', storico().length, 1); uguale('fatica dopo la riapertura', storico()[0].r, 7);
  },
  async 'Livello automatico in ogni fase'() {
    const livelli = [6, 12, 1, 16, 10, 13, 5], a = await apri({ auto: true, ...mio(...livelli.map((l, i) => ['Fase ' + (i + 1), 60, l, 20])) });
    await a.parti(); await a.avanti(8);
    for (const l of livelli) {
      uguale('livello del vogatore', a.V.livello, l); uguale('livello sullo schermo', a.testo('nl'), String(l)); uguale('etichetta al livello ' + l, a.testo('lnome'), 'Livello');
      await a.avanti(60);
    }
    ok(a.finita(), 'l\'allenamento non è finito');
  },
  async 'Vogatore che dice "accettato" ma ignora il comando del livello'() {
    const a = await apri({ auto: true, ...DUE }); a.V.ignora = true; await a.parti(); await a.avanti(8);
    ok(a.V.comandi.some(c => c[0] === 4), 'il comando del livello non è partito'); uguale('livello del vogatore', a.V.livello, 3); uguale('etichetta', a.testo('lnome'), 'Metti livello');
    a.V.livello = 9; await a.avanti(3); uguale('etichetta dopo aver usato la maniglia', a.testo('lnome'), 'Livello');
  },
  async 'Livello automatico spento'() {
    const a = await apri(DUE); await a.parti(); await a.avanti(8);
    uguale('comandi mandati al vogatore', a.V.comandi.length, 0); uguale('etichetta', a.testo('lnome'), 'Metti livello');
  },
  async 'Interruzione: vogatore scollegato 3 minuti mentre si rema'() {
    const a = await apri({ auto: true, ...DUE }); await a.parti(); await a.avanti(200); a.V.scollega();
    for (const s of [20, 150]) { await a.avanti(s); ok(/Vogatore scollegato/.test(a.testo('msg')) && a.visibile('msg'), 'manca l\'avviso dopo ' + (s === 20 ? 20 : 170) + ' secondi'); }
    a.e('num').click(); ok(a.visibile('ricollega'), 'manca il pulsante Ricollega'); await a.avanti(10);
    a.V.raggiungibile = true; await a.avanti(30);
    ok(a.V.gatt.connected, 'il vogatore non si è ricollegato'); ok(!/scollegato/.test(a.testo('msg')), 'l\'avviso resta anche dopo il ricollegamento'); uguale('livello rimesso dopo il ricollegamento', a.V.livello, 10);
    const x = await a.completa(); circa('tempo salvato', x.t, 600, 1); circa('durata con l\'orologio vero', a.vero, 600, 2); vogateGiuste(a, x); circa('media vogate/min', media(x), 20, .3);
    (x.p || []).forEach(p => circa('vogate in ' + p[0], p[4], 100, 4)); interruzione(x, VOGATORE, 185, 15);
  },
  async 'Interruzione: 12 secondi senza dati dal vogatore'() {
    const a = await apri(DUE); await a.parti(); await a.avanti(100); a.V.muto = true; await a.avanti(9);
    ok(/non manda dati/.test(a.testo('msg')), 'manca l\'avviso che i dati si sono fermati'); await a.avanti(3); a.V.muto = false; await a.avanti(5); ok(!/non manda dati/.test(a.testo('msg')), 'l\'avviso resta anche dopo');
    const x = await a.completa(); circa('tempo salvato', x.t, 600, 1); vogateGiuste(a, x); circa('media vogate/min', media(x), 20, .3); interruzione(x, VOGATORE, 12, 2);
  },
  async 'Interruzione: fascia persa 2 minuti e poi ritrovata'() {
    const a = await apri(DUE); a.F.battiti = 120; await a.parti({ fascia: true }); await a.avanti(200); a.F.scollega(); await a.avanti(20);
    ok(/Fascia scollegata/.test(a.testo('msg')), 'manca l\'avviso'); uguale('battiti sullo schermo senza fascia', a.testo('nb'), '–');
    await a.avanti(100); a.F.battiti = 150; a.F.raggiungibile = true; await a.avanti(20);
    if (ok(a.F.gatt.connected, 'la fascia non si è ricollegata')) { uguale('battiti sullo schermo', a.testo('nb'), '150'); ok(!/scollegata/.test(a.testo('msg')), 'l\'avviso resta anche dopo'); }
    const x = await a.completa(), h = x.h || []; vogateGiuste(a, x); circa('tempo salvato', x.t, 600, 1);
    /* 200 secondi a 120 e circa 270 a 150: il tratto senza fascia non conta */
    circa('battiti medi', x.m, 137, 2); uguale('battiti massimi', x.x, 150); ok(h.slice(22, 31).every(b => b === 0), 'battiti inventati nel tratto senza fascia'); interruzione(x, FASCIA, 125, 15);
  },
  async 'Interruzione: pulsante Ricollega'() {
    const a = await apri(DUE); await a.parti({ fascia: true }); await a.avanti(60); a.F.scollega(); await a.avanti(60);
    const prima = a.F.scelte; a.F.raggiungibile = true; a.tocca('ricollega'); await a.avanti(2);
    uguale('richieste di collegamento', a.F.scelte - prima, 1); ok(a.F.gatt.connected, 'la fascia non si è ricollegata'); await a.avanti(10); uguale('battiti sullo schermo', a.testo('nb'), '130'); a.e('num').click(); ok(!a.visibile('ricollega'), 'Ricollega resta anche dopo');
  },
  async 'Interruzione: app ferma 2 minuti in secondo piano, continuando a remare'() {
    for (const coda of [false, true]) {
      localStorage.clear(); const come = coda ? ' (dati consegnati al ritorno)' : ' (dati persi)', a = await apri({ auto: true, ...DUE }); await a.parti(); await a.avanti(240); await a.finti.ferma(120, coda); await a.avanti(8);
      circa('tempo sullo schermo al ritorno' + come, a.testo('nt').split(':').reduce((m, s) => m * 60 + +s, 0), a.vero, 2); uguale('fase al ritorno' + come, a.testo('fnome'), 'Medio'); uguale('livello al ritorno' + come, a.V.livello, 10);
      const x = await a.completa(); circa('durata con l\'orologio vero' + come, a.vero, 600, 2); circa('tempo salvato' + come, x.t, 600, 1); vogateGiuste(a, x); circa('media vogate/min' + come, media(x), 20, .3); interruzione(x, SFONDO, 120, 3); a.chiudi();
    }
  },
  async 'Interruzione: app ferma 2 minuti in secondo piano, senza remare'() {
    const a = await apri(DUE); await a.parti(); await a.avanti(100); a.V.ritmo = 0; await a.finti.ferma(120); await a.avanti(6);
    uguale('scritta al ritorno', a.testo('fnome'), 'In pausa'); ok(/secondo piano/.test(a.testo('msg')), 'non spiega perché è in pausa'); const t = a.testo('nt'); await a.avanti(20); uguale('tempo mentre è in pausa', a.testo('nt'), t);
    if (a.testo('fnome') === 'In pausa') a.tocca('pausa'); a.V.ritmo = 20; const x = await a.completa(); circa('tempo salvato', x.t, 600, 1); vogateGiuste(a, x); circa('media vogate/min', media(x), 20, .5); ok((x.s || []).some(s => s[1] === SFONDO), 'interruzione non registrata');
  },
  async 'Pausa di un minuto e ripresa'() {
    const a = await apri(DUE); await a.parti(); await a.avanti(100); a.tocca('pausa'); a.V.ritmo = 0; const t = a.testo('nt');
    await a.avanti(60); uguale('scritta', a.testo('fnome'), 'In pausa'); uguale('tempo mentre è in pausa', a.testo('nt'), t); uguale('pulsante', a.testo('pausa'), 'Riprendi');
    a.tocca('pausa'); a.V.ritmo = 20; await a.avanti(10); uguale('scritta dopo la ripresa', a.testo('fnome'), 'Costante');
    const x = await a.completa(); circa('tempo salvato', x.t, 600, 1); circa('durata con l\'orologio vero', a.vero, 660, 2); vogateGiuste(a, x); circa('media vogate/min', media(x), 20, .3); interruzione(x, PAUSA, 60, 1);
  },
  async 'Sosta: 40 secondi senza remare'() {
    const a = await apri(DUE); await a.parti(); await a.avanti(100); a.V.ritmo = 0; await a.avanti(20); uguale('vogate/min da fermi', a.testo('ns'), '0'); await a.avanti(20); a.V.ritmo = 20;
    const x = await a.completa(); circa('tempo salvato', x.t, 600, 1); vogateGiuste(a, x); circa('media vogate/min', media(x), 20, .4); interruzione(x, FERMO, 40, 3);
  },
  async '"Fine" chiede conferma'() {
    const a = await apri(DUE); await a.parti(); await a.avanti(90); a.tocca('stop');
    if (!ok(!a.finita(), '"Fine" chiude subito, senza chiedere')) return;
    ok(a.visibile('sifine') && a.visibile('nofine'), 'la domanda non si vede'); a.tocca('nofine'); await a.avanti(1); ok(!a.visibile('sifine') && a.visibile('rema'), '"No, continua" non torna all\'allenamento');
    a.tocca('stop'); await a.avanti(7); ok(!a.visibile('sifine') && a.visibile('rema'), 'senza risposta la domanda non sparisce'); uguale('righe nello storico prima di finire', storico().length, 0);
    a.tocca('stop'); a.tocca('sifine'); await a.avanti(1); ok(a.finita(), '"Sì, finisci" non finisce');
    if (uguale('righe nello storico', storico().length, 1)) { const x = storico()[0]; ok(!x.f, 'risulta completato invece che interrotto'); circa('tempo salvato', x.t, 98, 2); vogateGiuste(a, x); }
  },
  async 'Chiusura improvvisa: l\'allenamento resta nello storico'() {
    let a = await apri(DUE); await a.parti({ fascia: true }); await a.avanti(200); uguale('righe nello storico prima', storico().length, 0); a.chiudi();
    a = await apri(); if (!uguale('righe nello storico dopo la riapertura', storico().length, 1)) return;
    const x = storico()[0]; ok(!x.f, 'risulta completato invece che interrotto'); ok(x.t >= 184 && x.t <= 201, 'tempo salvato: ' + x.t + ' invece di almeno 184'); circa('vogate salvate', x.v, x.t / 3, 2); uguale('battiti medi', x.m, 130);
    a.tocca('apristoria'); ok(/interrotto/.test(a.testo('lista')), 'nello storico non si legge "interrotto"');
    a.chiudi(); await apri(); uguale('righe dopo un\'altra riapertura', storico().length, 1);
  },
  async 'Quello che non deve entrare nello storico'() {
    let a = await apri(DUE); a.tocca('via'); ok(!a.visibile('rema'), '"Inizia" parte anche senza vogatore');
    a.tocca('demo'); await a.avanti(120); ok(+a.testo('ns') > 0, 'nella prova senza vogatore non si rema'); uguale('salvataggio provvisorio durante la prova', leggi('vogatore-corso'), null);
    await a.finisci(); uguale('righe dopo "Prova senza vogatore"', storico().length, 0); ok(/prova/.test(a.testo('esito')), 'non dice che era una prova'); a.chiudi();
    a = await apri(DUE); await a.parti(); await a.avanti(40); await a.finisci(); uguale('righe dopo un allenamento di 40 secondi', storico().length, 0);
  },
  async 'Due finestre aperte: voto ed eliminazione non cancellano gli altri allenamenti'() {
    let a = await apri(DUE); await a.parti(); await a.avanti(90); await a.finisci(); a.chiudi(); const primo = storico()[0].d;
    const vecchia = await apri(), nuova = await apri(); await nuova.parti(); await nuova.avanti(120); await nuova.finisci(); uguale('righe prima del voto', storico().length, 2); await new Promise(r => setTimeout(r, 100));
    vecchia.tocca('apristoria'); uguale('righe viste nell\'altra finestra', vecchia.w.document.querySelectorAll('#lista li').length, 2);
    vecchia.w.document.querySelectorAll('#lista .apri')[1].click(); vecchia.e('savoto').querySelectorAll('button')[4].click();
    uguale('righe dopo il voto', storico().length, 2); uguale('voto salvato', storico().find(x => x.d === primo).r, 5);
    /* Un terzo allenamento mentre l'altra finestra mostra ancora l'elenco di prima */
    nuova.chiudi(); a = await apri(); await a.parti(); await a.avanti(90); await a.finisci(); uguale('righe dopo il terzo', storico().length, 3);
    vecchia.w.confirm = () => true; vecchia.w.document.querySelector('#lista li:nth-child(2) > button:last-child').click();
    uguale('righe dopo l\'eliminazione', storico().length, 2); ok(!storico().some(x => x.d === primo), 'non ha eliminato la riga scelta');
  },
  async 'Due finestre aperte: allenamento finito nella finestra rimasta indietro'() {
    const uno = await apri(DUE), due = await apri(); await due.parti(); await due.avanti(90); await due.finisci(); due.chiudi();
    /* Ogni finestra ha il suo orologio finto: senza questa attesa i due allenamenti inizierebbero nello stesso istante */
    await uno.avanti(300); await uno.parti(); await uno.avanti(120); await uno.finisci(); uguale('righe nello storico', storico().length, 2);
  },
  async 'Seconda finestra aperta mentre si rema: un solo allenamento, intero'() {
    const a = await apri(DUE); await a.parti(); await a.avanti(100); const altra = await apri(); uguale('righe a metà allenamento', storico().length, 1);
    await a.avanti(100); a.chiudi(); altra.chiudi(); const b = await apri(); uguale('righe dopo la chiusura improvvisa', storico().length, 1); ok(storico()[0].t >= 184, 'resta solo la prima parte: ' + storico()[0].t + ' secondi'); b.chiudi();
    localStorage.clear(); const c = await apri(DUE); await c.parti(); await c.avanti(100); await apri(); const x = await c.completa();
    uguale('righe a fine allenamento', storico().length, 1); ok(x.f, 'non risulta completato'); circa('tempo salvato', x.t, 600, 1); vogateGiuste(c, x);
  },
  async 'Memoria piena: l\'allenamento non salvato entra al salvataggio dopo'() {
    const a = await apri(DUE), scrivi = a.w.Storage.prototype.setItem; await a.parti(); await a.avanti(90);
    a.w.Storage.prototype.setItem = () => { throw new Error('piena'); }; a.tocca('stop'); a.tocca('sifine'); await a.avanti(1); ok(/Non riesco a salvare/.test(a.testo('esito')), 'non dice che non ha salvato');
    a.w.Storage.prototype.setItem = scrivi; a.e('voto').querySelectorAll('button')[4].click(); uguale('righe nello storico', storico().length, 1); uguale('voto salvato', (storico()[0] || {}).r, 5);
  },
  async 'Battiti impossibili ignorati'() {
    const a = await apri(DUE); await a.parti({ fascia: true }); await a.avanti(60);
    for (const b of [300, 255, 12]) { a.F.battiti = b; await a.avanti(3); uguale('battiti sullo schermo con ' + b, a.testo('nb'), '130'); a.F.battiti = 130; await a.avanti(10); }
    a.F.battiti = 0; await a.avanti(3); uguale('battiti sullo schermo con 0', a.testo('nb'), '–'); a.F.battiti = 300; await a.avanti(12); uguale('battiti sullo schermo dopo 12 secondi impossibili', a.testo('nb'), '–'); ok(/Fascia|fascia/.test(a.testo('msg')), 'non avvisa che la fascia non dà dati');
    a.F.battiti = 130; await a.avanti(20); const x = await a.finisci(); uguale('battiti medi', x.m, 130); uguale('battiti massimi', x.x, 130); a.chiudi();
    const b = await apri(); uguale('righe dopo la riapertura', b.w.eval('storico.length'), 1);
  },
  async 'Battiti nella zona giusta: i primi 75 secondi di ogni fase non contano'() {
    const a = await apri(mio(['Riscaldamento', 300, 6, 20], ['Forte', 180, 12, 20], ['Piano', 120, 6, 20], ['Forte', 180, 12, 20], ['Defaticamento', 240, 5, 20]));
    /* Il cuore arriva a metà della zona 70 secondi dopo l'inizio di ogni fase */
    const mete = a.w.eval('fasi().map(f => [f.sec, ...limiti(f)])'); let t = 0; const passi = Array.from(mete, ([sec, da, al]) => { t += sec; return [t - sec + 70, (da + al) / 2]; });
    a.F.battiti = s => (passi.filter(p => s >= p[0]).pop() || [0, 80])[1]; await a.parti({ fascia: true }); const x = await a.completa(); a.tocca('statistiche');
    const m = a.testo('sanum').match(/zona giusta\s*(\d+)%/); ok(m && +m[1] >= 98, 'percentuale: ' + (m ? m[1] : 'non si legge') + ' invece di almeno 98');
    circa('secondi giudicati', somma(x.z), 1020 - 5 * 75, 5); a.chiudi();
    /* Battiti fuori zona per metà del tempo giudicato: la percentuale deve scendere davvero */
    localStorage.clear(); const b = await apri(mio(['Costante', 475, 9, 20])), [da, al] = b.w.eval('limiti(fasi()[0])'); b.F.battiti = s => s < 275 ? (da + al) / 2 : al + 15; await b.parti({ fascia: true }); const y = await b.completa();
    circa('secondi dentro', y.z[1], 200, 5); circa('secondi sopra', y.z[2], 200, 5);
  },
  async 'Remare in pausa non cambia vogate e media'() {
    const a = await apri(DUE); await a.parti(); await a.avanti(200); a.tocca('pausa'); await a.avanti(60); a.tocca('pausa'); await a.avanti(60); const x = await a.finisci();
    circa('media vogate/min', media(x), 20, .3); circa('vogate salvate', x.v, a.V.fatte - 20, 1);
  },
  async 'Le soste non cambiano la media'() {
    for (const r of [16, 24, 30]) {
      localStorage.clear(); const a = await apri(DUE); await a.parti({ ritmo: r }); for (let i = 0; i < 5; i++) { a.V.ritmo = r; await a.avanti(60); a.V.ritmo = 0; await a.avanti(30); }
      const x = await a.finisci(); circa('media vogate/min con cinque soste, a ' + r, media(x), r, .3); vogateGiuste(a, x); a.chiudi();
    }
  },
  async 'Ritmo tenuto: percentuale e serie'() {
    /* 200 secondi giusti, 60 troppo veloci, poi giusti fino alla fine */
    let a = await apri(DUE); await a.parti({ ritmo: s => s >= 200 && s < 260 ? 26 : 20 }); let x = await a.completa();
    if (!ok(x.k, 'il ritmo tenuto non è salvato')) return;
    circa('secondi giudicati', x.k[1], 584, 3); circa('secondi nel ritmo', x.k[0], 524, 6); circa('serie più lunga', x.k[2], 332, 6);
    ok(/Ritmo tenuto: \d+% del tempo/.test(a.testo('esito')), 'manca a fine allenamento'); a.tocca('statistiche'); ok(/Nel ritmo giusto/.test(a.testo('sanum')), 'manca nelle statistiche'); a.chiudi();
    /* La seconda volta è sempre giusta: record e confronto */
    a = await apri(); a.V.ritmo = 0; await a.parti(); x = await a.completa(); uguale('sempre giusto', x.k[0], x.k[1]); uguale('serie intera', x.k[2], x.k[1]); ok(/serie più lunga nel ritmo/.test(a.testo('esito')), 'non segnala il record'); a.tocca('statistiche'); ok(/nel ritmo 100% invece di/.test(a.testo('saprima')), 'manca il confronto'); a.chiudi();
    a = await apri(); uguale('resta dopo la riapertura', a.w.eval('storico[0].k.length'), 3);
  },
  async 'Ritmo tenuto: contatore durante l\'allenamento'() {
    let a = await apri(DUE); await a.parti(); await a.avanti(5); uguale('nei primi 8 secondi', a.testo('serie'), ''); await a.avanti(63); ok(/^in ritmo (0:5\d|1:0\d)$/.test(a.testo('serie')), 'dopo un minuto: ' + a.testo('serie'));
    a.V.ritmo = 28; await a.avanti(10); uguale('fuori ritmo', a.testo('serie'), ''); a.V.ritmo = 20; await a.avanti(30); ok(/^in ritmo 0:2\d$/.test(a.testo('serie')), 'non riparte da zero: ' + a.testo('serie'));
    a.tocca('pausa'); await a.avanti(2); uguale('in pausa', a.testo('serie'), ''); await a.finisci(); a.chiudi();
    a = await apri(); await a.parti(); await a.avanti(40); ok(/^in ritmo/.test(a.testo('serie')), 'stella prima del record: ' + a.testo('serie')); await a.avanti(50); ok(/^★ in ritmo 1:\d\d$/.test(a.testo('serie')) && a.e('serie').classList.contains('record'), 'manca la stella: ' + a.testo('serie'));
  },
  async 'Ritmo tenuto: troppo piano, uscite brevi, pausa, dati persi, Libero'() {
    const prova = async (ritmo, durante) => { localStorage.clear(); const a = await apri(DUE); await a.parti({ ritmo }); await durante(a); const x = await a.finisci(); a.chiudi(); return x.k; };
    let k = await prova(16, a => a.avanti(120)); uguale('nel ritmo a 16 invece di 20', k[0], 0);
    k = await prova(s => s >= 60 && s < 62 ? 26 : 20, a => a.avanti(120)); circa('serie con un\'uscita di 2 secondi', k[2], 110, 4);
    k = await prova(20, async a => { await a.avanti(100); a.tocca('pausa'); await a.avanti(30); a.tocca('pausa'); await a.avanti(60); }); circa('serie prima della pausa', k[2], 92, 3); uguale('fuori ritmo per colpa della pausa', k[1] - k[0], 0);
    k = await prova(20, async a => { await a.avanti(60); a.V.muto = true; await a.avanti(20); a.V.muto = false; await a.avanti(60); }); uguale('fuori ritmo per i dati persi', k[1] - k[0], 0); circa('secondi giudicati senza i dati persi', k[1], 107, 5);
    k = await prova(20, async a => { await a.avanti(60); a.V.ritmo = 0; await a.avanti(30); a.V.ritmo = 20; await a.avanti(60); }); ok(k[1] - k[0] >= 20, 'fermarsi non conta come fuori ritmo'); ok(k[2] < 70, 'fermarsi non rompe la serie: ' + k[2]);
    localStorage.clear(); const b = await apri(); const n = b.w.eval('PROGRAMMI.findIndex(p => p.libero)'); b.chiudi(); const c = await apri({ prog: n }); await c.parti(); await c.avanti(90); uguale('ritmo tenuto in Libero', (await c.finisci()).k, undefined);
  }
};

/* ---------- Difetti già conosciuti (REVISIONE.md) ----------
   Ognuno risponde [presente, spiegazione]. Quando uno risulta risolto conviene farne una prova normale. */
const DIFETTI = {
};

/* ---------- Esecuzione ---------- */
const parametri = new URLSearchParams(location.search), manda = x => fetch('/esito/' + parametri.get('g'), { method: 'POST', body: JSON.stringify(x) });
async function esegui(fa) {
  localStorage.clear(); window.oraIniziale = new Date(2026, 2, 2, 9, 0).getTime(); errori = []; let r;
  try { r = await fa(); } catch (e) { errori.push('la prova si è fermata: ' + e.message); }
  /* Gli errori JavaScript si controllano sempre, in ogni prova */
  aperte.slice().forEach(a => a.chiudi()); return r;
}
addEventListener('load', async () => {
  let fatte = 0;
  try {
    const cerca = parametri.get('solo').toLowerCase(), parte = +parametri.get('parte'), parti = +parametri.get('parti');
    const tutte = [...Object.entries(PROVE).map(x => ['prova', ...x]), ...Object.entries(DIFETTI).map(x => ['difetto', ...x])].filter(x => x[1].toLowerCase().includes(cerca));
    for (const [posto, [tipo, titolo, fa]] of tutte.entries()) {
      if (posto % parti !== parte) continue;
      const r = await esegui(fa), trovati = [...new Set(errori)], storto = !r || trovati.length;
      await manda(tipo === 'prova' ? { tipo, posto, titolo, errori: trovati } : { tipo, posto, titolo, stato: storto ? 'dubbio' : r[0] ? 'presente' : 'risolto', nota: storto ? trovati.join('; ') : r[1] }); fatte++;
    }
    await manda({ tipo: 'fine', fatte });
  } catch (e) { await manda({ tipo: 'fine', fatte, guasto: e.message }); }
});
