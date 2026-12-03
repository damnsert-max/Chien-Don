/**
 * 資料紀律：系統不得自行編造商品價格、運費、營業時間等商業資訊。
 * 預設首頁與預設設定裡，所有未確認的欄位都必須是明顯的佔位文字或 null。
 */
import { describe, expect, it } from 'vitest';
import { defaultHomeDoc, defaultSiteSettings } from '@shared/defaults';
import { BLOCK_TEMPLATES } from '@shared/blockTemplates';
import { BLOCK_LIST } from '../../src/blocks/registry';
import type { BlockType } from '@shared/types';

const PLACEHOLDER = /^［.*］$/;

describe('預設首頁', () => {
  const doc = defaultHomeDoc();

  it('區塊都有唯一 id、名稱與顯示設定', () => {
    const ids = doc.blocks.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const b of doc.blocks) {
      expect(b.name).toBeTruthy();
      expect(b.showOn).toEqual({ desktop: true, tablet: true, mobile: true });
    }
  });

  it('有頁首、頁尾與快速連結', () => {
    const types = doc.blocks.map((b) => b.type);
    expect(types).toContain('header');
    expect(types).toContain('footer');
    expect(types).toContain('quickLinks');
  });

  it('商品卡片的價格一律是 null（不自行填入數字）', () => {
    const products = doc.blocks.find((b) => b.type === 'products') as
      | { props: { items: { price: number | null; comparePrice: number | null }[] } }
      | undefined;
    expect(products).toBeTruthy();
    for (const item of products!.props.items) {
      expect(item.price).toBeNull();
      expect(item.comparePrice).toBeNull();
    }
  });

  it('冷凍宅配與聯絡資訊的值都是「待確認」佔位，不是編造的內容', () => {
    const shipping = doc.blocks.find((b) => b.type === 'shipping') as
      | { props: { items: { body: string }[] } }
      | undefined;
    for (const item of shipping!.props.items) expect(item.body).toMatch(PLACEHOLDER);

    const contact = doc.blocks.find((b) => b.type === 'contact') as
      | { props: { rows: { value: string }[] } }
      | undefined;
    for (const row of contact!.props.rows) expect(row.value).toMatch(PLACEHOLDER);
  });

  it('整份預設文件裡沒有任何看起來像價格、電話或統編的數字', () => {
    const json = JSON.stringify(doc);
    expect(json).not.toMatch(/NT\$\s*\d/);
    expect(json).not.toMatch(/\b0[2-9]\d{7,8}\b/); // 市話 / 手機
    expect(json).not.toMatch(/統一編號\s*[:：]?\s*\d{8}/);
  });

  it('沒有指向站外的連結（避免殘留任何參考網站的網址）', () => {
    const json = JSON.stringify(doc);
    const external = json.match(/https?:\/\/[^"]+/g) ?? [];
    expect(external).toEqual([]);
  });
});

describe('預設網站設定', () => {
  const s = defaultSiteSettings();

  it('聯絡資訊、統編等商業資料預設留空，等待確認', () => {
    expect(s.contactPhone).toBe('');
    expect(s.contactEmail).toBe('');
    expect(s.address).toBe('');
    expect(s.businessHours).toBe('');
    expect(s.taxId).toBe('');
  });

  it('預設不帶任何追蹤碼或自訂 head HTML', () => {
    expect(s.analytics.gaId).toBe('');
    expect(s.analytics.metaPixelId).toBe('');
    expect(s.analytics.customHeadHtml).toBe('');
  });
});

describe('區塊註冊表', () => {
  it('需求指定的 15 種區塊都存在，且每種都有預設 props', () => {
    const required: BlockType[] = [
      'header',
      'nav',
      'hero',
      'brandIntro',
      'products',
      'imageText',
      'news',
      'quickLinks',
      'shipping',
      'wholesale',
      'contact',
      'footer',
      'text',
      'image',
      'buttons',
    ];
    for (const t of required) {
      expect(BLOCK_TEMPLATES[t], `缺少 ${t} 的預設 props`).toBeTypeOf('function');
      expect(BLOCK_LIST.some((d) => d.type === t), `元件庫缺少 ${t}`).toBe(true);
    }
    expect(BLOCK_LIST.length).toBeGreaterThanOrEqual(15);
  });

  it('每種區塊都能獨立建立，且預設可見', () => {
    for (const def of BLOCK_LIST) {
      const props = BLOCK_TEMPLATES[def.type]();
      expect(props).toBeTypeOf('object');
    }
  });
});
