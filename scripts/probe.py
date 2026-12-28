import json, sys, urllib.request, urllib.parse, collections
B = "https://solidsport.com/api/play_v1/"
def get(u):
    r = urllib.request.Request(B + u, headers={"Accept": "application/json", "User-Agent": "Mozilla/5.0"})
    try:
        return urllib.request.urlopen(r, timeout=20).read().decode()
    except Exception as e:
        return "ERR %s" % e
for p in ["channel_slug", "subdomain", "company", "company_subdomain", "channel", "company_slug", "display_company", "domain", "channel_subdomain"]:
    t = get("timeline_objects/collections/livestreams?%s=norden-cup&per_page=100" % p)
    try:
        d = json.loads(t); d = d if isinstance(d, list) else d.get("data", [])
        print(p, len(d), collections.Counter(x["display_company"]["subdomain"] for x in d).most_common(3))
    except Exception as e:
        print(p, "ERR", t[:200])
t = get("timeline_objects/collections/livestreams?per_page=1")
try:
    d = json.loads(t); d = d if isinstance(d, list) else d["data"]; x = d[0]; x.pop("thumbnail", None); print("ITEM", json.dumps(x)[:2500])
except Exception as e:
    print("ITEM ERR", t[:300])
for u in ["games?channel_slug=norden-cup", "companies/norden-cup/games", "companies/norden-cup/timeline_objects", "events", "companies/norden-cup/events", "search/upcoming_streams?query=Akra", "search/past_streams?query=Akra"]:
    print("==", u, get(u)[:700])
