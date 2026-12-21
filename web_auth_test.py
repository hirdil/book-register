"""Browser checks for a running local stack. Requires Playwright and Chromium."""
import os
from playwright.sync_api import sync_playwright, expect
from smoke import secrets

origin = os.getenv("WEB_ORIGIN", "http://localhost:3000")
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for role in ("reader", "editor"):
        page = browser.new_page()
        response = page.request.get(origin + "/api/books", headers={"X-Catalog": "read"})
        assert response.status == 401
        page.goto(origin)
        page.fill("#username", role)
        page.fill("#password", secrets[role.upper() + "_PASSWORD"])
        page.click("#kc-login")
        expect(page.locator("article").first).to_be_visible(timeout=15000)
        expect(page.get_by_text("Add book", exact=True)).to_have_count(int(role == "editor"))
        page.locator(".item").first.click()
        expect(page.get_by_text("Edit book", exact=True)).to_have_count(int(role == "editor"))
        page.locator(".close").click()
        page.locator(".account").click()
        page.get_by_text("Sign out").click()
        expect(page.locator("#username")).to_be_visible()
        page.close()
        print(role, "passed")
    browser.close()
