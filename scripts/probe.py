import urllib.request
U = "https://solidsport.com/api/play_v1/search/past_streams?query=N%C3%A6rb%C3%B8"
for o in ["https://sigbjornlerbrekk-tech.github.io", "https://handbollplay.se", "https://solidsport.com"]:
    for m in ["GET", "OPTIONS"]:
        r = urllib.request.Request(U, method=m, headers={"Origin": o, "User-Agent": "Mozilla/5.0", "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "content-type"})
        try:
            x = urllib.request.urlopen(r, timeout=20); print(o, m, x.status, {k: v for k, v in x.headers.items() if "ontrol" in k})
        except Exception as e:
            print(o, m, "ERR", e, getattr(e, "headers", None) and {k: v for k, v in e.headers.items() if "ontrol" in k})
