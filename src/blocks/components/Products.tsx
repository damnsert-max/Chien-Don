import { A, Ed, EdImg } from '../editable';
import { NoImage, Price, SectionHead } from '../ui';
import { useBlockEditor, useSiteData } from '../context';
import { SHADOWS } from '@shared/style';
import type { Block, ProductCardData, ProductsProps } from '@shared/types';

/** 把後台商品資料轉成卡片資料（前台不寫死任何商品內容） */
function fromCatalog(p: ProductsProps, data: ReturnType<typeof useSiteData>): ProductCardData[] {
  if (!data) return [];
  let list = data.products.filter((x) => x.status === 'published');
  if (p.categoryId) list = list.filter((x) => x.categoryId === p.categoryId);
  list = list.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  return list.slice(0, Math.max(1, p.limit)).map((x) => ({
    id: x.id,
    image: x.image,
    title: x.name,
    subtitle: x.spec || x.summary,
    price: x.price,
    comparePrice: x.comparePrice,
    badge: x.badge,
    href: `/products/${x.slug}`,
    target: '_self' as const,
    visible: true,
  }));
}

export function ProductsBlock({ block }: { block: Block<'products'> }) {
  const p: ProductsProps = block.props;
  const data = useSiteData();
  const { editing } = useBlockEditor();
  const manual = p.source === 'manual';
  const items = manual ? p.items.filter((x) => x.visible) : fromCatalog(p, data);

  const cardStyle = {
    background: p.cardBg,
    borderRadius: p.cardRadius,
    boxShadow: p.cardShadow !== 'none' ? SHADOWS[p.cardShadow] : undefined,
  };

  return (
    <div className="cd-container">
      <SectionHead title={p.title} subtitle={p.subtitle} />

      {items.length === 0 ? (
        editing ? (
          <p className="cd-sub" style={{ textAlign: 'center' }}>
            {p.source === 'catalog'
              ? '目前後台「商品管理」沒有已發布的商品。請先到商品管理新增，或在右側把資料來源改為「區塊內自行維護」。'
              : '尚未新增商品卡片，請在右側設定面板新增。'}
          </p>
        ) : null
      ) : (
        <div className="cd-grid cd-prod-grid" style={{ gap: p.gap }}>
          {items.map((it, n) => {
            const idx = manual ? p.items.indexOf(it) : -1;
            const base = `items.${idx}`;
            return (
              <article className="cd-card" style={cardStyle} key={it.id || n}>
                <div className="cd-prod-media" style={{ aspectRatio: String(p.imageRatio) }}>
                  {p.showBadge && it.badge ? (
                    manual ? (
                      <Ed path={`${base}.badge`} value={it.badge} as="span" className="cd-badge" />
                    ) : (
                      <span className="cd-badge">{it.badge}</span>
                    )
                  ) : null}
                  {manual ? (
                    <EdImg path={`${base}.image`} image={it.image} label="商品圖片" ratio={p.imageRatio} />
                  ) : it.image?.url ? (
                    <img
                      src={it.image.url}
                      alt={it.image.alt || it.title}
                      loading="lazy"
                      decoding="async"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  ) : (
                    <NoImage label="商品圖片待上傳" />
                  )}
                </div>
                <div className="cd-prod-body">
                  {manual ? (
                    <>
                      <Ed path={`${base}.title`} value={it.title} as="h3" className="cd-prod-title" placeholder="商品名稱" />
                      <Ed path={`${base}.subtitle`} value={it.subtitle} as="p" className="cd-prod-sub" />
                    </>
                  ) : (
                    <>
                      <h3 className="cd-prod-title">{it.title}</h3>
                      {it.subtitle && <p className="cd-prod-sub">{it.subtitle}</p>}
                    </>
                  )}
                  {p.showPrice && (
                    <Price price={it.price} comparePrice={it.comparePrice} fallback={p.priceFallback} />
                  )}
                  {p.showButton && (
                    <A href={it.href} target={it.target} path={manual ? base : undefined} className="cd-btn cd-prod-btn" style={{ padding: '10px 16px', fontSize: 14 }}>
                      {manual ? (
                        <Ed path="buttonLabel" value={p.buttonLabel} as="span" hideWhenEmpty={false} />
                      ) : (
                        p.buttonLabel
                      )}
                    </A>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
