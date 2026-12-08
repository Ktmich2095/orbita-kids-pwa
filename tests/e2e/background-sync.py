import json, sqlite3, time
from playwright.sync_api import sync_playwright

BASE = "http://localhost:4173"
DB = "/tmp/e2e.sqlite"
def applied(cid):
    c = sqlite3.connect(DB); r = c.execute("select status from changes where id=?", (cid,)).fetchone(); c.close(); return r

with sync_playwright() as p:
    import tempfile
    ctx = p.chromium.launch_persistent_context(tempfile.mkdtemp(), args=["--no-sandbox"], permissions=["notifications"])
    b = ctx
    page = ctx.pages[0] if ctx.pages else ctx.new_page()
    logs = []
    page.on("console", lambda m: logs.append(m.text))
    page.goto(f"{BASE}/demo/docente?to=/cuenta/perfil")
    page.wait_for_selector("text=Perfil y configuración", timeout=20000)
    page.evaluate("navigator.serviceWorker.ready")
    page.reload(); page.wait_for_selector("text=Perfil y configuración", timeout=20000)
    ctrl = page.evaluate("!!navigator.serviceWorker.controller")
    print("SW controla la página:", ctrl)
    print("Background Sync soportado:", page.evaluate("'sync' in ServiceWorkerRegistration.prototype"))

    # 1) Cambio SIN conexión desde la UI -> debe pedir Background Sync
    ctx.set_offline(True)
    page.evaluate("window.dispatchEvent(new Event('offline'))")
    page.get_by_role("switch", name="Abrir enlaces en la app").click()
    time.sleep(1)
    try:
        print("Tags de Background Sync:", page.evaluate("navigator.serviceWorker.ready.then(r => r.sync.getTags())"))
    except Exception as e:
        print("Registro de sync no disponible en este Chromium de pruebas:", str(e).split("\n")[0])
    st = page.evaluate("""async () => { const db = await new Promise(r=>{const q=indexedDB.open('orbita-kids');q.onsuccess=()=>r(q.result)});
      const n = await new Promise(r=>{const q=db.transaction('vault').objectStore('vault').getAllKeys();q.onsuccess=()=>r(q.result)}); return n }""")
    print("Registros cifrados en IndexedDB:", st)
    q = page.evaluate("""async () => {
      const acc = JSON.parse(localStorage.getItem('orbita-kids:v2')).session.account;
      return acc }""")
    print("cuenta:", q)

    # 2) Cerrar la app (sin ventanas) y que el navegador dispare el evento sync
    cdp = ctx.new_cdp_session(page)
    regs = []
    cdp.on("ServiceWorker.workerRegistrationUpdated", lambda e: regs.extend(e.get("registrations", [])))
    cdp.send("ServiceWorker.enable"); time.sleep(0.5)
    page.goto("about:blank")   # ya no hay ventana de la app: el SW debe enviar por su cuenta
    ctx.set_offline(False)
    reg = [r for r in regs if r["scopeURL"].startswith(BASE)][-1]
    cdp.send("ServiceWorker.dispatchSyncEvent", {"origin": BASE, "registrationId": reg["registrationId"], "tag": "orbita-sync", "lastChance": False})
    time.sleep(3)
    c = sqlite3.connect(DB)
    rows = c.execute("select id,type,status,created_at,received_at from changes order by received_at desc limit 3").fetchall()
    prefs = c.execute("select prefs from users where id='ana'").fetchone()
    c.close()
    print("Últimos cambios en el servidor:", rows)
    print("Preferencias de ana:", prefs)
    b.close()
