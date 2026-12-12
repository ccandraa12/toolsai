import sys, json, base64, hmac, hashlib, time, uuid

def b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b'=')

def sign(secret, sub='1', ttl=3600):
    header = {"alg": "HS256", "typ": "JWT", "kid": str(uuid.uuid4())}
    now = int(time.time())
    payload = {"iat": now, "exp": now + ttl, "sub": sub}
    h = b64(json.dumps(header, separators=(',', ':')).encode())
    p = b64(json.dumps(payload, separators=(',', ':')).encode())
    signing_input = h + b'.' + p
    sig = hmac.new(secret.encode(), signing_input, hashlib.sha256).digest()
    return (signing_input + b'.' + b64(sig)).decode()

if __name__ == '__main__':
    secret = sys.argv[1] if len(sys.argv) > 1 else 'notsecretkey'
    sub = sys.argv[2] if len(sys.argv) > 2 else '1'
    print(sign(secret, sub))
