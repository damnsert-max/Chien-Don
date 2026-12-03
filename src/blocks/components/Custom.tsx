import { A, Ed, EdImg } from '../editable';
import { buttonLook } from '../ui';
import { Icon } from '@shared/icons';
import type { Block, ButtonsProps, ImageBlockProps, TextProps } from '@shared/types';

export function TextBlock({ block }: { block: Block<'text'> }) {
  const p: TextProps = block.props;
  return (
    <div className="cd-container">
      <div className="cd-text-block" style={{ maxWidth: p.maxWidth || undefined }}>
        <Ed
          path="text"
          value={p.text}
          as={p.tag}
          className={p.tag === 'p' ? 'cd-body' : 'cd-h2'}
          placeholder="標題文字"
        />
        <Ed path="body" value={p.body} as="p" className="cd-body" multiline style={{ marginTop: 10 }} />
      </div>
    </div>
  );
}

export function ImageBlock({ block }: { block: Block<'image'> }) {
  const p: ImageBlockProps = block.props;
  const content = (
    <EdImg
      path="image"
      image={p.image}
      ratio={p.ratio || undefined}
      objectFit={p.objectFit}
      lazy={p.lazy}
      rounded={12}
    />
  );
  return (
    <div className="cd-container">
      <figure className="cd-image-block">
        {p.link.enabled && p.link.href ? (
          <A href={p.link.href} target={p.link.target} path="link">
            {content}
          </A>
        ) : (
          content
        )}
        <Ed path="caption" value={p.caption} as="div" className="cd-caption" />
      </figure>
    </div>
  );
}

export function ButtonsBlock({ block }: { block: Block<'buttons'> }) {
  const p: ButtonsProps = block.props;
  const list = p.buttons.filter((b) => b.visible);
  if (!list.length) return null;
  return (
    <div className="cd-container">
      <div className="cd-btn-row cd-buttons-row" style={{ gap: p.gap }}>
        {list.map((b) => {
          const idx = p.buttons.indexOf(b);
          return (
            <A
              key={b.id}
              href={b.href}
              target={b.target}
              path={`buttons.${idx}`}
              className="cd-ql-btn"
              style={buttonLook({ ...b, shadow: 'none', borderStyle: b.borderWidth ? 'solid' : 'none' })}
            >
              {b.iconVisible && b.icon ? <Icon name={b.icon} size={18} /> : null}
              <Ed path={`buttons.${idx}.label`} value={b.label} as="span" hideWhenEmpty={false} placeholder="按鈕文字" />
            </A>
          );
        })}
      </div>
    </div>
  );
}
