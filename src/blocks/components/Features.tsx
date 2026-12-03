import { A, Ed } from '../editable';
import { SectionHead } from '../ui';
import { Icon } from '@shared/icons';
import { SHADOWS } from '@shared/style';
import type { Block, ContactProps, ShippingProps } from '@shared/types';

export function ShippingBlock({ block }: { block: Block<'shipping'> }) {
  const p: ShippingProps = block.props;
  const items = p.items.filter((i) => i.visible);
  return (
    <div className="cd-container">
      <SectionHead title={p.title} subtitle={p.subtitle} />
      <div className="cd-grid cd-feat-grid" style={{ gap: p.gap }}>
        {items.map((it) => {
          const idx = p.items.indexOf(it);
          return (
            <div
              className="cd-feat"
              key={it.id}
              style={{
                background: p.cardBg,
                borderRadius: p.cardRadius,
                boxShadow: p.cardShadow !== 'none' ? SHADOWS[p.cardShadow] : undefined,
              }}
            >
              {it.icon && (
                <span className="cd-feat-icon" style={{ color: p.iconColor }}>
                  <Icon name={it.icon} size={p.iconSize} />
                </span>
              )}
              <Ed path={`items.${idx}.title`} value={it.title} as="h3" className="cd-feat-title" placeholder="項目標題" />
              <Ed path={`items.${idx}.body`} value={it.body} as="p" className="cd-feat-body" multiline />
            </div>
          );
        })}
      </div>
      <Ed path="note" value={p.note} as="p" className="cd-note" multiline />
    </div>
  );
}

export function ContactBlock({ block }: { block: Block<'contact'> }) {
  const p: ContactProps = block.props;
  const rows = p.rows.filter((r) => r.visible);
  return (
    <div className="cd-container">
      <SectionHead title={p.title} subtitle={p.subtitle} />
      <div className="cd-grid cd-contact-grid" style={{ gap: p.gap }}>
        {rows.map((r) => {
          const idx = p.rows.indexOf(r);
          const inner = (
            <>
              {r.icon && (
                <span className="cd-feat-icon" style={{ color: p.iconColor, marginTop: 2 }}>
                  <Icon name={r.icon} size={22} />
                </span>
              )}
              <div>
                <Ed path={`rows.${idx}.label`} value={r.label} as="div" className="cd-contact-label" />
                <Ed path={`rows.${idx}.value`} value={r.value} as="div" className="cd-contact-value" multiline placeholder="內容" />
              </div>
            </>
          );
          return r.href ? (
            <A key={r.id} href={r.href} target={r.target} className="cd-contact-row" path={`rows.${idx}`}>
              {inner}
            </A>
          ) : (
            <div className="cd-contact-row" key={r.id}>
              {inner}
            </div>
          );
        })}
      </div>
      {p.showMap && p.mapEmbedUrl && (
        <div style={{ marginTop: 28, aspectRatio: '2.4', borderRadius: 14, overflow: 'hidden' }}>
          <iframe
            src={p.mapEmbedUrl}
            title="地圖"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            style={{ width: '100%', height: '100%', border: 0 }}
          />
        </div>
      )}
    </div>
  );
}
