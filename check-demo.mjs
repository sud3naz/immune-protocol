import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true})
for(const width of [390,1280]){
const p=await browser.newPage({viewport:{width,height:900}}); p.setDefaultTimeout(1500)
await p.goto(new URL('./demo.html',import.meta.url).href)
const tap=async name=>p.getByRole('button',{name,exact:true}).click(), approve=async()=>{for(let i=0;i<3;i++)await tap('Sonraki onay')},amt=async a=>assert.equal(await p.locator('#amount').textContent(),a)
assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
assert.equal(await p.locator('#paid').textContent(),'6.000 birim')
assert.equal(await p.locator('tr.on').count(),5)
await tap('600.000 · Mevcut limit')
assert.equal(await p.locator('#paid').textContent(),'0 birim')
await tap('300.000 · Koruyucu vetosu')
await p.getByText('Primi ve itirazı dene').click()
await approve();await amt('6.000')
await tap('İtiraz et');await tap('2 üye reddetti');await amt('0')
await tap('Eksik rezerv');await approve();await amt('2.500');await tap('72 saat sonra kapat');await tap('3 payı öde');await amt('2.500')
await tap('Örnek dosya');await approve();await tap('İtiraz et');await tap('2 üye onayladı');await tap('Süre sonunda kapat');await tap('3 payı öde');await amt('6.000')
await tap('Mükerrer olay');await amt('0');await tap('Bağlantılı alıcı');await tap('Bağı doğrula · 3 ret');await amt('0')
console.log('PASS',width)
}
await browser.close()
