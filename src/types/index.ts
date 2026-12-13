// Jellyfin Types
export interface JellyfinServer {
  url: string;
  name?: string;
}

export interface JellyfinQuickConnectInitResponse {
  Authenticated: boolean;
  Secret: string;
  Code: string;
  DeviceId: string;
  DeviceName: string;
  AppName: string;
  AppVersion: string;
  DateAdded: string;
}

export interface JellyfinQuickConnectStatus {
  Authenticated: boolean;
  Secret: string;
  Code: string;
}

export interface JellyfinAuthResponse {
  User: JellyfinUser;
  SessionInfo: JellyfinSession;
  AccessToken: string;
  ServerId: string;
}

export interface JellyfinUserPolicy {
  IsAdministrator?: boolean;
  IsDisabled?: boolean;
  EnableAllFolders?: boolean;
  EnabledFolders?: string[];
  [key: string]: unknown;
}

export interface JellyfinUser {
  Id: string;
  Name: string;
  ServerId: string;
  HasPassword: boolean;
  HasConfiguredPassword: boolean;
  EnableAutoLogin: boolean;
  Policy?: JellyfinUserPolicy;
}

export interface JellyfinSession {
  Id: string;
  UserId: string;
  UserName: string;
  Client: string;
  DeviceId: string;
  DeviceName: string;
}

export interface JellyfinLibrary {
  Id: string;
  Name: string;
  CollectionType?: string;
  Type: string;
  ImageTags?: Record<string, string>;
}

export interface JellyfinItem {
  Id: string;
  Name: string;
  Type: string;
  SeriesName?: string;
  SeriesId?: string;
  SeasonName?: string;
  SeasonId?: string;
  IndexNumber?: number;
  ParentIndexNumber?: number;
  Overview?: string;
  ProductionYear?: number;
  RunTimeTicks?: number;
  CommunityRating?: number;
  OfficialRating?: string;
  ImageTags?: Record<string, string>;
  BackdropImageTags?: string[];
  ServerId: string;
  ProviderIds?: {
    Tvdb?: string;
    Tmdb?: string;
    Imdb?: string;
  };
  UserData?: {
    PlaybackPositionTicks: number;
    PlayCount: number;
    IsFavorite: boolean;
    Played: boolean;
    UnplayedItemCount?: number;
  };
  MediaSources?: JellyfinMediaSource[];
}

export interface JellyfinMediaSource {
  Id: string;
  Name: string;
  Path: string;
  Container: string;
  Size: number;
  Bitrate?: number;
  MediaStreams: JellyfinMediaStream[];
  // Transcoding support fields
  SupportsTranscoding?: boolean;
  SupportsDirectPlay?: boolean;
  SupportsDirectStream?: boolean;
  RequiresOpening?: boolean;
  RequiresClosing?: boolean;
  TranscodingUrl?: string;
  TranscodingSubProtocol?: string;
  TranscodingContainer?: string;
  // Video properties
  VideoType?: string;
  DefaultAudioStreamIndex?: number;
  DefaultSubtitleStreamIndex?: number;
}

export interface JellyfinMediaStream {
  Index: number;
  Type: 'Video' | 'Audio' | 'Subtitle';
  Codec: string;
  Language?: string;
  Title?: string;
  DisplayTitle?: string;
  IsDefault: boolean;
  IsForced: boolean;
  IsExternal?: boolean;
  DeliveryUrl?: string;
}

export interface JellyfinPlaybackInfo {
  MediaSources: JellyfinMediaSource[];
  PlaySessionId: string;
}

// TMDB Types
export interface TMDBGenre {
  id: number;
  name: string;
}

export interface TMDBKeyword {
  id: number;
  name: string;
}

export interface TMDBSearchResult {
  page: number;
  results: (TMDBMovie | TMDBTVShow)[];
  total_pages: number;
  total_results: number;
}

export interface TMDBMovie {
  id: number;
  title: string;
  original_title: string;
  overview: string;
  release_date: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  vote_count: number;
  popularity: number;
  adult: boolean;
  genre_ids: number[];
  media_type?: 'movie';
}

