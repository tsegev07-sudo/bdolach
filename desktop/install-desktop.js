/*
 * Puts the app on this Windows computer as a program: an icon on the desktop
 * and in the Start menu that opens it in its own window (Chrome or Edge, with
 * no tabs or address bar), with the app's own icon.
 *
 * Put this file in the same folder as index.html (the app, from the PDF
 * 2-index.html.pdf). Then open a command prompt in that folder and type
 * node install-desktop.js and press Enter.
 * After a new index.html comes in, put it in that folder and run this again.
 *
 * Needs Node.js and Chrome or Edge. Nothing is downloaded or sent anywhere.
 * The app and its icon are copied to the folder Bdolach inside %LOCALAPPDATA%.
 * To remove the app, delete that folder and the two icons.
 *
 * With --dry-run at the end it only shows what it would do, and changes nothing.
 * With --no-shortcuts it copies the app and makes its icon, but adds no icons
 * to the desktop or the Start menu (used to test it on a computer without Windows).
 */
'use strict';

var fs = require('fs');
var path = require('path');
var zlib = require('zlib');
var url = require('url');
var childProcess = require('child_process');

/* The app's name: bet, dalet, gershayim, het, space, samekh, vav, pe, he. */
/* (A Windows file name can't hold the " used elsewhere, so gershayim instead.) */
var NAME = String.fromCharCode(0x5d1, 0x5d3, 0x5f4, 0x5d7, 0x20, 0x5e1, 0x5d5, 0x5e4, 0x5d4);
var DRY_RUN = process.argv.indexOf('--dry-run') >= 0;
var NO_SHORTCUTS = process.argv.indexOf('--no-shortcuts') >= 0;

function fail(message) {
  console.error('\nNot installed: ' + message + '\n');
  process.exit(1);
}

/* ---------------- The app file ---------------- */

function readApp() {
  var source = path.join(__dirname, 'index.html');
  if (!fs.existsSync(source)) {
    fail('index.html is not in ' + __dirname + '. Put it next to install-desktop.js.');
  }
  var html = fs.readFileSync(source, 'utf8');
  /* The two lines copied from the top of the PDF, if they are still there */
  var start = html.search(/<!doctype html>/i);
  if (start < 0 || html.indexOf('bdolachBack') < 0) {
    fail('index.html is not the app. Paste the whole of 2-index.html.pdf into it.');
  }
  if (start > 0) {
    console.log('(Left out the lines above <!doctype html> that came from the PDF.)');
    html = html.slice(start);
  }
  return html;
}

/* ---------------- Chrome or Edge ---------------- */

function findBrowser() {
  var roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA];
  var browsers = [
    ['Google', 'Chrome', 'Application', 'chrome.exe'],
    ['Microsoft', 'Edge', 'Application', 'msedge.exe']
  ];
  for (var b = 0; b < browsers.length; b++) {
    for (var r = 0; r < roots.length; r++) {
      if (!roots[r]) continue;
      var exe = path.join.apply(path, [roots[r]].concat(browsers[b]));
      if (fs.existsSync(exe)) return exe;
    }
  }
  return null;
}

/* ---------------- The icon, drawn here (no picture file needed) ---------------- */
/* The same picture as the tablet app's icon, in a 1024 x 1024 square: a purple */
/* sphere on an orange paper plane, on a teal background with rounded corners. */

function hex(c) {
  var n = parseInt(c.slice(1), 16);
  if (c.length === 9) return [(n >>> 16) & 255, (n >>> 8) & 255, n & 255, (n >>> 24) & 255];
  return [(n >>> 16) & 255, (n >>> 8) & 255, n & 255, 255];
}

/* Colour at t (0 to 1) along a gradient given as [[offset, '#color'], ...] */
function gradient(stops, t) {
  t = Math.max(0, Math.min(1, t));
  for (var i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      var a = hex(stops[i - 1][1]), b = hex(stops[i][1]);
      var k = (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
      return [0, 1, 2, 3].map(function (j) { return a[j] + (b[j] - a[j]) * k; });
    }
  }
  return hex(stops[stops.length - 1][1]);
}

