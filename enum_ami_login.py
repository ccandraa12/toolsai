import urllib.request, urllib.error, json, time, ssl, statistics
ctx = ssl.create_default_context()
def login(email, pw="wrongpass", timeout=8):
    body=json.dumps({"email":email,"password":pw}).encode()
    r=urllib.request.Request("https://ami.kodegiri.com/api/auth/login",data=body,method="POST",headers={"Content-Type":"application/json","User-Agent":"qa"})
    t0=time.time()
    try:
        with urllib.request.urlopen(r,timeout=timeout,context=ctx) as resp:
            resp.read(); return resp.status,(time.time()-t0)*1000
    except urllib.error.HTTPError as e:
        e.read(); return e.code,(time.time()-t0)*1000
    except Exception:
        return "ERR",(time.time()-t0)*1000
cand="admin@kodegiri.com"; rnd="zzznouser9x7q@example.com"
c=[]; r=[]
for i in range(7):
    # interleave to reduce drift
    sc,tc=login(cand); c.append(tc)
    sr,tr=login(rnd); r.append(tr)
    time.sleep(0.15)
print("candidate",cand,"median_ms=%.1f"%statistics.median(c),"min=%.1f"%min(c),"status_last",sc)
print("random   ",rnd,"median_ms=%.1f"%statistics.median(r),"min=%.1f"%min(r),"status_last",sr)
print("diff_ms=%.1f"%(statistics.median(c)-statistics.median(r)))

