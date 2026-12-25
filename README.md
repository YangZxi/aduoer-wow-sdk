# aduoer-wow-sdk

用于开发 Aduoer Wow 音乐源的公开 TypeScript SDK。SDK 统一维护 `/v1/*` 路由、请求/响应模型、OpenAPI 文档、鉴权上下文、错误包裹和能力检测。

## 安装

```bash
npm install aduoer-wow-sdk express
```

要求 Node.js 22 或更高版本。

## 最小使用方式

```ts
import express from 'express';
import { createWowRouter, type WowAdapter } from 'aduoer-wow-sdk';

const adapter: WowAdapter = {
  async getTrackDetail(id) {
    // 将上游数据转换为 SDK Track。
    throw new Error(`请实现歌曲 ${id}`);
  }
};

const app = express();
app.use(express.json());
app.use(createWowRouter({
  resolveContext: ({ authorization }) => {
    // 鉴权失败时返回 null，SDK 会响应未授权错误。
    if (authorization !== process.env.WOW_API_TOKEN) {
      return null;
    }

    return {
      adapter,
      allowDownload: process.env.ALLOW_DOWNLOAD === 'true',
      // 对外声明当前音乐源支持的音质选项。
      qualityMap: [
        { key: 'standard', label: '标准音质' },
        { key: 'lossless', label: '无损音质' }
      ],
      // 仅声明目标服务真实支持的歌单歌曲排序。
      playlistSortOptions: [
        { key: 'title', label: 'Track' },
        { key: 'artist', label: '艺人' }
      ]
    };
  }
}));
app.listen(3000);
```

`createWowRouter()` 自带 `/v1` 路由前缀，不要在 Express 中再次挂载 `/v1`。

`GET /v1/status` 的 `data.version` 始终来自 SDK 自身版本。能力列表根据 Adapter 已实现的方法自动生成。

`GET /v1/status` 的 `data.allowDownload` 声明是否允许 Aduoer 离线下载。SDK 仅在 `resolveContext` 返回 `allowDownload: true` 时开启，默认关闭。`GET /v1/track/url` 继续提供在线播放地址。

`qualityMap` 会通过 `GET /v1/status` 返回，同时用于校验获取歌曲地址时传入的 `quality` 参数。

`playlistSortOptions` 也由 `GET /v1/status` 返回。客户端在来源提供排序选项时默认选择首项，并调用 `GET /v1/playlist/detail?sort=<key>&order=asc|desc`；没有排序选项时不传这两个参数。`getPlaylistDetail(id, trackLimit, sort, order)` 从 SDK 接收这两个可选参数，源应在取数时完成排序。

