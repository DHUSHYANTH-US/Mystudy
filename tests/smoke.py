import asyncio, sys
from playwright.async_api import async_playwright

BASE = "http://localhost:4173/"
errors = []

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, is_mobile=True, has_touch=True)
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        await page.goto(BASE + "#/", wait_until="networkidle")
        await page.wait_for_timeout(800)
        await page.screenshot(path="/tmp/s1_login.png", full_page=True)
        # sister: demo sign-in
        await page.get_by_text("I'm the Student").click()
        await page.get_by_placeholder("Your name").fill("Priya")
        await page.get_by_text("Enter SSLC Buddy").click()
        await page.wait_for_timeout(1500)
        await page.screenshot(path="/tmp/s2_today.png", full_page=True)
        body = await page.inner_text("body")
        print("TODAY has Q1..Q4:", all(s in body for s in ["Q1 ·", "Q2 ·", "Q3 ·", "Q4 ·"]))
        print("TODAY has Snap & Done:", "Snap & Done" in body, "| Skip / 8 AM:", "Skip / 8 AM" in body)
        # open skip sheet on first card
        await page.get_by_text("Skip / 8 AM").first.click()
        await page.wait_for_timeout(400)
        await page.screenshot(path="/tmp/s3_skip.png")
        await page.get_by_text("Need morning time").first.click()
        await page.wait_for_timeout(800)
        body = await page.inner_text("body")
        print("After 'Need morning time': grace label shown:", "Until 8:00 AM Grace" in body)
        # toggle Tamil
        await page.get_by_role("button", name="தமிழ்").click()
        await page.wait_for_timeout(400)
        await page.screenshot(path="/tmp/s4_tamil.png", full_page=True)
        # PYQ tab
        await page.goto(BASE + "#/pyq"); await page.reload(); await page.wait_for_timeout(600)
        await page.wait_for_timeout(800)
        await page.screenshot(path="/tmp/s5_pyq.png", full_page=True)
        body = await page.inner_text("body")
        print("PYQ offline badge:", "Saved Offline" in body, "| tabs:", "2 Marks" in body and "5 Marks" in body and "8 Marks" in body)
        # sign out -> mentor
        await page.get_by_role("button", name="வெளியேறு").click()
        await page.wait_for_timeout(600)
        await page.goto(BASE + "#/"); await page.reload(); await page.wait_for_timeout(500); await page.get_by_text("I'm the Mentor").click()
        await page.get_by_text("Enter SSLC Buddy").click()
        await page.wait_for_timeout(1500)
        await page.screenshot(path="/tmp/s6_mentor.png", full_page=True)
        body = await page.inner_text("body")
        print("MENTOR desk:", "Plan the week" in body, "| weekly:", "Weekly consistency" in body)
        await page.goto(BASE + "#/mistakes"); await page.wait_for_timeout(600)
        await page.wait_for_timeout(600)
        await page.screenshot(path="/tmp/s7_vault.png", full_page=True)
        await b.close()
    print("CONSOLE/PAGE ERRORS:", len(errors))
    for e in errors[:15]: print("  ", e[:300])

asyncio.run(main())
