"""Cut the fawn illustration into a body and four lower legs, packed in one atlas."""
import sys, json
from PIL import Image, ImageDraw, ImageFilter
src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA'); W, H = im.size
# Polygons in source pixels. Cut lines sit at the hind hocks (y=334) and the front elbows (y=300).
legs = {
 'hindFar':  dict(cut=334, poly=[(90,334),(215,334),(208,348),(201,372),(198,512),(90,512)], pivot=(186,334)),
 'hindNear': dict(cut=334, poly=[(215,334),(330,334),(330,512),(198,512),(201,372),(208,348)], pivot=(229,334)),
 'frontNear':dict(cut=300, poly=[(350,300),(436,300),(432,340),(441,512),(340,512)], pivot=(417,300)),
 'frontFar': dict(cut=300, poly=[(436,300),(560,300),(560,512),(441,512),(432,340)], pivot=(452,300)),
}
F = 7  # feather half-width around each cut
def mask(poly, top):
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
    p = [(x, top if y == min(q[1] for q in poly) else y) for x, y in poly]
    d.polygon(p, fill=255); return m
body_alpha = im.getchannel('A').copy()
pieces = []
for name, L in legs.items():
    cut = L['cut']
    region = mask(L['poly'], cut - 2*F)
    # vertical ramps: leg fades in above the cut, body fades out below it
    ramp_leg = Image.new('L', (W, H)); ramp_body = Image.new('L', (W, H))
    pl, pb = ramp_leg.load(), ramp_body.load()
    for y in range(H):
        a = min(1, max(0, (y - (cut - 2*F)) / (2*F)))   # 0 above cut-2F, 1 at cut
        b = 1 - min(1, max(0, (y - (cut - F)) / (2*F)))  # 1 above cut-F, 0 at cut+F
        for x in range(W): pl[x, y] = int(255*a); pb[x, y] = int(255*b)
    from PIL import ImageChops
    leg_m = ImageChops.multiply(region, ramp_leg)
    leg = im.copy(); leg.putalpha(ImageChops.multiply(im.getchannel('A'), leg_m))
    keep = ImageChops.add(ImageChops.invert(region), ImageChops.multiply(region, ramp_body))
    body_alpha = ImageChops.multiply(body_alpha, keep)
    bbox = leg.getchannel('A').point(lambda v: 255 if v > 2 else 0).getbbox()
    pieces.append((name, leg.crop(bbox), bbox, L['pivot']))
body = im.copy(); body.putalpha(body_alpha)
pad = 4
row_h = max(p[1].height for p in pieces) + pad
atlas = Image.new('RGBA', (W, H + row_h), (0, 0, 0, 0)); atlas.paste(body, (0, 0))
x = 0; meta = {'width': W, 'height': H + row_h, 'body': [0, 0, W, H], 'legs': {}}
for name, piece, bbox, pivot in pieces:
    atlas.paste(piece, (x, H + pad))
    meta['legs'][name] = {'atlas': [x, H + pad, piece.width, piece.height], 'source': list(bbox), 'pivot': list(pivot)}
    x += piece.width + pad
assert x <= W, x
atlas.save(out, optimize=True)
print(json.dumps(meta))
