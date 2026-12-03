import { A, Ed, EdImg } from '../editable';
import { EdButton, NoImage, SectionHead } from '../ui';
import { useBlockEditor, useSiteData } from '../context';
import type { Block, NewsItemData, NewsProps } from '@shared/types';

function fromCms(p: NewsProps, data: ReturnType<typeof useSiteData>): NewsItemData[] {
  if (!data) return [];
  return data.news
    .filter((n) => n.status === 'published')
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.sort - b.sort)
    .slice(0, Math.max(1, p.limit))
    .map((n) => ({
      id: n.id,
      date: n.date,
      title: n.title,
      excerpt: n.excerpt,
      image: n.image,
      href: `/news/${n.slug}`,
      target: '_self' as const,
      visible: true,
    }));
}

export function NewsBlock({ block }: { block: Block<'news'> }) {
  const p: NewsProps = block.props;
  const data = useSiteData();
  const { editing } = useBlockEditor();
  const manual = p.source === 'manual';
  const items = manual ? p.items.filter((i) => i.visible) : fromCms(p, data);

  return (
    <div className="cd-container">
      <SectionHead title={p.title} subtitle={p.subtitle} />
      {items.length === 0 ? (
        editing ? (
          <p className="cd-sub" style={{ textAlign: 'center' }}>
            後台「最新消息」目前沒有已發布的文章。可先到最新消息新增，或在右側改為「區塊內自行維護」。
          </p>
        ) : null
      ) : p.layout === 'list' ? (
        <div className="cd-news-list">
          {items.map((it, n) => {
            const idx = manual ? p.items.indexOf(it) : -1;
            return (
              <A key={it.id || n} href={it.href} target={it.target} className="cd-news-row">
                {p.showDate && it.date && (
                  <span className="cd-news-date">{it.date}</span>
                )}
                {manual ? (
                  <Ed path={`items.${idx}.title`} value={it.title} as="span" className="cd-news-title" />
                ) : (
                  <span className="cd-news-title">{it.title}</span>
                )}
              </A>
            );
          })}
        </div>
      ) : (
        <div className="cd-grid cd-news-grid" style={{ gap: p.gap }}>
          {items.map((it, n) => {
            const idx = manual ? p.items.indexOf(it) : -1;
            const base = `items.${idx}`;
            return (
              <article className="cd-card" key={it.id || n} style={{ boxShadow: '0 1px 3px rgba(17,24,39,.1)' }}>
                {p.showImage &&
                  (manual ? (
                    <EdImg path={`${base}.image`} image={it.image} label="消息圖片" ratio={1.6} />
                  ) : it.image?.url ? (
                    <div style={{ aspectRatio: '1.6', overflow: 'hidden' }}>
                      <img src={it.image.url} alt={it.image.alt || it.title} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    </div>
                  ) : (
                    <div style={{ aspectRatio: '1.6' }}>
                      <NoImage label="消息圖片待上傳" />
                    </div>
                  ))}
                <div className="cd-news-body">
                  {p.showDate &&
                    (manual ? (
                      <Ed path={`${base}.date`} value={it.date} as="time" className="cd-news-date" />
                    ) : it.date ? (
                      <time className="cd-news-date">{it.date}</time>
                    ) : null)}
                  {manual ? (
                    <Ed path={`${base}.title`} value={it.title} as="h3" className="cd-news-title" placeholder="消息標題" />
                  ) : (
                    <h3 className="cd-news-title">{it.title}</h3>
                  )}
                  {manual ? (
                    <Ed path={`${base}.excerpt`} value={it.excerpt} as="p" className="cd-news-excerpt" multiline />
                  ) : it.excerpt ? (
                    <p className="cd-news-excerpt">{it.excerpt}</p>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {p.moreButton.enabled && (
        <div className="cd-btn-row" style={{ justifyContent: 'center', marginTop: 28 }}>
          <EdButton path="moreButton" cfg={p.moreButton} variant="ghost" />
        </div>
      )}
    </div>
  );
}