export interface TMDBTVShow {
  id: number;
  name: string;
  original_name: string;
  overview: string;
  first_air_date: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  vote_count: number;
  popularity: number;
  genre_ids: number[];
  origin_country: string[];
  media_type?: 'tv';
}

export interface TMDBMovieDetails extends TMDBMovie {
  imdb_id: string;
  runtime: number;
  status: string;
  tagline: string;
  genres: { id: number; name: string }[];
  production_companies: { id: number; name: string; logo_path: string | null }[];
  external_ids?: {
    imdb_id: string;
    tvdb_id?: number;
  };
  credits?: {
    cast: TMDBCast[];
    crew: TMDBCrew[];
  };
  /** Present because details requests append `keywords`. */
  keywords?: {
    keywords?: TMDBKeyword[];
    results?: TMDBKeyword[];
  };
}

export interface TMDBTVDetails extends TMDBTVShow {
  number_of_seasons: number;
  created_by?: { id: number; name: string }[];
  number_of_episodes: number;
  status: string;
  tagline: string;
  genres: { id: number; name: string }[];
  networks: { id: number; name: string; logo_path: string | null }[];
  seasons: TMDBSeasonSummary[];
  external_ids?: {
    imdb_id: string;
    tvdb_id: number;
  };
  credits?: {
    cast: TMDBCast[];
    crew: TMDBCrew[];
  };
  /** Present because details requests append `keywords`. */
  keywords?: {
    keywords?: TMDBKeyword[];
    results?: TMDBKeyword[];
  };
}

export interface TMDBSeasonSummary {
  air_date: string | null;
  episode_count: number;
  id: number;
  name: string;
  overview: string;
  poster_path: string | null;
  season_number: number;
}

export interface TMDBSeasonDetails {
  _id: string;
  air_date: string | null;
  episodes: TMDBEpisode[];
  name: string;
  overview: string;
  id: number;
  poster_path: string | null;
  season_number: number;
}

export interface TMDBEpisode {
  air_date: string | null;
  episode_number: number;
  id: number;
  name: string;
  overview: string;
  production_code: string;
  runtime: number | null;
  season_number: number;
  still_path: string | null;
  vote_average: number;
  vote_count: number;
}

export interface TMDBCast {
  adult: boolean;
  gender: number | null;
  id: number;
  known_for_department: string;
  name: string;
  original_name: string;
  popularity: number;
  profile_path: string | null;
  character: string;
  credit_id: string;
  order: number;
}

export interface TMDBCrew {
  adult: boolean;
  gender: number | null;
  id: number;
  known_for_department: string;
  name: string;
  original_name: string;
  popularity: number;
  profile_path: string | null;
  credit_id: string;
  department: string;
  job: string;
}

export interface TMDBImage {
  aspect_ratio: number;
  height: number;
  iso_639_1: string | null;
  file_path: string;
  vote_average: number;
  vote_count: number;
  width: number;
}

export interface TMDBImagesResponse {
  backdrops: TMDBImage[];
  logos: TMDBImage[];
  posters: TMDBImage[];
  id: number;
}

// Sonarr Types
export interface SonarrRootFolder {
  id: number;
  path: string;
  accessible: boolean;
  freeSpace: number;
}

export interface SonarrQualityProfile {
  id: number;
  name: string;
}

export interface SonarrSeries {
  id?: number;
  title: string;
  sortTitle: string;
  status: string;
  overview: string;
  network?: string;
  airTime?: string;
  images: { coverType: string; url: string; remoteUrl?: string }[];
  remotePoster?: string;
  seasons: SonarrSeason[];
  year: number;
  path?: string;
  qualityProfileId?: number;
  seasonFolder: boolean;
  monitored: boolean;
  useSceneNumbering: boolean;
  runtime: number;
  tvdbId: number;
  tvRageId?: number;
  tvMazeId?: number;
  imdbId?: string;
  firstAired?: string;
  seriesType: string;
  cleanTitle: string;
  titleSlug: string;
  rootFolderPath?: string;
  genres: string[];
  tags: number[];
  added?: string;
  ratings: { votes: number; value: number };
  statistics?: {
    seasonCount: number;
    episodeFileCount: number;
    episodeCount: number;
    totalEpisodeCount: number;
    sizeOnDisk: number;
    percentOfEpisodes: number;
  };
}

