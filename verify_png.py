import glob, os, struct
try:
    from PIL import Image
    HAVE_PIL = True
except Exception:
    HAVE_PIL = False

def png_size(f):
    with open(f, 'rb') as fh:
        sig = fh.read(8)
        if sig != b'\x89PNG\r\n\x1a\n':
            return None
        fh.read(4)
        chunk = fh.read(4)
        if chunk != b'IHDR':
            return None
        w, h = struct.unpack('>II', fh.read(8))
        return w, h

print("PIL:", HAVE_PIL)
for f in sorted(glob.glob(os.path.join('poc_screenshots', '*.png'))):
    base = os.path.basename(f)
    sz = os.path.getsize(f)
    dim = png_size(f)
    line = f"{base:32} {sz:>7}B dims={dim}"
    if HAVE_PIL:
        try:
            im = Image.open(f).convert('RGB')
            small = im.resize((60, 40))
            uniq = len(set(list(small.getdata())))
            line += f" distinct_sampled={uniq}"
        except Exception as e:
            line += f" PIL_ERR={e}"
    print(line)
