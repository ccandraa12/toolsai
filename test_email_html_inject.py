import urllib.request, urllib.error, json, time, ssl, random, string
ctx = ssl.create_default_context()
def jreq(url, data=None, method=None, token=None, timeout=25):
    h={"Content-Type":"application/json","Accept":"application/json"}
    if token: h["Authorization"]="Bearer "+token
    body=json.dumps(data).encode() if data is not None else None
    r=urllib.request.Request(url,data=body,method=method or ("POST" if data is not None else "GET"),headers=h)
    try:
        with urllib.request.urlopen(r,timeout=timeout,context=ctx) as resp:
            raw=resp.read()
            try: return resp.status,json.loads(raw)
            except: return resp.status,raw[:300]
    except urllib.error.HTTPError as e:
        raw=e.read()
        try: return e.code,json.loads(raw)
        except: return e.code,raw[:300]
    except Exception as e:
        return "ERR",str(e)
def rand(n=8): return ''.join(random.choice(string.ascii_lowercase+string.digits) for _ in range(n))
st,dom=jreq("https://api.mail.tm/domains")
items=dom.get('hydra:member',[]) if isinstance(dom,dict) else (dom if isinstance(dom,list) else [])
domain=items[0].get('domain') if isinstance(items[0],dict) else str(items[0])
addr=f"qa{rand()}@{domain}"; pw="Str0ngPass!"+rand(4)
print("inbox:",addr); print("create:",jreq("https://api.mail.tm/accounts",{"address":addr,"password":pw})[0])
st,tok=jreq("https://api.mail.tm/token",{"address":addr,"password":pw}); token=tok.get("token")
LINK='<a href="https://evil9x7q.example/verify">Verify Account</a>'
IMG='<img src="https://evil9x7q.example/pixel.png">'
payload={"name":"QA","email":addr,"company":"QA Corp","industry":LINK,"priority":IMG,"message":"hello"}
print("walkthrough:",jreq("https://ami.kodegiri.com/api/walkthrough",payload)[0])
found=None
for i in range(8):
    time.sleep(8)
    st,msgs=jreq("https://api.mail.tm/messages",token=token)
    members=msgs if isinstance(msgs,list) else (msgs.get('hydra:member',[]) if isinstance(msgs,dict) else [])
    print(f"t+{(i+1)*8}s messages={len(members)}")
    if members: found=members[0]; break
if found:
    st,full=jreq(f"https://api.mail.tm/messages/{found['id']}",token=token)
    html=(full.get("html")[0] if isinstance(full.get("html"),list) else (full.get("html") or ""))
    print("--- HTML around industry/priority ---")
    import re
    for m in re.finditer(r'.{60}(evil9x7q|Verify Account|pixel).{60}', html):
        print("...", m.group(0), "...")
    print("RAW_ANCHOR:", LINK in html)
    print("ESCAPED_ANCHOR:", '&lt;a href' in html)
    print("RAW_IMG:", IMG in html)
    print("ESCAPED_IMG:", '&lt;img' in html)
else:
    print("no email")