function inPolygon(x, y, pts) {
  var inside = false;
  for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/* The shadow under the plane: a straight top edge and a curved bottom edge */
var SHADOW = [[130, 797], [863, 797], [1000, 880]];
for (var q = 1; q <= 12; q++) {
  var s = q / 12;
  SHADOW.push([
    (1 - s) * (1 - s) * 1000 + 2 * (1 - s) * s * 600 + s * s * 10,
    (1 - s) * (1 - s) * 880 + 2 * (1 - s) * s * 1060 + s * s * 866
  ]);
}
var LEFT_WING = [[130, 797], [285, 686], [335, 718]];
var BODY = [[130, 797], [845, 667], [863, 797]];
var TOP_WING = [[130, 797], [822, 537], [965, 645]];
var ORANGE = hex('#F3A03E');

/* "over": puts colour c (alpha 0 to 255) on top of the colour so far */
function over(base, c) {
  var a = c[3] / 255, keep = base[3] / 255 * (1 - a), out = a + keep;
  if (out === 0) return [0, 0, 0, 0];
  return [
    (c[0] * a + base[0] * keep) / out,
    (c[1] * a + base[1] * keep) / out,
    (c[2] * a + base[2] * keep) / out,
    out * 255
  ];
}

/* The icon's colour at one point */
function paint(x, y) {
  /* rounded corners: radius 180 */
  var cx = Math.max(180 - x, 0, x - 844), cy = Math.max(180 - y, 0, y - 844);
  if (cx * cx + cy * cy > 180 * 180) return [0, 0, 0, 0];

  var c = gradient([[0, '#95DBEA'], [1, '#317A87']], x / 1024);
  if (inPolygon(x, y, SHADOW)) c = over(c, [0, 0, 0, 64 * (1 - Math.max(0, (y - 797) / 203))]);
  if (inPolygon(x, y, LEFT_WING)) c = over(c, ORANGE);
  if (Math.hypot(x - 512, y - 472) <= 312) {
    c = over(c, gradient([[0, '#A983C1'], [0.55, '#7A52AB'], [1, '#3E0897']], Math.hypot(x - 495, y - 465) / 330));
    var glow = Math.hypot(x - 610, y - 610) / 150;
    if (glow < 1) c = over(c, [230, 190, 234, 217 * (1 - glow)]);
    var sx = (x - 367) / 12, sy = (y - 256) / 8;
    if (sx * sx + sy * sy <= 1) c = over(c, hex('#F2EEFF'));
  }
  if (inPolygon(x, y, BODY)) c = over(c, gradient([[0, '#B65400'], [1, '#E58200']], (y - 667) / 130));
  if (inPolygon(x, y, TOP_WING)) c = over(c, ORANGE);
  return c;
}

/* The icon as RGBA pixels, size x size, smoothed with 4 x 4 samples a pixel */
function render(size) {
  var px = Buffer.alloc(size * size * 4), n = 4, scale = 1024 / size;
  for (var py = 0; py < size; py++) {
    for (var pxl = 0; pxl < size; pxl++) {
      var sum = [0, 0, 0, 0];
      for (var j = 0; j < n; j++) {
        for (var i = 0; i < n; i++) {
          var c = paint((pxl + (i + 0.5) / n) * scale, (py + (j + 0.5) / n) * scale);
          var a = c[3] / 255;
          sum[0] += c[0] * a; sum[1] += c[1] * a; sum[2] += c[2] * a; sum[3] += a;
        }
      }
      var o = (py * size + pxl) * 4;
      if (sum[3] > 0) {
        px[o] = Math.round(sum[0] / sum[3]);
        px[o + 1] = Math.round(sum[1] / sum[3]);
        px[o + 2] = Math.round(sum[2] / sum[3]);
      }
      px[o + 3] = Math.round(sum[3] / (n * n) * 255);
    }
  }
  return px;
}

/* ---------------- PNG and ICO files ---------------- */

var CRC_TABLE = [];
for (var t = 0; t < 256; t++) {
  var r = t;
  for (var k = 0; k < 8; k++) r = r & 1 ? 0xedb88320 ^ (r >>> 1) : r >>> 1;
  CRC_TABLE[t] = r >>> 0;
}

function crc32(buf) {
  var c = 0xffffffff;
  for (var i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  var head = Buffer.alloc(8), tail = Buffer.alloc(4);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  tail.writeUInt32BE(crc32(Buffer.concat([head.slice(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}

function png(size, px) {
  var ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; /* 8 bits per channel */
  ihdr[9] = 6; /* RGBA */
  var rows = Buffer.alloc(size * (size * 4 + 1));
  for (var y = 0; y < size; y++) px.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))
  ]);
}

/* A Windows .ico holding the icon at several sizes (each one a PNG) */
function ico(sizes) {
  var images = sizes.map(function (size) { return png(size, render(size)); });
  var head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2); /* type: icon */
  head.writeUInt16LE(sizes.length, 4);
  var offset = head.length;
  sizes.forEach(function (size, i) {
    var e = 6 + 16 * i;
    head[e] = size % 256; /* 0 means 256 */
    head[e + 1] = size % 256;
    head.writeUInt16LE(1, e + 4); /* colour planes */
    head.writeUInt16LE(32, e + 6); /* bits per pixel */
    head.writeUInt32LE(images[i].length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += images[i].length;
  });
  return Buffer.concat([head].concat(images));
}

/* ---------------- Shortcuts (made by Windows PowerShell) ---------------- */
/* Plain commands; the names and paths are passed in BD_... settings. */

/* One line, statements separated by ";", for PowerShell's -Command. */
/* WScript.Shell can't save a shortcut under a Hebrew file name, so each one is */
/* saved as Bdolach.lnk first and then renamed to the app's name. */
var SHORTCUT_SCRIPT = '$shell = New-Object -ComObject WScript.Shell; ' +
  "foreach ($folder in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) { " + [
    "$plain = Join-Path $folder 'Bdolach.lnk'",
    "$link = Join-Path $folder ($env:BD_NAME + '.lnk')",
    '$s = $shell.CreateShortcut($plain)',
    '$s.TargetPath = $env:BD_BROWSER',
    '$s.Arguments = $env:BD_ARGS',
    '$s.IconLocation = $env:BD_ICON',
    '$s.WorkingDirectory = $env:BD_HOME',
    "$s.Description = 'Bdolach'",
    '$s.Save()',
    'Move-Item -LiteralPath $plain -Destination $link -Force',
    "if (-not (Test-Path -LiteralPath $link)) { throw ('Could not make ' + $link) }",
    'Write-Output $link'
  ].join('; ') + ' }';

/* ---------------- Install ---------------- */

function main() {
  var windows = process.platform === 'win32';
  if (!windows && !DRY_RUN && !NO_SHORTCUTS) fail('this is for the Windows computer.');
  var appData = process.env.LOCALAPPDATA;
  if (!appData) fail('LOCALAPPDATA is not set.');

  var html = readApp();
  var browser = findBrowser();
  if (!browser) fail('Chrome or Edge was not found.');

  var home = path.join(appData, 'Bdolach');
  var page = path.join(home, 'index.html');
  var icon = path.join(home, 'icon.ico');
  /* The icon is drawn even in a dry run, so a drawing problem shows up there too */
  var iconData = ico([256, 48, 32, 16]);

  var env = Object.assign({}, process.env, {
    BD_NAME: NAME,
    BD_BROWSER: browser,
    BD_ARGS: '--app=' + url.pathToFileURL(page).href,
    BD_ICON: icon + ',0',
    BD_HOME: home
  });
  if (DRY_RUN) {
    console.log('(dry run: nothing is changed)');
    console.log('Would copy the app to ' + page + ' (' + html.length + ' characters)');
    console.log('Would make the icon ' + icon + ' (' + iconData.length + ' bytes)');
    console.log('\nWould run PowerShell with:');
    ['BD_NAME', 'BD_BROWSER', 'BD_ARGS', 'BD_ICON', 'BD_HOME'].forEach(function (k) { console.log(k + ' = ' + env[k]); });
    console.log(SHORTCUT_SCRIPT);
    return;
  }

  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(page, html, 'utf8');
  fs.writeFileSync(icon, iconData);
  console.log('App copied to ' + page);
  console.log('Icon made: ' + icon);
  if (NO_SHORTCUTS) {
    console.log('(--no-shortcuts: no icons added to the desktop or the Start menu)');
    return;
  }
  var result = childProcess.spawnSync('powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', SHORTCUT_SCRIPT], { env: env, encoding: 'utf8' });
  if (result.error) fail('could not run PowerShell (' + result.error.message + ').');
  if (result.status !== 0) fail('PowerShell could not make the icons:\n' + result.stderr);
  console.log('Icons added:\n' + result.stdout.trim());
  console.log('\nDone. Open the app from the desktop icon or the Start menu.');
}

main();
