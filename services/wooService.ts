
import { Product, WooConfig, WpUser, WooCategory } from '../types';

/**
 * FIX-0016: mensaje único para 401/403. La app NUNCA reenvía credenciales por URL:
 * si el servidor rechaza el header, se informa la causa y se corta.
 */
export const WOO_AUTH_ERROR_MESSAGE =
  'Tu tienda rechazó la autenticación (401/403). Verificá la Consumer Key y el Consumer Secret y que el hosting o su WAF (por ejemplo mod_security) permita el header Authorization: Basic. Por seguridad, WooTag no envía credenciales por la URL.';

const cleanHtml = (html: string): string => {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return doc.body.textContent || "";
};

const getAuthHeaders = (config: WooConfig) => {
  const auth = btoa(`${config.consumerKey}:${config.consumerSecret}`);
  return {
    'Authorization': `Basic ${auth}`,
    'Content-Type': 'application/json'
  };
};

const validateHttpsUrl = (url: string): void => {
  if (!url || typeof url !== 'string') return;
  try {
    const parsed = new URL(url.trim());
    const isLocalhost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !isLocalhost) {
      throw new Error("Se requiere una conexión segura (HTTPS) para conectar con WooCommerce.");
    }
  } catch (err: any) {
    if (err.message && err.message.includes("HTTPS")) throw err;
    throw new Error("URL de tienda inválida. Asegúrate de incluir el protocolo (ej: https://mitienda.com)");
  }
};

const makeWooRequest = async (endpoint: string, config: WooConfig): Promise<Response> => {
  validateHttpsUrl(config.url);

  let baseUrl = config.url.trim().replace(/\/$/, "");
  if (baseUrl.endsWith('/wp-json')) {
    baseUrl = baseUrl.substring(0, baseUrl.length - 8);
  }

  const url = `${baseUrl}${endpoint}`;

  // FIX-0016: un solo intento con Authorization: Basic. Nunca se reintenta con
  // credenciales en la query string; el 401/403 se reporta en validateConnection.
  return fetch(url, {
    method: 'GET',
    headers: getAuthHeaders(config)
  });
};

export const validateConnection = async (config: WooConfig): Promise<WpUser> => {
  if (!config.url || !config.consumerKey || !config.consumerSecret) {
    throw new Error("Por favor completa todos los campos.");
  }
  validateHttpsUrl(config.url);
  try {
    // 1. Try to fetch a product first (Primary Check for WooCommerce API)
    // This is more reliable than wp/v2/users/me which is often blocked or restricted
    const productResponse = await makeWooRequest('/wp-json/wc/v3/products?per_page=1', config);

    if (productResponse.ok) {
      // Connection successful! Use default user profile.
      // We skip fetching specific user details (wp/v2/users/me) because it often triggers 401 errors
      // on secured sites, causing unnecessary alarm in the console.
      return { id: 0, name: 'Gestor Tienda', slug: 'shop_manager', roles: ['shop_manager'] };
    }

    // FIX-0016: si el producto no se pudo leer, distinguimos el rechazo de
    // autenticación (401/403) de un fallo del servidor. No hay reintento inseguro.
    if (productResponse.status === 401 || productResponse.status === 403) {
      throw new Error(WOO_AUTH_ERROR_MESSAGE);
    }

    throw new Error(`No se pudo validar la conexión con la tienda (HTTP ${productResponse.status}). Revisá la URL del sitio y el estado del servidor.`);
  } catch (error: any) {
    console.error("Connection error:", error);
    throw error;
  }
};

export const fetchCategories = async (config: WooConfig): Promise<WooCategory[]> => {
  // Bug 7 fix: paginate to fetch all categories, not just the first 100
  const allCategories: WooCategory[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const response = await makeWooRequest(
      `/wp-json/wc/v3/products/categories?per_page=100&hide_empty=true&page=${page}`,
      config
    );
    if (!response.ok) break;
    const data: WooCategory[] = await response.json();
    allCategories.push(...data);
    totalPages = parseInt(response.headers.get('X-WP-TotalPages') || '1', 10);
    page++;
  } while (page <= totalPages);

  return allCategories;
};

export const isPriceDeterminable = (wooProd: any): boolean => {
  if (wooProd.type === 'variable') {
    return false;
  }
  const regularPrice = parseFloat(wooProd.regular_price);
  return !isNaN(regularPrice) && regularPrice > 0;
};

