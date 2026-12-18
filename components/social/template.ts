/** FEAT-0003: plantilla HTML/CSS de la pieza, migrada de "Dual Piezas" (src/core/template.ts). */
import { Brand, DEFAULT_BRAND } from './brand';
import type { Format, Icon, Order } from './order';

export const money = (n: number) => '$' + new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(n);
/** BR-011: todo texto que entra a la plantilla pasa por acá. */
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const PATHS: Record<Icon, string> = {
  volumen: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z M4 7.5l8 4.5 8-4.5 M12 12v9"/>',
  medidas: '<path d="M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5 M4 4l6 6 M20 4l-6 6 M20 20l-6-6 M4 20l6-6"/>',
  energia: '<path d="M13 2L5 14h6l-1 8 9-13h-6z"/>',
  frio: '<path d="M12 2v20 M3 7l18 10 M21 7L3 17 M9 4l3 2 3-2 M9 20l3-2 3 2"/>',
  peso: '<path d="M7 9h10l3 12H4z"/><circle cx="12" cy="6" r="3"/>',
  temperatura: '<path d="M10 4a2 2 0 014 0v10a4 4 0 11-4 0z M12 9v8"/>',
  tiempo: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
};

/** BR-007 */
export function plansBlock({ plans }: Order): string {
  if (plans.mode === 'none') return '';
  if (plans.mode === 'from') {
    const value = plans.from ?? Math.min(...plans.items.map((p) => p.perDay));
    return `<section class="plans from">Desde <b>${money(value)}</b> por día</section>`;
  }
  const items = plans.items
    .map((p) => `<div class="plan"><span>${p.days} días</span><b>${money(p.perDay)}</b></div>`)
    .join('');
  return `<section class="plans"><h2>Planes de pago por día</h2><div class="grid">${items}</div></section>`;
}

/** BR-009: texto de la etiqueta de stock, o '' si no se dibuja. El primer espacio pasa a salto de línea. */
const stockLabel = (order: Order, brand: Brand): string => {
  const text = order.stock === 'instock' ? brand.stockText : order.stock === 'reserve' ? brand.reserveText : '';
  return text ? esc(text).replace(' ', '<br>') : '';
};

