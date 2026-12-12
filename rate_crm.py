import urllib.request, urllib.error, urllib.parse, json, time, ssl, http.cookiejar
ctx = ssl.create_default_context()
cj = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj), urllib.request.HTTPSHandler(context=ctx))
opener.addheaders=[("User-Agent","Mozilla/5.0"),("Accept","application/json")]
opener.open("https://crm.kodegiri.com/sanctum/csrf-cookie",timeout=15).read()
xsrf=None
for c in cj:
    if c.name=="XSRF-TOKEN": xsrf=urllib.parse.unquote(c.value)
def login(email,pw):
    data=urllib.parse.urlencode({"email":email,"password":pw}).encode()
    r=urllib.request.Request("https://crm.kodegiri.com/login",data=data,method="POST",headers={
        "Content-Type":"application/x-www-form-urlencoded","Accept":"application/json",
        "X-XSRF-TOKEN":xsrf or "","X-Requested-With":"XMLHttpRequest","Referer":"https://crm.kodegiri.com/login"})
    t0=time.time()
    try:
        with opener.open(r,timeout=10) as resp: return resp.status,int((time.time()-t0)*1000)
    except urllib.error.HTTPError as e: return e.code,int((time.time()-t0)*1000)
    except Exception: return "ERR",0
rows=[]
for i in range(12):
    s,ms=login(f"nobody{i}9x7q@example.com","wrongpass")
    rows.append(s)
    time.sleep(0.2)
print("CRM login burst statuses:", rows)
print("429 count:", rows.count(429))
