import base64, io, os, re, subprocess, time, traceback
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw

APP = "dating.tact.development"
shots = []
GO_ON = ("check runs", "saved", "pause", "stop", "like", "talk", "menu in chat", "camera in chat", "take photo", "send photo", "voice first", "voice", "change", "circle", "feed", "send message", "write")

def adb(*args, timeout=60):
    return subprocess.run(["adb", *args], capture_output=True, timeout=timeout).stdout

def shell(line, **kw):
    return adb("shell", line, **kw).decode(errors="replace")

def shot(name):
    try:
        picture = Image.open(io.BytesIO(adb("exec-out", "screencap", "-p"))).convert("RGB")
        picture = picture.resize((324, round(picture.height * 324 / picture.width)))
        ImageDraw.Draw(picture).text((6, 4), f"{len(shots)} {name}", fill="yellow")
        shots.append(picture)
    except Exception as error:
        print("no screenshot", name, error)

def nodes():
    said = shell("uiautomator dump /sdcard/s.xml")
    if "dumped" not in said:
        return []
    try:
        root = ET.fromstring(adb("exec-out", "cat", "/sdcard/s.xml"))
    except ET.ParseError:
        return []
    found = []
    for node in root.iter("node"):
        words = node.get("text") or node.get("content-desc")
        box = [int(n) for n in re.findall(r"\d+", node.get("bounds"))]
        found.append((words, node.get("class"), box, node))
    return found

def find(pattern, within=25):
    end = time.time() + within
    while True:
        there = nodes()
        if any(w and "isn't responding" in w for w, *_ in there):
            print("   the emulator is slow:", [w for w, *_ in there if w])
            shell("am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS")
        for words, kind, box, _ in there:
            if words and re.search(pattern, words):
                return box
        if time.time() > end:
            raise AssertionError(f"not there: {pattern}")
        time.sleep(1)

def tap(pattern, within=25):
    a, b, c, d = find(pattern, within)
    shell(f"input tap {(a + c) // 2} {(b + d) // 2}")
    time.sleep(1.5)

def field(value):
    for _, kind, (a, b, c, d), _ in nodes():
        if kind and kind.endswith("EditText"):
            shell(f"input tap {(a + c) // 2} {(b + d) // 2}")
            time.sleep(1)
            shell(f"input text '{value}'")
            time.sleep(1)
            return
    raise AssertionError("no field")

def maybe(pattern, within=6):
    try:
        tap(pattern, within)
    except AssertionError:
        pass

def step(name, do):
    print(f"== {name}", flush=True)
    try:
        do()
        print("   fine", flush=True)
        good = True
    except Exception as error:
        print("   FAILED:", error, flush=True)
        print("   there:", [w for w, *_ in nodes() if w], flush=True)
        good = False
    shot(name + ("" if good else " FAILED"))
    if not shell(f"pidof {APP}").strip():
        print("   THE APP IS GONE", flush=True)
        raise SystemExit(1)
    if not good and name not in GO_ON:
        raise SystemExit(1)
    return good

def wheels():
    places = [(find(f"^{name}$", 10), swipes) for name, swipes in (("Day", 1), ("Month", 1), ("Year", 0))]
    for (a, b, c, d), swipes in places:
        x, y = (a + c) // 2, (b + d) // 2
        for _ in range(swipes):
            shell(f"input swipe {x} {y + 180} {x} {y - 180} 150")
            time.sleep(1.5)
    # x and y are the year's by now.
    for _ in range(12):
        words = " ".join(w for w, *_ in nodes() if w)
        year = re.search(r"Year, (\d+)", words)
        if year and int(year[1]) < 2004:
            return
        shell(f"input swipe {x} {y + 180} {x} {y - 180} 150")
        time.sleep(2)
    raise AssertionError("the year doesn't turn")

