"""Regenerate docs/images from a running server.

Usage (server must be running):  python scripts/capture_screenshots.py http://127.0.0.1:8000/ docs/images
Needs: pip install playwright  (uses your installed Google Chrome)
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

URL, OUT = sys.argv[1], Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
READY = "document.getElementById('rating').textContent !== '--'"

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True, args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])

    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1, color_scheme="dark")
    page = ctx.new_page()
    page.goto(URL)
    page.wait_for_function(READY)
    page.wait_for_timeout(2500)
    page.screenshot(path=OUT / "hero.png")

    page.fill("#teamSearch", "Real Madrid")
    page.dispatch_event("#teamSearch", "change")
    page.wait_for_timeout(1500)
    page.locator(".grid").first.screenshot(path=OUT / "predictor.png")
    page.locator(".grid.two").screenshot(path=OUT / "insights.png")
    ctx.close()

    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    page.goto(URL)
    page.wait_for_function(READY)
    page.wait_for_timeout(2000)
    page.screenshot(path=OUT / "mobile.png")
    ctx.close()
    browser.close()
print("saved to", OUT)