完整教程与 Scalar API Reference 位于 [Aduoer 开发文档](https://aduoer-music.github.io/docs/development/)。

## 用户歌单、收藏和歌单歌曲分页

以下路径通过 `offset` 或 `limit` 选择分页格式。两者都省略时返回原有格式，支持旧版 App。每个分页能力由 SDK 根据对应 Adapter 方法推断，并在 `GET /v1/status` 单独声明。

| GET 路径 | 分页 Adapter 方法 | capability |
|---|---|---|
| `/v1/user/playlist/list` | `getUserPlaylistPage(offset, limit)` | `userPlaylistsPage` |
| `/v1/user/favorite/tracks` | `userFavoriteTracksPage(offset, limit)` | `favoriteTracksPage` |
| `/v1/user/artist/list` | `userArtistsPage(offset, limit)` | `userArtistsPage` |
| `/v1/user/album/list` | `userAlbumsPage(offset, limit)` | `userAlbumsPage` |
| `/v1/playlist/detail` | `getPlaylistDetailPage(id, offset, limit, sort, order)` | `playlistDetailPage` |

`offset` 默认 0，`limit` 默认 20，没有上限，由客户端按需决定；源可以返回少于 `limit` 的条目，并用 `hasMore` 表示是否还有更多。列表返回 `{ items, offset, limit, hasMore, totalCount? }`。分页详情把当页歌曲放在原有的 `tracks` 字段，并返回 `offset`、`limit`、`hasMore` 和可选的 `totalCount`。分页详情允许省略未知的 `trackCount`，已知时填写整张歌单的曲数。分页请求可以继续传 `sort` 和 `order`，排序针对整张歌单，`trackLimit` 只用于非分页请求。

`hasMore` 必填，`totalCount` 可省略。下一页偏移为当前 `offset` 加上实际返回条数。请保持分页顺序稳定，最后一页返回 `hasMore: false`。成功返回的空页会结束读取。

源只需要实现对应的分页方法。旧版 App 请求原格式时，若 Adapter 没有旧方法，SDK 会逐页读取并组装旧响应。已有旧方法时优先使用旧方法。用户数据分页只在有状态源开放。

## 歌曲位置

`Track` 支持以下可选字段，未知时省略。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `discNumber` | 正整数 | 碟号，从 1 开始 |
| `trackNumber` | 正整数 | 当前碟内的曲号，从 1 开始 |

## 条目来源标签

歌曲、艺人、专辑、歌单及对应详情支持可选的 `fromLabel?: string | null`。只有包含多个来源的 Wow 音源才应按条目提供标签，例如 `fromLabel: '来源 A'`；如果 Wow 只有一个来源，请勿提供此参数，否则可能干扰客户端展示

建议标签不超过 10 字符（ASCII 算 1，其余字符算 2），这只是建议，不做硬性长度校验。客户端显示为 `客户端音源名称-fromLabel`，两段共用 16 字符预算，连接短横线不计数。超限先截源名称，最短保留 6 字符；仍超限再截标签。原名称不足 6 字符时保留原名称

省略、`null`、空字符串或纯空白均不展示额外标签；聚合源保留客户端音源名称，非聚合源不显示来源标签

## Capabilities

`GET /v1/status` 的 `data.capabilities` 根据当前请求上下文中的 Adapter 方法自动生成，无需手动维护能力清单

歌曲漫游能力使用 `roamTracks`，对应 SDK Adapter 方法为 `getRoamTracks()`，HTTP 路径为 `GET /v1/track/roam`；SDK 0.3.2 起替代旧的 `trackRoam` 和 `getTrackRoam()`

当前 SDK 可生成的全部能力如下

| 能力标识 | 用途 | 适用源 |
| --- | --- | --- |
| `playlists` | 歌单列表 | 全部源 |
| `playlistCategory` | 歌单分类 | 全部源 |
| `playlistMutation` | 创建、删除、编辑歌单及增删歌曲 | 仅有状态源 |
| `playlistFavorite` | 收藏或取消收藏歌单 | 仅有状态源 |
| `toplist` | 排行榜列表 | 全部源 |
| `toplistTracks` | 排行榜歌曲 | 全部源 |
| `newTracks` | 新歌 | 全部源 |
| `topArtists` | 热门艺人（已弃用） | 全部源 |
| `artistList` | 艺人列表分页 | 全部源 |
| `songDetail` | 歌曲详情 | 全部源 |
| `similarTracks` | 相似歌曲 | 全部源 |
| `songUrl` | 歌曲播放地址 | 全部源 |
| `lyrics` | 歌词 | 全部源 |
| `streaming` | 歌曲流媒体播放（与 songUrl 使用同一方法） | 全部源 |
| `searchSuggest` | 搜索建议 | 全部源 |
| `searchTracks` | 歌曲搜索 | 全部源 |
| `searchArtists` | 艺人搜索 | 全部源 |
| `searchAlbums` | 专辑搜索 | 全部源 |
| `searchPlaylists` | 歌单搜索 | 全部源 |
| `artistDetail` | 艺人详情 | 全部源 |
| `albumDetail` | 专辑详情 | 全部源 |
| `trackFavorite` | 收藏或取消收藏歌曲 | 仅有状态源 |
| `favoriteTracks` | 用户收藏歌曲 | 仅有状态源 |
| `userPlaylists` | 用户歌单 | 仅有状态源 |
| `playlistDetailPage` | 歌单内歌曲分页 | 全部源 |
| `userPlaylistsPage` | 用户歌单分页 | 仅有状态源 |
| `favoriteTracksPage` | 收藏歌曲分页 | 仅有状态源 |
| `userArtistsPage` | 收藏艺人分页 | 仅有状态源 |
| `userAlbumsPage` | 收藏专辑分页 | 仅有状态源 |
| `userProfile` | 当前用户资料 | 仅有状态源 |
| `roamTracks` | 歌曲漫游 | 全部源 |
| `dailyTracks` | 每日推荐歌曲 | 全部源 |

`stateless` 默认是 `true`，此时“仅有状态源”的能力即使实现了方法也不会出现在列表中。只有 `resolveContext` 返回 `stateless: false` 才会声明这些能力

能力检测只检查方法是否为函数，不会调用方法验证上游是否可用。请仅实现源真实支持的方法，避免用始终抛错或空结果的占位方法声明能力。能力列表不是所有接口的清单，未参与推断的基础接口仍可直接调用，未实现时返回 HTTP 501

## Discover 首页小组件

实现 `WowAdapter.getDiscoverWidgets()` 后，客户端可直接请求 `GET /v1/discover/widgets`。方法返回 `{ schemaVersion: 1, widgets }`，SDK 负责清单鉴权、校验和响应封装。成功返回 `widgets: []` 表示撤回此前发布的全部组件

数据服务提供组件声明的 `itemsUrl`、可选 `detailUrl` 和歌曲播放地址接口 `trackUrl`。即使清单由 WOW 源发布，数据服务也默认收到匿名请求。需要认证的组件可以声明自己的 `header`

构建生成 `aduoer-wow-sdk/discover-widgets-v1.schema.json`，包含 WOW 清单响应、HTTPS 链接返回的独立组件包、查询参数和类型化响应，可离线校验。开发者可以使用 `DiscoverWidgetItemsQuerySchema` 等定义及 `discoverWidgetResponseSchemas` 在数据服务内做同样的校验

## OpenAPI 文档

SDK 在构建时从 TypeBox Schema 生成 `openapi.json` 与 `discover-widgets-v1.schema.json`。每次 `main` 分支更新后，GitHub Actions 会把这两份文件一起上传至 `openapi-latest` Release，供文档站构建时同步。


### 批量收藏和添加歌曲

`POST /v1/track/favorite` 接收 `{ ids: "id1,id2", status: true }`，
`POST /v1/playlist/addTrack` 接收 `{ playlistId: "playlist", trackIds: "id1,id2" }`。
批量参数只有一个 ID 时也返回批量结果。响应 `data` 只包含失败项，例如 `[{ "id": "id2" }]`；空数组表示全部成功。
请求整体失败仍使用非 200 HTTP 响应，不返回伪造的逐首结果。

原参数 `id` / `trackId` 继续返回原单曲结果；同时提供两种参数时优先使用单曲参数。
Adapter 可实现 `favoriteTracks(ids, status)` 和 `addTracksToPlaylist(playlistId, trackIds)` 使用上游原生批量接口。
未提供批量方法时，SDK 逐首执行原方法并收集失败，不因某首抛错或 `success: false` 中断后续歌曲。