const mapWooProduct = (wooProd: any): Product => ({
  id: String(wooProd.id),
  sku: wooProd.sku || String(wooProd.id),
  name: wooProd.name,
  price: parseFloat(wooProd.regular_price || "0"),
  salePrice: wooProd.sale_price ? parseFloat(wooProd.sale_price) : undefined,
  description: cleanHtml(wooProd.short_description || wooProd.description || "").slice(0, 150),
  image: wooProd.images && wooProd.images.length > 0 ? wooProd.images[0].src : undefined,
  stockQuantity: wooProd.stock_quantity,
  manageStock: wooProd.manage_stock,
  sourceId: Number(wooProd.id)
});

export const fetchProductsByCategory = async (categoryId: number, config: WooConfig): Promise<Product[]> => {
  const allProducts: Product[] = [];
  let skipped = 0;
  let page = 1;
  let totalPages = 1;

  do {
    const response = await makeWooRequest(
      `/wp-json/wc/v3/products?category=${categoryId}&status=publish&per_page=100&page=${page}`,
      config
    );
    if (!response.ok) {
      console.error(`[WooTag] Category fetch failed on page ${page}: ${response.status}`);
      throw new Error(`Error al obtener productos de la categoría ${categoryId} (página ${page}): ${response.status}`);
    }
    const data = await response.json();
    if (Array.isArray(data)) {
      for (const item of data) {
        if (isPriceDeterminable(item)) {
          allProducts.push(mapWooProduct(item));
        } else {
          skipped++;
        }
      }
    }
    totalPages = parseInt(response.headers.get('X-WP-TotalPages') || '1', 10);
    page++;
  } while (page <= totalPages);

  // FIX-0023: sólo conteo agregado, nunca SKU/nombre (no se filtran datos del catálogo).
  if (skipped > 0) {
    console.warn(`[WooTag] Se omitieron ${skipped} producto(s) de la categoría por precio no determinable o variable.`);
  }
  return allProducts;
};

export const fetchProductBySku = async (sku: string, config: WooConfig): Promise<Product | null> => {
  // FIX-0008: sku codificado · Bug 1 fix: status=publish para no traer borradores
  const response = await makeWooRequest(`/wp-json/wc/v3/products?sku=${encodeURIComponent(sku)}&status=publish`, config);
  if (!response.ok) {
    console.error(`[WooTag] SKU fetch failed: ${response.status}`);
    return null;
  }
  const data = await response.json();
  if (Array.isArray(data) && data.length > 0) {
    const rawProd = data[0];
    if (!isPriceDeterminable(rawProd)) {
      throw new Error(`El producto "${sku}" tiene un precio no determinable o es de tipo variable.`);
    }
    return mapWooProduct(rawProd);
  }
  return null;
};

export const fetchProductsByName = async (query: string, config: WooConfig): Promise<Product[]> => {
  if (!query || query.trim().length < 2) return [];
  const encoded = encodeURIComponent(query.trim());
  const response = await makeWooRequest(
    `/wp-json/wc/v3/products?search=${encoded}&status=publish&per_page=10`,
    config
  );
  if (!response.ok) return [];
  const data = await response.json();
  if (Array.isArray(data)) {
    let skipped = 0;
    const products = data
      .filter(item => {
        if (!isPriceDeterminable(item)) {
          skipped++;
          return false;
        }
        return true;
      })
      .map(mapWooProduct);
    // FIX-0023: conteo agregado, sin datos del producto.
    if (skipped > 0) {
      console.warn(`[WooTag] Se omitieron ${skipped} resultado(s) de la búsqueda por precio no determinable o variable.`);
    }
    return products;
  }
  return [];
};

export interface CatalogProductSummary {
  id: number;
  sku: string;
  name: string;
  regularPrice: number;
  salePrice: number | null;
  product: Product;
}

export const fetchAllCatalogProducts = async (
  config: WooConfig,
  onProgress?: (loaded: number, totalPages: number) => void
): Promise<CatalogProductSummary[]> => {
  const allSummaries: CatalogProductSummary[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const response = await makeWooRequest(
      `/wp-json/wc/v3/products?status=publish&per_page=100&page=${page}`,
      config
    );
    if (!response.ok) {
      throw new Error(`Error al leer el catálogo de productos (página ${page}): ${response.status}`);
    }
    const data = await response.json();
    if (Array.isArray(data)) {
      for (const item of data) {
        if (isPriceDeterminable(item)) {
          const mapped = mapWooProduct(item);
          const regularPrice = parseFloat(item.regular_price || "0");
          const salePrice = item.sale_price ? parseFloat(item.sale_price) : null;
          allSummaries.push({
            id: Number(item.id),
            sku: item.sku || String(item.id),
            name: item.name,
            regularPrice,
            salePrice,
            product: mapped
          });
        }
      }
    }
    totalPages = parseInt(response.headers.get('X-WP-TotalPages') || '1', 10);
    if (onProgress) {
      onProgress(allSummaries.length, totalPages);
    }
    page++;
  } while (page <= totalPages);

  return allSummaries;
};

