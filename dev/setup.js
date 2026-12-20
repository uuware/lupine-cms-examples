// npm run setup: .env from .env-sample, with new keys and two passwords that it prints once
//   --force: makes a new .env even when there is one (its keys and passwords are then new)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const env = path.join(root, '.env');
const sample = path.join(root, '.env-sample');

if (fs.existsSync(env) && !process.argv.includes('--force')) {
  console.log('.env is there already: nothing changed (npm run setup -- --force makes a new one).');
  process.exit(0);
}

const random = (n, chars) => [...crypto.randomBytes(n)].map((x) => chars[x % chars.length]).join('');
const key = () => random(32, '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_!@&?-#$');
// easy to type: letters and digits only, no 0/O or 1/l
const password = () => random(14, 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789');
// the hash the server checks ("scrypt2$<salt>$<sha256 of the scrypt key>")
const hash = (pwd) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const k = crypto.scryptSync(pwd, Buffer.from(salt, 'hex'), 32, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString('hex');
  return `scrypt2$${salt}$${crypto.createHash('sha256').update(k).digest('hex')}`;
};

const editor = password();
const developer = password();
let text = fs.readFileSync(sample, 'utf8');
for (const name of ['CRYPTO_KEY', 'DEV_CRYPTO_KEY', 'DEV_TOKEN', 'CMS_PACK_KEY']) text = text.replace(new RegExp(`^${name}=.*$`, 'm'), `${name}=${key()}`);
text = text.replace(/^ADMIN_PASS=.*$/m, `ADMIN_PASS=${hash(editor)}`);
text = text.replace(/^DEV_ADMIN_PASS=.*$/m, `DEV_ADMIN_PASS=${hash(developer)}`);
// releases from this computer to the sites of npm run dev (npm run shop:pack): as the developer
text = text.replace(/^RELEASE_TOKEN=.*$/m, `RELEASE_TOKEN=${(text.match(/^DEV_ADMIN_USER=(.*)$/m) || [])[1] || 'admin'}:${developer}`);
fs.writeFileSync(env, text, { mode: 0o600 });
fs.chmodSync(env, 0o600);

const user = (name) => (text.match(new RegExp(`^${name}=(.*)$`, 'm')) || [])[1] || 'admin';
console.log(`
.env is made, with new keys. Keep these passwords: they are not written anywhere else.

  the editor of a site (/admin of each app)   ${user('ADMIN_USER')} / ${editor}
  the developer (/admin, and the server tools) ${user('DEV_ADMIN_USER')} / ${developer}

Then: npm run dev, and open http://cms-shop.app.localhost:${(text.match(/^HTTP_PORT=(\d+)/m) || [])[1] || 12080}
`);
