import {
  DiscoverWidgetDetailQuerySchema,
  DiscoverWidgetItemsQuerySchema,
  DiscoverWidgetSchema,
  DiscoverWidgetTrackUrlQuerySchema,
  ImportedDiscoverWidgetManifestSchema
} from './discover-widgets';
import { discoverWidgetResponseSchemas, schemas } from './schemas';

const definitions = {
  Widget: DiscoverWidgetSchema,
  ImportedManifest: ImportedDiscoverWidgetManifestSchema,
  DiscoverWidgetManifest: schemas.DiscoverWidgetManifest,
  ItemsQuery: DiscoverWidgetItemsQuerySchema,
  DetailQuery: DiscoverWidgetDetailQuerySchema,
  TrackUrlQuery: DiscoverWidgetTrackUrlQuerySchema,
  ErrorResponse: schemas.ErrorResponse,
  Track: schemas.Track,
  Playlist: schemas.Playlist,
  Artist: schemas.Artist,
  Album: schemas.Album,
  Creator: schemas.Creator,
  Quality: schemas.Quality,
  TrackPage: schemas.TrackPage,
  PlaylistPage: schemas.PlaylistPage,
  ArtistPage: schemas.ArtistPage,
  AlbumPage: schemas.AlbumPage,
  PlaylistDetail: schemas.PlaylistDetail,
  ArtistDetail: schemas.ArtistDetail,
  AlbumDetail: schemas.AlbumDetail,
  ...discoverWidgetResponseSchemas
};

const reference = (name: string) => ({ $ref: `#/$defs/${name}` });

/** 将 SDK 的命名音乐模型转为单文件内部引用，避免嵌套 $id 重复注册。 */
function embed(value: unknown, root = false): unknown {
  if (Array.isArray(value)) return value.map((item) => embed(item));
  if (typeof value !== 'object' || value === null) return value;
  const object = value as Record<string, unknown>;
  if (!root && typeof object.$id === 'string' && Object.hasOwn(definitions, object.$id)) {
    return reference(object.$id);
  }
  return Object.fromEntries(Object.entries(object).filter(([key]) => key !== '$id').map(([key, item]) => [key, embed(item)]));
}

export const discoverWidgetsJsonSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Aduoer Discover 首页小组件 v1',
  description: '根节点校验 WOW 清单响应或 HTTPS 链接返回的独立组件包。请求和数据响应使用 $defs 中对应的定义。',
  oneOf: [reference('WowManifestResponse'), reference('ImportedManifest')],
  $defs: Object.fromEntries(Object.entries(definitions).map(([name, schema]) => [name, embed(schema, true)]))
} as const;
