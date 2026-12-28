import json, urllib.request, urllib.parse
B = "https://solidsport.com/api/play_v1/"
def raw(u, origin=None):
    h = {"Accept": "application/json", "User-Agent": "Mozilla/5.0"}
    if origin: h["Origin"] = origin
    r = urllib.request.Request(B + u, headers=h)
    try:
        x = urllib.request.urlopen(r, timeout=20)
        return x.read().decode(), dict(x.headers)
    except Exception as e:
        return "ERR %s" % e, {}
t, h = raw("search/past_streams?query=" + urllib.parse.quote("Nærbø"), "https://sigbjornlerbrekk-tech.github.io")
print("CORS", {k: v for k, v in h.items() if k.lower().startswith("access-control") or k.lower() == "vary"})
for ep in ["past_streams", "upcoming_streams"]:
    for q in ["Nærbø", "Flickor 14 Elit A", "Norden Cup"]:
        for extra in ["", "&per_page=100", "&page=2"]:
            t, _ = raw("search/%s?query=%s%s" % (ep, urllib.parse.quote(q), extra))
            try:
                d = json.loads(t)
                if isinstance(d, dict): print(ep, q, extra, "DICT", list(d.keys())[:8]); d = d.get("data", [])
                print(ep, q, extra, len(d), [(x["title"], x["is_live"], x.get("home_score"), x.get("away_score")) for x in d[:3]])
            except Exception:
                print(ep, q, extra, t[:150])
t, _ = raw("search/past_streams?query=Nærbø".replace("ø", "%C3%B8"))
d = json.loads(t); x = d[0] if isinstance(d, list) else d["data"][0]
for k in ["thumbnail", "price"]: x.pop(k, None)
print(json.dumps(x)[:1500])
