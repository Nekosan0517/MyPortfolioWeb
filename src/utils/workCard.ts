import { formatDisplayDate } from './date';
import { isVideoFile } from './video';

/**
 * 作品カード描画に必要な最小データ構造
 */
export interface WorkCardData {
  title: string;
  thumbnail?: string;
  thumbnailTime?: number;
  tags?: string[];
  date: string;
}

/**
 * 作品カードHTML生成オプション
 */
export interface RenderWorkCardOptions {
  /** 作品ID（/works/${id} の遷移先パス） */
  id: string;
  /** 作品メタデータ */
  data: WorkCardData;
  /** 検索結果用マッチ度（0〜100の整数、指定時のみバッジ表示） */
  matchPercent?: number;
  /** article要素に付与するCSSクラス */
  articleClass?: string;
  /** article要素に付与する追加HTML属性文字列 */
  extraAttributes?: string;
}

/**
 * XSS対策用HTMLエスケープ処理
 * @param str エスケープ対象文字列
 * @returns エスケープ済み文字列
 */
export function escapeHtml(str: string): string {
  if (!str) return '';
  // 特殊文字のHTMLエンティティ置換
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * サムネイル領域のHTML組み立て処理
 * @param title 作品タイトル
 * @param thumbnail サムネイルパス
 * @param thumbnailTime 動画サムネイルの静止画表示時間（秒）
 * @returns サムネイル部分のHTML文字列
 */
function buildThumbnailHtml(
  title: string,
  thumbnail?: string,
  thumbnailTime?: number
): string {
  if (!thumbnail) {
    return `
      <div class="w-full h-full flex items-center justify-center text-[var(--text-subtle)]/30 text-xs tracking-widest uppercase">
        No Image
      </div>
    `;
  }

  // 動画ファイル判定
  if (isVideoFile(thumbnail)) {
    const videoSrc = `${thumbnail}${thumbnailTime !== undefined ? `#t=${thumbnailTime}` : ''}`;
    // 動画サムネイルHTMLエスケープ
    const escapedSrc = escapeHtml(videoSrc);
    return `
      <video
        src="${escapedSrc}"
        preload="metadata"
        muted
        playsinline
        class="w-full h-full object-cover"
      ></video>
    `;
  }

  // 画像パス・alt属性のHTMLエスケープ
  const escapedThumbnail = escapeHtml(thumbnail);
  const escapedTitle = escapeHtml(title);
  return `
    <img
      src="${escapedThumbnail}"
      alt="${escapedTitle}"
      class="w-full h-full object-cover"
    />
  `;
}

/**
 * 作品カード（article要素）のHTML文字列生成処理
 * WorkCard.astro と検索結果画面（search.astro）の共通描画ヘルパー
 * @param options 描画オプション
 * @returns 作品カードのHTML文字列
 */
export function renderWorkCardHtml(options: RenderWorkCardOptions): string {
  const {
    id,
    data,
    matchPercent,
    articleClass = 'group relative',
    extraAttributes = '',
  } = options;

  // 公開年月の日本語フォーマット変換
  const displayDate = escapeHtml(formatDisplayDate(data.date));
  // 作品ID・タイトル・クラスのHTMLエスケープ
  const escapedId = escapeHtml(id);
  const escapedTitle = escapeHtml(data.title);
  const escapedClass = escapeHtml(articleClass);

  // タグ一覧HTMLの組み立て
  const tagsHtml = (data.tags || [])
    .map((tag) => {
      // タグ文字列のHTMLエスケープ
      const escapedTag = escapeHtml(tag);
      return `<span class="text-[9px] px-2 py-0.5 rounded-full border border-[#D88C51]/20 text-[var(--text-muted)] bg-[var(--button-bg)]">${escapedTag}</span>`;
    })
    .join('');

  // サムネイルHTMLの組み立て
  const thumbnailHtml = buildThumbnailHtml(
    data.title,
    data.thumbnail,
    data.thumbnailTime
  );

  // 検索結果画面用マッチ度バッジHTML
  const matchBadgeHtml =
    matchPercent !== undefined
      ? `
        <div class="absolute top-3 left-3 z-10 px-2 py-0.5 bg-[#D88C51] text-white border border-[#D88C51]/50 rounded-sm">
          <span class="text-[9px] font-bold tracking-[0.1em]">MATCH ${matchPercent}%</span>
        </div>
      `
      : '';

  const attrPart = extraAttributes ? ` ${extraAttributes}` : '';

  return `
    <article class="${escapedClass}"${attrPart}>
      <a href="/works/${escapedId}" class="block no-underline">
        <div class="relative aspect-video overflow-hidden bg-[var(--card-bg)] border-2 border-[var(--card-border)] shadow-[0_2px_8px_rgba(0,0,0,0.04)] transition-all duration-500 group-hover:border-[#D88C51] group-hover:-translate-y-2 group-hover:shadow-[0_8px_24px_rgba(0,0,0,0.08)]">
          ${matchBadgeHtml}
          <div
            class="absolute top-3 right-3 z-10 px-2 py-0.5 bg-[var(--bg-color)]/80 border border-[var(--card-border)]"
            style="-webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px); transform: translate3d(0, 0, 0); -webkit-backface-visibility: hidden; backface-visibility: hidden;"
          >
            <span class="text-[9px] tracking-[0.2em] uppercase text-[var(--text-subtle)]">${displayDate}</span>
          </div>
          ${thumbnailHtml}
        </div>

        <div class="mt-6">
          <h3 class="text-2xl font-light text-[var(--text-main)]/95 group-hover:text-black transition-colors duration-300">
            ${escapedTitle}
          </h3>

          <div class="mt-4 flex flex-wrap gap-2">
            ${tagsHtml}
          </div>
        </div>
      </a>
    </article>
  `;
}