export interface SonarrSeason {
  seasonNumber: number;
  monitored: boolean;
  statistics?: {
    episodeFileCount: number;
    episodeCount: number;
    totalEpisodeCount: number;
    sizeOnDisk: number;
    percentOfEpisodes: number;
  };
}

export interface SonarrEpisode {
  id: number;
  seriesId: number;
  tvdbId: number;
  episodeFileId: number;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  airDate: string;
  airDateUtc: string;
  overview: string;
  hasFile: boolean;
  monitored: boolean;
  absoluteEpisodeNumber?: number;
  unverifiedSceneNumbering: boolean;
  series?: SonarrSeries;
  images?: { coverType: string; url: string }[];
}

export interface SonarrEpisodeFile {
  id: number;
  seriesId: number;
  seasonNumber: number;
  relativePath: string;
  path: string;
  size: number;
  dateAdded: string;
  sceneName?: string;
  quality: {
    quality: {
      id: number;
      name: string;
    };
  };
  mediaInfo?: {
    videoCodec: string;
    audioCodec: string;
    audioChannels: number;
  };
}

export interface SonarrQueueItem {
  id: number;
  seriesId: number;
  episodeId: number;
  title: string;
  size: number;
  sizeleft: number;
  timeleft: string;
  estimatedCompletionTime: string;
  status: string;
  trackedDownloadStatus: string;
  trackedDownloadState: string;
  downloadId: string;
  protocol: string;
  downloadClient: string;
  indexer: string;
  outputPath: string;
  episode: SonarrEpisode;
  series: SonarrSeries;
}

export interface SonarrSeasonPass {
  seriesId: number;
  seasonNumber: number;
  monitored: boolean;
}

// Radarr Types
export interface RadarrRootFolder {
  id: number;
  path: string;
  accessible: boolean;
  freeSpace: number;
}

export interface RadarrQualityProfile {
  id: number;
  name: string;
}

export interface RadarrMovie {
  id?: number;
  title: string;
  originalTitle: string;
  sortTitle: string;
  status: string;
  overview: string;
  inCinemas?: string;
  physicalRelease?: string;
  digitalRelease?: string;
  images: { coverType: string; url: string; remoteUrl?: string }[];
  remotePoster?: string;
  year: number;
  path?: string;
  qualityProfileId?: number;
  monitored: boolean;
  minimumAvailability: string;
  isAvailable: boolean;
  folderName?: string;
  runtime: number;
  cleanTitle: string;
  imdbId?: string;
  tmdbId: number;
  titleSlug: string;
  rootFolderPath?: string;
  studio?: string;
  genres: string[];
  tags: number[];
  added?: string;
  ratings: { votes: number; value: number };
  hasFile?: boolean;
  sizeOnDisk?: number;
}

export interface RadarrQueueItem {
  id: number;
  movieId: number;
  title: string;
  size: number;
  sizeleft: number;
  timeleft: string;
  estimatedCompletionTime: string;
  status: string;
  trackedDownloadStatus: string;
  trackedDownloadState: string;
  downloadId: string;
  protocol: string;
  downloadClient: string;
  indexer: string;
  outputPath: string;
  movie: RadarrMovie;
}

// Local Media Types
export interface LocalMediaItem {
  id: string;
  name: string;
  path: string;
  size: number;
  mimeType?: string;
  type: 'movie' | 'episode' | 'unknown';
  duration?: number; // in seconds, if detectable
}

// App Settings Types
/**
 * Which TV/movies backend the client talks to:
 *  - 'mediarr':          legacy separate Sonarr + Radarr servers.
 *  - 'mediarr-server':   a single mediora-server instance that
 *                        speaks both the Sonarr v3 and Radarr v3 APIs.
 */
export type BackendMode = 'mediarr' | 'mediarr-server';

/** Config for the unified mediora-server backend. */
export interface MedioraServerConfig {
  serverUrl: string;
  apiKey: string;
}

