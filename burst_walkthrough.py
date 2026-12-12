import urllib.request, urllib.error, json, time, ssl, random, string
ctx = ssl.create_default_context()
def jreq(url, data=None, method=None, token=None, timeout=15):
    h={"Content-Type":"application/json","Accept":"application/json"}
    if token: h["Authorization"]="Bearer "+token
    body=json.dumps(data).encode() if data is not None else None
    r=urllib.request.Request(url,data=body,method=method or ("POST" if data is not None else "GET"),headers=h)
    try:
        with urllib.request.urlopen(r,timeout=timeout,context=ctx) as resp:
            return resp.status, resp.read(200)
    except urllib.error.HTTPError as e:
        return e.code, e.read(200)
    except Exception as e:
        return "ERR", str(e).encode()
def rand(n=8): return ''.join(random.choice(string.ascii_lowercase+string.digits) for _ in range(n))
st,dom=jreq("https://api.mail.tm/domains")
items=dom if isinstance(dom,list) else (dom.get('hydra:member',[]) if isinstance(dom,dict) else [])
domain=items[0].get('domain') if isinstance(items[0],dict) else str(items[0])
addr=f"qa{rand()}@{domain}"
print("inbox:",addr)
print("acct:",jreq("https://api.mail.tm/accounts",{"address":addr,"password":"Str0ngPass!"+rand(4)})[0])
codes=[]
for i in range(5):
    s,b=jreq("https://ami.kodegiri.com/api/walkthrough",{"name":f"Burst {i}","email":addr,"company":"QA","industry":"IT","priority":"P","message":"burst"})
    codes.append(s)
    time.sleep(0.3)
print("walkthrough burst codes:", codes)
print("429 count:", codes.count(429))
