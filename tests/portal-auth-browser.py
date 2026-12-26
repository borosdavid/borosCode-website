"""Static navigation smoke test, no production login or personal data."""
import os
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1] / "public"
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=ROOT))
Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}"
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or None, args=["--no-sandbox"])
    for width,height in [(320,640),(390,844),(1280,800)]:
        page=browser.new_page(viewport={"width":width,"height":height})
        # Simulate the app boundary only; the portal must not initiate any auth requests.
        app_calls=[]
        for path in ["/mav-tracker/","/otthontar/","/otthontar/lakberendezo/"]:
            def fixture(route):
                app_calls.append(urlsplit(route.request.url).path)
                route.fulfill(status=200,content_type="text/plain",body="mock app boundary")
            page.route(base+path,fixture)
        page.goto(base+"/")
        page.get_by_role("navigation").get_by_role("link",name="Belépés",exact=True).click()
        assert page.url==base+"/belepes/"
        assert page.get_by_role("heading",name="Belépés",exact=True).is_visible()
        assert page.get_by_text("Mindhárom alkalmazás BorosCode-fiókkal használható.",exact=True).is_visible()
        assert page.get_by_role("heading",name="Fiókkezelés",exact=True).count()==0
        assert not app_calls
        assert page.locator("form,input,script").count()==0
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        links=page.locator("header nav a").all()
        for link in links:
            assert link.is_visible()
            assert link.bounding_box()["height"]>=44
        cards=page.get_by_role("article").all()
        assert len(cards)==3
        boxes=[card.bounding_box() for card in cards]
        assert max(box["width"] for box in boxes)-min(box["width"] for box in boxes)<=1
        if width>=864:
            assert boxes[0]["x"]<boxes[1]["x"]<boxes[2]["x"]
            assert boxes[0]["y"]==boxes[1]["y"]==boxes[2]["y"]
        else:
            assert boxes[0]["x"]==boxes[1]["x"]==boxes[2]["x"]
            assert boxes[0]["y"]<boxes[1]["y"]<boxes[2]["y"]
        apps=[
            ("MÁV Tracker megnyitása","/mav-tracker/"),
            ("Otthontár megnyitása","/otthontar/"),
            ("Lakberendező megnyitása","/otthontar/lakberendezo/"),
        ]
        page.get_by_role("link",name="Vissza a projektekhez").focus()
        for label,_ in apps:
            link=page.get_by_role("link",name=label,exact=True)
            page.keyboard.press("Tab")
            assert link.evaluate("element => element === document.activeElement && element.matches(':focus-visible')")
            assert link.bounding_box()["height"]>=44
        for label,path in apps:
            page.get_by_role("link",name=label,exact=True).click()
            assert page.url==base+path
            page.go_back()
        assert app_calls==["/mav-tracker/","/otthontar/","/otthontar/lakberendezo/"], app_calls
        page.close()
        print(f"PASS {width}x{height}: anonymous page, equal app cards, keyboard focus, three fixed app links")
    browser.close()
server.shutdown()
