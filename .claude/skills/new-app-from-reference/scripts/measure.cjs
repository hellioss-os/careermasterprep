#!/usr/bin/env node
// Measure one web page the way a visitor sees it, or check a measured page against design tokens.
//
//   node measure.cjs measure <url> --out <folder> [--widths 1440,768,390] [--states]
//   node measure.cjs check <folder>/measure.json --tokens replica/design/tokens.json
//
// measure reads rendered styles only. It saves no HTML, scripts, stylesheets or images.
// check exits 1 when something fails, 2 when it could not run. Needs Playwright.
'use strict';
const fs = require('fs');
const path = require('path');

function fail(message) {
  console.error('error: ' + message);
  process.exit(2);
}

function parse(argv) {
  const flags = {}, rest = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--states') flags.states = true;
    else if (argv[i].startsWith('--')) {
      if (argv[i + 1] === undefined) fail(argv[i] + ' needs a value');
      flags[argv[i].slice(2)] = argv[++i];
    } else rest.push(argv[i]);
  }
  return { flags, rest };
}

// Runs inside the page.
function readPage() {
  const shown = el => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0';
  };
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const hex = colour => {
    const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(colour);
    let rgba;
    if (m) rgba = [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
    else {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = colour;
      canvas.fillRect(0, 0, 1, 1);
      const d = canvas.getImageData(0, 0, 1, 1).data;
      rgba = [d[0], d[1], d[2], d[3] / 255];
    }
    return rgba[3] === 0 ? null : '#' + rgba.slice(0, 3).map(n => n.toString(16).padStart(2, '0')).join('');
  };
  const counts = { text: {}, background: {}, border: {}, font: {}, type: {}, space: {}, radius: {} };
  const add = (group, value) => { if (value) counts[group][value] = (counts[group][value] || 0) + 1; };
  const all = [document.documentElement, document.body, ...document.body.querySelectorAll('*')].slice(0, 12000).filter(shown);
  for (const el of all) {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    const s = getComputedStyle(el);
    const field = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
    if (field || [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) {
      add('text', hex(s.color));
      add('font', s.fontFamily.split(',')[0].replace(/["']/g, '').trim());
      add('type', parseFloat(s.fontSize) + '/' + s.fontWeight);
    }
    add('background', hex(s.backgroundColor));
    if (parseFloat(s.borderTopWidth) && s.borderTopStyle !== 'none') add('border', hex(s.borderTopColor));
    // Side margins are left out: "margin: auto" is reported as whatever pixels it came to.
    for (const k of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'rowGap', 'columnGap', 'marginTop', 'marginBottom']) {
      const v = Math.abs(parseFloat(s[k]));
      if (v) add('space', String(v));
    }
    const radius = parseFloat(s.borderTopLeftRadius);
    if (radius) add('radius', String(Math.min(radius, 9999)));
  }
  const ranked = group => Object.entries(counts[group]).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([value, count]) => ({ value, count }));
  const perRow = root => {
    let best = 1;
    for (const box of [root, ...root.querySelectorAll('*')].slice(0, 400)) {
      const rows = {};
      for (const kid of box.children) {
        const r = kid.getBoundingClientRect();
        if (r.width >= root.clientWidth * 0.15 && r.height) rows[Math.round(r.top)] = (rows[Math.round(r.top)] || 0) + 1;
      }
      best = Math.max(best, ...Object.values(rows));
    }
    return best;
  };
  const sections = [...document.querySelectorAll('header,nav,main,section,aside,footer,form')].filter(shown).slice(0, 80).map(el => {
    const r = el.getBoundingClientRect();
    return { tag: el.tagName.toLowerCase(), x: Math.round(r.x), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height), itemsPerRow: perRow(el) };
  });
  const named = el => !!(el.innerText?.trim() || el.getAttribute('aria-label')?.trim() || el.getAttribute('title')?.trim() ||
    (el.getAttribute('aria-labelledby') || '').split(/\s+/).some(id => id && document.getElementById(id)?.textContent.trim()) ||
    [...(el.labels || [])].some(l => l.textContent.trim()) || (/^(submit|button|reset)$/.test(el.type) && el.value) ||
    el.querySelector('img[alt]:not([alt=""]),svg title,[aria-label]'));
  const where = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.name ? '[name=' + el.name + ']' : '');
  return {
    title: document.title,
    pageWidth: document.documentElement.scrollWidth,
    pageHeight: document.documentElement.scrollHeight,
    colours: { text: ranked('text'), background: ranked('background'), border: ranked('border') },
    fonts: ranked('font'), type: ranked('type'), space: ranked('space'), radius: ranked('radius'),
    sections,
    unnamedControls: [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=tab]')].filter(el => shown(el) && !named(el)).map(where),
    imagesWithoutAlt: [...document.images].filter(el => shown(el) && !el.hasAttribute('alt')).length,
  };
}

const OPENERS = '[aria-expanded="false"],[aria-haspopup]:not([aria-haspopup="false"]),[role="tab"][aria-selected="false"],details:not([open])>summary';

async function listOpeners(page) {
  return page.$$eval(OPENERS, els => els
    .filter(el => { const r = el.getBoundingClientRect(); return r.width && r.height && !el.closest('form') && !(el.tagName === 'A' && el.href && !el.getAttribute('href').startsWith('#')); })
    .slice(0, 12)
    .map((el, i) => { el.setAttribute('data-measure-opener', i); return (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 60); }));
}

