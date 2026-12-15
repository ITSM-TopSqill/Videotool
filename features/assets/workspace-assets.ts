/**
 * Shared workspace asset boundary used across studios.
 * The persistence model is currently backed by the migrated video_assets table;
 * callers should depend on this module, not that legacy table name.
 */
export {
  MAX_VIDEO_ASSET_BYTES as MAX_WORKSPACE_ASSET_BYTES,
  detectVideoAssetMime as detectWorkspaceAssetMime,
  saveVideoAsset as saveWorkspaceAsset,
  listVideoAssets as listWorkspaceAssets,
  getVideoAssetContent as getWorkspaceAssetContent,
  getVideoAssetMetadata as getWorkspaceAssetMetadata,
  deleteVideoAssetFiles as deleteWorkspaceAssetFiles,
} from "@/features/video-studio/media-assets";
