import os, re, subprocess, time
import xml.etree.ElementTree as ET
APP = "dating.tact.development"
os.makedirs("shots", exist_ok=True)
def adb(*a, timeout=90): return subprocess.run(["adb", *a], capture_output=True, timeout=timeout).stdout
def shell(l): return adb("shell", l).decode(errors="replace")
n = 0
def shot(name):
    global n; n += 1
    open(f"shots/{n:02d}-{name}.png", "wb").write(adb("exec-out", "screencap", "-p"))
def nodes():
    if "dumped" not in shell("uiautomator dump /sdcard/s.xml"): return []
    try: root = ET.fromstring(adb("exec-out", "cat", "/sdcard/s.xml"))
    except ET.ParseError: return []
    return [(x.get("text") or x.get("content-desc"), [int(i) for i in re.findall(r"\d+", x.get("bounds"))]) for x in root.iter("node")]
def tap(pattern, within=30):
    end = time.time() + within
    while time.time() < end:
        for w, (a, b, c, d) in nodes():
            if w and re.search(pattern, w):
                shell(f"input tap {(a+c)//2} {(b+d)//2}"); time.sleep(2); return
        time.sleep(1)
    print("NOT THERE", pattern, [w for w, _ in nodes() if w])
def say(name): print(name, [w for w, _ in nodes() if w], "alive" if shell(f"pidof {APP}").strip() else "GONE", flush=True)
shell("settings put global hide_error_dialogs 1")
print(adb("install", "try.apk", timeout=240).decode())
adb("logcat", "-c")
shell(f"monkey -p {APP} -c android.intent.category.LAUNCHER 1")
tap("Try picking", 90)
time.sleep(15); shot("city"); say("city")
# To the middle of the map stays, a tap moves and comes close.
shell("input tap 640 700"); time.sleep(12); shot("tapped"); say("tapped")
for i, (x, y) in enumerate([(600, 900), (300, 1000), (800, 700)]):
    shell(f"input swipe {x} {y} {x-250} {y-120} 400"); time.sleep(6); shot(f"moved{i}"); say(f"moved{i}")
tap("^Meet here$|Meet here"); shot("picked"); say("picked")
tap("Try viewing"); time.sleep(10); shot("view"); say("view")
log = adb("logcat", "-d").decode(errors="replace")
for l in log.splitlines():
    if re.search(r"ReactNativeJS|AndroidRuntime|Fatal signal|[Mm]ap[Ll]ibre|Mbgl|MLRN", l): print(l[:300])
subprocess.run(["pip", "install", "-q", "--break-system-packages", "pillow"])
import base64, glob, io, site, importlib; importlib.reload(site)
from PIL import Image
pics = [Image.open(p).convert("RGB") for p in sorted(glob.glob("shots/*.png"))]
pics = [p.resize((420, p.height * 420 // p.width)) for p in pics]
sheet = Image.new("RGB", (430 * len(pics), pics[0].height))
for i, p in enumerate(pics): sheet.paste(p, (430 * i, 0))
out = io.BytesIO(); sheet.save(out, "JPEG", quality=75)
code = base64.b64encode(out.getvalue()).decode()
for at in range(0, len(code), 4000): print("SHEET " + code[at:at + 4000])
