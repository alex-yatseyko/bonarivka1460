from pathlib import Path
from playwright.sync_api import sync_playwright
import os
url=os.getenv('ATLAS_URL','http://localhost:8000/')
with sync_playwright() as p:
 b=p.chromium.launch(); page=b.new_page(viewport={'width':1440,'height':900}); errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(url);page.wait_for_function("document.documentElement.dataset.database === 'sqlite'")
 assert not page.locator('#modal').is_visible()
 assert page.locator('#dataBtn,.suggest').count()==0
 assert page.locator('.portal-support').get_attribute('href')=='https://send.monobank.ua/jar/AedtpJLyoS'
 for q in ['Лиско','Пащак','57','zzzz']:
  page.locator('#search').fill(q);print(q,page.locator('#total').inner_text())
 page.locator('#clear').click();page.locator('#kind').select_option('народження');page.locator('#events').click();print(page.locator('#total').inner_text())
 page.locator('#clear').click();page.locator('#toggleFilters').click();page.locator('#house').fill('57');print(page.locator('#total').inner_text())
 page.locator('#clear').click();page.locator('#plus').click();page.locator('#minus').click();page.locator('#spots').click();page.locator('#spots').click()
 assert not errors,errors
 b.close()
