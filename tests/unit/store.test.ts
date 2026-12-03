/**
 * 編輯器狀態機：Undo / Redo、複製時重新產生 id、拖曳排序、顯示開關。
 * 這些是「使用者不需要碰程式」的基礎，壞掉會直接讓編輯器不可用。
 */
import { describe, expect, it } from 'vitest';
import { initialState, reducer, type Action, type EditorState } from '../../src/admin/editor/store';
import { defaultHomeDoc } from '@shared/defaults';
import { getAt } from '@shared/path';
import type { PageDoc } from '@shared/types';

const run = (state: EditorState, ...actions: Action[]): EditorState =>
  actions.reduce((s, a) => reducer(s, a), state);

const start = (): EditorState => initialState(defaultHomeDoc());

const ids = (doc: PageDoc) => doc.blocks.map((b) => b.id);

describe('reducer：基本編輯', () => {
  it('patchDoc 不會改到原本的物件（immutable）', () => {
    const s0 = start();
    const before = s0.doc;
    const s1 = reducer(s0, { type: 'patchDoc', path: 'theme.primary', value: '#000000' });
    expect(s1.doc.theme.primary).toBe('#000000');
    expect(before.theme.primary).not.toBe('#000000');
  });

  it('編輯後 dirty 為 true，markSaved 之後變回 false', () => {
    let s = run(start(), { type: 'patchDoc', path: 'theme.primary', value: '#111111' });
    expect(s.dirty).toBe(true);
    s = reducer(s, { type: 'markSaved' });
    expect(s.dirty).toBe(false);
  });
});

describe('reducer：Undo / Redo', () => {
  it('可以復原與重做', () => {
    const s0 = start();
    const original = s0.doc.theme.primary;
    let s = reducer(s0, { type: 'patchDoc', path: 'theme.primary', value: '#ABCDEF' });
    expect(s.doc.theme.primary).toBe('#ABCDEF');

    s = reducer(s, { type: 'undo' });
    expect(s.doc.theme.primary).toBe(original);

    s = reducer(s, { type: 'redo' });
    expect(s.doc.theme.primary).toBe('#ABCDEF');
  });

  it('沒有歷史時 undo / redo 不會爆炸', () => {
    const s = run(start(), { type: 'undo' }, { type: 'undo' }, { type: 'redo' });
    expect(s.doc.blocks.length).toBeGreaterThan(0);
  });

  it('同一個欄位連續輸入會被合併成一步（coalesceKey）', () => {
    let s = start();
    for (const v of ['a', 'ab', 'abc', 'abcd']) {
      s = reducer(s, { type: 'patchDoc', path: 'seo.title', value: v, coalesceKey: 'f:seo.title' });
    }
    expect(s.doc.seo.title).toBe('abcd');
    s = reducer(s, { type: 'undo' });
    // 一次 undo 應該回到輸入前，而不是只退一個字
    expect(s.doc.seo.title).not.toBe('abc');
  });

  it('刪除區塊後可以用 undo 救回來', () => {
    const s0 = start();
    const target = s0.doc.blocks[3].id;
    let s = reducer(s0, { type: 'remove', blockId: target });
    expect(ids(s.doc)).not.toContain(target);
    s = reducer(s, { type: 'undo' });
    expect(ids(s.doc)).toContain(target);
  });
});

describe('reducer：區塊操作', () => {
  it('move 會調整順序', () => {
    const s0 = start();
    const before = ids(s0.doc);
    const s = reducer(s0, { type: 'move', from: 2, to: 1 });
    const after = ids(s.doc);
    expect(after[1]).toBe(before[2]);
    expect(after[2]).toBe(before[1]);
    expect(after.length).toBe(before.length);
  });

  it('duplicate 會插在原本的下一個位置，而且所有 id 都重新產生', () => {
    const s0 = start();
    const src = s0.doc.blocks.find((b) => b.type === 'quickLinks')!;
    const srcIndex = s0.doc.blocks.indexOf(src);
    const s = reducer(s0, { type: 'duplicate', blockId: src.id });

    expect(s.doc.blocks.length).toBe(s0.doc.blocks.length + 1);
    const copy = s.doc.blocks[srcIndex + 1];
    expect(copy.type).toBe('quickLinks');
    expect(copy.id).not.toBe(src.id);

    // 巢狀的按鈕 id 也必須換掉，否則兩個區塊的 key 會打架
    const srcBtnIds = (src.props as { buttons: { id: string }[] }).buttons.map((b) => b.id);
    const copyBtnIds = (copy.props as { buttons: { id: string }[] }).buttons.map((b) => b.id);
    expect(copyBtnIds.length).toBe(srcBtnIds.length);
    for (const id of copyBtnIds) expect(srcBtnIds).not.toContain(id);

    // 全文件 id 不重複
    const all = JSON.stringify(s.doc).match(/"id":"[^"]+"/g) ?? [];
    expect(new Set(all).size).toBe(all.length);
  });

  it('toggleVisible 與 toggleDevice 互不干擾', () => {
    const s0 = start();
    const id = s0.doc.blocks[4].id;
    let s = reducer(s0, { type: 'toggleDevice', blockId: id, device: 'mobile' });
    expect(s.doc.blocks[4].showOn.mobile).toBe(false);
    expect(s.doc.blocks[4].visible).toBe(true);

    s = reducer(s, { type: 'toggleVisible', blockId: id });
    expect(s.doc.blocks[4].visible).toBe(false);
    expect(s.doc.blocks[4].showOn.mobile).toBe(false);
    expect(s.doc.blocks[4].showOn.desktop).toBe(true);
  });

  it('rename 只改名稱，不動內容', () => {
    const s0 = start();
    const id = s0.doc.blocks[2].id;
    const props = JSON.stringify(s0.doc.blocks[2].props);
    const s = reducer(s0, { type: 'rename', blockId: id, name: '我的區塊' });
    expect(s.doc.blocks[2].name).toBe('我的區塊');
    expect(JSON.stringify(s.doc.blocks[2].props)).toBe(props);
  });

  it('patch（相對區塊的路徑）會寫到正確的位置', () => {
    const s0 = start();
    const ql = s0.doc.blocks.find((b) => b.type === 'quickLinks')!;
    const i = s0.doc.blocks.indexOf(ql);
    const s = reducer(s0, { type: 'patch', blockId: ql.id, path: 'buttons.0.label', value: '新名稱' });
    expect(getAt(s.doc, `blocks.${i}.props.buttons.0.label`)).toBe('新名稱');
  });
});
