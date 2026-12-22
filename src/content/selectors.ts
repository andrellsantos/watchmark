// Every YouTube selector (YT-4). Values from docs/spike-report.md §6: Portuguese UI, light theme, 2026-12-22.
// Tags, ids and attributes are preferred; a selector with a `.ytXxx` class is YouTube's generated name and is the first to break.
// When one stops matching, the code treats the card as a regular one (WH-2) or skips it (YT-7).

// Outermost element of a card (YT-5). Not the v1 Shorts tag: it always sits inside -v2.
export const CARDS: readonly string[] = [
  'ytd-rich-item-renderer', 'yt-lockup-view-model', 'ytm-shorts-lockup-view-model-v2',
  'ytd-video-renderer', 'ytd-grid-video-renderer', 'ytd-playlist-video-renderer', 'ytd-playlist-panel-video-renderer', 'ytd-compact-video-renderer',
];
export const RICH = 'ytd-rich-item-renderer';
export const INNER = 'yt-lockup-view-model, ytm-shorts-lockup-view-model-v2'; // what a rich item must hold to be a card

// Title (read the `title` attribute, else the trimmed text), link (video or Short) and Short.
export const TITLE = 'yt-lockup-metadata-view-model h3, ytm-shorts-lockup-view-model-v2 h3 a[title], #video-title';
export const LINK = 'a[href^="/watch?"], a[href^="/shorts/"]';
export const SHORTS = 'ytm-shorts-lockup-view-model-v2';

export const PANEL_ITEM = 'ytd-playlist-panel-video-renderer';
export const COMPACT = 'yt-lockup-view-model, ytm-shorts-lockup-view-model-v2'; // the card itself: Watch sidebar and Shorts (BT-4)

// Not a video (DET-6): a mix, playlist, Liked or Watch later. Never use list=RD…: plain music videos carry it too (D-20).
export const COLLECTION = 'yt-collection-thumbnail-view-model';
// UNVERIFIED (no ad was captured): known YouTube ad tags (DET-6).
export const AD = 'ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ytd-display-ad-renderer, ytd-promoted-video-renderer';

// Members-only (WH-2). Both depend on YouTube's generated class names (CLASS).
export const MEMBERS = 'yt-badge-view-model badge-shape.ytBadgeShapeCommerce, ytd-badge-supported-renderer#badges badge-shape.ytBadgeShapeMembership';

// UNVERIFIED: a card inside a [hidden] subtree belongs to an earlier page that YouTube keeps in the DOM (spike report §3.2). Left out of the count.
export const INACTIVE_PAGE = '[hidden]';
// UNVERIFIED (the captures are light only): the dark theme is an attribute on <html>.
export const DARK_THEME = '[dark]';

export const THUMB_IMG = 'yt-thumbnail-view-model img, a#thumbnail yt-image img'; // dim this (PG-4: the progress bar is outside it)
export const THUMB_BOX = 'yt-thumbnail-view-model, a#thumbnail'; // the button goes over this on compact cards (BT-4)
// Three-dot menu: lockup, Shorts, legacy. Never `button[aria-label]` (translated; the hover overlay adds buttons).
// The lockup's menu container is `div:last-of-type`, not `:last-child`: our button sits after it (BT-5, D-25) and would hide it from `:last-child`.
export const MENU = 'yt-lockup-metadata-view-model > div:last-of-type button-view-model button, ytm-shorts-lockup-view-model > div:last-child > div:last-child button, #menu ytd-menu-renderer';
