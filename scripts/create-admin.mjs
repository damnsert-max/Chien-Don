#!/usr/bin/env node
/**
 * 建立或重設管理員帳號
 *
 * 用法：
 *   npm run admin:create -- --username owner --password 'YourStrongPass1!' --role owner
 *   npm run admin:create -- --username owner --password 'NewPass2@' --reset          # 重設既有帳號密碼
 *   npm run admin:create -- --username owner --generate                              # 自動產生強密碼
 *   加上 --remote 會對正式環境的 D1 執行（預設是本機 --local）
 *
 * 密碼只在本機雜湊後寫入資料庫，不會存成明文、不會進版本控制。
 */
import { execFileSync } from 'node:child_process';
import { webcrypto as crypto } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PBKDF2_ITERATIONS = 210_000;

function parseArgs(argv) {
  const out = { role: 'owner', local: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--username' || a === '-u') out.username = argv[++i];
    else if (a === '--password' || a === '-p') out.password = argv[++i];
    else if (a === '--email' || a === '-e') out.email = argv[++i];
    else if (a === '--role' || a === '-r') out.role = argv[++i];
    else if (a === '--reset') out.reset = true;
    else if (a === '--generate' || a === '-g') out.generate = true;
    else if (a === '--remote') out.local = false;
    else if (a === '--local') out.local = true;
    else if (a === '--db') out.db = argv[++i];
    else if (a === '--help' || a === '-h') out.help = true;
  }
  return out;
}

function generatePassword() {
  const sets = [
    'ABCDEFGHJKLMNPQRSTUVWXYZ',
    'abcdefghijkmnpqrstuvwxyz',
    '23456789',
    '!@#$%^&*-_=+?',
  ];
  const all = sets.join('');
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  // 先各取一個，確保四種字元類別都有
  const chars = sets.map((s, i) => s[bytes[i] % s.length]);
  for (let i = 4; i < 20; i++) chars.push(all[bytes[i] % all.length]);
  // Fisher-Yates 洗牌
  const shuffle = new Uint8Array(chars.length);
  crypto.getRandomValues(shuffle);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = shuffle[i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < 10) return '密碼至少需要 10 個字元';
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  if (classes < 3) return '密碼需包含大寫、小寫、數字、符號中至少三類';
  return null;
}

const toB64 = (bytes) => Buffer.from(bytes).toString('base64');

async function hashPassword(password) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return ['pbkdf2', String(PBKDF2_ITERATIONS), toB64(salt), toB64(new Uint8Array(bits))].join('$');
}

const sqlQuote = (s) => `'${String(s).replace(/'/g, "''")}'`;

function randomId() {
  const a = new Uint8Array(6);
  crypto.getRandomValues(a);
  return 'ad_' + Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help || !args.username) {
    console.log(`
建立或重設簡水餃官網的管理員帳號

  npm run admin:create -- --username <帳號> --password <密碼> [選項]
  npm run admin:create -- --username <帳號> --generate

選項
  -u, --username   帳號（必填，3–40 字，英數字 . _ -）
  -p, --password   密碼（至少 10 字，含大小寫／數字／符號中 3 類）
  -g, --generate   自動產生強密碼並顯示
  -e, --email      Email
  -r, --role       owner | admin | editor（預設 owner）
      --reset      帳號已存在時重設其密碼
      --local      對本機 D1 執行（預設）
      --remote     對 Cloudflare 正式 D1 執行
      --db         D1 資料庫名稱（預設 chien-don-db）
`);
    process.exit(args.username ? 0 : 1);
  }

  if (!/^[A-Za-z0-9._-]{3,40}$/.test(args.username)) {
    console.error('✗ 帳號格式不符：只能使用英數字、點、底線、減號，長度 3–40');
    process.exit(1);
  }

  let password = args.password;
  if (args.generate || !password) {
    password = generatePassword();
    args.generated = true;
  }

  const problem = passwordProblem(password);
  if (problem) {
    console.error(`✗ ${problem}`);
    process.exit(1);
  }

  if (!['owner', 'admin', 'editor'].includes(args.role)) {
    console.error('✗ role 只能是 owner / admin / editor');
    process.exit(1);
  }

  const hash = await hashPassword(password);
  const now = new Date().toISOString();
  const dbName = args.db || 'chien-don-db';

  const sql = args.reset
    ? `UPDATE admins SET password_hash = ${sqlQuote(hash)}, status = 'active',
          must_change_password = 0, updated_at = ${sqlQuote(now)}
        WHERE username = ${sqlQuote(args.username)};`
    : `INSERT INTO admins (id, username, email, password_hash, role, status, must_change_password, created_at, updated_at)
       VALUES (${sqlQuote(randomId())}, ${sqlQuote(args.username)}, ${sqlQuote(args.email || '')},
               ${sqlQuote(hash)}, ${sqlQuote(args.role)}, 'active', 0, ${sqlQuote(now)}, ${sqlQuote(now)})
       ON CONFLICT(username) DO NOTHING;`;

  // 透過檔案傳遞 SQL，避免雜湊字串出現在 process list
  const dir = mkdtempSync(join(tmpdir(), 'cd-admin-'));
  const file = join(dir, 'admin.sql');
  try {
    writeFileSync(file, sql, { mode: 0o600 });
    const wranglerArgs = [
      'wrangler',
      'd1',
      'execute',
      dbName,
      args.local ? '--local' : '--remote',
      `--file=${file}`,
    ];
    if (!args.local) wranglerArgs.push('--yes');

    execFileSync('npx', wranglerArgs, { stdio: ['ignore', 'pipe', 'inherit'] });
  } catch (e) {
    console.error('✗ 寫入資料庫失敗。請先確認已執行資料庫遷移：');
    console.error('   npm run db:migrate:local');
    process.exit(1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  console.log('');
  console.log(`✓ ${args.reset ? '已重設密碼' : '管理員帳號已建立'}（${args.local ? '本機' : '正式'}資料庫）`);
  console.log(`  帳號：${args.username}`);
  console.log(`  角色：${args.role}`);
  if (args.generated) {
    console.log(`  密碼：${password}`);
    console.log('');
    console.log('  ⚠ 請立刻把這組密碼存進你的密碼管理器 —— 系統不會再顯示第二次。');
  }
  if (!args.reset) {
    console.log('');
    console.log('  若帳號已存在而沒有任何變更，請加上 --reset 重設密碼。');
  }
  console.log('');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
