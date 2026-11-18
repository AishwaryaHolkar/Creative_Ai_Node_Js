const ALLOWED_TYPES = [
  "image",
  "video",
  "audio",
  "other"
];


function normalizeString(value) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized =
    value.trim();

  return normalized || null;
}


function normalizeAttachment(
  attachment
) {
  if (
    !attachment ||
    typeof attachment !== "object"
  ) {
    return null;
  }

  const url =
    normalizeString(
      attachment.url
    );

  if (!url) {
    return null;
  }

  const type =
    normalizeString(
      attachment.type
    ) || "other";

  return {
    id:
      normalizeString(
        attachment.id
      ),

    type:
      ALLOWED_TYPES.includes(type)
        ? type
        : "other",

    mimeType:
      normalizeString(
        attachment.mimeType
      ),

    fileName:
      normalizeString(
        attachment.fileName
      ),

    url
  };
}


/**
 * Normalize attachments received
 * from Angular.
 */
export function normalizeAttachments(
  attachments = []
) {

  if (!Array.isArray(attachments)) {
    return [];
  }

  return attachments
    .map(
      normalizeAttachment
    )
    .filter(Boolean);
}


/**
 * Check whether the request
 * contains attachments.
 */
export function hasAttachments(
  attachments = []
) {
  return (
    Array.isArray(
      attachments
    ) &&
    attachments.length > 0
  );
}


/**
 * Get attachments by type.
 */
export function getAttachmentsByType(
  attachments = [],
  type
) {

  return normalizeAttachments(
    attachments
  ).filter(
    (attachment) =>
      attachment.type === type
  );
}


/**
 * Check whether the current request
 * contains an image.
 */
export function hasImageAttachments(
  attachments = []
) {
  return (
    getAttachmentsByType(
      attachments,
      "image"
    ).length > 0
  );
}


/**
 * Check whether the current request
 * contains a video.
 */
export function hasVideoAttachments(
  attachments = []
) {
  return (
    getAttachmentsByType(
      attachments,
      "video"
    ).length > 0
  );
}