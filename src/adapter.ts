import type { Request } from 'express';
import type { DiscoverWidgetManifest } from './discover-widgets';
import type {
  Album,
  Artist,
  AlbumDetail,
  AlbumPage,
  ArtistDetail,
  ArtistPage,
  MutationStatus,
  MutationSuccess,
  MutationFailure,
  Playlist,
  PlaylistCategory,
  PlaylistDetail,
  PlaylistDetailPage,
  PlaylistPage,
  QualityOption,
  PlaylistSortOption,
  SearchSuggest,
  ToplistGroup,
  Track,
  TrackLyrics,
  TrackUrl,
  TrackPage,
  UserProfile
} from './schemas';

export interface WowAdapter {
  getDiscoverWidgets?(): Promise<DiscoverWidgetManifest>;
  getPlaylists?(offset: number, limit: number, category?: string): Promise<PlaylistPage>;
  getPlaylistCategories?(): Promise<PlaylistCategory[]>;
  getToplist?(): Promise<ToplistGroup[]>;
  getToplistTracks?(id: string, offset: number, limit: number): Promise<PlaylistDetail>;
  getNewTracks?(): Promise<Track[]>;
  /** @deprecated 使用 getArtists。 */
  getTopArtists?(): Promise<ArtistPage['items']>;
  getArtists?(offset: number, limit: number): Promise<ArtistPage>;
  getRecommendedPlaylist?(offset: number, limit: number): Promise<PlaylistPage>;
  getPlaylistDetail?(id: string, trackLimit?: number, sort?: string, order?: 'asc' | 'desc'): Promise<PlaylistDetail>;
  getPlaylistDetailPage?(id: string, offset: number, limit: number, sort?: string, order?: 'asc' | 'desc'): Promise<PlaylistDetailPage>;
  createPlaylist?(name: string): Promise<Playlist>;
  deletePlaylist?(id: string): Promise<MutationSuccess>;
  updatePlaylist?(id: string, name: string, description: string): Promise<Playlist>;
  addTrackToPlaylist?(playlistId: string, trackId: string): Promise<MutationSuccess>;
  addTracksToPlaylist?(playlistId: string, trackIds: string[]): Promise<MutationFailure[]>;
  removeTrack?(playlistId: string, trackId: string): Promise<MutationSuccess>;
  favoritePlaylist?(id: string, status: boolean): Promise<MutationStatus>;
  getTrackDetail?(id: string): Promise<Track>;
  getSimilarTracks?(id: string): Promise<Track[]>;
  getTrackUrl?(id: string, quality?: string): Promise<TrackUrl>;
  getTrackLyrics?(id: string): Promise<TrackLyrics>;
  favoriteTrack?(id: string, status: boolean): Promise<MutationStatus>;
  favoriteTracks?(ids: string[], status: boolean): Promise<MutationFailure[]>;
  getDailyTracks?(): Promise<Track[]>;
  getRoamTracks?(): Promise<Track[]>;
  searchSuggest?(keyword: string): Promise<SearchSuggest>;
  searchTracks?(keyword: string, offset: number, limit: number): Promise<TrackPage>;
  searchArtists?(keyword: string, offset: number, limit: number): Promise<ArtistPage>;
  searchAlbums?(keyword: string, offset: number, limit: number): Promise<AlbumPage>;
  searchPlaylists?(keyword: string, offset: number, limit: number): Promise<PlaylistPage>;
  getArtistDetail?(id: string, trackLimit?: number): Promise<ArtistDetail>;
  getArtistTracks?(id: string, order: string, offset: number, limit: number): Promise<TrackPage>;
  getArtistAlbums?(id: string, offset: number, limit: number): Promise<AlbumPage>;
  getAlbumDetail?(id: string, trackLimit?: number): Promise<AlbumDetail>;
  favoriteArtist?(id: string, status: boolean): Promise<MutationStatus>;
  favoriteAlbum?(id: string, status: boolean): Promise<MutationStatus>;
  userArtists?(): Promise<Artist[]>;
  userAlbums?(): Promise<Album[]>;
  getUserPlaylist?(): Promise<Playlist[]>;
  userFavoriteTracks?(): Promise<Track[]>;
  userArtistsPage?(offset: number, limit: number): Promise<ArtistPage>;
  userAlbumsPage?(offset: number, limit: number): Promise<AlbumPage>;
  getUserPlaylistPage?(offset: number, limit: number): Promise<PlaylistPage>;
  userFavoriteTracksPage?(offset: number, limit: number): Promise<TrackPage>;
  getUserMe?(): Promise<UserProfile>;
}

export interface WowRequestContext {
  adapter: WowAdapter;
  qualityMap?: QualityOption[];
  playlistSortOptions?: PlaylistSortOption[];
  accountName?: string;
  stateless?: boolean;
  /** 是否允许 Aduoer 离线下载，默认关闭。 */
  allowDownload?: boolean;
}

export interface ResolveContextInput {
  authorization?: string;
  request: Request;
}

export type ResolveWowContext = (
  input: ResolveContextInput
) => WowRequestContext | null | Promise<WowRequestContext | null>;

const capabilityMethods = {
  playlists: ['getPlaylists'],
  playlistCategory: ['getPlaylistCategories'],
  playlistMutation: ['createPlaylist', 'deletePlaylist', 'updatePlaylist', 'addTrackToPlaylist', 'removeTrack'],
  playlistFavorite: ['favoritePlaylist'],
  toplist: ['getToplist'],
  toplistTracks: ['getToplistTracks'],
  newTracks: ['getNewTracks'],
  topArtists: ['getTopArtists'],
  artistList: ['getArtists'],
  songDetail: ['getTrackDetail'],
  similarTracks: ['getSimilarTracks'],
  songUrl: ['getTrackUrl'],
  lyrics: ['getTrackLyrics'],
  streaming: ['getTrackUrl'],
  searchSuggest: ['searchSuggest'],
  searchTracks: ['searchTracks'],
  searchArtists: ['searchArtists'],
  searchAlbums: ['searchAlbums'],
  searchPlaylists: ['searchPlaylists'],
  artistDetail: ['getArtistDetail'],
  albumDetail: ['getAlbumDetail'],
  trackFavorite: ['favoriteTrack'],
  favoriteTracks: ['userFavoriteTracks'],
  userPlaylists: ['getUserPlaylist'],
  favoriteTracksPage: ['userFavoriteTracksPage'],
  userPlaylistsPage: ['getUserPlaylistPage'],
  userArtistsPage: ['userArtistsPage'],
  userAlbumsPage: ['userAlbumsPage'],
  playlistDetailPage: ['getPlaylistDetailPage'],
  userProfile: ['getUserMe'],
  roamTracks: ['getRoamTracks'],
  dailyTracks: ['getDailyTracks']
} as const;

const statefulCapabilities = new Set([
  'playlistMutation',
  'playlistFavorite',
  'trackFavorite',
  'favoriteTracks',
  'userPlaylists',
  'favoriteTracksPage',
  'userPlaylistsPage',
  'userArtistsPage',
  'userAlbumsPage',
  'userProfile'
]);

export function inferCapabilities(adapter: WowAdapter, stateless = true): string[] {
  return Object.entries(capabilityMethods)
    .filter(([capability, methods]) => {
      if (capability === 'favoriteTracks' && adapter.userFavoriteTracksPage) return true;
      if (capability === 'userPlaylists' && adapter.getUserPlaylistPage) return true;
      return methods.every((method) => typeof adapter[method as keyof WowAdapter] === 'function');
    })
    .filter(([capability]) => !stateless || !statefulCapabilities.has(capability))
    .map(([capability]) => capability);
}
