/**
 * Media & URL helpers for EDGE Studio
 */

const VALID_PROJECT_CATEGORIES = [
  'posts', 'covers', 'frames', 'profiles', 'thum',
  'certificates', 'packaging', 'social', 'print', 'branding'
];

const DATA_IMAGE_REGEX = /^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([a-z0-9+/=\s]+)$/i;

function isDataImage(value) {
  return typeof value === 'string' && DATA_IMAGE_REGEX.test(value);
}

function parseDataImage(value) {
  if (typeof value !== 'string') return null;
  const match = value.match(DATA_IMAGE_REGEX);
  if (!match) return null;
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  return { mimeType, buffer };
}

function validImageReference(value) {
  if (typeof value !== 'string') return false;
  if (/^https:\/\/[^\s]+$/i.test(value)) return true;
  if (/^\/api\/projects\/[a-zA-Z0-9_-]+\/media\/\d+$/.test(value)) return true;
  return /^\/?assets\/[a-zA-Z0-9._/-]+$/.test(value) && !value.split('/').includes('..');
}

function cloudinaryOptimizedUrl(url, width = 720) {
  if (typeof url !== 'string') return '';
  if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(url)) return url;
  // Avoid double-transforming if already transformed
  if (/\/image\/upload\/[^/]*(?:f_auto|q_auto|w_\d+)/i.test(url)) return url;
  return url.replace(
    /\/image\/upload\//i,
    `/image/upload/f_auto,q_auto,w_${width},c_limit/`
  );
}

function normalizeProjectGallery(galleryInput, coverImage) {
  const candidates = Array.isArray(galleryInput)
    ? galleryInput.slice(0, 20).filter(validImageReference)
    : [];
  const primary = validImageReference(coverImage) ? coverImage : candidates[0];
  if (!primary) return [];
  const unique = [];
  const seen = new Set();
  for (const item of [primary, ...candidates]) {
    if (!seen.has(item)) {
      seen.add(item);
      unique.push(item);
    }
  }
  return unique.slice(0, 20);
}

/**
 * Replaces raw data:image/... base64 strings with fast, cacheable
 * binary media URLs (/api/projects/:id/media/:index) so JSON payloads
 * stay tiny (~10-20 KB instead of 9+ MB).
 */
function serializeProject(project) {
  const id = project.projectId || String(project._id);
  const encodedId = encodeURIComponent(id);
  const rawSources = Array.isArray(project.gallery) && project.gallery.length > 0
    ? [project.image, ...project.gallery]
    : [project.image];

  const seen = new Set();
  const rawGallery = [];
  for (const src of rawSources) {
    if (typeof src === 'string' && src && !seen.has(src)) {
      seen.add(src);
      rawGallery.push(src);
    }
  }

  const gallery = rawGallery.map((src, index) => (
    isDataImage(src) ? `/api/projects/${encodedId}/media/${index}` : src
  ));
  const image = gallery[0] || '';
  const thumbImage = image.startsWith('https://res.cloudinary.com/')
    ? cloudinaryOptimizedUrl(image, 720)
    : image;

  return {
    _id: project._id,
    id,
    projectId: id,
    title: project.title,
    category: project.category,
    categoryName: project.categoryName || 'تصميم إبداعي',
    client: project.client || 'عميل EDGE',
    year: project.year || '',
    image,
    thumbImage,
    gallery,
    galleryCount: gallery.length,
    description: project.description || '',
    tags: Array.isArray(project.tags) ? project.tags : [],
    features: Array.isArray(project.features) ? project.features : [],
    showInHome: project.showInHome !== false,
    createdAt: project.createdAt
  };
}

function getRawProjectMediaList(project) {
  const rawSources = Array.isArray(project.gallery) && project.gallery.length > 0
    ? [project.image, ...project.gallery]
    : [project.image];
  const seen = new Set();
  const list = [];
  for (const src of rawSources) {
    if (typeof src === 'string' && src && !seen.has(src)) {
      seen.add(src);
      list.push(src);
    }
  }
  return list;
}

module.exports = {
  VALID_PROJECT_CATEGORIES,
  isDataImage,
  parseDataImage,
  validImageReference,
  cloudinaryOptimizedUrl,
  normalizeProjectGallery,
  serializeProject,
  getRawProjectMediaList
};
