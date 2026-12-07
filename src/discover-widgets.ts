import { Type, type Static, type TSchema } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';

const end = '$(?![\\s\\S])';
const segment = '[A-Za-z0-9_~-][A-Za-z0-9._~-]*';
const httpsOrigin = '^https://[^/?#@\\s\\\\%]+';
const endpointPath = Type.String({ pattern: `^${segment}(?:/${segment})*${end}` });
const httpsEndpoint = Type.String({ pattern: `${httpsOrigin}(?:/${segment})*/?${end}` });
const endpoint = Type.Union([endpointPath, httpsEndpoint]);
const streamOrigin = Type.String({ pattern: httpsOrigin + end });
const nonBlank = Type.String({ pattern: '\\S' });
export const DiscoverWidgetAudioUrlSchema = Type.String({
  pattern: `${httpsOrigin}(?:/[^?#\\s\\\\]*)?(?:\\?[^#\\s\\\\]*)?${end}`,
  description: 'HTTPS 音频地址，可以带签名查询参数。'
});

const header = Type.Record(
  Type.String({ pattern: `^[!#$%&'*+.^_\x60|~0-9A-Za-z-]+${end}` }),
  Type.String({ pattern: `^[^\\u0000-\\u001f\\u007f]*${end}` }),
  {
    additionalProperties: false,
    description: '组件请求和已声明音频服务共用的静态 HTTP 请求头。'
  }
);

const presentation = Type.Object({
  type: Type.Literal('carouselList'),
  previewLimit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50, default: 8 }))
}, { additionalProperties: false });

function widgetSchema<T extends TSchema>(url: T) {
  const shared = {
    id: Type.String({ pattern: `^\\S+${end}` }),
    title: nonBlank,
    presentation,
    itemsUrl: url,
    detailUrl: Type.Optional(url),
    header: Type.Optional(header)
  };
  const tracks = Type.Object({
    ...shared,
    contentType: Type.Literal('track'),
    trackUrl: url,
    streamOrigins: Type.Optional(Type.Array(streamOrigin, { uniqueItems: true }))
  }, { additionalProperties: false });
  const collection = {
    ...shared,
    contentType: Type.Union([Type.Literal('playlist'), Type.Literal('artist'), Type.Literal('album')])
  };
  return Type.Union([
    tracks,
    Type.Object(collection, { additionalProperties: false }),
    Type.Object({ ...collection, trackUrl: url, streamOrigins: tracks.properties.streamOrigins }, { additionalProperties: false })
  ]);
}

export const DiscoverWidgetSchema = widgetSchema(endpoint);
export type DiscoverWidget = Static<typeof DiscoverWidgetSchema>;

export const DiscoverWidgetManifestSchema = Type.Object({
  schemaVersion: Type.Literal(1, { description: 'Discover 小组件协议版本。' }),
  widgets: Type.Array(DiscoverWidgetSchema, { description: '按展示顺序排列的组件，ID 在清单内唯一。' })
}, { $id: 'DiscoverWidgetManifest', additionalProperties: false, description: 'WOW 首页小组件清单。' });
export type DiscoverWidgetManifest = Static<typeof DiscoverWidgetManifestSchema>;

const wrapperMetadata = {
  id: Type.String({ pattern: `^[A-Za-z0-9][A-Za-z0-9.-]*${end}`, description: '组件包的稳定 ID，不含下划线。' }),
  name: nonBlank,
  author: nonBlank,
  version: Type.String({ pattern: '\\S', description: '组件包自身的版本，与协议版本独立。' }),
  schemaVersion: DiscoverWidgetManifestSchema.properties.schemaVersion
};

export const ImportedDiscoverWidgetManifestSchema = Type.Union([
  Type.Object({ ...wrapperMetadata, baseUrl: httpsEndpoint, widgets: DiscoverWidgetManifestSchema.properties.widgets }, { additionalProperties: false }),
  Type.Object({ ...wrapperMetadata, widgets: Type.Array(widgetSchema(httpsEndpoint)) }, { additionalProperties: false })
], { description: '通过 HTTPS 链接分发的独立组件包响应，含作者、名称、版本和稳定 ID。包含相对接口地址时必须提供 baseUrl。' });
export type ImportedDiscoverWidgetManifest = Static<typeof ImportedDiscoverWidgetManifestSchema>;

export const DiscoverWidgetItemsQuerySchema = Type.Object({
  offset: Type.Integer({ minimum: 0 }),
  limit: Type.Integer({ minimum: 1, maximum: 50 })
}, { additionalProperties: false });

const itemID = Type.String({ minLength: 1 });
export const DiscoverWidgetDetailQuerySchema = Type.Object({ id: itemID }, { additionalProperties: false });
export const DiscoverWidgetTrackUrlQuerySchema = Type.Object({
  id: itemID,
  quality: Type.Optional(Type.String({ minLength: 1 }))
}, { additionalProperties: false });

const restrictedHeaders = new Set([
  'host', 'connection', 'content-length', 'transfer-encoding', 'proxy-authorization', 'proxy-connection',
  'cookie', 'forwarded', 'keep-alive', 'te', 'trailer', 'upgrade'
]);

/** 校验清单及 JSON Schema 无法表达的跨条目或请求头约束。 */
export function isDiscoverWidgetManifest(value: unknown): value is DiscoverWidgetManifest {
  return Value.Check(DiscoverWidgetManifestSchema, value) && hasValidWidgets(value.widgets);
}

function hasValidWidgets(widgets: DiscoverWidget[]): boolean {
  const ids = new Set<string>();
  for (const widget of widgets) {
    const id = widget.id.normalize('NFC');
    if (ids.has(id)) return false;
    ids.add(id);
    const names = Object.keys(widget.header ?? {}).map((name) => name.toLowerCase());
    if (new Set(names).size !== names.length || names.some((name) => restrictedHeaders.has(name) || name.startsWith('x-forwarded-'))) return false;
    const targets = [widget.itemsUrl, widget.detailUrl, 'trackUrl' in widget ? widget.trackUrl : undefined];
    if (targets.some((target) => target?.startsWith('https://') && !isHttpsUrl(target))) return false;
    if ('streamOrigins' in widget && widget.streamOrigins?.some((origin) => !isHttpsUrl(origin))) return false;
  }
  return true;
}

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.port !== '0';
  } catch {
    return false;
  }
}

export function isImportedDiscoverWidgetManifest(value: unknown): value is ImportedDiscoverWidgetManifest {
  return Value.Check(ImportedDiscoverWidgetManifestSchema, value)
    && (!('baseUrl' in value) || isHttpsUrl(value.baseUrl))
    && hasValidWidgets(value.widgets);
}
