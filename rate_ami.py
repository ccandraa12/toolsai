import urllib.request, urllib.error, json, time, ssl
ctx = ssl.create_default_context()
def req(email, pw, timeout=8):
    body=json.dumps({"email":email,"password":pw}).encode()
    r=urllib.request.Request("https://ami.kodegiri.com/api/auth/login",data=body,method="POST",headers={"Content-Type":"application/json","User-Agent":"qa"})
    t0=time.time()
    try:
        with urllib.request.urlopen(r,timeout=timeout,context=ctx) as resp:
            return resp.status,int((time.time()-t0)*1000)
    except urllib.error.HTTPError as e:
        return e.code,int((time.time()-t0)*1000)
    except Exception as e:
        return "ERR",int((time.time()-t0)*1000)
rows=[]
for i in range(12):
    s,ms=req(f"nobody{i}9x7q@example.com","wrongpass")
    rows.append(f"{s}")
    time.sleep(0.2)
print("AMI login burst statuses:", ", ".join(rows))
print("429 count:", rows.count("429"))
