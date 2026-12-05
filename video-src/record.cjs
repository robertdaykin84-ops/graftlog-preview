// Records media/graftlog-demo.mp4 from video-src/demo.html.
// Usage: node video-src/record.cjs [path to a playwright install]
// Needs Playwright (with Chromium) and ffmpeg on the PATH.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const { chromium } = require(process.argv[2] || 'playwright');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'media');
const W = 1280, H = 720;
const iso = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'graftlog-demo-'));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, locale: 'en-GB', timezoneId: 'Europe/London', recordVideo: { dir: tmp, size: { width: W, height: H } } });
  const page = await ctx.newPage();
  const t0 = Date.now();
  await page.goto('file://' + path.join(__dirname, 'demo.html') + '?video');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const lead = (Date.now() - t0) / 1000; // blank frames before the page is ready, trimmed below

  const wait = ms => page.waitForTimeout(ms);
  const cap = (n, text) => page.evaluate(([n, text]) => {
    const c = document.getElementById('cap');
    c.classList.remove('on');
    c.innerHTML = (n ? `<b>${n}</b>` : '') + text;
    requestAnimationFrame(() => c.classList.add('on'));
  }, [n, text]);
  const move = async sel => {
    const box = await page.locator(sel).first().boundingBox();
    await page.evaluate(([x, y]) => {
      // An open modal dialog sits in the top layer, so the pointer has to live inside it to stay visible
      const cursor = document.getElementById('cursor');
      const dlg = document.getElementById('dlg');
      const home = dlg.open ? dlg : document.body;
      if (cursor.parentElement !== home) home.appendChild(cursor);
      cursor.style.translate = `${x}px ${y}px`;
    }, [box.x + box.width / 2, box.y + box.height / 2]);
    await wait(650);
  };
  const click = async sel => {
    await move(sel);
    await page.evaluate(() => document.getElementById('cursor').classList.add('down'));
    await wait(120);
    await page.locator(sel).first().click();
    await page.evaluate(() => document.getElementById('cursor').classList.remove('down'));
  };

  // Start the pointer somewhere neutral
  await page.evaluate(() => { document.getElementById('cursor').style.translate = '900px 420px'; });

  // 1. Pipeline
  await cap(1, 'See every job in one pipeline');
  await wait(900);
  await move('.col:nth-child(3) .jobcard');
  await move('.col:nth-child(4) .jobcard');
  await wait(500);

  // 2. Add a quick job
  await cap(2, 'Add a job in seconds');
  await click('[data-act=new-job]');
  await wait(300);
  await page.selectOption('#dlg [name=customer]', { label: 'Jenny Walsh' });
  await page.locator('#dlg [name=title]').pressSequentially('Replace kitchen tap', { delay: 45 });
  await page.fill('#dlg [name=due]', iso(2));
  await page.locator('#dlg [name=amount]').pressSequentially('140', { delay: 80 });
  await wait(300);
  await click('#dlg button[type=submit]');
  await wait(400);
  await move('.jobcard:has-text("Replace kitchen tap")');
  await wait(700);

  // 3. Schedule
  await cap(3, 'Book it in your schedule');
  await click('#sidenav a:has-text("Schedule")');
  await wait(300);
  await move('.slot:has-text("Replace kitchen tap")');
  await wait(1300);

  // 4. Invoice
  await cap(4, 'Raise the invoice in one tap');
  await click('#sidenav a:has-text("Pipeline")');
  await wait(300);
  await click('.jobcard:has-text("Patio and steps")');
  await wait(500);
  await click('[data-act=advance]');
  await wait(600);
  await move('.di-due td');
  await wait(1600);

  // 5. Reports
  await cap(5, 'Track the money coming in');
  await click('#sidenav a:has-text("Reports")');
  await wait(400);
  await move('.bar.now i');
  await wait(1100);
  await move('.stat:nth-child(2)');
  await wait(900);

  await cap(0, 'Try GraftLog free for 14 days');
  await wait(1800);

  const video = page.video();
  await ctx.close();
  await browser.close();
  const raw = await video.path();

  fs.mkdirSync(out, { recursive: true });
  const mp4 = path.join(out, 'graftlog-demo.mp4');
  const jpg = path.join(out, 'graftlog-demo.jpg');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', lead.toFixed(2), '-i', raw, '-an', '-vf', 'fps=30', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', '1.2', '-i', mp4, '-frames:v', '1', '-q:v', '4', jpg]);
  const secs = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4]).toString().trim();
  console.log(JSON.stringify({ mp4, seconds: +(+secs).toFixed(1), mb: +(fs.statSync(mp4).size / 1e6).toFixed(2), poster: jpg }));
})();
