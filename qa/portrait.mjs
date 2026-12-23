// Produce the delivery asset from the approved illustration, never from a photo.
import { chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'
const browser = await chromium.launch()
const page = await browser.newPage()
const url = await page.evaluate(async data => {
  const img = new Image()
  img.src = 'data:image/png;base64,'+data
  await img.decode()
  const c = document.createElement('canvas')
  c.width = 480
  c.height = Math.round(c.width * img.height / img.width)
  const ctx = c.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img,0,0,c.width,c.height)
  return c.toDataURL('image/webp',0.89).split(',')[1]
},readFileSync('art/salman.png','base64'))
writeFileSync('public/assets/salman.webp', Buffer.from(url,'base64'))
for(const chunk of url.match(/.{1,3000}/g)) console.log('ART '+chunk)
await browser.close()
