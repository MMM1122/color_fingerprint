"""Cut the fawn illustration into a body and four lower legs, packed in one atlas."""
import sys, json
from PIL import Image, ImageDraw, ImageChops, ImageFilter
src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA'); W, H = im.size
A = im.getchannel('A').load()
# Polygons in source pixels. Cut lines sit at the hind hocks (y=334) and the front elbows (y=300).
# `hoof` is a seed pixel inside each hoof; the leg is the painted shape connected to it.
legs = {
 'hindFar':  dict(cut=334, poly=[(90,334),(215,334),(208,348),(201,372),(198,512),(90,512)], pivot=(186,334), seed=(157,495)),
 'hindNear': dict(cut=334, poly=[(215,334),(330,334),(330,512),(198,512),(201,372),(208,348)], pivot=(229,334), seed=(270,495)),
 'frontNear':dict(cut=300, poly=[(350,300),(436,300),(431,320),(432,340),(441,512),(340,512)], pivot=(417,300), seed=(398,495)),
 'frontFar': dict(cut=300, poly=[(436,300),(560,300),(560,512),(441,512),(432,340),(431,320)], pivot=(452,300), seed=(502,494)),
}
F = 7  # feather half-width around each cut
def mask(poly, top):
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
    p = [(x, top if y == min(q[1] for q in poly) else y) for x, y in poly]
    d.polygon(p, fill=255); return m
def flood(seeds, ok):
    seen = set(seeds); st = list(seeds)
    while st:
        x, y = st.pop()
        for n in ((x+1, y), (x-1, y), (x, y+1), (x, y-1)):
            if n not in seen and 0 <= n[0] < W and 0 <= n[1] < H and ok(*n):
                seen.add(n); st.append(n)
    return seen
# Which painted pixels below each cut belong to which leg. A polygon alone also grabs slivers of the
# neighbouring leg where the two run close together, and those slivers then swing with the wrong leg.
# So each leg is the shape connected to its hoof inside its polygon; leftover specks inside the polygons
# go to whichever leg they touch.
inside = {n: mask(L['poly'], L['cut']).load() for n, L in legs.items()}
owned = {}
for n, L in legs.items():
    pin = inside[n]
    owned[n] = flood([L['seed']], lambda x, y: y >= L['cut'] and A[x, y] > 8 and pin[x, y])
taken = set().union(*owned.values())
for n, L in legs.items():
    for y in range(L['cut'], H):
        for x in range(W):
            if inside[n][x, y] and A[x, y] > 8 and (x, y) not in taken:
                speck = flood([(x, y)], lambda a, b: b >= L['cut'] and A[a, b] > 8 and (a, b) not in taken)
                touch = {m for m, px in owned.items() for a, b in speck
                         if any(q in px for q in ((a+1, b), (a-1, b), (a, b+1), (a, b-1)))}
                home = min(touch, key=lambda m: m != n) if touch else None  # prefer the polygon's own leg
                if home: owned[home] |= speck
                taken |= speck
# Grow every leg upward through the feather band at once, so each band pixel goes to the leg it is nearest.
from collections import deque
band_owner = {}
seen = {}
queue = deque()
for n, px in owned.items():
    for q in px:
        if q[1] <= legs[n]['cut'] + 1: seen[q] = n; queue.append(q)
while queue:
    x, y = queue.popleft(); n = seen[(x, y)]; top = legs[n]['cut'] - 2*F
    for q in ((x+1, y), (x-1, y), (x, y-1)):
        if q not in seen and 0 <= q[0] < W and top <= q[1] < legs[n]['cut'] and A[q] > 8:
            seen[q] = n; queue.append(q); band_owner.setdefault(n, set()).add(q)
body_alpha = im.getchannel('A').copy()
pieces = []
for name, L in legs.items():
    cut = L['cut']
    px = owned[name]
    shape = Image.new('L', (W, H), 0); sp = shape.load()
    for x, y in px: sp[x, y] = 255
    shape = shape.filter(ImageFilter.MaxFilter(5))  # keep the soft anti-aliased rim
    # Above the cut, the feather band keeps only the painted pixels nearest this leg.
    near = Image.new('L', (W, H), 0); npx = near.load()
    for x, y in band_owner.get(name, ()): npx[x, y] = 255
    band = ImageChops.multiply(mask(L['poly'], cut - 2*F), near.filter(ImageFilter.MaxFilter(5)))
    ImageDraw.Draw(band).rectangle([0, cut, W, H], fill=0)
    below = Image.new('L', (W, H), 0); ImageDraw.Draw(below).rectangle([0, cut, W, H], fill=255)
    region = ImageChops.add(band, ImageChops.multiply(shape, below))
    # vertical ramps: leg fades in above the cut, body fades out below it
    ramp_leg = Image.new('L', (W, H)); ramp_body = Image.new('L', (W, H))
    pl, pb = ramp_leg.load(), ramp_body.load()
    for y in range(H):
        a = min(1, max(0, (y - (cut - 2*F)) / (2*F)))   # 0 above cut-2F, 1 at cut
        b = 1 - min(1, max(0, (y - (cut - F)) / (2*F)))  # 1 above cut-F, 0 at cut+F
        for x in range(W): pl[x, y] = int(255*a); pb[x, y] = int(255*b)
    leg_m = ImageChops.multiply(region, ramp_leg)
    leg = im.copy(); leg.putalpha(ImageChops.multiply(im.getchannel('A'), leg_m))
    keep = ImageChops.add(ImageChops.invert(region), ImageChops.multiply(region, ramp_body))
    body_alpha = ImageChops.multiply(body_alpha, keep)
    bbox = leg.getchannel('A').point(lambda v: 255 if v > 2 else 0).getbbox()
    # Hoof: centre of the lowest opaque rows, so the gait can keep it planted on the ground.
    la = leg.getchannel('A').load()
    xs = [x for y in range(bbox[3] - 14, bbox[3]) for x in range(bbox[0], bbox[2]) if la[x, y] > 128]
    hoof = [round(sum(xs) / len(xs)), bbox[3]]
    pieces.append((name, leg.crop(bbox), bbox, L['pivot'], hoof))
body = im.copy(); body.putalpha(body_alpha)
pad = 6  # transparent gutter between atlas cells so texture filtering never bleeds one leg into another
row_h = max(p[1].height for p in pieces) + pad
atlas = Image.new('RGBA', (W, H + row_h), (0, 0, 0, 0)); atlas.paste(body, (0, 0))
x = 0; meta = {'width': W, 'height': H + row_h, 'body': [0, 0, W, H], 'legs': {}}
for name, piece, bbox, pivot, hoof in pieces:
    atlas.paste(piece, (x, H + pad))
    meta['legs'][name] = {'atlas': [x, H + pad, piece.width, piece.height], 'source': list(bbox), 'pivot': list(pivot), 'hoof': hoof}
    x += piece.width + pad
assert x <= W, x
atlas.save(out, optimize=True)
print(json.dumps(meta))