def give_photo():
    for _ in range(8):
        shell("mkdir -p /sdcard/Pictures")
        pushed = subprocess.run(["adb", "push", "photo.jpg", "/sdcard/Pictures/photo.jpg"], capture_output=True, text=True)
        shell("content call --uri content://media --method scan_volume --arg external_primary")
        time.sleep(3)
        known = shell("content query --uri content://media/external/images/media --projection _display_name:is_pending")
        if "photo.jpg" in known:
            return
        print("no photo yet:", pushed.stdout, pushed.stderr, known)

def setup():
    """The rest of the profile."""
    for _ in range(7):
        words = [w for w, *_ in nodes() if w]
        if not any(w.startswith("Step ") for w in words):
            break
        if "What are you here for?" in words:
            tap("^A date$")
        step("profile " + next((w for w in words if w.startswith("Step ")), ""), lambda: tap("^(Continue|Done|Finish|Save.*)$"))
        time.sleep(2)

def pass_check():
    """The camera here shows no face, so the server hears from us that it was passed."""
    import sqlite3
    done = 0
    for file in [os.path.join(at, f) for at, _, files in os.walk("apps/server/.alchemy") for f in files if f.endswith(".sqlite")]:
        try:
            db = sqlite3.connect(file, timeout=10)
            done += db.execute(
                "INSERT OR REPLACE INTO face_checks (user_id, passed_at, passed_with) "
                "SELECT user_id, ?, 'phone' FROM profiles WHERE user_id NOT IN (SELECT user_id FROM face_checks)",
                (int(time.time() * 1000),)).rowcount
            db.commit()
        except sqlite3.Error as error:
            if "no such table" not in str(error):
                print(file, error)
    print("passed the check for", done)
    print(subprocess.run(["pnpm", "test-people"], capture_output=True, text=True).stdout[-600:])
    shell(f"am force-stop {APP}")
    shell(f"monkey -p {APP} -c android.intent.category.LAUNCHER 1")
    time.sleep(8)