// ─── FEAT-0003: generador de imágenes para redes ──────────────────────────────

/** Producto con los campos que necesita la pieza para redes (incluye variables). */
export interface SocialProduct {
  id: number;
  sku: string;
  name: string;
  type: string;
  description: string;
  /** FIX-0036: ficha técnica, una característica por línea (descripción corta + larga, sin repetir). */
  specs: string;
  image?: string;
  regularPrice: number;
  salePrice: number | null;
  /** Precio vigente (`price`): el de oferta si está en oferta. Base de todos los cálculos (BR-001). */
  activePrice: number;
  stockStatus: 'instock' | 'onbackorder' | 'outofstock' | string;
  /** FEAT-0006: rubro (primera categoría del producto) para agrupar resultados. */
  category: string;
  /** Sólo las claves `_cxd_*` del plugin de planes por día. */
  cxdMeta: { key: string; value: unknown }[];
}

const BLOCK_TAGS = 'p,div,li,tr,h1,h2,h3,h4,h5,h6,ul,ol,table,section,article,blockquote';

/**
 * FIX-0036: pasa HTML a líneas de texto respetando <br>, párrafos, ítems y filas.
 * Las celdas de una fila se unen con ": " para que "Peso | 0,36 kg" quede "Peso: 0,36 kg".
 */
export const htmlToLines = (html: string): string[] => {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.body.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
  doc.body.querySelectorAll('tr').forEach((tr) => {
    const cells = Array.from(tr.querySelectorAll('td,th'));
    cells.slice(0, -1).forEach((cell) => cell.append(': '));
  });
  doc.body.querySelectorAll(BLOCK_TAGS).forEach((el) => el.append('\n'));
  return (doc.body.textContent || '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
};

const specsFrom = (raw: any): string => {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const line of [...htmlToLines(raw.short_description || ''), ...htmlToLines(raw.description || '')]) {
    const key = line.toLowerCase();
    if (!seen.has(key)) { seen.add(key); lines.push(line); }
  }
  return lines.join('\n');
};

const toNumber = (value: unknown): number => {
  const n = Number.parseFloat(String(value ?? ''));
  return Number.isFinite(n) ? n : 0;
};

export const NO_CATEGORY = 'Sin rubro';

const decodeEntities = (text: string): string =>
  text.includes('&') ? new DOMParser().parseFromString(text, 'text/html').body.textContent || text : text;

/** FEAT-0006: primera categoría con nombre; "Sin categorizar" de WooCommerce cuenta como sin rubro. */
const categoryOf = (raw: any): string => {
  const cats = Array.isArray(raw?.categories) ? raw.categories : [];
  const named = cats
    .map((c: any) => decodeEntities(String(c?.name ?? '')).trim())
    .filter((n: string) => n && !/^(uncategori[sz]ed|sin categorizar)$/i.test(n));
  return named[0] || NO_CATEGORY;
};

export const mapSocialProduct = (raw: any): SocialProduct => {
  const regularPrice = toNumber(raw.regular_price);
  const saleRaw = toNumber(raw.sale_price);
  const salePrice = saleRaw > 0 ? saleRaw : null;
  const active = toNumber(raw.price) || salePrice || regularPrice;
  return {
    id: Number(raw.id),
    sku: raw.sku || String(raw.id),
    name: String(raw.name || ''),
    type: String(raw.type || 'simple'),
    description: htmlToLines(raw.short_description || '').join(' '),
    specs: specsFrom(raw),
    image: raw.images && raw.images.length > 0 ? raw.images[0].src : undefined,
    regularPrice,
    salePrice,
    activePrice: active,
    stockStatus: String(raw.stock_status || 'instock'),
    category: categoryOf(raw),
    cxdMeta: Array.isArray(raw.meta_data)
      ? raw.meta_data
          .filter((m: any) => typeof m?.key === 'string' && m.key.startsWith('_cxd_'))
          .map((m: any) => ({ key: m.key, value: m.value }))
      : [],
  };
};

const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

/** FEAT-0006: agrupa por rubro (A→Z, "Sin rubro" al final) y ordena por nombre dentro de cada uno. */
export const groupByCategory = (products: SocialProduct[]): { category: string; products: SocialProduct[] }[] => {
  const groups = new Map<string, SocialProduct[]>();
  for (const p of products) {
    const key = p.category || NO_CATEGORY;
    groups.set(key, [...(groups.get(key) || []), p]);
  }
  return Array.from(groups, ([category, list]) => ({
    category,
    products: [...list].sort((a, b) => collator.compare(a.name, b.name)),
  })).sort((a, b) => {
    if (a.category === NO_CATEGORY) return 1;
    if (b.category === NO_CATEGORY) return -1;
    return collator.compare(a.category, b.category);
  });
};

