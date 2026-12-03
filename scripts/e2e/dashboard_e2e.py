"""Drive the SprintForge dashboard end to end against `sprintforge serve --demo`.

Run (Python 3 with `pip install playwright`, and Chrome or `playwright install chromium`):

    mkdir /tmp/forge-demo
    node packages/cli/dist/bin.js --project /tmp/forge-demo serve --demo --port 4399 &
    python3 scripts/e2e/dashboard_e2e.py http://127.0.0.1:4399

It starts a project from the wizard, approves every gate (G1-G6) from the approval inbox,
requests a change at G6, visits all ten screens, saves screenshots to $SHOTS
(default /tmp/e2e-shots) and fails on any console error or failed request.
"""
import os
import re
import sys
import time

from playwright.sync_api import expect, sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4399"
SHOTS = os.environ.get("SHOTS", "/tmp/e2e-shots")
os.makedirs(SHOTS, exist_ok=True)
errors: list[str] = []


def shot(page, name):
    page.screenshot(path=f"{SHOTS}/{name}.png", full_page=True)


def badge_text(page):
    return page.locator("div.border-b span").first.inner_text()


def wait_for_gate(page, timeout=60):
    """Waits until a gate button or the Released badge shows; returns the gate or None."""
    end = time.time() + timeout
    while time.time() < end:
        page.goto(f"{BASE}/approvals")
        page.wait_for_load_state("networkidle")
        button = page.get_by_role("button", name=re.compile(r"^Approve G\d$"))
        if button.count() > 0:
            return button.first.inner_text().split()[-1]
        if page.get_by_text("Released").count() > 0:
            return None
        time.sleep(0.5)
    raise RuntimeError("no gate and not released")


with sync_playwright() as p:
    chrome = os.environ.get("CHROME", "/usr/bin/google-chrome")
    browser = p.chromium.launch(
        executable_path=chrome if os.path.exists(chrome) else None, args=["--no-sandbox"]
    )
    page = browser.new_page(viewport={"width": 1400, "height": 900})
    page.on("console", lambda m: errors.append(f"console {m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("response", lambda r: errors.append(f"HTTP {r.status} {r.url}") if r.status >= 400 else None)

    # 1. Wizard
    page.goto(BASE + "/")
    expect(page.get_by_role("heading", name="New project")).to_be_visible()
    shot(page, "01-new-project")
    page.get_by_label("Idea").fill("An online store for handmade ceramics")
    page.get_by_label(re.compile("Supervised")).check()
    page.get_by_role("button", name="Start project").click()
    expect(page.get_by_role("heading", name="Pipeline")).to_be_visible(timeout=15000)

    # 2. Approve every gate from the inbox; at G6, first request a change.
    approved = []
    requested = False
    for _ in range(20):
        gate = wait_for_gate(page)
        if gate is None:
            break
        if gate == "G1" and not approved:
            shot(page, "08-approvals")
        if gate == "G6" and not requested:
            requested = True
            page.get_by_role("button", name="Request changes").click()
            page.get_by_label(re.compile("What should change")).fill("Add a role-based admin area")
            page.get_by_role("button", name="Send change request").click()
            time.sleep(1)
            continue
        page.get_by_role("button", name=f"Approve {gate}").click()
        approved.append(gate)
        time.sleep(0.5)
    print("approved:", approved)
    assert approved[:4] == ["G1", "G2", "G3", "G4"], approved
    assert approved[-1] == "G6", approved

    # 3. Every screen
    page.goto(BASE + "/")
    expect(page.get_by_text("Released")).to_be_visible()
    shot(page, "02-pipeline")

    page.goto(BASE + "/artifacts")
    expect(page.get_by_role("link", name="PRD")).to_be_visible()
    shot(page, "03a-artifacts")
    page.get_by_role("link", name="PRD").click()
    expect(page.get_by_role("heading", name=re.compile(r"^PRD v"))).to_be_visible()
    shot(page, "03b-artifact-view")
    page.get_by_role("tab", name="History").click()
    shot(page, "03c-artifact-history")
    page.get_by_role("tab", name="Compare versions").click()
    page.wait_for_timeout(800)
    shot(page, "03d-artifact-diff")

    page.goto(BASE + "/board")
    expect(page.get_by_role("heading", name="Board")).to_be_visible()
    page.wait_for_load_state("networkidle")
    shot(page, "04-board")

    page.goto(BASE + "/sprints")
    page.wait_for_load_state("networkidle")
    shot(page, "05a-sprints")
    page.get_by_role("link", name="Sprint 0").click()
    expect(page.get_by_text(re.compile("Burndown"))).to_be_visible()
    page.wait_for_load_state("networkidle")
    shot(page, "05b-sprint")
    for tab in ["Quality gates", "QA report", "Demo", "Retro"]:
        page.get_by_role("tab", name=tab).click()
    page.wait_for_timeout(300)
    shot(page, "05c-sprint-retro")

    page.goto(BASE + "/changes")
    expect(page.get_by_role("link", name="CR-001")).to_be_visible()
    shot(page, "06a-changes")
    page.get_by_role("link", name="CR-001").click()
    expect(page.get_by_text("Impact analysis")).to_be_visible()
    page.wait_for_load_state("networkidle")
    shot(page, "06b-change")

    page.goto(BASE + "/trace")
    expect(page.get_by_role("heading", name="Traceability")).to_be_visible()
    page.wait_for_load_state("networkidle")
    shot(page, "07-trace")

    page.goto(BASE + "/settings")
    expect(page.get_by_role("button", name="Save settings")).to_be_visible()
    shot(page, "09-settings")

    page.goto(BASE + "/logs")
    expect(page.get_by_role("heading", name="Logs and cost")).to_be_visible()
    page.wait_for_load_state("networkidle")
    shot(page, "10-logs")

    browser.close()

print("errors:", errors or "none")
sys.exit(1 if errors else 0)
