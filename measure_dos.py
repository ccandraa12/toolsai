import urllib.request, urllib.error, json, time, ssl

BASE = "https://ami.kodegiri.com"
ctx = ssl.create_default_context()

def req(path, data=None, method=None, timeout=8):
    url = BASE + path
    body = json.dumps(data).encode() if data is not None else None
    m = method or ("POST" if data is not None else "GET")
    r = urllib.request.Request(url, data=body, method=m, headers={"Content-Type": "application/json", "User-Agent": "qa"})
    t0 = time.time()
    try:
        with urllib.request.urlopen(r, timeout=timeout, context=ctx) as resp:
            return resp.status, time.time() - t0, resp.read(120)
    except urllib.error.HTTPError as e:
        return e.code, time.time() - t0, e.read(120)
    except Exception as e:
        return "ERR", time.time() - t0, str(e).encode()

print("BASELINE /api/config:", req("/api/config")[0])
print("BASELINE login:", req("/api/auth/login", {"email": "", "password": ""})[0])
print("SENDING crash payload (email as object)...")
print("  crash resp:", req("/api/auth/login", {"email": {"$ne": None}, "password": "x"})[0])
print("POLLING every 1s (config GET | login POST):")
for i in range(1, 13):
    time.sleep(1)
    s1 = req("/api/config")[0]
    s2 = req("/api/auth/login", {"email": "", "password": ""})[0]
    print(f"  t+{i}s  config={s1}  login={s2}")
    if s1 == 200 and s2 == 400:
        print("  -> recovered")
        break
