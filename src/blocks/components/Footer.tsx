import { A, Ed, EdImg } from '../editable';
import { Icon } from '@shared/icons';
import { useAnchors, useBlockEditor } from '../context';
import { isDeadAnchor } from '../links';
import type { Block, FooterProps } from '@shared/types';

export function FooterBlock({ block }: { block: Block<'footer'> }) {
  const p: FooterProps = block.props;
  const { editing } = useBlockEditor();
  const anchors = useAnchors();
  const cols = p.columns.filter((c) => c.visible);
  return (
    <div className="cd-container cd-footer">
      <div className="cd-footer-top">
        <div>
          {p.logoImage?.url ? (
            <EdImg path="logoImage" image={p.logoImage} label="Logo" objectFit="contain" style={{ height: 40, width: 140 }} />
          ) : (
            <Ed path="logoText" value={p.logoText} as="div" className="cd-logo" hideWhenEmpty={false} />
          )}
          <Ed path="description" value={p.description} as="p" className="cd-footer-desc" multiline />
          {p.socials.length > 0 && (
            <div className="cd-socials">
              {p.socials
                .filter((s) => s.visible)
                .map((s) => {
                  const i = p.socials.indexOf(s);
                  return (
                    <A key={s.id} href={s.href} target="_blank" className="cd-social" ariaLabel={s.label} path={`socials.${i}`}>
                      <Icon name={s.icon || 'globe'} size={17} />
                    </A>
                  );
                })}
            </div>
          )}
        </div>

        {cols.map((c) => {
          const ci = p.columns.indexOf(c);
          return (
            <div className="cd-footer-col" key={c.id}>
              <Ed path={`columns.${ci}.title`} value={c.title} as="div" className="cd-footer-col-title" />
              {c.links
                .filter((l) => l.visible && (editing || !isDeadAnchor(l.href, anchors)))
                .map((l) => {
                  const li = c.links.indexOf(l);
                  return (
                    <A key={l.id} href={l.href} target={l.target} path={`columns.${ci}.links.${li}`}>
                      <Ed path={`columns.${ci}.links.${li}.label`} value={l.label} as="span" hideWhenEmpty={false} />
                    </A>
                  );
                })}
            </div>
          );
        })}
      </div>

      <div className="cd-footer-bottom">
        <Ed path="bottomText" value={p.bottomText} as="div" multiline />
        {p.showBackToTop && (
          <button
            type="button"
            className="cd-totop"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <Icon name="arrowUp" size={16} />
            回到頂端
          </button>
        )}
      </div>
    </div>
  );
}
