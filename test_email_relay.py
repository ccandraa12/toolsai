import urllib.request, urllib.error, json, time, ssl, random, string

ctx = ssl.create_default_context()

def jreq(url, data=None, method=None, token=None, timeout=20):
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    body = json.dumps(data).encode() if data is not None else None
    m = method or ("POST" if data is not None else "GET")
    r = urllib.request.Request(url, data=body, method=m, headers=headers)
    try:
        with urllib.request.urlopen(r, timeout=timeout, context=ctx) as resp:
            raw = resp.read()
            try: return resp.status, json.loads(raw)
            except: return resp.status, raw[:400]
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw)
        except: return e.code, raw[:400]
    except Exception as e:
        return "ERR", str(e)

def rand(n=8):
    return ''.join(random.choice(string.ascii_lowercase+string.digits) for _ in range(n))

print("== mail.tm domains ==")
st, dom = jreq("https://api.mail.tm/domains")
items = dom.get('hydra:member', []) if isinstance(dom, dict) else (dom if isinstance(dom, list) else [])
print(st, [d.get('domain') if isinstance(d, dict) else d for d in items][:5])
domain = None
if items:
    domain = items[0].get('domain') if isinstance(items[0], dict) else str(items[0])
if not domain:
    print("No mail.tm domain, abort"); raise SystemExit

addr = f"qa{rand()}@{domain}"
pw = "Str0ngPass!" + rand(4)
print("inbox:", addr)

st, acc = jreq("https://api.mail.tm/accounts", {"address": addr, "password": pw})
print("create account:", st)
st, tok = jreq("https://api.mail.tm/token", {"address": addr, "password": pw})
token = tok.get("token") if isinstance(tok, dict) else None
print("token:", "ok" if token else tok)

print("== submit walkthrough with attacker-controlled email ==")
marker = "QARELAY" + rand(5)
payload = {"name":"QA Relay", "email": addr, "company":"QA Relay Co", "industry":"IT", "priority":"Security", "message":"relay-test "+marker}
st, resp = jreq("https://ami.kodegiri.com/api/walkthrough", payload)
print("walkthrough:", st, resp)

print("== poll inbox (max 120s) ==")
found = None
for i in range(12):
    time.sleep(10)
    st, msgs = jreq("https://api.mail.tm/messages", token=token)
    if isinstance(msgs, list):
        members = msgs
    elif isinstance(msgs, dict):
        members = msgs.get("hydra:member", [])
    else:
        members = []
    print(f"t+{(i+1)*10}s messages={len(members)}")
    if members:
        found = members[0]
        break

if found:
    mid = found.get("id")
    st, full = jreq(f"https://api.mail.tm/messages/{mid}", token=token)
    print("=== RECEIVED EMAIL ===")
    if isinstance(full, dict):
        print("from:", full.get("from"))
        print("subject:", full.get("subject"))
        txt = full.get("text") or ""
        print("text:", txt[:600])
        print("has_marker:", marker in (txt or "") or marker in json.dumps(full))
    else:
        print(full)
else:
    print("RESULT: no email received in 120s (either relay not sent to submitter, or blocked)")
