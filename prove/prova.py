"""Prova automatica di Voga, con vogatore e fascia finti e orologio accelerato.

    python prove/prova.py                      prova i file come sono adesso sul PC
    python prove/prova.py --versione 985e093   prova una versione vecchia presa da git
    python prove/prova.py --solo fascia        solo le prove con "fascia" nel titolo

Esce con 0 se va tutto bene, con 1 se qualcosa non va. Non modifica nessun file e non usa internet.
"""
import argparse, json, mimetypes, queue, secrets, shutil, subprocess, sys, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

QUI = Path(__file__).resolve().parent
RADICE = QUI.parent
BROWSER = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
]
PARTI = 3  # browser aperti insieme: ognuno fa una parte delle prove, con una memoria sua
LIMITE = 120  # secondi: oltre, la prova si considera bloccata
GETTONE = secrets.token_urlsafe(12)
CONTENITORE = '<!DOCTYPE html><meta charset="utf-8"><title>Prova di Voga</title><script src="/prove/prove.js"></script>'
TIPI = {'.js': 'text/javascript', '.html': 'text/html', '.webmanifest': 'application/manifest+json'}


class Guasto(Exception):
    """La prova non ha potuto girare: non dice niente sull'app."""


def git(*argomenti):
    return subprocess.run(['git', '-C', str(RADICE), *argomenti], capture_output=True)


def leggi(nome, versione):
    """Un file del progetto, dal disco o dalla versione di git. None se non esiste."""
    if versione and not nome.startswith('prove/'):
        r = git('show', f'{versione}:{nome}')
        return r.stdout if r.returncode == 0 else None
    p = (RADICE / nome).resolve()
    return p.read_bytes() if RADICE in p.parents and p.is_file() else None


def app_con_finti(versione):
    """app.html con i sensori finti subito prima dello script dell'app."""
    b = leggi('app.html', versione)
    if b is None:
        raise Guasto('non trovo app.html')
    if b.count(b'<script>') != 1:
        raise Guasto('app.html non ha più un solo <script>: va aggiornato prove/prova.py')
    return b.replace(b'<script>', b'<script src="/prove/finti.js"></script>\n<script>')


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        # Quando la prova chiude un riquadro il browser lascia a metà le immagini: è normale
        if not isinstance(sys.exc_info()[1], ConnectionError):
            super().handle_error(request, client_address)