/** logo e image son data URLs (BR-011). */
export function pieceHtml(order: Order, logo: string, image: string, format: Format = 'story', brand: Brand = DEFAULT_BRAND): string {
  const features = order.features
    .map((f) => `<div class="feature"><svg viewBox="0 0 24 24">${PATHS[f.icon]}</svg><span>${esc(f.text)}</span></div>`)
    .join('');
  const scaled = (px: number) => Math.round(px * brand.logoScale / 100);
  const over = (px: number) => Math.round(px * brand.overlap / 100);
  const stock = stockLabel(order, brand);
  const perRow = [3, 5, 6].includes(order.features.length) ? 3 : 4;
  return `<!doctype html><html lang="es"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'">
<style>
:root { --navy:${brand.navy}; --gold:${brand.gold}; --gray:#5b6475; --soft:#f3f5f9; }
* { margin:0; padding:0; box-sizing:border-box; }
html { overflow:hidden; }
body { width:1080px; height:1920px; overflow:hidden; display:flex; flex-direction:column; gap:24px; padding:0 56px 48px;
  font-family:'Segoe UI Variable Display','Segoe UI',Arial,sans-serif; color:var(--navy); background:#fff; }
header { display:flex; justify-content:space-between; align-items:flex-start; padding-top:36px; }
header img { width:${scaled(360)}px; height:auto; }
.logo-right header { flex-direction:row-reverse; }
.logo-center header { justify-content:center; position:relative; }
.logo-center .stock { position:absolute; right:0; top:36px; }
.stock { margin-top:44px; padding:14px 30px; border-radius:30px; background:#e9f6ee; color:#146c3a; font-weight:700;
  font-size:28px; text-align:center; line-height:1.25; }
.stock.reserve { background:#fff4dc; color:#8a5a00; }
h1 { font-size:68px; font-weight:800; line-height:1.1; letter-spacing:-1.5px; text-wrap:balance; }
.desc { font-size:31px; line-height:1.3; color:var(--gray); }
.main { flex:1; min-height:0; display:flex; flex-direction:column; gap:24px; }
.side { display:flex; flex-direction:column; gap:24px; }
.photo { flex:1; min-height:0; display:flex; background:radial-gradient(ellipse 60% 16% at 50% 88%,#c9ced8 0,transparent 100%); }
.photo img { width:100%; height:100%; object-fit:contain; mix-blend-mode:multiply; }
.price { color:var(--gray); font-size:28px; }
.price b { font-size:40px; margin-left:14px; color:var(--navy); }
.price.transfer { color:var(--navy); font-size:30px; font-weight:600; margin-top:4px; }
.price.transfer b { display:block; margin:0; font-size:128px; line-height:1.05; letter-spacing:-4px; }
.plans { background:var(--soft); border-radius:36px; padding:22px 28px; text-align:center; font-size:34px; }
.plans h2 { font-size:34px; margin-bottom:12px; }
.plans.from b { color:var(--gold); font-size:72px; margin:0 14px; }
.grid { display:flex; flex-wrap:wrap; justify-content:center; gap:12px 0; }
.plan { width:25%; font-size:28px; }
.plan b { display:block; font-size:40px; }
.features { display:flex; flex-wrap:wrap; justify-content:center; gap:20px 0; }
.feature { width:${100 / perRow}%; padding:0 10px; text-align:center; font-size:27px; line-height:1.25; color:#1c1c1c; }
.feature svg { display:block; margin:0 auto 8px; width:56px; height:56px; fill:none; stroke:color-mix(in srgb, var(--gold) 82%, #000); stroke-width:1.5; stroke-linecap:round; stroke-linejoin:round; }
.cta { background:var(--navy); color:#fff; border-radius:99px; padding:24px; text-align:center; font-size:46px; font-weight:800; }

body.portrait, body.square { gap:14px; padding:0 40px 28px; }
body.portrait { height:1350px; }
body.square { height:1080px; gap:10px; }
.portrait header, .square header { padding-top:20px; }
.portrait header img, .square header img { width:${scaled(230)}px; }
.logo-center.portrait .stock, .logo-center.square .stock { top:20px; }
.portrait .stock, .square .stock { margin-top:14px; padding:10px 22px; font-size:22px; }
.portrait h1 { font-size:50px; }
.square h1 { font-size:42px; }
.portrait .desc { font-size:26px; }
.square .desc { font-size:23px; }
.portrait .main, .square .main { flex-direction:row; gap:24px; }
/* FIX-0036: la columna de precios toma el ancho de su contenido (máx. 470 px) y la foto ocupa el resto, centrada. */
.portrait .side, .square .side { flex:none; width:max-content; max-width:470px; min-width:300px; justify-content:center; gap:14px; }
.portrait .photo img, .square .photo img { object-position:50% 50%; }
.portrait .price, .square .price { font-size:22px; }
.portrait .price b, .square .price b { font-size:30px; }
.portrait .price.transfer, .square .price.transfer { font-size:25px; }
.portrait .price.transfer b { font-size:84px; margin:0; letter-spacing:-3px; }
.square .price.transfer b { font-size:72px; margin:0; letter-spacing:-2px; }
.portrait .plans, .square .plans { padding:14px 10px; font-size:26px; border-radius:24px; }
.portrait .plans h2, .square .plans h2 { font-size:24px; margin-bottom:6px; }
.portrait .plans.from b { display:block; margin:0; font-size:64px; }
.square .plans.from b { display:block; margin:0; font-size:52px; }
.portrait .grid, .square .grid { gap:6px 0; }
.portrait .plan { width:33.33%; font-size:21px; }
.portrait .plan b { font-size:30px; }
.square .plan { width:25%; font-size:18px; }
.square .plan b { font-size:24px; }
.portrait .features, .square .features { gap:10px 0; }
.portrait .feature { width:25%; font-size:20px; }
.portrait .feature svg { width:36px; height:36px; margin-bottom:4px; }
.square .feature { width:25%; display:flex; align-items:center; gap:8px; text-align:left; font-size:18px; line-height:1.2; }
.square .feature svg { flex:none; margin:0; width:28px; height:28px; }
.portrait .photo, .square .photo { background:none; }
.portrait .cta { padding:14px; font-size:34px; }
.square .cta { padding:10px; font-size:30px; }
/* Profundidad: la foto pasa por detrás del texto, que queda adelante con un halo claro. */
.depth header, .depth h1, .depth .desc, .depth .side, .depth .features, .depth .cta { position:relative; z-index:1; }
.depth .photo { position:relative; }
body.depth.story .photo { margin:${-over(16)}px ${-over(44)}px ${-over(54)}px; }
body.depth.story .photo img { object-position:50% 100%; }
body.depth.portrait .photo, body.depth.square .photo { margin:${-over(16)}px ${-over(96)}px ${-over(16)}px ${-over(30)}px; }
.depth .price:not(.transfer) { color:#2b3445; }
.depth .price { text-shadow:0 0 4px #fff, 0 0 10px #fff, 0 0 18px #fff, 0 0 28px #fff; }
/* Opciones de composición (Configuración). */
body.bg-gradient { background:linear-gradient(#fff 30%,#e6eaf1); }
.bg-gradient .plans { background:#fff; }
body.plans-outline .plans { background:none; border:3px solid var(--gold); }
body.plans-plain .plans { background:none; }
</style>
<body class="${format}${order.depth ? ' depth' : ''} logo-${brand.logoPosition} bg-${brand.background} plans-${brand.plansStyle}">
<header>${logo ? `<img src="${logo}" alt="">` : '<span></span>'}${stock ? `<div class="stock${order.stock === 'reserve' ? ' reserve' : ''}">${stock}</div>` : ''}</header>
<h1>${esc(order.product.name)}</h1>
${order.product.description ? `<p class="desc">${esc(order.product.description)}</p>` : ''}
<div class="main">
<div class="photo">${image ? `<img src="${image}" alt="">` : ''}</div>
<div class="side">
<section class="prices">
  <div class="price">Precio de lista<b>${money(order.prices.list)}</b></div>
  <div class="price transfer">Pago transferencia<b>${money(order.prices.transfer)}</b></div>
</section>
${plansBlock(order)}
</div>
</div>
${features ? `<section class="features">${features}</section>` : ''}
<div class="cta">${esc(brand.cta)}</div>
</html>`;
}
