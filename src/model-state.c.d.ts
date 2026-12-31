type Setting<T> = { value: T };
export function initializeModel(): {
  binarySizes: Setting<boolean>;
  caseSensitive: Setting<boolean>;
  dateStyles: string[];
  dateFormat: Setting<number>;
  customDate: Setting<string>;
  serverThumbnails: Setting<boolean>;
  thumbnails: Setting<boolean>;
  thumbnailLimit: Setting<number>;
  showEmblems: Setting<boolean>;
  showHighlights: Setting<boolean>;
  foldersFirst: Setting<boolean>;
};
