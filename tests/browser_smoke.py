"""Optional offline smoke test. Pass a built .html path to exercise that file alone.

python -m pip install playwright
python -m playwright install chromium
python tests/browser_smoke.py
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import shutil
import sys

from playwright.sync_api import expect, sync_playwright


def button(page, label):
    return page.get_by_role("button", name=label, exact=True)


def nav(page, label):
    page.get_by_role("link", name=label, exact=True).click()


def add_orders(page, text):
    field = page.locator('main textarea[name="lines"]')
    field.fill(text)
    field.press("Control+Enter")
    expect(field).to_have_value("")


def compare_orders(page):
    nav(page, "재고")
    button(page, "여러 품목 입력").click()
    page.locator('form[data-form="bulkStock"] textarea').fill("모터 50개\n레드스톤 107만개")
    button(page, "재고 반영").click()
    nav(page, "제작")
    add_orders(page, "모터 50개 235만\n모터 50개 개당 6만")
    nav(page, "납품")
    rows = page.locator(".offer-table tbody tr")
    expect(rows).to_have_count(2)
    for row in (rows.first, rows.last):
        expect(row).to_contain_text("재고 50개")
        expect(row).to_contain_text("즉시 납품")
    expect(rows.first).to_contain_text("1,307,000 C")
    expect(rows.last).to_contain_text("657,000 C")
    expect(rows.last).to_contain_text("650,000 C 낮음")
    expect(page.locator(".split-panels")).to_contain_text("2,539,700 C")
    expect(page.locator(".split-panels")).to_contain_text("이번 의뢰 보상 미확인")
    button(page, "모든 주문 납품").click()
    expect(rows.filter(has_text="재고 50개")).to_have_count(1)
    with page.expect_download() as download:
        button(page, "현재 데이터 JSON 백업").click()
    backup = json.loads(Path(download.value.path()).read_text(encoding="utf-8"))
    assert len(backup["orders"]) == 2 and backup["inv"]["레드스톤"] == 1070000


def independent_parts(page):
    add_orders(page, "재배 알리미 3 5개\n재배 알리미 III × 5개")
    button(page, "체크리스트").click()
    groups = page.locator(".job-group")
    expect(groups).to_have_count(2)
    label = "토양 탐침에 필요한 전기선 남은 수량 수정"
    for group in (groups.first, groups.last):
        expect(button(group, label)).to_have_text("2세트 + 16개(144개)")
    groups.first.get_by_role("checkbox", name="토양 탐침에 필요한 전기선만 준비").check()
    expect(button(groups.first, label)).to_have_text("0개")
    expect(button(groups.last, label)).to_have_text("2세트 + 16개(144개)")
    button(groups.first, "전기선 주문 합계와 사용처").first.click()
    part = page.locator(".parts-total:visible")
    expect(part.locator(".part-need")).to_contain_text("528개")
    expect(part.locator(".part-missing")).to_contain_text("384개")
    page.keyboard.press("Escape")
    page.reload()
    expect(button(groups.first, label)).to_have_text("0개")
    expect(button(groups.last, label)).to_have_text("2세트 + 16개(144개)")


def workshop(page):
    page.keyboard.press("Escape")
    expect(page.locator(".workshop-slot")).to_have_count(8)
    page.keyboard.press("6")
    stats = page.locator(".analysis-stats")
    expect(stats).to_contain_text("1,930 C")
    page.locator('.grade-choice[data-id="2"]').click()
    expect(stats).to_contain_text("-2,620 C")
    button(page, "배분 적용").click()
    expect(stats).to_contain_text("1,930 C")
    button(page, "8세트").click()
    button(page, "투입량 계산").click()
    expect(page.locator('main [name="qty"]')).to_have_value("512")
    nav(page, "광물")
    page.get_by_role("textbox", name="구리 원석 판매 수량", exact=True).fill("1,406,838")
    expect(page.locator("#sale-total")).to_contain_text("28,136,760 C")
    expect(page.locator("#sale-total")).to_contain_text("30분 33초")
    page.get_by_role("textbox", name="에메랄드 판매 수량", exact=True).fill("1")
    expect(page.locator(".sale-callout")).to_contain_text("46,080 C")
    expect(page.locator(".sale-callout")).to_contain_text("최고 단가 · 에메랄드")


def market_grades(page):
    nav(page, "시세")
    expect(page.locator(".market-count")).to_contain_text("209종 · 기록 419개")
    button(page, "품질 비교").click()
    coverage = page.locator('.market-coverage [name="coverage"]')
    coverage.select_option("full")
    expect(page.locator(".market-count")).to_contain_text("6종 · 기록 18개")
    search = page.locator("#market-filter")
    search.fill("와인")
    row = page.locator(".matrix-row[role=row]").filter(has_text="와인")
    expect(row).to_have_count(1)
    row.locator("button.matrix-value").filter(has_text="15,729 C").click()
    details = page.locator(".trade-preview")
    expect(details).to_contain_text("상급")
    expect(details).to_contain_text("12,500 C ~ 17,187 C")
    page.locator(".trade-pick button").filter(has_text="최상급").click()
    expect(details).to_contain_text("16,651 C")
    expect(details).to_contain_text("최근 13건")
    button(page.locator("dialog"), "가공 수익").click()
    stats = page.locator(".analysis-stats")
    expect(stats).to_contain_text("+2,560 C")
    button(page, "유저 시세").click()
    expect(stats).to_contain_text("+5,185 C")
    expect(page.locator(".chosen-price")).to_have_count(3)
    expect(page.locator(".grade-choices")).to_contain_text("+2,610.6 C")
    page.locator('.trade-value[data-grade="상급"]').click()
    offer = page.locator('[data-form="saleOffer"]')
    expect(offer.locator('[name="unit"]')).to_have_value("15729")
    expect(offer.locator(".offer-highlight")).to_contain_text("8,669 C")
    button(page, "계산 마치기").click()
    page.locator('[data-a="salePolicy"]').first.click()
    policy = page.locator('[data-form="salePolicy"]')
    policy.locator('[name="fee"]').fill("5")
    policy.locator('[name="minTrades"]').check()
    button(page, "거래 조건 적용").click()
    expect(stats).to_contain_text("+4,572.75 C")
    page.locator('main [name="filter"]').select_option("complete")
    expect(page.locator(".rank-item")).to_have_count(1)
    button(page, "판매가 수정").click()
    prices = page.locator('[data-form="prices"]')
    prices.locator('[name="marketHigh"]').fill("20000")
    expect(prices.locator('[name="marketHighSource"]')).to_have_value("사용자 입력")
    button(page, "가격 저장").click()
    page.reload()
    expect(page.locator('.trade-value[data-grade="상급"]')).to_contain_text("20,000 C")
    expect(page.locator('.trade-value[data-grade="상급"]')).to_contain_text("저장 시세")
    with page.expect_download() as download:
        button(page, "현재 데이터 JSON 백업").click()
    backup = json.loads(Path(download.value.path()).read_text(encoding="utf-8"))
    assert backup["prices"]["와인"]["marketHigh"] == 20000
    assert backup["processing"]["minTrades"] == 5 and backup["processing"]["fee"] == 5
    nav(page, "시세")
    button(page, "품질 비교").click()
    search.fill("와인")
    expect(row).to_contain_text("15,729 C")
    expect(row).to_contain_text("저장 20,000 C")
    search.fill("오로라꽃")
    expect(page.locator(".matrix-row [data-a=analyze]")).to_have_count(0)
    button(page, "상세").click()
    expect(page.locator("dialog")).to_contain_text("레시피 미등록")
    page.keyboard.press("Escape")


def special_trades(page):
    nav(page, "시세")
    button(page, "세공 등급").click()
    expect(page.locator(".market-count")).to_contain_text("43종 · 기록 111개")
    page.locator('.market-coverage [name="coverage"]').select_option("full")
    expect(page.locator(".market-count")).to_contain_text("11종 · 기록 44개")
    page.locator('.matrix-row [data-a=analyze][data-id="초심의 반지"]').click()
    expect(page.locator(".analysis-stats")).to_contain_text("확률 미확인")
    expect(page.locator(".rarity-0")).to_contain_text("+704,648 C")
    page.locator(".rarity-3 .trade-value").click()
    offer = page.locator('[data-form="saleOffer"]')
    expect(offer.locator('[name="unit"]')).to_have_value("6000000")
    button(page, "계산 마치기").click()
    nav(page, "시세")
    button(page, "각인별").click()
    expect(page.locator(".market-count")).to_contain_text("24종 · 기록 132개")
    search = page.locator("#market-filter")
    search.fill("각성의 향")
    expect(page.locator(".market-table tbody tr").first).to_contain_text("각성의 향")
    search.fill("커피")
    page.locator('.market-table [data-a=analyze][data-id="커피"]').first.click()
    button(page, "유저 시세").click()
    expect(page.locator(".analysis-missing")).to_contain_text("상급·최상급")
    expect(page.locator(".trade-value")).to_have_count(1)
    expect(page.locator(".trade-value")).to_contain_text("217 C")
    button(page, "높은 쪽").click()
    expect(page.locator(".analysis-stats")).to_contain_text("-23.6 C")
    page.locator('.reference-outcome [data-a=marketInfo]').click()
    page.locator(".trade-pick button").filter(has_text="753,333 C").click()
    button(page.locator("dialog"), "판매가 대입").click()
    expect(offer.locator('[name="unit"]')).to_have_value("753333")
    expect(offer.locator(".offer-highlight")).to_contain_text("각성의 향")
    expect(offer.locator(".offer-highlight")).to_contain_text("+753,133 C")
    button(page, "계산 마치기").click()
    expect(page.locator(".analysis-stats")).to_contain_text("-23.6 C")
    page.locator('main [name="basis"]').select_option("market")
    expect(page.locator(".analysis-missing")).to_contain_text("코코아 콩")
    page.locator("#rank-search").fill("라벤더 티")
    page.locator('[data-a=analyze][data-id="라벤더 티"]').click()
    expect(page.locator(".analysis-stats")).to_contain_text("9,698 C")


def run(browser, source, check, width):
    context = browser.new_context(
        viewport={"width": width, "height": 830}, offline=True, locale="ko-KR",
        timezone_id="Asia/Seoul", reduced_motion="reduce"
    )
    errors = []
    try:
        page = context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.set_default_timeout(5000)
        page.goto(source.as_uri())
        expect(page.locator("#hotbar .hot-slot")).to_have_count(8)
        check(page)
        assert not errors, errors
        assert page.evaluate("""() => {
          const area = document.getElementById('viewport');
          return area.scrollWidth <= area.clientWidth + 1 &&
            area.getBoundingClientRect().bottom <= document.getElementById('hotbar').getBoundingClientRect().top + 1;
        }""")
        print(f"{source.name} · {width}px · {check.__name__} OK")
    finally:
        context.close()


if __name__ == "__main__":
    with TemporaryDirectory(prefix="workshop-test-") as folder, sync_playwright() as playwright:
        source = Path(__file__).resolve().parents[1] / "index.html"
        if len(sys.argv) > 1:
            source = Path(shutil.copyfile(sys.argv[1], Path(folder) / "workshop.html"))
        browser = playwright.chromium.launch(headless=True)
        try:
            for width in (1366, 360):
                for check in (compare_orders, independent_parts, workshop, market_grades, special_trades):
                    run(browser, source, check, width)
        finally:
            browser.close()