const storeBase = (config: WooConfig): string => {
  validateHttpsUrl(config.url);
  return config.url.trim().replace(/\/$/, '').replace(/\/wp-json$/, '');
};

/**
 * FEAT-0006 (AF-02): ids de productos que coinciden por nombre según la Store API pública
 * (la misma búsqueda que usa la tienda). Va sin credenciales: con `Authorization: Basic`
 * WordPress intentaría validarlas como contraseña de aplicación y respondería 401.
 */
const searchIdsViaStoreApi = async (q: string, config: WooConfig): Promise<number[]> => {
  try {
    const response = await fetch(
      `${storeBase(config)}/wp-json/wc/store/v1/products?search=${encodeURIComponent(q)}&per_page=100`
    );
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data) ? data.map((p: any) => Number(p?.id)).filter((id) => Number.isInteger(id) && id > 0) : [];
  } catch {
    return [];
  }
};

/**
 * Busca productos publicados (incluye variables):
 * 1. SKU exacto; 2. nombre con la API de WooCommerce; 3. si no hubo nada, nombre con la
 * Store API pública y luego los datos completos por id (FEAT-0006).
 */
export const searchSocialProducts = async (query: string, config: WooConfig): Promise<SocialProduct[]> => {
  const q = query.trim();
  if (q.length < 2) return [];
  const bySku = await makeWooRequest(`/wp-json/wc/v3/products?sku=${encodeURIComponent(q)}&status=publish`, config);
  if (bySku.ok) {
    const data = await bySku.json();
    if (Array.isArray(data) && data.length > 0) return data.map(mapSocialProduct);
  }
  const byName = await makeWooRequest(
    `/wp-json/wc/v3/products?search=${encodeURIComponent(q)}&status=publish&per_page=100`,
    config
  );
  if (byName.ok) {
    const data = await byName.json();
    if (Array.isArray(data) && data.length > 0) return data.map(mapSocialProduct);
  } else if (byName.status === 401 || byName.status === 403) {
    throw new Error(WOO_AUTH_ERROR_MESSAGE);
  }

  const ids = await searchIdsViaStoreApi(q, config);
  if (ids.length > 0) {
    const byIds = await makeWooRequest(
      `/wp-json/wc/v3/products?include=${ids.join(',')}&status=publish&per_page=100`,
      config
    );
    if (byIds.ok) {
      const data = await byIds.json();
      if (Array.isArray(data)) return data.map(mapSocialProduct);
    }
  }
  if (!byName.ok) throw new Error(`No se pudo buscar en la tienda (HTTP ${byName.status}).`);
  return [];
};

/**
 * Lee los parámetros del plugin "Visor de Planes PxD" (≥ 3.5.0).
 * Devuelve null si el endpoint no existe o falla (AF-01): la app sigue con la meta guardada.
 */
export const fetchCostoxdOptions = async (config: WooConfig): Promise<unknown | null> => {
  try {
    const response = await makeWooRequest('/wp-json/wc/cxd/v1/opciones', config);
    if (!response.ok) return null;
    const data = await response.json();
    return data && typeof data === 'object' && 'opciones' in data ? (data as any).opciones : null;
  } catch {
    return null;
  }
};

/**
 * FEAT-0003 (AF-03): foto del producto vía el plugin "Visor de Planes PxD" (≥ 3.5.1),
 * para hostings donde nginx sirve `wp-content/uploads` sin cabecera CORS.
 * Devuelve un data URL de imagen o null si la ruta no existe o falla.
 */
export const fetchProductImageDataUrl = async (productId: number, config: WooConfig): Promise<string | null> => {
  try {
    const response = await makeWooRequest(`/wp-json/wc/cxd/v1/imagen/${encodeURIComponent(String(productId))}`, config);
    if (!response.ok) return null;
    const data = (await response.json()) as { mime?: unknown; data?: unknown };
    const mime = typeof data?.mime === 'string' ? data.mime : '';
    const b64 = typeof data?.data === 'string' ? data.data : '';
    if (!/^image\/(png|jpeg|webp|gif)$/.test(mime) || !/^[A-Za-z0-9+/=]+$/.test(b64)) return null;
    return `data:${mime};base64,${b64}`;
  } catch {
    return null;
  }
};
