import { Ed, EdImg } from '../editable';
import { Bullets, EdButton, SectionHead } from '../ui';
import type { Block, BrandIntroProps, ImageTextProps, WholesaleProps } from '@shared/types';

export function BrandIntroBlock({ block }: { block: Block<'brandIntro'> }) {
  const p: BrandIntroProps = block.props;
  return (
    <div className="cd-container">
      <div className="cd-split" data-side={p.imageSide}>
        <div className="cd-split-media">
          <EdImg path="image" image={p.image} ratio={p.imageRatio} rounded={16} label="品牌圖片" />
        </div>
        <div className="cd-split-text">
          <Ed path="eyebrow" value={p.eyebrow} as="span" className="cd-eyebrow" />
          <Ed path="title" value={p.title} as="h2" className="cd-h2" placeholder="標題" />
          <Ed path="body" value={p.body} as="p" className="cd-body" multiline />
          <Bullets path="bullets" items={p.bullets} />
          <div className="cd-btn-row">
            <EdButton path="button" cfg={p.button} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ImageTextBlock({ block }: { block: Block<'imageText'> }) {
  const p: ImageTextProps = block.props;
  return (
    <div className="cd-container">
      <div
        className="cd-split"
        data-side={p.imageSide}
        data-valign={p.verticalAlign}
        style={{
          gridTemplateColumns:
            p.imageSide === 'right'
              ? `${100 - p.imageWidthPct}fr ${p.imageWidthPct}fr`
              : `${p.imageWidthPct}fr ${100 - p.imageWidthPct}fr`,
        }}
      >
        <div className="cd-split-media">
          <EdImg path="image" image={p.image} ratio={p.imageRatio} rounded={16} />
        </div>
        <div className="cd-split-text">
          <Ed path="eyebrow" value={p.eyebrow} as="span" className="cd-eyebrow" />
          <Ed path="title" value={p.title} as="h2" className="cd-h2" placeholder="標題" />
          <Ed path="body" value={p.body} as="p" className="cd-body" multiline />
          <div className="cd-btn-row" style={{ marginTop: 18 }}>
            <EdButton path="button" cfg={p.button} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function WholesaleBlock({ block }: { block: Block<'wholesale'> }) {
  const p: WholesaleProps = block.props;
  return (
    <div className="cd-container">
      <div className="cd-split" data-side={p.imageSide}>
        <div className="cd-split-media">
          <EdImg path="image" image={p.image} ratio={1.33} rounded={16} label="合作圖片" />
        </div>
        <div className="cd-split-text">
          <SectionHead eyebrow={p.eyebrow} title={p.title} center={false} />
          <Ed path="body" value={p.body} as="p" className="cd-body" multiline />
          <Bullets path="bullets" items={p.bullets} />
          <div className="cd-btn-row">
            <EdButton path="button" cfg={p.button} />
            <EdButton path="button2" cfg={p.button2} variant="ghost" />
          </div>
        </div>
      </div>
    </div>
  );
}
