"""Annual library and manual-only A07 checks in a fresh, offline browser."""
from datetime import datetime
from pathlib import Path
from urllib.parse import quote, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1] / "dist"
ORIGIN = "http://localhost:9835/"
URL = ORIGIN + "#/admin/library/" + quote("年度节点")


def test():
    errors = []

    def fixture(route):
        request = route.request
        if not request.url.startswith(ORIGIN) or request.method != "GET":
            errors.append(request.url)
            route.abort()
            return
        route.fulfill(path=ROOT / (urlsplit(request.url).path.strip("/") or "index.html"))

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(timezone_id="America/New_York")
        page.route("**/*", fixture)
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.set_default_timeout(4000)
        page.clock.install(time=datetime.fromisoformat("2026-12-22T23:58:00+08:00"))
        page.clock.pause_at(datetime.fromisoformat("2026-12-22T23:59:59+08:00"))
        page.goto(URL)
        strip = page.locator(".annualStrip")
        active = strip.locator(".holidayRow.active")
        expect(strip.locator(".holidayBand")).to_have_text(["12/23 – 01/21", "01/22 – 02/20"])
        expect(active).to_have_count(0)
        expect(page.locator("#matches")).to_have_text("84 条")
        expect(page.locator(".holidayPin")).to_have_count(0)
        page.clock.fast_forward(1000)
        expect(active).to_contain_text("企业年会")
        expect(page.locator(".holidayLit")).to_have_count(4)
        page.select_option("#limit", "100")
        expect(page.locator(".holidayPin")).to_have_count(48)
        active.locator(".holidayName").click()
        expect(page.locator("#matches")).to_have_text("48 条")
        strip.locator('.holidayTrack[data-arg="年终奖金"]').click()
        expect(page.locator("#matches")).to_have_text("36 条")
        expect(page.locator(".holidayPin")).to_have_count(0)
        page.locator('[data-action="setup"][data-arg="A07"]').click()
        expect(page.locator("#scope")).to_have_value("个人犒赏")
        page.locator('#modal [data-action="close"]').click()
        page.locator('.chip[data-arg="年会抽奖"]').click()
        expect(page.locator("#matches")).to_have_text("12 条")
        page.locator('[data-action="subCat"][data-arg=""]').click()
        strip.get_by_role("button", name="下一年度").click()
        expect(strip).to_contain_text("2028 年春节")
        expect(page.locator(".holidayPin")).to_have_count(48)
        strip.locator(".holidayToday").click()
        # Keep each jump below the browser clock's signed 32-bit millisecond limit.
        page.clock.fast_forward(15 * 86400000)
        page.clock.fast_forward(15 * 86400000)
        expect(active).to_contain_text("年终奖金")
        expect(page.locator(".holidayLit")).to_have_count(3)
        expect(page.locator(".holidayPin")).to_have_count(36)
        expect(page.locator("#list tr").nth(1)).to_contain_text("个人犒赏")
        page.reload()
        expect(active).to_contain_text("年终奖金")
        page.set_viewport_size({"width": 375, "height": 812})
        assert strip.evaluate("e=>e.scrollWidth<=e.clientWidth")
        page.locator('[data-action="role"][data-arg="op"]').click()
        expect(page.locator('#heading [data-action="setup"]')).to_have_count(0)
        expect(active).to_contain_text("年终奖金")
        page.clock.fast_forward(15 * 86400000)
        page.clock.fast_forward(15 * 86400000)
        expect(active).to_have_count(0)
        expect(page.locator(".holidayPin")).to_have_count(0)
        expect(page.locator(".holidayLit")).to_have_count(0)
        assert not page.evaluate("prod.db.sessions.some(s=>s.agent==='A07')")
        assert not errors, errors
        browser.close()
        print("PASS B02 · 30-day windows, real vs preview, grouped filters, midnight, mobile and manual-only A07")


if __name__ == "__main__":
    test()
