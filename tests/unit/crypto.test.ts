/**
 * 密碼雜湊與比對。密碼永遠不以明文或可逆形式儲存。
 */
import { describe, expect, it } from 'vitest';
import { hashPassword, hexEqual, passwordProblem, randomToken, sha256Hex, verifyPassword } from '../../worker/lib/crypto';

describe('hashPassword / verifyPassword', () => {
  it('雜湊字串不包含原始密碼，且格式為 pbkdf2$iters$salt$hash', async () => {
    const stored = await hashPassword('SuperSecret123!');
    expect(stored).not.toContain('SuperSecret123!');
    const parts = stored.split('$');
    expect(parts[0]).toBe('pbkdf2');
    expect(Number(parts[1])).toBeGreaterThanOrEqual(210_000);
    expect(parts.length).toBe(4);
  });

  it('同一個密碼每次雜湊結果都不同（有隨機 salt）', async () => {
    const a = await hashPassword('SuperSecret123!');
    const b = await hashPassword('SuperSecret123!');
    expect(a).not.toBe(b);
  });

  it('正確密碼驗證通過，錯誤密碼不通過', async () => {
    const stored = await hashPassword('SuperSecret123!');
    expect(await verifyPassword('SuperSecret123!', stored)).toBe(true);
    expect(await verifyPassword('SuperSecret123', stored)).toBe(false);
    expect(await verifyPassword('', stored)).toBe(false);
  });

  it('遇到壞掉的雜湊字串回 false，而不是丟例外', async () => {
    for (const bad of ['', 'x', 'pbkdf2$abc$def', 'md5$1$a$b', 'pbkdf2$210000$!!!$!!!']) {
      expect(await verifyPassword('whatever', bad)).toBe(false);
    }
  });
});

describe('passwordProblem', () => {
  it('擋掉太短或太單純的密碼', () => {
    expect(passwordProblem('short1!')).toBeTruthy();
    expect(passwordProblem('alllowercaseonly')).toBeTruthy();
    expect(passwordProblem('1234567890')).toBeTruthy();
  });

  it('接受夠長且有多種字元類別的密碼', () => {
    expect(passwordProblem('GoodPass123!')).toBeNull();
    expect(passwordProblem('aB3dEfGhIj')).toBeNull();
  });
});

describe('randomToken / sha256Hex / hexEqual', () => {
  it('randomToken 每次都不同且長度足夠', () => {
    const set = new Set(Array.from({ length: 50 }, () => randomToken()));
    expect(set.size).toBe(50);
    expect(randomToken().length).toBeGreaterThanOrEqual(32);
  });

  it('sha256Hex 穩定且為 64 位十六進位', async () => {
    const a = await sha256Hex('hello');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await sha256Hex('hello')).toBe(a);
    expect(await sha256Hex('hellp')).not.toBe(a);
  });

  it('hexEqual 比對正確，長度不同一律 false', () => {
    expect(hexEqual('abcd', 'abcd')).toBe(true);
    expect(hexEqual('abcd', 'abce')).toBe(false);
    expect(hexEqual('abcd', 'abcde')).toBe(false);
  });
});