export interface AppSettings {
  /** Which TV/movies backend to use. Defaults to legacy 'mediarr'. */
  backendMode?: BackendMode;
  /** mediora-server URL + single API key, used in 'mediarr-server' mode. */
  mediarrServer?: MedioraServerConfig | null;
  jellyfin: {
    serverUrl: string;
    accessToken: string;
    userId: string;
    serverId: string;
    deviceId: string;
    /** ms since epoch, stamped when written to iCloud KVS */
    updatedAt?: number;
  } | null;
  tmdb: {
    apiKey: string;
  } | null;
  sonarr: {
    serverUrl: string;
    apiKey: string;
    rootFolderPath: string;
    qualityProfileId: number;
    updatedAt?: number;
  } | null;
  radarr: {
    serverUrl: string;
    apiKey: string;
    rootFolderPath: string;
    qualityProfileId: number;
    updatedAt?: number;
  } | null;
  iptv: {
    selectedCountries: string[]; // Array of country codes
  } | null;
  localFiles: {
    directories: string[];
  } | null;
}

// Navigation Types
export type RootStackParamList = {
  MainMenu: undefined;
  MainTabs: undefined;
  Home: undefined;
  TVShows: undefined;
  Movies: undefined;
  LiveTV: undefined;
  Search: undefined;
  Settings: undefined;
  JellyfinSettings: undefined;
  MedioraServerSettings: undefined;
  SonarrSettings: undefined;
  RadarrSettings: undefined;
  LiveTVSettings: undefined;
  Invites: undefined;
  InviteRedeem: { code?: string };
  Player: { itemId: string; localPath?: string; title?: string };
  LivePlayer: { channelId: string; channelName: string; streamUrl: string; logo?: string };
  ItemDetails: { item: JellyfinItem };
  TMDBDetails: { item: TMDBMovie | TMDBTVShow; mediaType: 'movie' | 'tv' };
  GeniusBrowse: {
    collectionId?: string;
    seed?: {
      item: TMDBMovie | TMDBTVShow;
      mediaType: 'movie' | 'tv';
    };
  };
};

// Invite Code Types
/**
 * Payload embedded in an invite code. Everything needed for a device to
 * replicate the owner's setup. The code bundles a compact binary payload that
 * is gzipped, encrypted (XChaCha20-Poly1305) and base64url-encoded, so it must
 * be treated as a secret.
 *
 * `v` is the payload format version: 1 = legacy gzipped JSON (decode only),
 * 2 = current compact binary layout.
 */
export interface InvitePayload {
  v: 1 | 2;
  name: string;
  /** Which backend the invitee should use. Defaults to legacy 'mediarr'. */
  backendMode?: BackendMode;
  /** mediora-server config, used when backendMode is 'mediarr-server'. */
  mediarrServer?: MedioraServerConfig | null;
  jellyfin: {
    serverUrl: string;
    username: string;
    password: string;
  };
  sonarr: {
    serverUrl: string;
    apiKey: string;
    rootFolderPath: string;
    qualityProfileId: number;
  } | null;
  radarr: {
    serverUrl: string;
    apiKey: string;
    rootFolderPath: string;
    qualityProfileId: number;
  } | null;
}

/**
 * A generated invite, persisted on the admin's device so they can review
 * credentials and re-share codes later. The passphrase is stored locally
 * (like the username/password) so it can be re-shared; it is never included
 * in the code/link itself.
 */
export interface GeneratedInvite {
  id: string;
  name: string;
  username: string;
  password: string;
  passphrase: string;
  serverUrl: string;
  code: string;
  inviteUrl: string;
  createdAt: string;
}

// Live TV Types
export interface LiveTVChannel {
  id: string;
  name: string;
  url: string;
  logo?: string;
  group?: string;
  jellyfinId?: string; // If from Jellyfin
  /**
   * How `url` should be played. Defaults to 'hls' (react-native-video).
   * 'external' means the broadcaster only offers the stream through their own
   * player — currently YouTube live — so it is opened outside the app.
   */
  streamType?: 'hls' | 'external';
}

// EPG Types
export interface EPGProgram {
  channelId: string;
  title: string;
  description?: string;
  start: Date;
  stop: Date;
  category?: string;
  icon?: string;
}

export interface EPGChannel {
  id: string;
  displayName: string;
  icon?: string;
  programs: EPGProgram[];
}

