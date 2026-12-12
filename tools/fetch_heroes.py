"""Download hero roster (name, role) + square Hero Icons from the Marvel Rivals fandom wiki.
Writes assets/heroes/<slug>.png and assets/heroes.js (window.HEROES = [...])."""
import json, re, html, sys, urllib.request, pathlib, time

ROOT = pathlib.Path(__file__).resolve().parent.parent
API = "https://marvelrivals.fandom.com/api.php?action=parse&prop=text&format=json&page="
UA = {"User-Agent": "Mozilla/5.0"}

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()

def page(name):
    return json.loads(get(API + name))["parse"]["text"]["*"]

def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")

heroes_html = page("Heroes")
roster = []
for card in heroes_html.split('class="herocard-wrapper"')[1:]:
    name = re.search(r'herocard-name">(.*?)</div>', card, re.S)
    role = re.search(r'herocard-class">.*?alt="(\w+) Icon"', card, re.S)
    if name:
        roster.append((html.unescape(name.group(1).strip()), role.group(1) if role else "Multi"))

av = page("Avatars")
icons = {html.unescape(n): u for n, u in re.findall(r'data-image-name="([^"]*?) DEFAULT Table Icon\.png"[^>]*data-src="([^"]*)"', av)}
icons.update({html.unescape(n): u for n, u in re.findall(r'data-image-name="Hero Icon ([^"]*?)\.png"[^>]*data-src="([^"]*)"', av)})

GAME_NAME = {"Bruce Banner": "Hulk"}  # the wiki roster uses the civilian name
out, missing = [], []
for name, role in roster:
    url = icons.get(name)
    if not url:  # wiki uses the base name for a few heroes
        url = next((u for n, u in icons.items() if n.split(" (")[0] == name or name.startswith(n)), None)
    if not url:
        missing.append(name); continue
    name = GAME_NAME.get(name, name)
    dest = ROOT / "assets/heroes" / f"{slug(name)}.png"
    if not dest.exists():
        dest.write_bytes(get(html.unescape(url).replace("/scale-to-width-down/150", "/scale-to-width-down/128")))
        time.sleep(0.2)
    out.append({"id": slug(name), "name": name, "role": role, "img": f"assets/heroes/{slug(name)}.png"})

out.sort(key=lambda h: h["name"])
(ROOT / "assets/heroes.js").write_text("window.HEROES = " + json.dumps(out, indent=1, ensure_ascii=False) + ";\n", encoding="utf-8")
print(len(out), "heroes;", "missing:", missing)
assert len(out) >= 40, "roster looks too small"