def server(app, versione, arrivi):
    class Risponde(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def manda(self, codice, corpo=b'', tipo='text/plain'):
            self.send_response(codice)
            self.send_header('Content-Type', tipo + ('; charset=utf-8' if tipo.startswith('text/') else ''))
            self.send_header('Content-Length', str(len(corpo)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(corpo)

        def do_GET(self):
            nome = unquote(urlsplit(self.path).path).lstrip('/')
            if nome == 'contenitore':
                return self.manda(200, CONTENITORE.encode(), 'text/html')
            corpo = app if nome == 'app.html' else leggi(nome, versione)
            if corpo is None:
                return self.manda(404)
            est = Path(nome).suffix
            self.manda(200, corpo, TIPI.get(est) or mimetypes.types_map.get(est, 'application/octet-stream'))

        def do_POST(self):
            if urlsplit(self.path).path != '/esito/' + GETTONE:
                return self.manda(404)
            arrivi.put(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
            self.manda(204)

    s = Server(('127.0.0.1', 0), Risponde)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


def apri_browser(indirizzo, profilo):
    exe = next((b for b in BROWSER if Path(b).is_file()), None)
    if not exe:
        raise Guasto('non trovo né Chrome né Edge')
    return subprocess.Popen([
        exe, '--headless=new', f'--user-data-dir={profilo}', '--no-first-run', '--no-default-browser-check',
        '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-component-update',
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--mute-audio',
        '--window-size=1000,700', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', indirizzo,
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def chiudi_browser(p):
    """Chiude solo il browser avviato qui, con i suoi processi figli."""
    if p.poll() is None:
        if sys.platform == 'win32':
            subprocess.run(['taskkill', '/T', '/F', '/PID', str(p.pid)], capture_output=True)
        else:
            p.kill()
    p.wait(10)


def cancella(cartella):
    for _ in range(20):  # Windows tiene occupati i file ancora per un attimo
        shutil.rmtree(cartella, ignore_errors=True)
        if not cartella.exists():
            return
        time.sleep(.25)
    print(f'Attenzione: non riesco a cancellare la cartella temporanea {cartella}')


def racconta(e):
    if e['tipo'] == 'difetto':
        parola = {'presente': 'DIFETTO NOTO', 'risolto': 'RISOLTO'}.get(e['stato'], 'NON CAPITO')
        print(f"  {parola:<13}{e['titolo']}\n{'':15}{e['nota']}", flush=True)
        return
    print(f"  {'ERRORE' if e['errori'] else 'ok':<8}{e['titolo']}", flush=True)
    for x in e['errori']:
        print(f'            - {x}', flush=True)


def esegui(versione, solo):
    app, arrivi, inizio = app_con_finti(versione), queue.Queue(), time.monotonic()
    server_aperti, browser, profili = [], [], []
    esiti, attesa, finite, attese = [], {}, 0, 0
    try:
        for i in range(PARTI):
            # Una porta diversa per parte: per il browser sono siti diversi, quindi lo storico non si mescola
            s = server(app, versione, arrivi)
            server_aperti.append(s)
            profili.append(Path(tempfile.mkdtemp(prefix='voga-prova-')))
            browser.append(apri_browser(f'http://127.0.0.1:{s.server_port}/contenitore?g={GETTONE}&parte={i}&parti={PARTI}&solo={quote(solo)}', profili[-1]))
        while finite < PARTI:
            if time.monotonic() - inizio > LIMITE:
                raise Guasto(f'la prova si è bloccata: dopo {LIMITE} secondi non è finita')
            try:
                e = arrivi.get(timeout=1)
            except queue.Empty:
                if any(p.poll() is not None for p in browser):
                    raise Guasto('il browser si è chiuso da solo')
                continue
            if e['tipo'] == 'fine':
                if e.get('guasto'):
                    raise Guasto(e['guasto'])
                finite, attese = finite + 1, attese + e['fatte']
                continue
            # I risultati arrivano mescolati: si mostrano nell'ordine delle prove
            attesa[e['posto']] = e
            while len(esiti) in attesa:
                e = attesa.pop(len(esiti))
                if e['tipo'] == 'difetto' and not any(x['tipo'] == 'difetto' for x in esiti):
                    print('\nDifetti già conosciuti (non fanno fallire la prova)')
                esiti.append(e)
                racconta(e)
        if len(esiti) != attese:
            raise Guasto('non tutti i risultati sono arrivati')
        return esiti, time.monotonic() - inizio
    finally:
        for p in browser:
            chiudi_browser(p)
        for s in server_aperti:
            s.shutdown()
            s.server_close()
        for c in profili:
            cancella(c)


def main():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(errors='replace', **({} if sys.stdout.isatty() else {'encoding': 'utf-8'}))
    a = argparse.ArgumentParser(description='Prova automatica di Voga')
    a.add_argument('--versione', help='versione di git da provare, per esempio 985e093')
    a.add_argument('--solo', default='', help='solo le prove che hanno questo testo nel titolo')
    a = a.parse_args()
    versione = None
    try:
        if a.versione:
            r = git('rev-parse', '--verify', '--quiet', '--end-of-options', a.versione + '^{commit}')
            if r.returncode:
                raise Guasto(f'non trovo la versione {a.versione} in git')
            versione = r.stdout.decode().strip()
        print('Prova di Voga, ' + (f'versione {versione[:7]}' if versione else 'file attuali') + '\n', flush=True)
        esiti, durata = esegui(versione, a.solo)
    except Guasto as e:
        print(f'\nPROVA NON RIUSCITA: {e}.')
        return 1
    except KeyboardInterrupt:
        print('\nProva interrotta.')
        return 1
    prove = [e for e in esiti if e['tipo'] == 'prova']
    rotte = [e for e in prove if e['errori']]
    risolti = [e for e in esiti if e['tipo'] == 'difetto' and e['stato'] == 'risolto']
    dubbi = [e for e in esiti if e['tipo'] == 'difetto' and e['stato'] not in ('risolto', 'presente')]
    if not esiti:
        print('PROVA NON RIUSCITA: nessuna prova con questo nome.')
        return 1
    print()
    if risolti:
        print(f'Difetti noti che ora risultano risolti: {len(risolti)}. Si possono trasformare in prove normali.')
    if dubbi:
        print(f'Difetti noti che la prova non riesce più a controllare: {len(dubbi)}. Vanno guardati.')
    if rotte:
        print(f'NON VA: {len(rotte)} prove su {len(prove)} hanno trovato errori ({durata:.0f} secondi).')
        return 1
    if a.solo:
        print(f'Nessun errore, ma era solo una parte delle prove: {len(esiti)} controlli ({durata:.0f} secondi).')
        return 0
    print(f'TUTTO BENE: {len(prove)} prove su {len(prove)} ({durata:.0f} secondi).')
    return 0


if __name__ == '__main__':
    sys.exit(main())
