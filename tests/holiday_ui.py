"""Offline checks for A06 automatic tasks, navigation, local filtering and midnight refresh."""
from datetime import datetime
from pathlib import Path
from urllib.parse import quote, urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1] / "dist"
ORIGIN = "http://localhost:9835/"
URL = ORIGIN + "#/admin/library/" + quote("节日营销")


def test():
    requests, errors = [], []

    def fixture(route):
        req = route.request
        if req.method != "GET" or not req.url.startswith(ORIGIN):
            requests.append(req.url)
            route.abort()
            return
        path = urlsplit(req.url).path.strip("/") or "index.html"
        route.fulfill(path=ROOT / path)

    def opening(context):
        tab = context.new_page()
        tab.on("pageerror", lambda e: errors.append(str(e)))
        tab.set_default_timeout(4000)
        return tab

    def records(tab):
        return tab.evaluate("prod.db.sessions.filter(s=>s.holiday).map(s=>s.sub)")

    def instant(day):
        return datetime.fromisoformat(day + "+08:00")

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        context = browser.new_context(timezone_id="America/Los_Angeles")
        context.route("**/*", fixture)
        page = opening(context)
        page.clock.install(time=instant("2026-12-24T23:58:00"))
        page.clock.pause_at(instant("2026-12-24T23:59:59"))
        page.goto(URL)
        active = page.locator(".holidayRow.active")
        expect(active.locator(".holidayTask")).to_have_count(2)
        assert set(records(page)) == {"平安夜", "圣诞节"}
        page.clock.fast_forward(1000)
        expect(active.locator(".holidayTask")).to_have_count(2)
        expect(page.locator('.holidayLit[data-arg="元旦"]')).to_have_count(1)
        assert set(records(page)) == {"平安夜", "圣诞节", "元旦"}
        page.clock.fast_forward(7 * 86400000)
        expect(active).to_have_count(1)
        expect(active).to_contain_text("今日截止")
        expect(page.locator("#list .holidayPin")).to_have_count(10)
        assert len(records(page)) == 3
        page.clock.fast_forward(86400000)
        expect(active).to_have_count(0)
        expect(page.locator(".holidayPin")).to_have_count(0)
        page.locator('.chip[data-arg="春节"]').click()
        expect(page.locator(".holidayNav")).to_contain_text("2027年2月6日")
        expect(page.locator("#matches")).to_have_text("12 条")
        assert len(records(page)) == 3
        page.locator(".holidayToday").click()
        expect(page.locator(".holidayNav")).to_contain_text("2027年1月2日")
        expect(page.locator("#matches")).to_have_text("12 条")
        first, second = opening(context), opening(context)
        page.clock.fast_forward(211 * 86400000)
        first.goto(URL)
        second.goto(URL)
        for tab in (first, second):
            expect(tab.locator(".holidayRow.active .holidayTask")).to_have_count(2)
            assert sorted(records(tab)) == sorted(["平安夜", "圣诞节", "元旦", "8月8日", "七夕节"])
        first.reload()
        expect(first.locator(".holidayLit")).to_have_count(2)
        assert len(records(first)) == 5
        first.set_viewport_size({"width": 390, "height": 844})
        assert first.locator(".holidayScroll").evaluate("e=>e.scrollWidth<=e.clientWidth")
        first.locator('.holidayName[data-arg="七夕节"]').click()
        expect(first.locator("#matches")).to_have_text("12 条")
        first.locator('.holidayRow.selected .holidayTask').click()
        expect(first.locator("#modal")).to_contain_text("A06 · 七夕节")
        expect(first.locator("#modal")).to_contain_text("2027-08-08 24:00")
        first.locator('#modal [data-action="close"]').click()
        first.locator('[data-action="role"][data-arg="op"]').click()
        expect(first.locator(".holidayRow.active")).to_have_count(2)
        expect(first.locator(".holidayTask")).to_have_count(0)
        assert not requests, requests
        assert not errors, errors
        browser.close()
        print("PASS A06 · midnight, year boundary, tabs, mobile filters, admin task and no model calls")


if __name__ == "__main__":
    test()