def main():
    shell("settings put global hide_error_dialogs 1")
    adb("reverse", "tcp:1337", "tcp:1337")
    picture = Image.new("RGB", (1200, 1600), "#7a3344")
    ImageDraw.Draw(picture).ellipse((200, 300, 1000, 1300), fill="#d9b38c")
    picture.save("photo.jpg")
    adb("push", "photo.jpg", "/sdcard/Pictures/photo.jpg")
    shell("am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/photo.jpg")
    shell("content call --uri content://media --method scan_volume --arg external_primary")
    print(adb("install", "try.apk", timeout=240).decode())
    adb("logcat", "-c")
    shell(f"monkey -p {APP} -c android.intent.category.LAUNCHER 1")
    step("welcome", lambda: find("Get started", 60))
    step("sign in", lambda: tap("already have an account"))
    step("phone", lambda: tap("Use my phone number"))
    step("number", lambda: field("512345678"))
    step("send", lambda: tap("Send code"))
    step("code", lambda: tap("Test: fill in the code"))
    step("code sent", lambda: tap("^Continue$"))
    step("born", lambda: find("When were you born"))
    step("wheels", wheels)
    step("born sheet", lambda: tap("^Continue$"))
    step("age", lambda: tap("that's right"))
    if os.environ.get("SKIP_FACE"):
        step("later", lambda: tap("Later, let me"))
    else:
        step("face intro", lambda: tap("Start face check"))
        maybe("While using the app")
        time.sleep(4)
        step("camera", lambda: find("ready"))
        step("check runs", lambda: tap("ready"))
        time.sleep(6)
        shot("check later")
        def leave():
            shell("input keyevent BACK")
            time.sleep(2)
            tap("Later, let me")
        step("back button", leave)
    step("name", lambda: tap("Surprise me"))
    step("to who", lambda: tap("^Continue$"))
    def who():
        tap("^Woman$"); tap("^Men$")
        shell("input swipe 500 1800 500 600 300"); time.sleep(1)
        tap("agree|consent|Tact may")
    step("who", who)
    step("to profile", lambda: tap("^Continue$"))
    time.sleep(2)
    step("photos", lambda: find("Show who you are"))
    give_photo()
    step("picker", lambda: tap("Add a photo"))
    time.sleep(4)
    shot("picker later")
    print("picker:", [(w, b) for w, _, b, _ in nodes() if w])
    step("pick", lambda: tap("Photo taken|photo.jpg"))
    maybe("^(Add|Done|Select).*")
    time.sleep(5)
    shot("photo added")
    step("video", lambda: tap("Say hi on video"))
    maybe("While using the app"); maybe("While using the app")
    time.sleep(3)
    step("film", lambda: tap("Start filming"))
    time.sleep(8)
    step("stop", lambda: shell("input tap 540 2060") if not nodes() else tap("^Stop$"))
    time.sleep(6)
    shot("cut")
    # A video that plays keeps the phone from telling what is on the screen.
    step("pause", lambda: tap("Pause", 15))
    step("use", lambda: tap("Use this video"))
    time.sleep(12)
    step("captions", lambda: tap("^No captions$"))
    time.sleep(8)
    step("saved", lambda: find("Your video"))
    setup()
    pass_check()
    step("feed", lambda: find("They like|Like|You liked|everyone for", 40))
    shot("feed later")
    if step("like", lambda: tap("^Like$")):
        time.sleep(3)
        shot("after like")
        step("talk", lambda: tap("Start talking"))
        time.sleep(3)
        shot("chat")
        step("write", lambda: field("Hello%sfrom%sAndroid"))
        step("send message", lambda: tap("^Send$"))
        step("menu in chat", lambda: tap("^Add something$"))
        step("camera in chat", lambda: tap("^Take a photo$"))
        maybe("While using the app")
        time.sleep(3)
        shot("camera in chat later")
        # The title says the same as the button.
        step("take photo", lambda: shell("input tap 540 2115"))
        time.sleep(3)
        step("send photo", lambda: tap("^Send$"))
        time.sleep(4)
        shot("photo sent")
        def hold(pattern):
            a, b, c, d = find(pattern)
            x, y = (a + c) // 2, (b + d) // 2
            shell(f"input swipe {x} {y} {x} {y} 5000")
            time.sleep(4)
        step("voice first", lambda: hold("^Record a voice"))
        maybe("While using the app", 3)
        step("voice", lambda: hold("^Record a voice"))
        shot("voice later")
        shell("logcat -d | grep -c expo.modules.audio")
        step("change", lambda: tap("^Record a voice"))
        step("circle", lambda: hold("^Film a round"))
        time.sleep(6)
        shot("circle later")
        shell("input keyevent BACK"); time.sleep(2); shot("back 1")
        shell("input keyevent BACK"); time.sleep(2); shot("back 2")
    maybe("^Chats"); shot("chats")
    maybe("^You$"); shot("you")
    print("end:", [w for w, *_ in nodes() if w])

try:
    main()
except Exception:
    traceback.print_exc()
finally:
    log = adb("logcat", "-d").decode(errors="replace")
    for line in log.splitlines():
        if re.search(r"ReactNativeJS|E AndroidRuntime|Fatal signal|VideoCut|TransformerInternal|MediaMuxer", line):
            print(line[:300])
    if shots:
        across = 7
        tall = max(s.height for s in shots)
        rows = -(-len(shots) // across)
        sheet = Image.new("RGB", (330 * across, (tall + 6) * rows))
        for at, picture in enumerate(shots):
            sheet.paste(picture, (330 * (at % across), (tall + 6) * (at // across)))
        out = io.BytesIO(); sheet.save(out, "JPEG", quality=60)
        code = base64.b64encode(out.getvalue()).decode()
        for at in range(0, len(code), 4000):
            print("SHEET " + code[at:at + 4000])