async function open(page, url) {
  const response = await page.goto(url, { waitUntil: 'load', timeout: 45000 });
  if (response && response.status() >= 400) throw new Error(url + ' answered ' + response.status());
  await page.waitForTimeout(800);
}

// Scroll like a visitor so lazy sections are there for the picture.
async function reveal(page) {
  await page.evaluate(async () => {
    const stop = Date.now() + 5000;
    for (let y = 0; y < document.documentElement.scrollHeight && Date.now() < stop; y += innerHeight * 0.8) {
      scrollTo(0, y);
      await new Promise(r => setTimeout(r, 100));
    }
    scrollTo(0, 0);
    await new Promise(r => setTimeout(r, 200));
  });
}

async function measure(url, flags) {
  if (!/^https?:\/\//.test(url || '')) fail('give one http or https address');
  if (!flags.out) fail('--out <folder> is required');
  const widths = (flags.widths || '1440,768,390').split(',').map(Number);
  if (widths.some(w => !Number.isInteger(w) || w < 320 || w > 3840)) fail('--widths must be whole numbers from 320 to 3840');
  let chromium;
  try { ({ chromium } = require('playwright')); } catch {
    try { ({ chromium } = require(require.resolve('playwright', { paths: [process.cwd()] }))); } catch { fail('Playwright is not installed. In the project: npm i -D playwright && npx playwright install chromium'); }
  }
  fs.mkdirSync(flags.out, { recursive: true });
  const browser = await chromium.launch();
  const result = { url, widths: {} };
  try {
    for (const width of widths) {
      const page = await browser.newPage({ viewport: { width, height: width < 600 ? 844 : 900 } });
      await open(page, url);
      await reveal(page);
      await page.screenshot({ path: path.join(flags.out, width + '.png'), fullPage: true });
      const seen = await page.evaluate(readPage);
      seen.openers = await listOpeners(page);
      if (flags.states) {
        seen.states = [];
        for (let i = 0; i < seen.openers.length; i++) {
          await open(page, url);
          await listOpeners(page);
          const file = `${width}-state-${i + 1}.png`;
          try {
            await page.click(`[data-measure-opener="${i}"]`, { timeout: 3000 });
            await page.waitForTimeout(400);
            await page.screenshot({ path: path.join(flags.out, file) });
            seen.states.push({ control: seen.openers[i], file });
          } catch (e) { seen.states.push({ control: seen.openers[i], failed: e.message.split('\n')[0] }); }
        }
      }
      result.widths[width] = seen;
      await page.close();
    }
  } finally { await browser.close(); }
  const file = path.join(flags.out, 'measure.json');
  fs.writeFileSync(file, JSON.stringify(result, null, 2) + '\n');
  console.log('wrote ' + file);
  for (const [width, m] of Object.entries(result.widths)) {
    const top = list => list.slice(0, 6).map(x => x.value).join(' ');
    console.log(`${width}px  page ${m.pageWidth}x${m.pageHeight}  text ${top(m.colours.text)}  background ${top(m.colours.background)}  type ${top(m.type)}  menus/tabs ${m.openers.length}`);
  }
}

function check(file, flags) {
  if (!file || !flags.tokens) fail('usage: check <measure.json> --tokens <tokens.json>');
  let measured, tokens;
  try { measured = JSON.parse(fs.readFileSync(file)); tokens = JSON.parse(fs.readFileSync(flags.tokens)); } catch (e) { fail(e.message); }
  if (!tokens.color || !tokens.type || !tokens.space) fail(flags.tokens + ' needs color, type and space, as in the replica-design template');
  const hexes = new Set();
  (function walk(v) {
    if (typeof v === 'string') { const h = v.toLowerCase(); hexes.add(/^#[0-9a-f]{3}$/.test(h) ? '#' + [...h.slice(1)].map(c => c + c).join('') : h.slice(0, 7)); }
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  })(tokens.color);
  const sizes = new Set(Object.values(tokens.type).map(t => t.size));
  const spaces = new Set(tokens.space);
  const problems = [];
  for (const [width, m] of Object.entries(measured.widths)) {
    const say = text => problems.push(`${width}px  ${text}`);
    const off = (list, ok) => list.filter(x => !ok(x.value)).map(x => `${x.value} (${x.count}x)`).join(', ');
    if (m.pageWidth > Number(width)) say(`scrolls sideways: page is ${m.pageWidth}px wide`);
    for (const role of ['text', 'background', 'border']) {
      const bad = off(m.colours[role], v => hexes.has(v));
      if (bad) say(`${role} colours not in tokens: ${bad}`);
    }
    const badType = off(m.type, v => sizes.has(parseFloat(v)));
    if (badType) say(`type sizes not in tokens (size/weight): ${badType}`);
    const badSpace = off(m.space, v => spaces.has(Number(v)));
    if (badSpace) say(`spacing not in tokens: ${badSpace}`);
    if (m.unnamedControls.length) say(`controls with no accessible name: ${m.unnamedControls.join(', ')}`);
    if (m.imagesWithoutAlt) say(`images without alt text: ${m.imagesWithoutAlt}`);
  }
  console.log(problems.length ? problems.join('\n') + `\n${problems.length} problem(s)` : 'check passed at ' + Object.keys(measured.widths).join(', ') + ' px');
  process.exit(problems.length ? 1 : 0);
}

const { flags, rest } = parse(process.argv.slice(2));
if (rest[0] === 'measure') measure(rest[1], flags).catch(e => fail(e.message.split('\n')[0]));
else if (rest[0] === 'check') check(rest[1], flags);
else fail('use "measure <url> --out <folder>" or "check <measure.json> --tokens <tokens.json>"');
