/* Orologio, vogatore e fascia finti. prova.py mette questo file in app.html prima dello script dell'app:
   il file vero non cambia. Tutto si comanda da window.finti (lo usa prove.js). */
(() => {
  const errori = [], nota = (dove, e) => errori.push(dove + ': ' + (e && e.message || e));
  addEventListener('error', e => { if (e.message) nota('errore', e.message + ' (riga ' + e.lineno + ')'); });
  addEventListener('unhandledrejection', e => nota('promessa fallita', e.reason));

  /* ---------- Orologio ----------
     Il tempo passa solo quando lo dice la prova. "mondo" = timer dei sensori, che vanno avanti anche se l'app è ferma */
  const DataVera = Date, T0 = parent.oraIniziale;
  let T = 0, prossimoId = 1, fermo = false; const timer = new Map();
  performance.now = () => T;
  window.Date = class extends DataVera { constructor(...a) { a.length ? super(...a) : super(T0 + T); } static now() { return T0 + T; } };
  const metti = (fa, ms, ogni, mondo) => { const id = prossimoId++; timer.set(id, { fa, quando: T + Math.max(1, +ms || 0), ogni, mondo }); return id; };
  window.setTimeout = (fa, ms, ...a) => metti(() => fa(...a), ms);
  window.setInterval = (fa, ms, ...a) => metti(() => fa(...a), ms, Math.max(1, ms));
  window.clearTimeout = window.clearInterval = id => { timer.delete(id); };
  /* Due fotogrammi al secondo: qui non si misura la fluidità */
  window.requestAnimationFrame = fa => metti(() => fa(T), 500);
  window.cancelAnimationFrame = window.clearTimeout;

  /* Dopo ogni timer lascia girare le promesse dell'app, con un messaggio vero del browser */
  const canale = new MessageChannel(); let sveglia = null;
  canale.port1.onmessage = () => sveglia();
  const respiro = () => new Promise(r => { sveglia = r; canale.port2.postMessage(0); });
  async function finoA(fine, soloMondo) {
    for (;;) {
      let id = 0, x = null; for (const [k, t] of timer) if (t.quando <= fine && (!soloMondo || t.mondo) && (!x || t.quando < x.quando)) { id = k; x = t; }
      if (!x) break;
      T = Math.max(T, x.quando); if (x.ogni) x.quando = T + x.ogni; else timer.delete(id);
      try { x.fa(); } catch (e) { nota('errore in un timer', e); }
      await respiro();
    }
    T = fine; await respiro();
  }
  const avanti = sec => finoA(T + sec * 1000);

  /* App congelata in secondo piano: i suoi timer non girano, i sensori continuano.
     coda = al ritorno Chrome consegna tutti insieme i dati arrivati nel frattempo; altrimenti sono persi */
  let nascosta = false, inCoda = null;
  Object.defineProperty(document, 'hidden', { get: () => nascosta, configurable: true });
  Object.defineProperty(document, 'visibilityState', { get: () => nascosta ? 'hidden' : 'visible', configurable: true });
  const visibile = si => { nascosta = !si; document.dispatchEvent(new Event('visibilitychange')); };
  async function ferma(sec, coda) {
    visibile(false); fermo = true; inCoda = coda ? [] : null;
    await finoA(T + sec * 1000, true);
    fermo = false; visibile(true); const l = inCoda || []; inCoda = null; l.forEach(f => f()); await respiro();
  }

  /* ---------- Bluetooth ---------- */
  const errore = (nome, t) => Object.assign(new Error(t), { name: nome });
  class Caratteristica extends EventTarget {
    constructor(d) { super(); this.d = d; this.giro = d.giro; this.attiva = false; }
    get viva() { return this.d.gatt.connected && this.giro === this.d.giro; }
    async startNotifications() { if (!this.viva) throw errore('NetworkError', 'GATT Server is disconnected.'); this.attiva = true; return this; }
    manda(b) {
      if (!this.viva || !this.attiva) return;
      const via = () => { this.value = new DataView(Uint8Array.from(b).buffer); this.dispatchEvent(new Event('characteristicvaluechanged')); };
      if (!fermo) via(); else if (inCoda) inCoda.push(via);
    }
    async writeValueWithResponse(u8) { if (!this.viva) throw errore('NetworkError', 'GATT Server is disconnected.'); this.d.comando(this, [...u8]); }
  }
  /* Un sensore: come in Chrome, a ogni collegamento le caratteristiche sono nuove e quelle vecchie non mandano più nulla */
  class Sensore extends EventTarget {
    constructor(servizio) {
      super(); const d = this; Object.assign(d, { servizio, giro: 0, raggiungibile: true, muto: false, tentativi: 0, scelte: 0, car: {} });
      d.gatt = {
        connected: false,
        async connect() {
          d.tentativi++; await new Promise(r => metti(r, d.raggiungibile ? 300 : 2000, 0, true));
          if (!d.raggiungibile) throw errore('NetworkError', 'Connection attempt failed.');
          if (!d.gatt.connected) { d.gatt.connected = true; d.giro++; d.car = {}; d.nuovoGiro(); }
          return d.gatt;
        },
        async getPrimaryService(s) {
          if (!d.gatt.connected) throw errore('NetworkError', 'GATT Server is disconnected.');
          if (s !== d.servizio) throw errore('NotFoundError', 'No Services matching UUID found.');
          return { getCharacteristic: async c => d.car[c] ||= new Caratteristica(d) };
        }
      };
      metti(() => d.batti(), 1000, 1000, true);
    }
    nuovoGiro() {}
    comando() {}
    scollega() { this.raggiungibile = false; this.gatt.connected = false; this.dispatchEvent(new Event('gattserverdisconnected')); }
  }

  /* ritmo: vogate al minuto, oppure una funzione dei secondi dalla prima vogata.
     ignora: risponde "accettato" ma non cambia il livello, come fa quello vero con i comandi che non capisce */
  const V = Object.assign(new Sensore(0x1826), {
    livello: 3, ritmo: 0, ignora: false, comandi: [], conto: 1234, parte: 0, ultima: -1e9, spm: 0, primo: null, fatte: 0, controllo: false,
    nuovoGiro() { V.controllo = false; },
    batti() {
      const r = typeof V.ritmo === 'function' ? V.ritmo(V.primo === null ? 0 : (T - V.primo) / 1000) : V.ritmo;
      if (r > 0) { V.parte += r / 60; if (V.primo === null) V.parte = 1; if (V.parte > .999999) { V.parte = Math.max(0, V.parte - 1); V.conto = V.conto + 1 & 65535; V.fatte++; V.ultima = T; V.primo ??= T; } }
      /* Dopo l'ultima vogata il ritmo resta fermo qualche secondo, poi va a zero */
      V.spm = r > 0 ? r : T - V.ultima < 4000 ? V.spm : 0;
      const c = V.car[0x2AD1]; if (!c || V.muto) return;
      c.manda([0xff, 0, 0x1a, 0x18, 0, 0, 0, 0, 0x77, 1, 0, 0, 0x2e, 0, V.livello, 0]);
      c.manda([0, 0x0b, Math.round(V.spm * 2), V.conto & 255, V.conto >> 8, 0, 0, 0, 0, 0, 0, 0x12, 0]);
    },
    comando(c, b) {
      V.comandi.push(b); if (b[0] === 0) V.controllo = true;
      metti(() => c.manda([0x80, b[0], V.controllo ? 1 : 5]), 30, 0, true);
      if (b[0] === 4 && b.length === 3 && V.controllo && !V.ignora) metti(() => { V.livello = (b[1] | b[2] << 8) / 10; }, 500, 0, true);
    }
  });
  /* battiti: un numero o una funzione dei secondi dalla prima vogata. Sopra 255 usa il formato a due byte, previsto dallo standard */
  const F = Object.assign(new Sensore(0x180D), {
    battiti: 130,
    batti() {
      const c = F.car[0x2A37]; if (!c || F.muto) return;
      const b = Math.round(typeof F.battiti === 'function' ? F.battiti(V.primo === null ? 0 : (T - V.primo) / 1000) : F.battiti);
      c.manda(b > 255 ? [1, b & 255, b >> 8] : [0, b]);
    }
  });
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: {
    async requestDevice(o) { const d = o.filters[0].services[0] === 0x1826 ? V : F; d.scelte++; return d; }
  } });

  /* Il service worker terrebbe in memoria versioni vecchie dei file */
  if (navigator.serviceWorker) Object.defineProperty(navigator.serviceWorker, 'register', { value: async () => ({}) });

  window.finti = { avanti, ferma, adesso: () => T, data: () => T0 + T, V, F, errori };
})();
